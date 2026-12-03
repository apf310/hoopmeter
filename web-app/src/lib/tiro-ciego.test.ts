// Tests de Tiro Ciego (Tarea 8.11). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { seededRng } from "./adivina.ts";
import { CHALLENGES } from "./games.ts";
import {
  buildPuzzle,
  buildShotMap,
  CLUE_ORDER,
  clueText,
  guessRun,
  hexCenter,
  hexOf,
  hexScales,
  hexTones,
  isDayPuzzle,
  isTiroRun,
  KNOWN_SALARY,
  knownPlayers,
  MAX_GUESSES,
  MIN_SHOTS,
  newRun,
  pickTarget,
  POINTS_BY_GUESS,
  publicPuzzle,
  runScore,
  salaryText,
  TARGET_POOL,
  viewRun,
  type DayPuzzle,
  type HexBin,
  type ShotTuple,
  type TeamInfo,
  type TiroRow,
  type TiroRun,
} from "./tiro-ciego.ts";

const DAY = "2026-12-02";
const SEASON = "2026-27";
const PREV = "2025-26";

const TEAMS = new Map<number, TeamInfo>([
  [1, { abbr: "DEN", name: "Denver Nuggets", conf: "West" }],
  [2, { abbr: "BOS", name: "Boston Celtics", conf: "East" }],
]);

function row(id: number, r: Partial<TiroRow> = {}, radar: Partial<TiroRow["radar"]> = {}): TiroRow {
  return {
    id,
    name: `Jugador ${id}`,
    teamId: 1,
    position: "Forward",
    birthDate: "1995-02-19",
    salary: null,
    salaryApprox: false,
    radar: { season: SEASON, overall: 80, qualified: true, games_played: 20, minutes: 700, ...radar },
    ...r,
  };
}

const counts = (season: string, entries: [number, number][]) => ({ season, counts: new Map(entries) });

describe("Tiro Ciego: el mapa en hexágonos", () => {
  it("cada punto cae en el hexágono cuyo centro tiene más cerca", () => {
    for (const [x, y] of [[0, 0], [37, 12], [-220, 40], [150, 210], [-5, 300], [12.3, -40]] as const) {
      const [q, r] = hexOf(x, y);
      const [cx, cy] = hexCenter(q, r);
      const d = Math.hypot(x - cx, y - cy);
      for (const [dq, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]]) {
        const [nx, ny] = hexCenter(q + dq, r + dr);
        assert.ok(d <= Math.hypot(x - nx, y - ny) + 1e-9, `${x},${y}`);
      }
    }
    assert.deepEqual(hexOf(0, 0), [0, 0]);
  });

  it("totales con todos los tiros; los lanzamientos desde lejos, fuera de los hexágonos", () => {
    const shots: ShotTuple[] = [
      [0, 5, 1, 0],
      [2, 3, 0, 0],
      [-230, 30, 1, 1],
      [0, 600, 0, 1], // sobre la bocina desde campo propio
    ];
    const map = buildShotMap(shots, SEASON, "2026-11-30", 2);
    assert.equal(map.attempts, 4);
    assert.equal(map.made, 2);
    assert.equal(map.threes, 2);
    assert.equal(map.madeThrees, 1);
    assert.equal(map.bins.reduce((sum, b) => sum + b[2], 0), 3);
    const rim = map.bins.find((b) => b[0] === 0 && b[1] === 0)!;
    assert.deepEqual(rim.slice(2), [2, 1, 655]);
    const corner = map.bins.find((b) => b[2] === 1 && b[3] === 1)!;
    assert.equal(corner[4], 385, "triple de esquina: la media de la liga desde ahí");
  });

  it("el color sale del acierto frente a la liga y con pocos tiros se queda cerca de la media", () => {
    const [hot] = hexTones([[0, 0, 100, 80, 655]]);
    const [cold] = hexTones([[0, 0, 100, 50, 655]]);
    const [one] = hexTones([[0, 0, 1, 1, 355]]);
    assert.ok(hot > 0.9);
    assert.ok(cold < -0.9);
    assert.ok(one > 0 && one < 0.95, "uno de uno no es el rojo más intenso");
    assert.deepEqual(hexTones([[0, 0, 10, 4, 400]]), [0]);
    assert.deepEqual(hexTones([]), []);
  });

  it("el color es de la zona: un uno de uno rodeado de fallos sale frío; lo de la otra punta no cuenta", () => {
    const zone: HexBin[] = [
      [5, 0, 1, 1, 355],
      [4, 0, 20, 3, 355],
      [6, 0, 20, 3, 355],
      [5, 1, 20, 3, 355],
      [-8, 0, 50, 50, 355], // muy lejos: no cambia nada
    ];
    const tones = hexTones(zone);
    assert.ok(tones[0] < -0.3, `${tones[0]}`);
    assert.deepEqual(hexTones(zone.slice(0, 4)).map((t) => t.toFixed(6)), tones.slice(0, 4).map((t) => t.toFixed(6)));
  });

  it("el tamaño se mide frente al percentil 90: el hexágono del aro no deja a los demás en puntos", () => {
    const bins: HexBin[] = Array.from({ length: 20 }, (_, i) => [i, 0, i === 0 ? 200 : 10 + i, 0, 400]);
    const scales = hexScales(bins);
    assert.equal(scales[0], 1);
    assert.ok(scales[10] > 0.6, `${scales[10]}`);
    assert.ok(scales.every((s) => s >= 0.3 && s <= 1));
    assert.deepEqual(hexScales([]), []);
  });
});

describe("Tiro Ciego: el jugador del día", () => {
  it("conocidos: titulares de 75+ o contratos de 20 M$+, de más a menos media, como mucho 120", () => {
    const rows = [
      row(1, {}, { overall: 90 }),
      row(2, {}, { overall: 74 }), // poca media y sin contrato grande
      row(3, { salary: KNOWN_SALARY }, { overall: 60 }), // contrato grande
      row(4, {}, { overall: 85, minutes: 300 }), // 15 minutos por partido: no es titular
      row(5, { teamId: null }, { overall: 95 }), // sin equipo
      row(6, {}, { overall: 85, qualified: false }),
    ];
    assert.deepEqual(knownPlayers(rows).map((r) => r.id), [1, 3]);
    const many = Array.from({ length: 200 }, (_, i) => row(i + 1, {}, { overall: 75 + (i % 20) }));
    assert.equal(knownPlayers(many).length, TARGET_POOL);
  });

  it("en octubre, sin medias aún, los conocidos son los de contrato grande", () => {
    const rows = [row(1, { salary: 30_000_000 }, { season: PREV }), row(2, { salary: 45_000_000 }, { season: PREV }), row(3, {}, { season: PREV })];
    assert.deepEqual(
      knownPlayers(rows.map((r) => ({ ...r, radar: { ...r.radar, season: SEASON, games_played: 0, overall: null } }))).map((r) => r.id),
      [2, 1]
    );
  });

  it("mapa de esta temporada si lleva tiros; si no, de la anterior; sin ninguno de los dos, fuera", () => {
    const rows = [row(1, {}, { overall: 90 }), row(2, {}, { overall: 88 }), row(3, {}, { overall: 86 })];
    const current = counts(SEASON, [[1, MIN_SHOTS], [2, 40], [3, 10]]);
    const previous = counts(PREV, [[2, 900]]);
    const seen = new Map<number, string>();
    for (let seed = 0; seed < 40; seed++) {
      const pick = pickTarget(rows, TEAMS, current, previous, new Set(), seededRng(seed))!;
      seen.set(pick.row.id, pick.season);
    }
    assert.deepEqual(Object.fromEntries(seen), { 1: SEASON, 2: PREV });
  });

  it("sin repetir en dos meses (salvo que hayan salido todos)", () => {
    const rows = [row(1, {}, { overall: 90 }), row(2, {}, { overall: 88 })];
    const current = counts(SEASON, [[1, 500], [2, 500]]);
    const previous = counts(PREV, []);
    for (let seed = 0; seed < 30; seed++) assert.equal(pickTarget(rows, TEAMS, current, previous, new Set([1]), seededRng(seed))!.row.id, 2);
    assert.ok(pickTarget(rows, TEAMS, current, previous, new Set([1, 2]), seededRng(1)));
    assert.equal(pickTarget(rows, TEAMS, counts(SEASON, []), previous, new Set(), seededRng(1)), null);
  });
});

function puzzle(): DayPuzzle {
  const rows = [row(10, { salary: 51_400_000 }), row(11, { teamId: 2 }), row(12), row(13, { name: "Álex Pérez" })];
  const map = buildShotMap([[0, 5, 1, 0]], SEASON, "2026-11-30", 1);
  return buildPuzzle(rows[0], map, rows, TEAMS, DAY)!;
}

const play = (answers: number[]): TiroRun => ({ ...newRun(puzzle()), answers });

describe("Tiro Ciego: pistas y partida", () => {
  it("la foto del día: el perfil del jugador y a quién se puede decir; al cliente, sin el jugador", () => {
    const p = puzzle();
    assert.ok(isDayPuzzle(p));
    assert.deepEqual(p.profile, { conf: "West", pos: "F", age: 31, salary: 51_400_000, salaryApprox: false, teamId: 1, team: "Denver Nuggets" });
    assert.deepEqual(p.suspects.map((s) => s.id), [13, 10, 11, 12], "por orden alfabético");
    const pub = publicPuzzle(p);
    assert.deepEqual(Object.keys(pub).sort(), ["day", "map", "suspects"]);
    assert.ok(!JSON.stringify(pub).includes("Denver Nuggets"), "ni el equipo ni el perfil");
    assert.equal(isDayPuzzle({ ...p, target: 99 }), false);
  });

  it("pistas como se leen; el salario, nunca inventado", () => {
    const p = puzzle().profile;
    assert.deepEqual(
      CLUE_ORDER.map((k) => clueText(k, p)),
      ["Oeste", "Alero", "31 años", "51,4 M$", "Denver Nuggets"]
    );
    assert.equal(clueText("pos", { ...p, pos: "F-C" }), "Alero-pívot");
    assert.equal(salaryText(null, false), "Sin cifra pública");
    assert.equal(salaryText(2_296_274, true), "≈ 2,3 M$");
  });

  it("cada fallo destapa una pista; al acabar, todas y el jugador", () => {
    const p = puzzle();
    assert.equal(viewRun(play([]), p).clues.length, 0);
    const two = viewRun(play([11, 12]), p);
    assert.deepEqual(two.clues.map((c) => c.key), ["conf", "pos"]);
    assert.equal(two.answer, null);
    assert.equal(two.summary, null);
    const won = viewRun(play([11, 12, 10]), p);
    assert.equal(won.clues.length, CLUE_ORDER.length);
    assert.equal(won.answer?.id, 10);
    assert.deepEqual(won.summary, { points: POINTS_BY_GUESS[2], attempts: 3, solved: true, rows: ["xxo"] });
  });

  it("puntos 20/17/14/11/8/5, sin acertar 0; seis intentos", () => {
    assert.deepEqual(POINTS_BY_GUESS, [20, 17, 14, 11, 8, 5]);
    assert.equal(CHALLENGES.find((c) => c.id === "reto")?.maxPoints, POINTS_BY_GUESS[0]);
    assert.equal(runScore(play([10])).points, 20);
    const lost = runScore(play([11, 12, 13, 1, 2, 3]));
    assert.deepEqual(lost, { solved: false, attempts: MAX_GUESSES, misses: MAX_GUESSES, finished: true, points: 0 });
  });

  it("el servidor manda: repetir un intento devuelve lo que contó; ni repetidos ni desconocidos gastan intento", () => {
    const p = puzzle();
    const run = play([11]);
    const again = guessRun(run, p, 0, 12);
    assert.ok(!("error" in again) && !again.changed && again.state.answers[0] === 11);
    assert.deepEqual(guessRun(run, p, 1, 11), { error: "repeated" });
    assert.deepEqual(guessRun(run, p, 1, 999), { error: "unknown-player" });
    assert.deepEqual(guessRun(run, p, 2, 12), { error: "out-of-order" });
    assert.deepEqual(guessRun(play([10]), p, 1, 12), { error: "out-of-order" }, "acabada");
    const next = guessRun(run, p, 1, 12);
    assert.ok(!("error" in next) && next.changed && next.outcome.clues.length === 2);
  });

  it("la partida guardada, sin fiarse de la forma", () => {
    assert.ok(isTiroRun(play([1, 2])));
    assert.equal(isTiroRun({ ...play([]), answers: [1, 2, 3, 4, 5, 6, 7] }), false);
    assert.equal(isTiroRun({ ...play([]), answers: ["1"] }), false);
    assert.equal(isTiroRun(null), false);
  });
});
