// Tests de Tiro Ciego (Tarea 8.11; modo libre con vidas, 8B.2; 5 desde el 23-dic). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildShotMap,
  CLUE_ORDER,
  clueText,
  FULL_SAMPLE,
  guessTiro,
  hexCenter,
  hexOf,
  hexScales,
  hexTones,
  isTiroPhoto,
  isTiroRun,
  KNOWN_SALARY,
  knownPlayers,
  LIVES,
  MIN_SAMPLE,
  minShots,
  newTiroRun,
  salaryText,
  TARGET_POOL,
  tiroCandidates,
  tiroPhoto,
  viewTiro,
  type HexBin,
  type ShotTuple,
  type TeamInfo,
  type TiroPhoto,
  type TiroRow,
  type TiroRun,
  type TiroTarget,
} from "./tiro-ciego.ts";

const DAY = "2026-12-02";
const SEASON = "2026-27";
const PREV = "2025-26";
const BEFORE = "2026-12-01";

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

  it("muestra suficiente: 220 tiros desde los 20 partidos; antes, la parte proporcional (30 como poco)", () => {
    assert.equal(minShots(20), FULL_SAMPLE);
    assert.equal(minShots(60), FULL_SAMPLE);
    assert.equal(minShots(10), 110);
    assert.equal(minShots(1), MIN_SAMPLE);
    assert.equal(minShots(0), MIN_SAMPLE);
  });

  it("la foto del día: pueden salir los conocidos con muestra suficiente; se puede decir a todos", () => {
    const rows = [
      row(1, { salary: 51_400_000 }, { overall: 90 }),
      row(2, { teamId: 2 }, { overall: 88 }),
      row(3, {}, { overall: 86 }),
      row(4, { name: "Álex Pérez" }, { overall: 60 }),
    ];
    const counts = new Map([[1, FULL_SAMPLE], [2, FULL_SAMPLE - 1], [3, 900], [4, 900]]);
    const photo = tiroPhoto(rows, TEAMS, counts, SEASON, BEFORE, DAY)!;
    assert.deepEqual(tiroCandidates(photo).sort(), [1, 3], "el 2 no llega a 220 tiros; el 4 no es conocido");
    assert.deepEqual(photo.profiles["1"], { conf: "West", pos: "F", age: 31, salary: 51_400_000, salaryApprox: false, teamId: 1, team: "Denver Nuggets" });
    assert.deepEqual(photo.suspects.map((s) => s.id), [4, 1, 2, 3], "por orden alfabético");
    assert.ok(isTiroPhoto(photo));
    assert.ok(isTiroPhoto(JSON.parse(JSON.stringify(photo))));
    assert.equal(isTiroPhoto({ ...photo, profiles: {} }), false);
    assert.equal(isTiroPhoto({ ...photo, target: 1 }), false);
    assert.equal(tiroPhoto(rows, TEAMS, new Map(), SEASON, BEFORE, DAY), null, "sin tiros cargados");
  });

  it("al principio de la temporada basta la parte proporcional", () => {
    const rows = [row(1, {}, { overall: 90, games_played: 5 }), row(2, {}, { overall: 88, games_played: 4 })];
    const photo = tiroPhoto(rows, TEAMS, new Map([[1, 60], [2, 50]]), SEASON, BEFORE, DAY)!;
    assert.equal(minShots(5), 55);
    assert.deepEqual(tiroCandidates(photo), [1]);
  });
});

function photo(): TiroPhoto {
  const rows = [row(10, { salary: 51_400_000 }), row(11, { teamId: 2 }), row(12), row(13, { name: "Álex Pérez" }), row(14), row(15)];
  return tiroPhoto(rows, TEAMS, new Map([[10, 900], [11, 900], [12, 900]]), SEASON, BEFORE, DAY)!;
}

const target = (id: number): TiroTarget => ({ id, map: buildShotMap([[0, 5, 1, 0]], SEASON, "2026-11-30", 1) });

/** Juega los ids en orden; con cada acierto entra el siguiente de `nexts`. */
function play(ids: number[], nexts: (number | null)[] = [11, 12, null]): TiroRun {
  const p = photo();
  let run = newTiroRun(DAY, target(10));
  let n = 0;
  for (const [index, id] of ids.entries()) {
    const hit = id === run.current?.id;
    const next = nexts[n];
    const result = guessTiro(run, p, index, id, next == null ? null : target(next));
    assert.ok(!("error" in result), `intento ${index}`);
    if (hit) n++;
    run = result.state;
  }
  return run;
}

describe("Tiro Ciego: pistas y partida", () => {
  it("pistas como se leen; el salario, nunca inventado", () => {
    const p = photo().profiles["10"];
    assert.deepEqual(
      CLUE_ORDER.map((k) => clueText(k, p)),
      ["Oeste", "Alero", "31 años", "51,4 M$", "Denver Nuggets"]
    );
    assert.equal(clueText("pos", { ...p, pos: "F-C" }), "Alero-pívot");
    assert.equal(salaryText(null, false), "Sin cifra pública");
    assert.equal(salaryText(2_296_274, true), "≈ 2,3 M$");
  });

  it("de salida, la conferencia; cada fallo con el jugador destapa otra; mientras se juega, ni su nombre ni su equipo", () => {
    const p = photo();
    const start = viewTiro(newTiroRun(DAY, target(10)), p);
    assert.deepEqual(start.clues.map((c) => c.key), ["conf"]);
    assert.equal(start.lives, LIVES);
    const two = viewTiro(play([11, 12]), p);
    assert.deepEqual(two.clues.map((c) => c.key), ["conf", "pos", "age"]);
    assert.equal(two.lives, LIVES - 2);
    assert.equal(two.answer, null);
    assert.ok(!JSON.stringify(two).includes("Jugador 10") && !JSON.stringify(two).includes("Denver Nuggets"));
  });

  it("hay una vida por pista: con el primer jugador se pueden ver las cinco y aún queda una vida", () => {
    assert.equal(LIVES, CLUE_ORDER.length);
    const all = viewTiro(play([11, 12, 13, 14]), photo());
    assert.deepEqual(all.clues.map((c) => c.key), CLUE_ORDER);
    assert.equal(all.lives, 1);
    assert.equal(all.finished, false);
    assert.equal(all.answer, null);
  });

  it("cada acierto suma 1 y trae otro jugador con sus pistas de salida; las vidas son de toda la partida", () => {
    const p = photo();
    const view = viewTiro(play([11, 10]), p);
    assert.equal(view.score, 1);
    assert.equal(view.lives, LIVES - 1);
    assert.equal(view.previous?.id, 10);
    assert.deepEqual(view.guesses, []);
    assert.deepEqual(view.clues.map((c) => c.key), ["conf"]);
    assert.ok(view.map);
    // Ya con el 11: cuatro fallos más y se acaba
    const over = viewTiro(play([11, 10, 12, 13, 14, 15]), p);
    assert.equal(over.finished, true);
    assert.equal(over.lives, 0);
    assert.equal(over.score, 1);
    assert.equal(over.answer?.id, 11);
    assert.equal(over.clues.length, CLUE_ORDER.length, "al perder, todas las pistas");
  });

  it("sin más jugadores que sacar, se acaba con la racha entera", () => {
    const view = viewTiro(play([10, 11, 12]), photo());
    assert.equal(view.finished, true);
    assert.equal(view.score, 3);
    assert.equal(view.map, null);
    assert.equal(view.answer, null);
  });

  it("el servidor manda: repetir un intento devuelve lo que contó; ni repetidos ni desconocidos gastan vida", () => {
    const p = photo();
    const run = play([11]);
    const again = guessTiro(run, p, 0, 12, null);
    assert.ok(!("error" in again) && !again.changed && again.state.answers[0] === 11);
    assert.deepEqual(guessTiro(run, p, 1, 11, null), { error: "repeated" });
    assert.deepEqual(guessTiro(run, p, 1, 999, null), { error: "unknown-player" });
    assert.deepEqual(guessTiro(run, p, 2, 12, null), { error: "out-of-order" });
    assert.deepEqual(guessTiro(play([11, 12, 13, 14, 15]), p, 5, 10, null), { error: "out-of-order" }, "acabada");
    const next = guessTiro(run, p, 1, 12, null);
    assert.ok(!("error" in next) && next.changed && next.outcome.lives === LIVES - 2);
  });

  it("la partida guardada, sin fiarse de la forma", () => {
    assert.ok(isTiroRun(JSON.parse(JSON.stringify(play([11, 10])))));
    assert.equal(isTiroRun({ ...play([]), answers: [1, 2, 3, 4, 5, 6] }), false, "más fallos que vidas");
    assert.equal(isTiroRun({ ...play([]), answers: ["1"] }), false);
    assert.equal(isTiroRun({ ...play([]), current: { id: 10, map: {} } }), false);
    assert.equal(isTiroRun(null), false);
  });
});
