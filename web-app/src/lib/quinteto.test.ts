// Tests del Quinteto de 160 M$ (Tarea 8.9). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  CAP,
  candidatesFor,
  emptyLineup,
  fitsSlot,
  isLocked,
  lineupOf,
  lineupProblems,
  lineupSalary,
  nightScore,
  parseLineupRequest,
  rankingPoints,
  rolesOf,
  seasonValuation,
  SIXTH,
  SIXTH_MAX,
  slotProblem,
  toQuintetoDay,
  valuation,
  type PlayerLine,
  type PoolPlayer,
  type Signable,
  type StatLine,
} from "./quinteto.ts";

const M = 1_000_000;
const line = (s: Partial<StatLine>): StatLine => ({ pts: 0, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 0, fga: 0, ftm: 0, fta: 0, ...s });
const played = (s: Partial<StatLine>): PlayerLine => ({ status: "played", line: line(s), seconds: 1800 });

describe("posiciones", () => {
  it("G exterior, F alero, C pívot; las dobles valen para las dos", () => {
    assert.deepEqual(rolesOf("G"), ["ext"]);
    assert.deepEqual(rolesOf("F"), ["ale"]);
    assert.deepEqual(rolesOf("C"), ["piv"]);
    assert.deepEqual(rolesOf("G-F"), ["ext", "ale"]);
    assert.deepEqual(rolesOf("F-G"), ["ext", "ale"]);
    assert.deepEqual(rolesOf("C-F"), ["ale", "piv"]);
    assert.deepEqual(rolesOf("Guard-Forward"), ["ext", "ale"]);
    assert.deepEqual(rolesOf("Center"), ["piv"]);
    assert.deepEqual(rolesOf(null), []);
    assert.deepEqual(rolesOf("??"), []);
  });

  it("2 exteriores, 2 aleros y 1 pívot; el sexto, cualquiera", () => {
    const fc = rolesOf("F-C");
    assert.deepEqual([0, 1, 2, 3, 4, 5].map((slot) => fitsSlot(fc, slot)), [false, false, true, true, true, true]);
    assert.equal(fitsSlot([], SIXTH), true);
    assert.equal(fitsSlot([], 0), false);
  });
});

describe("presupuesto", () => {
  const players = new Map<number, Signable>([
    [1, { roles: ["ext"], salary: 55 * M }],
    [2, { roles: ["ext", "ale"], salary: 40 * M }],
    [3, { roles: ["ale"], salary: 30 * M }],
    [4, { roles: ["ale", "piv"], salary: 20 * M }],
    [5, { roles: ["piv"], salary: 15 * M }],
    [6, { roles: ["ext"], salary: 15 * M }],
    [7, { roles: ["ext"], salary: 16 * M }],
    [8, { roles: ["piv"], salary: 50 * M }],
  ]);

  it("solo cuentan los cinco: el sexto va aparte", () => {
    const lineup = [1, 2, 3, 4, 5, 6];
    assert.equal(lineupSalary(lineup, players), 160 * M);
    assert.deepEqual(lineupProblems(lineup, players), []);
  });

  it("dice por qué no cabe cada uno", () => {
    const lineup = [1, 2, 3, 4, null, null];
    assert.equal(slotProblem(lineup, 4, 5, players), null); // justo 160
    assert.equal(slotProblem(lineup, 4, 8, players), "cap");
    assert.equal(slotProblem(lineup, 0, 5, players), "position");
    assert.equal(slotProblem(lineup, 1, 1, players), "repeated");
    assert.equal(slotProblem(lineup, SIXTH, 7, players), "sixth-cap");
    assert.equal(slotProblem(lineup, SIXTH, 6, players), null);
    assert.equal(slotProblem(lineup, 0, 99, players), "unknown");
    // Cambiar a uno por otro más barato en su hueco sí cabe
    assert.equal(slotProblem([1, 2, 3, 4, 8, null], 1, 6, players), "cap"); // 55 + 15 + 30 + 20 + 50 = 170
    assert.equal(slotProblem([1, 2, 3, 4, 8, null], 0, 6, players), null); // 15 + 40 + 30 + 20 + 50 = 155
  });

  it("un quinteto entero: lo que falla", () => {
    assert.deepEqual(lineupProblems([1, 2, 3, 4, 8, null], players), ["cap"]);
    assert.deepEqual(lineupProblems([5, null, null, null, null, 7], players), ["position", "sixth-cap"]);
    assert.deepEqual(lineupProblems(emptyLineup(), players), []);
    assert.deepEqual(lineupProblems([1, 2], players), ["unknown"]);
    assert.equal(CAP, 160 * M);
    assert.equal(SIXTH_MAX, 15 * M);
  });
});

describe("valoración y puntos", () => {
  it("PTS + REB + AST + ROB + TAP − fallos − pérdidas", () => {
    assert.equal(valuation(line({ pts: 30, fgm: 10, fga: 20, ftm: 8, fta: 10, reb: 5, ast: 6, stl: 1, blk: 0, tov: 3 })), 27);
    assert.equal(valuation(line({ fga: 6, tov: 2 })), -8);
  });

  it("1 punto por cada 5, nunca negativo", () => {
    assert.equal(rankingPoints(69), 13);
    assert.equal(rankingPoints(70), 14);
    assert.equal(rankingPoints(4), 0);
    assert.equal(rankingPoints(-12), 0);
  });

  // El mismo caso que la prueba de quinteto.sql: 27 + 9 + 21 y el sexto (12) por los que no jugaron = 69 → 13
  it("el sexto entra por el primero que no juega (como quinteto.sql)", () => {
    const lines = new Map<number, PlayerLine>([
      [101, played({ pts: 30, fgm: 10, fga: 20, ftm: 8, fta: 10, reb: 5, ast: 6, stl: 1, tov: 3 })],
      [102, played({ pts: 10, fgm: 4, fga: 10, ftm: 2, fta: 2, reb: 4, ast: 2, tov: 1 })],
      [103, { status: "dnp" }],
      [104, played({ pts: 12, fgm: 5, fga: 8, ftm: 2, fta: 4, reb: 10, ast: 1, stl: 2, blk: 3, tov: 2 })],
      [105, { status: "dnp" }],
      [106, played({ pts: 8, fgm: 3, fga: 5, ftm: 2, fta: 2, reb: 2, ast: 3, stl: 1 })],
    ]);
    const score = nightScore([101, 102, 103, 104, 105, 106], lines);
    assert.deepEqual(score, { value: 69, points: 13, sub: { slot: 2, in: 106, out: 103 }, settled: true });
  });

  it("si nadie falla, el sexto no cuenta", () => {
    const lines = new Map<number, PlayerLine>([
      [1, played({ pts: 10 })],
      [2, played({ pts: 10 })],
      [6, played({ pts: 40 })],
    ]);
    assert.deepEqual(nightScore([1, 2, null, null, null, 6], lines), { value: 20, points: 4, sub: null, settled: true });
  });

  it("pendiente mientras falte alguien (y el sexto, si aún puede hacer falta)", () => {
    const lines = new Map<number, PlayerLine>([
      [1, played({ pts: 10 })],
      [2, { status: "pending" }],
      [6, played({ pts: 5 })],
    ]);
    assert.equal(nightScore([1, 2, null, null, null, 6], lines).settled, false);
    // Falló uno y el sexto aún no ha jugado: pendiente; el sexto no jugó: ya está
    assert.equal(nightScore([1, 3, null, null, null, 6], new Map([[1, played({})], [3, { status: "dnp" }], [6, { status: "pending" }]])).settled, false);
    assert.deepEqual(nightScore([1, 3, null, null, null, 6], new Map([[1, played({ pts: 5 })], [3, { status: "dnp" }], [6, { status: "dnp" }]])), {
      value: 5,
      points: 1,
      sub: null,
      settled: true,
    });
    // Sin datos de alguien = pendiente
    assert.equal(nightScore([1, null, null, null, null, null], new Map()).settled, false);
  });
});

describe("la jornada que llega del servidor", () => {
  const raw = {
    lock_at: "2026-12-02T00:00:00+00:00",
    closed: false,
    players: 12,
    picks: [
      { slot: 4, id: 105, name: "Pívot", team: 1, position: "C", salary: 45 * M },
      { slot: 0, id: 101, name: "Base", team: 1, position: "G", salary: 50 * M },
      { slot: 0, id: 999, name: "Repetido", team: 1, position: "G", salary: 1 },
      { slot: 9, id: 7, name: "Fuera", team: 1, position: "G", salary: 1 },
      { slot: 1, id: 102, name: "Sin salario", team: 2, position: "G" },
    ],
    lines: { "101": { status: "played", pts: 30, reb: 5, ast: 6, stl: 1, blk: 0, tov: 3, fgm: 10, fga: 20, ftm: 8, fta: 10, sec: 2000 }, "105": { status: "dnp" }, "777": { status: "dnp" } },
  };

  it("sin fiarse: huecos válidos, en orden y sin repetir", () => {
    const day = toQuintetoDay(raw, "2026-12-01", true);
    assert.deepEqual(day.picks.map((p) => [p.slot, p.id]), [[0, 101], [4, 105]]);
    assert.equal(day.lockAt, "2026-12-02T00:00:00.000Z");
    assert.equal(day.players, 12);
    assert.deepEqual(Object.keys(day.lines ?? {}), ["101", "105"]);
    assert.deepEqual(lineupOf(day.picks), [101, null, null, null, 105, null]);
  });

  it("en los Niveles 1 y 2 nunca lleva cómo les fue, aunque llegue", () => {
    const day = toQuintetoDay(raw, "2026-12-01", false);
    assert.equal(day.lines, null);
    assert.equal(day.outcomes, false);
  });

  it("cerrado por el servidor, por la hora o sin partidos", () => {
    const day = toQuintetoDay(raw, "2026-12-01", false);
    const lock = Date.parse("2026-12-02T00:00:00Z");
    assert.equal(isLocked(day, lock - 1), false);
    assert.equal(isLocked(day, lock), true);
    assert.equal(isLocked({ ...day, closed: true }, lock - 1), true);
    assert.equal(isLocked({ ...day, lockAt: null }, 0), true);
  });
});

describe("buscador y peticiones", () => {
  const pool: PoolPlayer[] = [
    { id: 1, name: "Nikola Jokić", team: 1, position: "C", roles: ["piv"], salary: 55 * M, val: 40.2, gp: 20 },
    { id: 2, name: "Luka Dončić", team: 2, position: "G-F", roles: ["ext", "ale"], salary: 45 * M, val: 35, gp: 20 },
    { id: 3, name: "Hugo González", team: 3, position: "G", roles: ["ext"], salary: 3 * M, val: 6.1, gp: 15 },
    { id: 4, name: "Rookie", team: 3, position: "F", roles: ["ale"], salary: 2 * M, val: null, gp: 0 },
  ];

  it("por hueco, de más a menos valoración, y sin tildes al buscar", () => {
    assert.deepEqual(candidatesFor(pool, 0).map((p) => p.id), [2, 3]);
    assert.deepEqual(candidatesFor(pool, 2).map((p) => p.id), [2, 4]);
    assert.deepEqual(candidatesFor(pool, 4, "jokic").map((p) => p.id), [1]);
    assert.deepEqual(candidatesFor(pool, SIXTH).map((p) => p.id), [3, 4]); // hasta 15 M$
  });

  it("valoración media de la temporada", () => {
    assert.deepEqual(seasonValuation({ gp: 2, pts: 40, reb: 10, ast: 6, stl: 2, blk: 1, tov: 4, fgm: 15, fga: 30, ftm: 8, fta: 10 }), { val: 19, gp: 2 }); // (40 + 10 + 6 + 2 + 1 − 15 − 2 − 4) / 2
    assert.deepEqual(seasonValuation({ gp: 3, pts: 20, reb: 0, ast: 0, stl: 0, blk: 0, tov: 0, fgm: 7, fga: 10, ftm: 4, fta: 4 }), { val: 5.7, gp: 3 });
    assert.deepEqual(seasonValuation({ gp: 0 }), { val: null, gp: 0 });
    assert.deepEqual(seasonValuation(null), { val: null, gp: 0 });
    assert.deepEqual(seasonValuation({ gp: 3, pts: 10 }), { val: null, gp: 3 });
  });

  it("solo jornada y seis huecos con ids sin repetir", () => {
    assert.deepEqual(parseLineupRequest({ day: "2026-12-01", lineup: [1, null, 3, null, 5, null] }), { day: "2026-12-01", lineup: [1, null, 3, null, 5, null] });
    assert.equal(parseLineupRequest({ day: "2026-12-01", lineup: [1, 1, null, null, null, null] }), null);
    assert.equal(parseLineupRequest({ day: "2026-12-01", lineup: [1, null, null, null, null] }), null);
    assert.equal(parseLineupRequest({ day: "ayer", lineup: emptyLineup() }), null);
    assert.equal(parseLineupRequest({ day: "2026-12-01", lineup: ["1", null, null, null, null, null] }), null);
    assert.equal(parseLineupRequest({ day: "2026-12-01", lineup: [1.5, null, null, null, null, null] }), null);
    assert.equal(parseLineupRequest(null), null);
  });
});
