// Tests de las ligas en 3D (Tarea 8.19). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { clampLiga, clampTilt, KEEP_RANGE, LIGA_SKY, ligaViews, mountedIslands, SIDE_SCALE, slotOf, swipeIntent, TILT_MAX, TILT_MIN } from "./ligas-3d.ts";
import { LIGAS } from "./reto.ts";

describe("ligaViews", () => {
  it("las de antes, superadas; la tuya; las de después, bloqueadas con lo que falta", () => {
    const views = ligaViews(340);
    assert.deepEqual(
      views.map((v) => v.state),
      ["passed", "passed", "passed", "current", "locked", "locked", "locked", "locked"]
    );
    assert.equal(views[3].liga.id, "profesional");
    assert.equal(views[3].missing, 0);
    assert.equal(views[4].missing, 500 - 340);
    assert.equal(views[7].missing, 3000 - 340);
  });

  it("en el borde exacto ya estás dentro", () => {
    assert.equal(ligaViews(100)[2].state, "current");
    assert.equal(ligaViews(99)[2].state, "locked");
    assert.equal(ligaViews(99)[2].missing, 1);
  });

  it("sin puntos (aún no se sabe), en Barrio y sin ninguna superada", () => {
    const views = ligaViews(null);
    assert.equal(views[0].state, "current");
    assert.ok(views.slice(1).every((v) => v.state === "locked"));
  });

  it("en GOAT todas las demás superadas; puntos raros cuentan como 0", () => {
    assert.ok(ligaViews(9_999).slice(0, 7).every((v) => v.state === "passed"));
    assert.equal(ligaViews(Number.NaN)[0].state, "current");
    assert.equal(ligaViews(-40)[0].state, "current");
  });

  it("los tramos se leen como en España y la última no tiene techo", () => {
    const views = ligaViews(0);
    assert.equal(views[0].range, "0 – 29 puntos");
    assert.equal(views[6].range, "1700 – 2999 puntos"); // en español, sin punto hasta 5 cifras
    assert.equal(views[7].range, `${(3000).toLocaleString("es-ES")} o más puntos`);
  });

  it("cada liga tiene su cielo", () => {
    for (const liga of LIGAS) assert.equal(LIGA_SKY[liga.id].length, 2);
  });
});

describe("carrusel", () => {
  it("la de en medio, entera y sin giro extra", () => {
    const s = slotOf(0);
    assert.equal(s.x, 0);
    assert.equal(s.scale, 1);
    assert.equal(s.spin, 0);
    assert.ok(s.visible);
  });

  it("las vecinas, pequeñas, a los lados, detrás y simétricas", () => {
    const left = slotOf(-1);
    const right = slotOf(1);
    assert.ok(Math.abs(right.scale - SIDE_SCALE) < 1e-9);
    assert.ok(right.x > 0 && left.x === -right.x);
    assert.ok(right.z < 0 && right.y < 0);
    assert.equal(left.spin, -right.spin);
    assert.ok(right.visible);
  });

  it("mientras se desliza, todo cambia sin saltos", () => {
    let prev = slotOf(-2);
    for (let o = -2; o <= 2.0001; o += 0.05) {
      const s = slotOf(o);
      assert.ok(Math.abs(s.x - prev.x) < 0.1, `x salta en ${o}`);
      assert.ok(Math.abs(s.scale - prev.scale) < 0.05, `escala salta en ${o}`);
      assert.ok(s.x >= prev.x - 1e-9, "las islas siguen en orden");
      prev = s;
    }
  });

  it("dos ligas más allá ya no se ve; se montan solo la de en medio y sus vecinas", () => {
    assert.equal(slotOf(2).visible, false);
    assert.deepEqual(mountedIslands(0), [0, 1, 2]);
    assert.deepEqual(mountedIslands(3), [1, 2, 3, 4, 5]);
    assert.deepEqual(mountedIslands(7), [5, 6, 7]);
    // A medio camino entre dos, las dos y las de alrededor
    assert.deepEqual(mountedIslands(3.5), [2, 3, 4, 5]);
    for (const pos of [0, 1.3, 4.5, 7]) for (const i of mountedIslands(pos)) assert.ok(Math.abs(i - pos) < KEEP_RANGE);
  });

  it("nunca se sale de las 8", () => {
    assert.equal(clampLiga(-1), 0);
    assert.equal(clampLiga(8), 7);
    assert.equal(clampLiga(3.4), 3);
  });
});

describe("gestos", () => {
  it("deslizar rápido hacia la izquierda, la siguiente; hacia la derecha, la anterior", () => {
    assert.equal(swipeIntent({ dx: -90, dy: 10, ms: 180 }), 1);
    assert.equal(swipeIntent({ dx: 90, dy: -10, ms: 180 }), -1);
  });

  it("arrastrar despacio, poco o en vertical es girar", () => {
    assert.equal(swipeIntent({ dx: -200, dy: 0, ms: 900 }), 0);
    assert.equal(swipeIntent({ dx: -30, dy: 0, ms: 100 }), 0);
    assert.equal(swipeIntent({ dx: -80, dy: 90, ms: 150 }), 0);
  });

  it("la inclinación tiene tope", () => {
    assert.equal(clampTilt(5), TILT_MAX);
    assert.equal(clampTilt(-5), TILT_MIN);
    assert.equal(clampTilt(0.1), 0.1);
  });
});
