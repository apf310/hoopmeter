// Tests de los retos de las ligas privadas (Tarea 8.14). Se lanzan con `npm test`.
// Los mismos casos que `private.league_slots` de `ligas.sql`: si cambia uno, el otro también.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CHALLENGES } from "./games.ts";
import {
  leagueGamePath,
  leagueSlots,
  MAX_SLOT_POINTS,
  NOCHES,
  openLeagueName,
  porraTo10,
  quintetoTo10,
  RAPIDOS,
  rotationIndex,
} from "./liga-retos.ts";

describe("los 2 retos de cada día", () => {
  it("el rápido rota por días, cada liga desde su sitio", () => {
    assert.equal(rotationIndex("2026-01-05"), 0);
    assert.equal(rotationIndex("2026-12-03"), 332);
    const week = ["2026-12-07", "2026-12-08", "2026-12-09"].map((d) => leagueSlots(0, d, true).rapido);
    assert.deepEqual(new Set(week).size, 3, "tres días seguidos, los tres rápidos");
    // El mismo día, las tres posiciones de la rotación dan los tres rápidos
    assert.deepEqual(new Set([0, 1, 2].map((rot) => leagueSlots(rot, "2026-12-07", true).rapido)).size, 3);
    assert.equal(leagueSlots(0, "2026-01-05", true).rapido, "mas-o-menos");
    assert.equal(leagueSlots(1, "2026-01-05", true).rapido, "3x3");
    assert.equal(leagueSlots(0, "2026-01-07", true).rapido, "carrera");
  });

  it("el de noche, el mismo en todas las ligas: la Porra un día y el Quinteto otro", () => {
    for (const rot of [0, 1, 2]) {
      assert.equal(leagueSlots(rot, "2026-01-05", true).noche, "porra");
      assert.equal(leagueSlots(rot, "2026-01-06", true).noche, "quinteto");
    }
  });

  it("sin NBA esa noche, otro rápido (el siguiente de la rotación), nunca el mismo que el primero", () => {
    for (const rot of [0, 1, 2]) {
      const { rapido, noche } = leagueSlots(rot, "2026-07-20", false);
      assert.ok(RAPIDOS.includes(noche as never));
      assert.notEqual(noche, rapido);
    }
    assert.ok(!NOCHES.includes(leagueSlots(0, "2026-07-20", false).noche as never));
  });
});

describe("de 0 a 10", () => {
  it("los rápidos ya puntúan sobre 10", () => {
    for (const id of RAPIDOS) assert.equal(CHALLENGES.find((c) => c.id === id)?.maxPoints, MAX_SLOT_POINTS, id);
  });

  it("la Porra: lo acertado de lo que había en juego (3 por partido acabado)", () => {
    assert.equal(porraTo10(30, 10), 10);
    assert.equal(porraTo10(15, 10), 5);
    assert.equal(porraTo10(2, 10), 1);
    assert.equal(porraTo10(0, 10), 0);
    assert.equal(porraTo10(5, 0), 0, "sin partidos acabados, nada");
    assert.equal(porraTo10(40, 10), 10, "nunca más de 10");
  });

  it("el Quinteto: la valoración ÷ 12 (sus puntos de siempre son ÷ 5), como mucho 10", () => {
    assert.equal(quintetoTo10(24), 10, "120 de valoración");
    assert.equal(quintetoTo10(12), 5, "60 de valoración");
    assert.equal(quintetoTo10(0), 0);
    assert.equal(quintetoTo10(40), 10);
  });
});

describe("enlaces y liga abierta", () => {
  it("el código, detrás de #", () => {
    assert.equal(leagueGamePath("3x3", "ABCDEFGHJKLM"), "/juegos/3x3#ABCDEFGHJKLM");
    assert.equal(leagueGamePath("carrera", "ABCDEFGHJKLM"), "/juegos/carrera-oculta#ABCDEFGHJKLM");
  });

  it("el nombre de una abierta cabe en los 24 de una liga", () => {
    assert.equal(openLeagueName("Profesional"), "Abierta · Profesional");
    for (const name of ["Barrio", "Universidad", "All-Star", "GOAT"]) assert.ok(openLeagueName(name).length <= 24);
  });
});
