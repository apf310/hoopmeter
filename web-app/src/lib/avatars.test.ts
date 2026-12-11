// Tests de la imagen de perfil (Tarea 8.22). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AVATARS, avatarView, letterView, parseAvatar, photoSrc, sniffPhoto } from "./avatars.ts";
import { squareCrop } from "./photo-crop.ts";

const PHOTO = "0123456789abcdef0123456789abcdef";

describe("imagen de perfil (Tarea 8.22)", () => {
  it("los avatares de dibujo tienen ids únicos que caben en la base de datos", () => {
    const ids = AVATARS.map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) assert.match(`a:${id}`, /^a:[a-z0-9-]{2,20}$/, "accounts_avatar_format en cuentas.sql");
    assert.ok(AVATARS.length >= 20);
  });

  it("solo valen avatares del catálogo y fotos con id al azar; lo demás es la inicial", () => {
    assert.equal(parseAvatar("a:balon"), "a:balon");
    assert.equal(parseAvatar(`p:${PHOTO}`), `p:${PHOTO}`);
    for (const bad of ["a:messi", "a:", "p:123", `p:${PHOTO.toUpperCase()}`, "https://lh3.googleusercontent.com/x", "", null, 7]) {
      assert.equal(parseAvatar(bad), null, String(bad));
    }
  });

  it("pinta la foto por su dirección propia, el dibujo o la inicial", () => {
    assert.deepEqual(avatarView(`p:${PHOTO}`, "Triple_23"), { kind: "photo", id: PHOTO, src: photoSrc(PHOTO) });
    assert.equal(photoSrc(PHOTO), `/api/avatar/${PHOTO}`);
    assert.equal(avatarView("a:gato", "Triple_23").kind, "drawn");
    assert.equal(avatarView(null, "Triple_23").kind, "letter");
    assert.equal(avatarView("a:inventado", "Triple_23").kind, "letter");
  });

  it("la inicial salta los guiones bajos, respeta la ñ y su color es siempre el mismo para un alias", () => {
    assert.equal(letterView("__ñandu").letter, "Ñ");
    assert.equal(letterView("23_triples").letter, "2");
    assert.equal(letterView("___").letter, "?");
    assert.equal(letterView("Triple_23").hue, letterView("triple_23").hue);
    for (const alias of ["a", "Triple_23", "zzzzzzzzzzzzzzzz"]) {
      const { hue } = letterView(alias);
      assert.ok(Number.isInteger(hue) && hue >= 0 && hue < 360);
    }
  });

  it("reconoce WebP y JPEG por sus bytes, nunca por lo que diga quien la manda", () => {
    const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0x56]);
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0]);
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'/>");
    assert.equal(sniffPhoto(webp), "image/webp");
    assert.equal(sniffPhoto(jpeg), "image/jpeg");
    assert.equal(sniffPhoto(png), null);
    assert.equal(sniffPhoto(svg), null);
    assert.equal(sniffPhoto(new Uint8Array()), null);
  });

  it("recorta en cuadrado: centrada en horizontal y, en vertical, más cerca de arriba (la cara)", () => {
    assert.deepEqual(squareCrop(400, 300), { x: 50, y: 0, side: 300 });
    assert.deepEqual(squareCrop(300, 500), { x: 0, y: 60, side: 300 });
    assert.deepEqual(squareCrop(192, 192), { x: 0, y: 0, side: 192 });
  });
});
