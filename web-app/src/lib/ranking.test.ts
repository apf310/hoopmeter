// Tests del ranking de los Juegos (Tarea 8.6). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { challengeStart } from "./games.ts";
import { addDays } from "./game-day.ts";
import {
  boardLines,
  checkLeagueName,
  closesText,
  countsForRanking,
  formatLeagueCode,
  gapText,
  isLeagueCode,
  leagueLine,
  leagueCodeFrom,
  leaguePath,
  LEAGUE_CODE_LENGTH,
  movementOf,
  parseLeagueCode,
  periodClosesAt,
  periodPoints,
  periodRange,
  periodTitle,
  prizeOf,
  RANKING_GRACE_MS,
  rankText,
  ligaIdOf,
  sinceText,
  weekStart,
  type BoardRow,
} from "./ranking.ts";

const USER = "6f1d7a52-3c1e-4b8a-9d2f-0a1b2c3d4e5f";
const OTHER = "0c9e8d7f-6a5b-4c3d-8e2f-1a0b9c8d7e6f";

describe("periodos", () => {
  it("la semana va de lunes a domingo", () => {
    // 28-nov-2026 es sábado
    assert.equal(weekStart("2026-11-28"), "2026-11-23");
    assert.equal(weekStart("2026-11-23"), "2026-11-23");
    assert.equal(weekStart("2026-11-29"), "2026-11-23");
    assert.equal(weekStart("2026-11-30"), "2026-11-30");
    assert.deepEqual(periodRange("semana", "2026-11-28"), { period: "semana", from: "2026-11-23", to: "2026-11-28", last: "2026-11-29", best5: false });
  });

  it("hoy, el mes y la temporada (desde el 1 de octubre, como el Reto)", () => {
    assert.deepEqual(periodRange("hoy", "2026-11-28"), { period: "hoy", from: "2026-11-28", to: "2026-11-28", last: "2026-11-28", best5: false });
    assert.deepEqual(periodRange("mes", "2026-11-28"), { period: "mes", from: "2026-11-01", to: "2026-11-28", last: "2026-11-30", best5: false });
    assert.equal(periodRange("mes", "2027-02-10").last, "2027-02-28");
    assert.equal(periodRange("mes", "2028-02-10").last, "2028-02-29");
    assert.deepEqual(periodRange("temporada", "2026-11-28"), { period: "temporada", from: "2026-10-01", to: "2026-11-28", last: "2027-09-30", best5: true });
    assert.equal(periodRange("temporada", "2027-09-30").from, "2026-10-01");
    assert.equal(periodRange("temporada", "2027-10-01").from, "2027-10-01");
  });

  it("cada periodo cierra a las 7:00 del día siguiente a su último día", () => {
    assert.equal(periodClosesAt(periodRange("hoy", "2026-11-28")), challengeStart("2026-11-29"));
    assert.equal(periodClosesAt(periodRange("semana", "2026-11-25")), challengeStart("2026-11-30"));
    assert.equal(periodClosesAt(periodRange("mes", "2026-11-03")), challengeStart("2026-12-01"));
  });

  it("títulos y cierre", () => {
    assert.equal(periodTitle(periodRange("hoy", "2026-11-28")), "Hoy");
    assert.equal(periodTitle(periodRange("semana", "2026-11-28")), "Semana del 23 al 29 nov");
    assert.equal(periodTitle(periodRange("semana", "2026-12-01")), "Semana del 30 nov al 6 dic");
    assert.equal(periodTitle(periodRange("mes", "2026-11-28")), "Noviembre");
    assert.equal(periodTitle(periodRange("temporada", "2027-03-01")), "Temporada 2026-27");
    const day = "2026-11-25";
    const at = challengeStart(day) + 3_600_000;
    assert.equal(closesText(periodRange("mes", day), at), "Quedan 5 días");
    assert.equal(closesText(periodRange("mes", "2026-12-30"), at), "Cierra mañana");
    assert.equal(closesText(periodRange("semana", day), at), "Cierra el domingo");
    assert.equal(closesText(periodRange("semana", "2026-11-28"), at), "Cierra mañana");
    assert.equal(closesText(periodRange("hoy", day), challengeStart(addDays(day, 1)) - 3 * 3_600_000), "Cierra en 3 h");
    assert.equal(closesText(periodRange("mes", "2026-11-30"), challengeStart("2026-12-01") - 30 * 60_000), "Cierra en 30 min");
  });
});

describe("puntos de un periodo", () => {
  const results = [
    // Semana del 23-nov: seis días
    ...["2026-11-23", "2026-11-24", "2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28"].map((day, i) => ({ day, points: 50 + i * 10 })),
    // Dos retos el mismo día suman
    { day: "2026-11-30", points: 40 },
    { day: "2026-11-30", points: 20 },
    // De otra temporada y de octubre
    { day: "2026-09-30", points: 100 },
    { day: "2026-10-01", points: 30 },
  ];

  it("hoy, la semana y el mes suman todos sus días", () => {
    assert.equal(periodPoints(results, periodRange("hoy", "2026-11-30")), 60);
    assert.equal(periodPoints(results, periodRange("semana", "2026-11-28")), 50 + 60 + 70 + 80 + 90 + 100);
    assert.equal(periodPoints(results, periodRange("mes", "2026-11-30")), 450 + 60);
  });

  it("la temporada suma los 5 mejores días de cada semana: faltar un día no hunde a nadie", () => {
    // Semana del 23: sin el peor (50); semana del 30: 60; octubre: 30. La de septiembre es de la temporada anterior
    assert.equal(periodPoints(results, periodRange("temporada", "2026-11-30")), 400 + 60 + 30);
    const sixDays = results.slice(0, 6);
    const fiveDays = results.slice(1, 6);
    assert.equal(periodPoints(sixDays, periodRange("temporada", "2026-11-28")), periodPoints(fiveDays, periodRange("temporada", "2026-11-28")));
  });

  it("lo que aún no ha llegado (días futuros) no cuenta", () => {
    assert.equal(periodPoints([{ day: "2026-11-29", points: 99 }], periodRange("semana", "2026-11-28")), 0);
  });
});

describe("qué puntúa", () => {
  const day = "2026-11-28";
  const close = challengeStart("2026-11-29");

  it("solo las partidas empezadas con la sesión de esa cuenta", () => {
    assert.equal(countsForRanking({ receiptUser: USER, user: USER, day, at: close - 1 }), true);
    assert.equal(countsForRanking({ receiptUser: undefined, user: USER, day, at: close - 1 }), false);
    assert.equal(countsForRanking({ receiptUser: OTHER, user: USER, day, at: close - 1 }), false);
  });

  it("lo que llega a la cuenta pasado el cierre del día (y su margen) ya no cambia el ranking", () => {
    assert.equal(countsForRanking({ receiptUser: USER, user: USER, day, at: close + RANKING_GRACE_MS - 1 }), true);
    assert.equal(countsForRanking({ receiptUser: USER, user: USER, day, at: close + RANKING_GRACE_MS }), false);
    assert.equal(countsForRanking({ receiptUser: USER, user: USER, day, at: close + 3 * 86_400_000 }), false);
  });
});

describe("premios en juego", () => {
  it("en el general, la Espiral para el podio de la temporada", () => {
    assert.equal(prizeOf("temporada", null)?.name, "Espiral");
    assert.equal(prizeOf("temporada", null)?.text, "Espiral para el podio");
    for (const period of ["hoy", "semana", "mes"] as const) assert.equal(prizeOf(period, null), null, period);
  });

  it("en las ligas de 5 o más: Parqué la semana y, con amigos, Espiral la temporada", () => {
    assert.equal(prizeOf("semana", { members: 5, kind: "amigos" })?.name, "Parqué");
    assert.equal(prizeOf("semana", { members: 20, kind: "abierta" })?.name, "Parqué");
    assert.equal(prizeOf("temporada", { members: 5, kind: "amigos" })?.name, "Espiral");
    assert.equal(prizeOf("mes", { members: 20, kind: "abierta" }), null);
    assert.equal(prizeOf("semana", { members: 4, kind: "amigos" }), null);
    assert.equal(prizeOf("temporada", { members: 4, kind: "amigos" }), null);
  });
});

describe("filas y textos", () => {
  const row = (rank: number, me = false): BoardRow => ({ rank, alias: `a${rank}`, points: 100 - rank, liga: "profesional", me });

  it("los primeros, un hueco y tu alrededor, sin repetir", () => {
    const lines = boardLines([row(1), row(2), row(3), row(41), row(42, true), row(43)]);
    assert.deepEqual(
      lines.map((l) => ("gap" in l ? "···" : l.rank)),
      [1, 2, 3, "···", 41, 42, 43]
    );
    // Si estás entre los primeros, nada de hueco
    assert.deepEqual(
      boardLines([row(1), row(2, true), row(3), row(1), row(2, true), row(3), row(4)]).map((l) => ("gap" in l ? "···" : l.rank)),
      [1, 2, 3, 4]
    );
  });

  it("textos", () => {
    assert.equal(rankText(128), "128.º");
    assert.equal(rankText(12_140), "12.140.º");
    assert.equal(gapText(73, { alias: "base_tirador", points: 80 }), "A 7 puntos de pasar a @base_tirador");
    assert.equal(gapText(79, { alias: "x", points: 80 }), "A 1 punto de pasar a @x");
    assert.equal(gapText(80, { alias: "x", points: 80 }), "Empatado con @x: te gana por tiempo");
    assert.deepEqual(movementOf(142, 128), { kind: "up", places: 14 });
    assert.deepEqual(movementOf(120, 128), { kind: "down", places: 8 });
    assert.deepEqual(movementOf(128, 128), { kind: "same", places: 0 });
    assert.deepEqual(movementOf(null, 128), { kind: "new", places: 0 });
  });

  it("la línea de cada liga y el alta del perfil", () => {
    const league = { code: "K7Q2M9XWPB4T", name: "Peña Basket", members: 8, rank: 2, points: 386, leader: { alias: "laia", points: 400 }, kind: "amigos" as const, month: null, slots: null, done: { rapido: false, noche: false } };
    assert.deepEqual(leagueLine(league), { status: "8 personas · vas 2.º", detail: "A 14 puntos del líder" });
    assert.deepEqual(leagueLine({ ...league, rank: 1, points: 400 }), { status: "8 personas · vas 1.º", detail: "Vas líder" });
    assert.deepEqual(leagueLine({ ...league, rank: null, points: 0 }), { status: "8 personas", detail: "Líder: @laia" });
    assert.deepEqual(leagueLine({ ...league, members: 1, rank: null, points: 0, leader: null }), { status: "1 persona", detail: "Aún no ha puntuado nadie" });
    assert.equal(sinceText("2026-11"), "En Hoopmeter desde noviembre de 2026");
    assert.equal(sinceText(""), "");
  });

  it("la liga de los puntos guardados de otra temporada llega ya con el reinicio de octubre (Tarea 8.13)", () => {
    assert.equal(ligaIdOf(1_300, 2026, "2027-03-01"), "mvp");
    assert.equal(ligaIdOf(1_300, 2026, "2027-10-01"), "profesional", "MVP − 2 = Profesional");
    assert.equal(ligaIdOf(120, 2026, "2027-10-01"), "barrio", "Universidad − 2 = Barrio");
    assert.equal(ligaIdOf(260, 2025, "2027-10-01"), "profesional", "el candado se mantiene aunque pasen dos temporadas");
    assert.equal(ligaIdOf(0, null, "2027-10-01"), "barrio");
  });
});

describe("ligas", () => {
  it("códigos de 12 símbolos sin letras que se confundan", () => {
    const code = leagueCodeFrom(new Uint8Array(Array.from({ length: 12 }, (_, i) => i * 37)));
    assert.equal(code.length, LEAGUE_CODE_LENGTH);
    assert.ok(isLeagueCode(code));
    assert.doesNotMatch(code, /[IO01]/);
    assert.throws(() => leagueCodeFrom(new Uint8Array(4)));
  });

  it("se entiende el código pegado de cualquier manera", () => {
    const code = "K7Q2M9XWPB4T";
    assert.equal(parseLeagueCode(code), code);
    assert.equal(parseLeagueCode("k7q2-m9xw-pb4t"), code);
    assert.equal(parseLeagueCode(" K7Q2 M9XW PB4T "), code);
    assert.equal(parseLeagueCode(`https://hoopmeter.com${leaguePath(code)}`), code);
    assert.equal(parseLeagueCode("K7Q2M9XWPB4"), null);
    assert.equal(parseLeagueCode("K7Q2M9XWPB4O"), null);
    assert.equal(formatLeagueCode(code), "K7Q2-M9XW-PB4T");
  });

  it("el código del enlace va detrás de # (no llega al servidor ni a la analítica)", () => {
    assert.equal(leaguePath("K7Q2M9XWPB4T"), "/juegos/liga#K7Q2M9XWPB4T");
  });

  it("nombres de liga", () => {
    assert.deepEqual(checkLeagueName("  Peña   Basket "), { ok: true, name: "Peña Basket" });
    assert.equal(checkLeagueName("Los del curro").ok, true);
    assert.equal(checkLeagueName("Liga 3x3 & Co.").ok, true);
    assert.equal(checkLeagueName("ab").ok, false);
    assert.equal(checkLeagueName("x".repeat(25)).ok, false);
    assert.equal(checkLeagueName("123").ok, false);
    assert.equal(checkLeagueName("<script>").ok, false);
    assert.equal(checkLeagueName("Hoopmeter Oficial").ok, false);
    assert.equal(checkLeagueName("Los put4s").ok, false);
    assert.equal(checkLeagueName("Disputa final").ok, true);
  });
});
