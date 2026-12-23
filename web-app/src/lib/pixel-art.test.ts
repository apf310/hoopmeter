// Tests de los dibujos pixel escritos como texto. Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pixelPaths, pixelText, pixelTextWidth } from "./pixel-art.ts";

describe("pixelPaths", () => {
  it("junta las tiradas de una fila y da un trazo por color", () => {
    const paths = pixelPaths(["aab.", ".bb."], { a: "#111", b: "#222" }, 10, 5);
    assert.deepEqual(paths, [
      { fill: "#111", d: "M10 5h2v1h-2z" },
      { fill: "#222", d: "M12 5h1v1h-1zM11 6h2v1h-2z" },
    ]);
  });

  it("dos letras con el mismo color van en el mismo trazo", () => {
    assert.equal(pixelPaths(["ab"], { a: "#fff", b: "#fff" }).length, 1);
  });

  it("una letra sin color en la paleta es un error del dibujo", () => {
    assert.throws(() => pixelPaths(["ax"], { a: "#fff" }), /"x"/);
  });
});

describe("pixelText", () => {
  it("mide las letras con un píxel entre ellas (coma y espacio, de 1)", () => {
    assert.equal(pixelTextWidth("28,4"), 3 + 1 + 3 + 1 + 1 + 1 + 3);
    assert.equal(pixelTextWidth("PUNTOS"), 3 + 3 + 4 + 3 + 3 + 3 + 5);
  });

  it("pinta la coma en las dos filas de abajo", () => {
    assert.equal(pixelText(",", 0, 0), "M0 3h1v1h-1zM0 4h1v1h-1z");
  });

  it("el guion, en la fila del medio", () => {
    assert.equal(pixelText("-", 0, 0), "M0 2h1v1h-1zM1 2h1v1h-1zM2 2h1v1h-1z");
  });

  it("la temporada con barra: 19/20 en 19 píxeles", () => {
    assert.equal(pixelTextWidth("19/20"), 3 + 1 + 3 + 1 + 3 + 1 + 3 + 1 + 3);
  });

  it("no inventa letras que no tiene", () => {
    assert.throws(() => pixelText("Ñ", 0, 0), /"Ñ"/);
  });
});
