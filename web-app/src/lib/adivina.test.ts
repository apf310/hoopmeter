// Tests del Radar (Tarea 8.3 "Adivina el jugador"; racha del modo libre, 8B.2). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ageOn,
  buildSuspects,
  clueText,
  compareSuspects,
  findSuspects,
  guessRadar,
  isRadarPhoto,
  isRadarRun,
  MAX_GUESSES,
  newRadarRun,
  parseHeight,
  positionKey,
  positionLabel,
  RADAR_KEYS,
  radarCandidates,
  radarPhoto,
  STAR_MEDIA,
  STAR_SALARY,
  TARGET_MIN_MINUTES,
  TARGET_POOL,
  targetCandidates,
  viewRadar,
  type RadarPhoto,
  type RadarRun,
  type Suspect,
  type SuspectRow,
  type TeamInfo,
} from "./adivina.ts";
import { pickNext, usedIds } from "./racha.ts";
import { seededRng } from "./mas-o-menos.ts";

const DAY = "2026-11-27";
const SEASON = "2026-27";

const TEAMS = new Map<number, TeamInfo>([
  [1, { abbr: "DEN", conf: "West" }],
  [2, { abbr: "BOS", conf: "East" }],
  [3, { abbr: "LAL", conf: "West" }],
]);

function row(id: number, overrides: Partial<SuspectRow> & { overall?: number; mpg?: number; gp?: number; qualified?: boolean } = {}): SuspectRow {
  const { overall = 85, mpg = 30, gp = 15, qualified = true, ...rest } = overrides;
  return {
    id,
    name: `Jugador ${id}`,
    position: "G",
    height: "1.96 m",
    birthDate: "1998-03-01",
    teamId: 1,
    salary: null,
    radar: {
      season: SEASON,
      overall,
      qualified,
      games_played: gp,
      minutes: mpg * gp,
      scoring: 80,
      shooting: 70,
      playmaking: 60,
      defense: 50,
      rebounding: 45,
      efficiency: 65,
    },
    ...rest,
  };
}

const suspect = (id: number, s: Partial<Suspect> = {}): Suspect => ({
  id,
  name: `Jugador ${id}`,
  teamId: 1,
  team: "DEN",
  conf: "West",
  pos: "G",
  age: 27,
  cm: 196,
  media: 70,
  ...s,
});

const RADAR = { scoring: 90, shooting: 80, playmaking: 99, defense: 60, rebounding: 85, efficiency: 95 };

/** Una foto del día con estos sospechosos; pueden salir los de `candidates` (por defecto, todos). */
function photoOf(suspects: Suspect[], candidates = suspects.map((s) => s.id)): RadarPhoto {
  return { v: 2, day: DAY, target: 0, season: SEASON, suspects, radars: Object.fromEntries(candidates.map((id) => [String(id), RADAR])) };
}

describe("datos de cada jugador", () => {
  it("altura en centímetros, en metros o en pies y pulgadas", () => {
    assert.equal(parseHeight("2.06 m"), 206);
    assert.equal(parseHeight("1,91 m"), 191);
    assert.equal(parseHeight("6-11"), 211);
    assert.equal(parseHeight("7-0"), 213);
    assert.equal(parseHeight(""), null);
    assert.equal(parseHeight(null), null);
    assert.equal(parseHeight("206"), null);
  });

  it("posición: exterior, alero y pívot, siempre en ese orden", () => {
    assert.equal(positionKey("G"), "G");
    assert.equal(positionKey("F-G"), "G-F");
    assert.equal(positionKey("C-F"), "F-C");
    assert.equal(positionKey("Forward-Center"), "F-C");
    assert.equal(positionKey("Guard"), "G");
    assert.equal(positionKey(""), null);
    assert.equal(positionKey(null), null);
    assert.equal(positionLabel("G-F"), "Ext/Ale");
    assert.equal(positionLabel(null), "–");
  });

  it("edad: años cumplidos el día del reto", () => {
    assert.equal(ageOn("1998-11-27", DAY), 28);
    assert.equal(ageOn("1998-11-28", DAY), 27);
    assert.equal(ageOn("1998-12-01T00:00:00", DAY), 27);
    assert.equal(ageOn(null, DAY), null);
  });

  it("la lista de sospechosos: con equipo, por orden alfabético y sin media si no ha jugado esta temporada", () => {
    const rows = [
      row(3, { name: "Zeta", teamId: 2 }),
      row(1, { name: "Álvaro" }),
      row(2, { name: "Sin equipo", teamId: null }),
      row(4, { name: "Lesionado", radar: { season: SEASON, games_played: 0, overall: null } }),
      row(5, { name: "Del año pasado", radar: { season: "2025-26", games_played: 70, overall: 88 } }),
    ];
    const suspects = buildSuspects(rows, TEAMS, DAY, SEASON);
    assert.deepEqual(
      suspects.map((s) => s.name),
      ["Álvaro", "Del año pasado", "Lesionado", "Zeta"]
    );
    const zeta = suspects.find((s) => s.id === 3)!;
    assert.deepEqual(zeta, { id: 3, name: "Zeta", teamId: 2, team: "BOS", conf: "East", pos: "G", age: 28, cm: 196, media: 85 });
    assert.equal(suspects.find((s) => s.id === 4)!.media, null);
    assert.equal(suspects.find((s) => s.id === 5)!.media, null);
  });
});

describe("jugador del día", () => {
  it("solo titulares de la rotación que sean figura por su media o por su contrato, de más a menos media", () => {
    const rows = [
      row(1, { overall: 90 }),
      row(2, { overall: 95, mpg: TARGET_MIN_MINUTES - 1 }),
      row(3, { overall: 99, qualified: false }),
      row(4, { overall: 88, teamId: null }),
      row(5, { overall: 85, gp: 2 }),
      row(6, { overall: STAR_MEDIA }),
      row(7, { overall: 72, salary: STAR_SALARY }),
      row(8, { overall: 72, salary: STAR_SALARY - 1 }),
      row(9, { overall: STAR_MEDIA - 1, salary: null }),
    ];
    assert.deepEqual(
      targetCandidates(rows, SEASON).map((r) => r.id),
      [1, 6, 7]
    );
  });

  it("como mucho TARGET_POOL (los de más media)", () => {
    const many = Array.from({ length: TARGET_POOL + 30 }, (_, i) => row(i + 1, { overall: 80 + (i % 19) }));
    const pool = targetCandidates(many, SEASON);
    assert.equal(pool.length, TARGET_POOL);
    assert.ok(pool.every((r, i) => i === 0 || (r.radar.overall as number) <= (pool[i - 1].radar.overall as number)));
  });

  it("al empezar la temporada bastan menos partidos (una cuarta parte de los del que más lleva)", () => {
    const rows = [row(1, { gp: 4 }), row(2, { gp: 1 })];
    assert.deepEqual(
      targetCandidates(rows, SEASON).map((r) => r.id),
      [1, 2]
    );
  });

  it("la foto del día: todos los que se pueden decir y el radar redondeado de los que pueden salir", () => {
    const photo = radarPhoto([row(1, { radar: { ...row(1).radar, scoring: 80.4 } }), row(2, { teamId: 2, overall: 60 }), row(3, { teamId: null })], TEAMS, DAY)!;
    assert.deepEqual(photo.suspects.map((s) => s.id), [1, 2]);
    assert.deepEqual(radarCandidates(photo), [1]);
    assert.deepEqual(Object.keys(photo.radars["1"]).sort(), [...RADAR_KEYS].sort());
    assert.equal(photo.radars["1"].scoring, 80);
    assert.ok(isRadarPhoto(photo));
    assert.ok(isRadarPhoto(JSON.parse(JSON.stringify(photo))));
    assert.ok(!isRadarPhoto({ ...photo, radars: {} }));
    assert.ok(!isRadarPhoto({ ...photo, radars: { 1: { scoring: 1 } } }));
    assert.ok(!isRadarPhoto({ ...photo, target: 1 }));
    assert.ok(!isRadarPhoto(null));
    assert.equal(radarPhoto([], TEAMS, DAY), null);
  });

  it("el siguiente, al azar entre los que no han salido en la partida; sin nadie, null", () => {
    for (let seed = 0; seed < 20; seed++) assert.equal(pickNext([1, 2, 3], new Set([1, 3]), seededRng(seed)), 2);
    assert.equal(pickNext([1, 2], new Set([1, 2]), seededRng(1)), null);
  });
});

describe("pistas", () => {
  const target = suspect(1, { conf: "West", pos: "G-F", age: 27, cm: 201, media: 84 });

  it("🟩 si coincide, 🟨 si se acerca y flecha hacia dónde está el del día", () => {
    const clues = compareSuspects(suspect(2, { conf: "West", pos: "G-F", age: 29, cm: 196, media: 74 }), target);
    assert.deepEqual(clues, {
      conf: { mark: "o", dir: null },
      pos: { mark: "o", dir: null },
      age: { mark: "c", dir: "down" },
      height: { mark: "c", dir: "up" },
      media: { mark: "x", dir: "up" },
    });
  });

  it("los límites de cerca: 2 años, 5 cm y 3 de media", () => {
    const at = (s: Partial<Suspect>) => compareSuspects(suspect(2, s), target);
    assert.equal(at({ age: 25 }).age.mark, "c");
    assert.equal(at({ age: 24 }).age.mark, "x");
    assert.equal(at({ cm: 206 }).height.mark, "c");
    assert.equal(at({ cm: 207 }).height.mark, "x");
    assert.equal(at({ media: 87 }).media.mark, "c");
    assert.equal(at({ media: 88 }).media.mark, "x");
    assert.deepEqual(at({ media: 84 }).media, { mark: "o", dir: null });
  });

  it("posición: 🟨 si comparten alguna; conferencia, solo sí o no", () => {
    const at = (s: Partial<Suspect>) => compareSuspects(suspect(2, s), target);
    assert.equal(at({ pos: "F" }).pos.mark, "c");
    assert.equal(at({ pos: "F-C" }).pos.mark, "c");
    assert.equal(at({ pos: "C" }).pos.mark, "x");
    assert.equal(at({ conf: "East" }).conf.mark, "x");
  });

  it("sin dato (no ha jugado esta temporada): 🟥 sin flecha, nunca una pista falsa", () => {
    assert.deepEqual(compareSuspects(suspect(2, { media: null }), target).media, { mark: "x", dir: null });
    assert.deepEqual(compareSuspects(suspect(2, { pos: null }), target).pos, { mark: "x", dir: null });
  });

  it("cada casilla en español", () => {
    const s = suspect(2, { conf: "East", pos: "F-C", age: 31, cm: 206, media: null });
    assert.deepEqual(
      ["conf", "pos", "age", "height", "media"].map((k) => clueText(k as never, s)),
      ["Este", "Ale/Pív", "31", "2,06", "–"]
    );
  });
});

describe("partida: racha de jugadores", () => {
  const jokic = suspect(1, { name: "Nikola Jokić", conf: "West", pos: "C", age: 31, cm: 211, media: 99 });
  const others = Array.from({ length: 9 }, (_, i) => suspect(i + 2, { name: `Otro ${i + 2}` }));
  const photo = photoOf([jokic, ...others], [1, 2, 3]);

  /** Juega los ids en orden; el siguiente jugador, si acierta, es `nexts` en orden. */
  const play = (ids: number[], nexts: (number | null)[] = [2, 3, null], start = 1) => {
    let run: RadarRun = newRadarRun(DAY, start);
    let n = 0;
    for (const [index, id] of ids.entries()) {
      const result = guessRadar(run, photo, index, id, nexts[n] ?? null);
      assert.ok(!("error" in result), `intento ${index}`);
      if (id === run.current?.id) n++;
      run = result.state;
    }
    return run;
  };

  it("acertar suma 1 a la racha y trae el siguiente, con sus 6 intentos y su radar", () => {
    const view = viewRadar(play([4, 1]), photo);
    assert.equal(view.score, 1);
    assert.equal(view.finished, false);
    assert.equal(view.guesses.length, 0);
    assert.equal(view.left, MAX_GUESSES);
    assert.deepEqual(view.radar, RADAR);
    assert.equal(view.previous?.name, "Nikola Jokić");
    assert.equal(view.answer, null);
  });

  it("mientras se juega, el jugador escondido no sale del servidor", () => {
    const view = viewRadar(play([2, 3]), photo);
    assert.equal(view.finished, false);
    assert.equal(view.left, MAX_GUESSES - 2);
    assert.ok(!JSON.stringify(view).includes("Jokić"));
  });

  it("seis fallos con un jugador acaban la partida y lo destapan", () => {
    const view = viewRadar(play([2, 3, 4, 5, 6, 7]), photo);
    assert.equal(view.finished, true);
    assert.equal(view.score, 0);
    assert.equal(view.answer?.id, 1);
    assert.equal(view.left, 0);
  });

  it("sin más jugadores que sacar, la partida acaba con todos acertados", () => {
    const run = play([1, 2, 3]);
    const view = viewRadar(run, photo);
    assert.equal(view.finished, true);
    assert.equal(view.score, 3);
    assert.equal(view.radar, null);
    assert.deepEqual([...usedIds(run)], [1, 2, 3]);
  });

  it("el acierto sale todo en verde aunque otro coincidiera en las cinco pistas", () => {
    const twin = suspect(20, { conf: "West", pos: "C", age: 31, cm: 211, media: 99 });
    const p = photoOf([jokic, twin], [1]);
    const first = guessRadar(newRadarRun(DAY, 1), p, 0, 20, null);
    assert.ok(!("error" in first));
    assert.equal(first.outcome.guesses[0].hit, false);
    assert.ok(Object.values(first.outcome.guesses[0].clues).every((c) => c.mark === "o"));
  });

  it("reenviar un intento devuelve lo que hay; ni saltarse uno ni seguir al acabar", () => {
    const run = play([2, 3]);
    const again = guessRadar(run, photo, 1, 9, null);
    assert.ok(!("error" in again));
    assert.equal(again.changed, false);
    assert.equal(again.outcome.guesses[1].id, 3);
    assert.deepEqual(guessRadar(run, photo, 3, 4, null), { error: "out-of-order" });
    assert.deepEqual(guessRadar(run, photo, -1, 4, null), { error: "out-of-order" });
    assert.deepEqual(guessRadar(play([2, 3, 4, 5, 6, 7]), photo, 6, 1, null), { error: "out-of-order" });
  });

  it("ni un jugador que no está en la lista ni uno ya dicho con este jugador gastan intento", () => {
    const run = play([2]);
    assert.deepEqual(guessRadar(run, photo, 1, 999, null), { error: "unknown-player" });
    assert.deepEqual(guessRadar(run, photo, 1, 2, null), { error: "repeated" });
    // Con el jugador siguiente se puede volver a decir
    const after = play([2, 1]);
    assert.ok(!("error" in guessRadar(after, photo, 2, 2, null)));
  });

  it("la partida se valida al volver de la base de datos", () => {
    assert.ok(isRadarRun(JSON.parse(JSON.stringify(play([2, 1])))));
    assert.ok(!isRadarRun({ ...play([2]), answers: ["1"] }));
    assert.ok(!isRadarRun({ ...play([2]), start: 9 }));
    assert.ok(!isRadarRun({ ...play([2]), v: 1 }));
    assert.ok(!isRadarRun(null));
  });
});

describe("buscador", () => {
  const list = [
    { id: 1, name: "Nikola Jokić", teamId: 1, team: "DEN" },
    { id: 2, name: "Nikola Vučević", teamId: 2, team: "BOS" },
    { id: 3, name: "Shai Gilgeous-Alexander", teamId: 3, team: "OKC" },
    { id: 4, name: "Jaren Jackson Jr.", teamId: 3, team: "MEM" },
  ];

  it("por apellido, sin tildes o por iniciales", () => {
    assert.deepEqual(
      findSuspects(list, "jokic", new Set()).map((s) => s.id),
      [1]
    );
    assert.deepEqual(
      findSuspects(list, "sga", new Set()).map((s) => s.id),
      [3]
    );
    assert.deepEqual(
      findSuspects(list, "niko", new Set()).map((s) => s.id),
      [1, 2]
    );
    assert.deepEqual(findSuspects(list, "", new Set()), []);
  });

  it("sin los ya dichos y como mucho `limit`", () => {
    assert.deepEqual(
      findSuspects(list, "niko", new Set([1])).map((s) => s.id),
      [2]
    );
    assert.equal(findSuspects(list, "ni", new Set(), 1).length, 1);
  });
});
