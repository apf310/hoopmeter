// Tests del ranking general de los Juegos (Tareas 8.6, 8.13 y 8.18). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { challengeStart } from "./games.ts";
import {
  boardSections,
  countsForRanking,
  crowdText,
  failText,
  gapText,
  ligaIdOf,
  RANKING_GRACE_MS,
  rankingSeason,
  rankText,
  seasonClosesText,
  seasonRange,
  seasonTitle,
  sinceText,
  type BoardRow,
} from "./ranking.ts";

const USER = "6f1d7a52-3c1e-4b8a-9d2f-0a1b2c3d4e5f";
const OTHER = "0c9e8d7f-6a5b-4c3d-8e2f-1a0b9c8d7e6f";

describe("la temporada", () => {
  it("del 1 de octubre al 30 de septiembre, como el Reto", () => {
    assert.equal(rankingSeason("2026-11-28"), 2026);
    assert.equal(rankingSeason("2027-09-30"), 2026);
    assert.equal(rankingSeason("2027-10-01"), 2027);
    assert.deepEqual(seasonRange("2027-03-01"), { season: 2026, from: "2026-10-01", last: "2027-09-30" });
  });

  it("título y cierre", () => {
    assert.equal(seasonTitle(2026), "Temporada 2026-27");
    assert.equal(seasonTitle(2099), "Temporada 2099-00");
    assert.equal(seasonClosesText(seasonRange("2026-12-10")), "Hasta el 30 de septiembre");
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

describe("la tabla", () => {
  const row = (rank: number, me = false): BoardRow => ({ rank, alias: `a${rank}`, points: 100 - rank, liga: "profesional", avatar: null, me });
  const shape = (rows: BoardRow[]) => {
    const { podium, lines } = boardSections(rows);
    return { podium: podium.map((r) => r.rank), lines: lines.map((l) => ("gap" in l ? "···" : l.rank)) };
  };

  it("el podio, los mejores, un hueco y tu alrededor", () => {
    assert.deepEqual(shape([row(1), row(2), row(3), row(4), row(5), row(41), row(42, true), row(43)]), { podium: [1, 2, 3], lines: [4, 5, "···", 41, 42, 43] });
  });

  it("si estás entre los primeros, sin hueco ni filas repetidas", () => {
    assert.deepEqual(shape([row(1), row(2, true), row(3), row(4), row(1), row(2, true), row(3), row(4)]), { podium: [1, 2, 3], lines: [4] });
    assert.deepEqual(shape([row(5), row(4), row(3), row(2), row(1), row(6, true), row(7)]), { podium: [1, 2, 3], lines: [4, 5, 6, 7] });
  });

  it("con menos de tres, solo el podio; sin nadie, nada", () => {
    assert.deepEqual(shape([row(1), row(2)]), { podium: [1, 2], lines: [] });
    assert.deepEqual(shape([]), { podium: [], lines: [] });
  });

  it("textos", () => {
    assert.equal(rankText(128), "128.º");
    assert.equal(rankText(12_140), "12.140.º");
    assert.equal(gapText(73, { alias: "base_tirador", points: 80 }), "A 7 puntos de pasar a @base_tirador");
    assert.equal(gapText(79, { alias: "x", points: 80 }), "A 1 punto de pasar a @x");
    // Tarea 8.18: a igualdad de puntos, va delante quien llegó antes (nunca el orden alfabético)
    assert.equal(gapText(80, { alias: "x", points: 80 }), "Empatado con @x, que llegó antes");
    assert.equal(crowdText(1), "1 persona compite");
    assert.equal(crowdText(12_040), "12.040 compiten");
    assert.equal(failText(), "−5 en Barrio y Amateur, −10 en Universidad y Profesional, −15 en All-Star y MVP y −20 en Leyenda y GOAT");
  });

  it("el alta del perfil", () => {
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
