// Tests del Reto y las ligas (Tarea 8.13). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { seededRng, type DayPuzzle, type Suspect } from "./adivina.ts";
import {
  entryOfDay,
  FORMAT_BY_WEEKDAY,
  formatOfDay,
  LIGAS,
  ligaChange,
  ligaIndexOf,
  ligaOf,
  LOCK_INDEX,
  MAX_RETO_POINTS,
  MIN_HIT_POINTS,
  minGamesFor,
  mondayOf,
  puntosOf,
  retoCandidates,
  retoPoints,
  retoSeason,
  retoShareText,
  seasonReset,
  shotOfDay,
  shotOfMedia,
  SHOTS,
  storedPoints,
  WEEK_MIX,
  weekShots,
  type RetoResult,
} from "./reto.ts";
import { guessReto, newRetoRun, publicReto, viewReto, type RetoDay } from "./reto-game.ts";

describe("ligas", () => {
  it("8 ligas en orden, de Barrio a GOAT, con su resta (5, 5, 10, 10, 15, 15, 20, 20) y candado solo en Profesional", () => {
    assert.deepEqual(
      LIGAS.map((l) => l.name),
      ["Barrio", "Amateur", "Universidad", "Profesional", "All-Star", "MVP", "Leyenda", "GOAT"]
    );
    assert.deepEqual(
      LIGAS.map((l) => l.fail),
      [5, 5, 10, 10, 15, 15, 20, 20]
    );
    assert.equal(LIGAS[0].from, 0);
    for (let i = 1; i < LIGAS.length; i++) assert.ok(LIGAS[i].from > LIGAS[i - 1].from);
    assert.deepEqual(
      LIGAS.filter((l) => l.lock).map((l) => l.name),
      ["Profesional"]
    );
    assert.ok(Math.max(...LIGAS.map((l) => l.fail)) <= 20, "nunca resta más de 20 (decidido el 2-dic)");
  });

  it("la barra: mínimo de la liga, el de la siguiente y dónde va el balón", () => {
    assert.deepEqual(ligaOf(0), { liga: LIGAS[0], index: 0, next: LIGAS[1], min: 0, max: 30, progress: 0, toNext: 30 });
    const pro = ligaOf(375);
    assert.equal(pro.liga.name, "Profesional");
    assert.equal(pro.min, 250);
    assert.equal(pro.max, 500);
    assert.equal(pro.progress, 0.5);
    const goat = ligaOf(5_000);
    assert.equal(goat.liga.name, "GOAT");
    assert.equal(goat.max, null);
    assert.equal(goat.progress, 1);
    assert.equal(ligaOf(-10).liga.name, "Barrio");
    let last = 0;
    for (let p = 0; p <= 4_000; p += 7) {
      assert.ok(ligaIndexOf(p) >= last);
      last = ligaIndexOf(p);
    }
  });
});

describe("lo que vale el Reto", () => {
  it("por la media: 80+ tiro libre (10), 60-79 de dos (15), <60 triple (20)", () => {
    assert.equal(shotOfMedia(99), "libre");
    assert.equal(shotOfMedia(80), "libre");
    assert.equal(shotOfMedia(79.6), "libre", "la media como se enseña (redondeada)");
    assert.equal(shotOfMedia(79), "dos");
    assert.equal(shotOfMedia(60), "dos");
    assert.equal(shotOfMedia(59), "triple");
    assert.equal(shotOfMedia(44), "triple");
    assert.deepEqual([SHOTS.libre.points, SHOTS.dos.points, SHOTS.triple.points], [10, 15, 20]);
  });

  it("cada pista que necesitas, un punto menos; sin acertar, 0; un acierto nunca da 0", () => {
    assert.equal(retoPoints("triple", 1, true), 20);
    assert.equal(retoPoints("triple", 3, true), 18);
    assert.equal(retoPoints("dos", 2, true), 14);
    assert.equal(retoPoints("libre", 6, true), 5);
    assert.equal(retoPoints("triple", 6, false), 0);
    assert.equal(MAX_RETO_POINTS, 20);
    for (const shot of ["libre", "dos", "triple"] as const) for (let a = 1; a <= 6; a++) assert.ok(retoPoints(shot, a, true) >= MIN_HIT_POINTS && MIN_HIT_POINTS > 0);
    // A la primera siempre vale más que con una pista, y así hasta la última
    for (const shot of ["libre", "dos", "triple"] as const) for (let a = 1; a < 6; a++) assert.ok(retoPoints(shot, a, true) > retoPoints(shot, a + 1, true));
  });

  it("cada semana, 3 tiros libres, 3 de dos y 1 triple, en un orden que sale de la clave", () => {
    for (let seed = 1; seed < 200; seed++) {
      const week = weekShots(seededRng(seed));
      assert.equal(week.length, 7);
      for (const id of ["libre", "dos", "triple"] as const) assert.equal(week.filter((s) => s === id).length, WEEK_MIX[id]);
    }
    const days = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];
    const a = days.map((d) => shotOfDay(d, seededRng(42)));
    assert.deepEqual(a, weekShots(seededRng(42)), "del lunes 7 al domingo 13, en orden");
    assert.equal(mondayOf("2026-12-13"), "2026-12-07");
    assert.equal(mondayOf("2026-12-07"), "2026-12-07");
  });

  it("el formato va por día de la semana (nunca por el jugador)", () => {
    assert.equal(formatOfDay("2026-12-06"), "radar", "domingo");
    assert.equal(formatOfDay("2026-12-07"), "radar", "lunes");
    assert.equal(formatOfDay("2026-12-08"), "tiro", "martes");
    assert.equal(FORMAT_BY_WEEKDAY.filter((f) => f === "tiro").length, 3);
  });
});

describe("quién puede salir", () => {
  const rows = [
    { id: 1, media: 92, games: 30, shots: 500 },
    { id: 2, media: 70, games: 30, shots: 300 },
    { id: 3, media: 55, games: 12, shots: 60 },
    { id: 4, media: 50, games: 9, shots: 40 },
    { id: 5, media: null, games: 0, shots: 0 },
    { id: 6, media: 58, games: 25, shots: 20 },
  ];

  it("solo con media y 10 partidos o más, del tiro del día", () => {
    assert.deepEqual(retoCandidates(rows, "libre", "radar", new Set()).map((r) => r.id), [1]);
    assert.deepEqual(retoCandidates(rows, "triple", "radar", new Set()).map((r) => r.id), [3, 6], "el de 9 partidos y el que no ha jugado, fuera");
    assert.deepEqual(retoCandidates(rows, "triple", "tiro", new Set()).map((r) => r.id), [3], "los días de mapa, con tiros suficientes");
  });

  it("sin repetir en 60 días; si ya han salido todos, entre todos", () => {
    assert.deepEqual(retoCandidates(rows, "triple", "radar", new Set([3])).map((r) => r.id), [6]);
    assert.deepEqual(retoCandidates(rows, "triple", "radar", new Set([3, 6])).map((r) => r.id), [3, 6]);
  });

  it("al empezar la temporada, la mitad de los partidos del que más lleva (como mucho 10)", () => {
    assert.equal(minGamesFor(82), 10);
    assert.equal(minGamesFor(8), 4);
    assert.equal(minGamesFor(0), 1);
  });
});

describe("puntos", () => {
  const r = (day: string, points: number, game = "reto"): RetoResult => ({ day, game, points });

  it("acertar suma; fallar resta lo de la liga en la que estabas; nunca por debajo de 0", () => {
    const state = puntosOf([r("2026-12-01", 18), r("2026-12-02", 0), r("2026-12-03", 15), r("2026-12-04", 0), r("2026-12-05", 0)]);
    assert.deepEqual(
      state.entries.map((e) => e.delta),
      [18, -5, 15, -5, -5]
    );
    assert.equal(state.points, 18);
    assert.equal(puntosOf([r("2026-12-01", 0)]).points, 0);
  });

  it("Profesional tiene candado: al llegar, ya no se baja", () => {
    const results = [r("2026-12-01", 0), r("2026-12-02", 0)];
    const start = Array.from({ length: 13 }, (_, i) => r(`2026-11-${String(10 + i).padStart(2, "0")}`, 20)); // 260
    const state = puntosOf([...start, ...results]);
    assert.equal(LIGAS[LOCK_INDEX].name, "Profesional");
    assert.equal(state.points, 250, "260 − 10 = 250; y de ahí no baja");
    assert.equal(state.entries.at(-1)!.delta, 0);
  });

  it("subir y bajar de liga", () => {
    assert.equal(ligaChange({ before: 25, after: 40 }), 1);
    assert.equal(ligaChange({ before: 105, after: 95 }), -1);
    assert.equal(ligaChange({ before: 40, after: 50 }), 0);
  });

  it("solo el Reto, uno por día", () => {
    const state = puntosOf([r("2026-12-01", 18), r("2026-12-01", 20), r("2026-12-02", 40, "mas-o-menos")]);
    assert.equal(state.points, 18);
    assert.equal(entryOfDay(state, "2026-12-02"), null);
  });

  it("cada 1 de octubre, dos ligas menos (al principio de la liga), nunca por debajo de Profesional si se tenía", () => {
    assert.equal(retoSeason("2027-09-30"), 2026);
    assert.equal(retoSeason("2027-10-01"), 2027);
    assert.equal(seasonReset(1_200), LIGAS[3].from, "MVP → Profesional");
    assert.equal(seasonReset(600), LIGAS[3].from, "All-Star → Profesional (no Universidad: candado)");
    assert.equal(seasonReset(120), 0, "Universidad → Barrio");
    assert.equal(seasonReset(3_500), LIGAS[5].from, "GOAT → MVP");
    const state = puntosOf([r("2027-09-30", 20), r("2027-10-01", 20)]);
    assert.equal(state.points, 20, "20 en Barrio → reinicio (Barrio) → +20");
    assert.equal(storedPoints(1_200, 2026, "2027-10-02"), 250);
    assert.equal(storedPoints(1_200, 2026, "2027-05-02"), 1_200);
  });
});

// ---------------------------------------------------------------------------------------------------------
// Lo que vale es secreto hasta acabar

const suspect = (id: number, media: number): Suspect => ({ id, name: `Jugador ${id}`, teamId: 1610612747, team: "LAL", conf: "West", pos: "G", age: 25, cm: 196, media });
const radarPuzzle = (day: string, target: number): DayPuzzle => ({
  v: 1,
  day,
  season: "2026-27",
  target,
  radar: { scoring: 70, shooting: 60, playmaking: 55, defense: 50, rebounding: 45, efficiency: 65 },
  suspects: [suspect(1, 85), suspect(2, 70), suspect(3, 52)],
});
const retoDay = (shot: "libre" | "triple", media: number): RetoDay => ({ v: 1, day: "2026-12-07", target: 3, shot, media, format: "radar", radar: radarPuzzle("2026-12-07", 3) });

describe("el secreto", () => {
  it("lo que ve el cliente antes de jugar no dice lo que vale", () => {
    const pub = publicReto(retoDay("triple", 52));
    const text = JSON.stringify(pub);
    assert.ok(!("shot" in pub) && !("media" in pub) && !("target" in pub));
    assert.ok(!text.includes("triple") && !text.includes('"target"'));
  });

  it("dos Retos iguales que valen distinto se ven igual hasta acabar", () => {
    const cheap = retoDay("libre", 85);
    const dear = retoDay("triple", 52);
    let a = newRetoRun(cheap);
    let b = newRetoRun(dear);
    for (const [i, guess] of [1, 2].entries()) {
      const ra = guessReto(a, cheap, i, guess);
      const rb = guessReto(b, dear, i, guess);
      assert.ok(!("error" in ra) && !("error" in rb));
      assert.deepEqual(ra.outcome, rb.outcome, `intento ${i + 1}`);
      assert.equal(ra.outcome.summary, null);
      a = ra.state;
      b = rb.state;
    }
    // Al acertar, ya sí
    const end = guessReto(b, dear, 2, 3);
    assert.ok(!("error" in end));
    assert.deepEqual(end.outcome.summary && { shot: end.outcome.summary.shot, points: end.outcome.summary.points, attempts: end.outcome.summary.attempts }, { shot: "triple", points: 18, attempts: 3 });
    assert.equal(end.outcome.board.summary, null, "los puntos de Adivina no salen");
  });

  it("al compartir: los intentos, nunca los puntos ni el tiro", () => {
    const text = retoShareText({ day: "2026-12-07", marks: "xxo", solved: true, streakDays: 3, url: "https://hoopmeter.com/juegos" });
    assert.ok(text.includes("🟥🟥🟩"));
    for (const word of ["Triple", "triple", "libre", "puntos", "+18", "20"]) assert.ok(!text.includes(word), word);
    const view = viewReto({ ...newRetoRun(retoDay("triple", 52)), answers: [3] }, retoDay("triple", 52));
    assert.deepEqual(view.summary?.rows, ["o"]);
  });
});
