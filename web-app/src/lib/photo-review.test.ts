// Tests de la revisión de fotos de perfil (Tarea 8.22): cómo se lee lo que responde Gemini. Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readReview } from "./photo-review.ts";

const answer = (json: unknown, finishReason = "STOP") => ({ candidates: [{ finishReason, content: { parts: [{ text: JSON.stringify(json) }] } }] });

describe("revisión de fotos de perfil (Tarea 8.22)", () => {
  it("solo se publica con un sí claro", () => {
    assert.deepEqual(readReview(answer({ ok: true, motivo: "ninguno" })), { ok: true });
    assert.deepEqual(readReview(answer({ ok: true, motivo: "sexual" })), { ok: false, reason: "sexual" });
    assert.deepEqual(readReview(answer({ ok: false, motivo: "violencia" })), { ok: false, reason: "violencia" });
    assert.deepEqual(readReview(answer({ ok: false, motivo: "inventado" })), { ok: false, reason: "otro" });
  });

  it("si Google bloquea la imagen o corta la respuesta, se rechaza", () => {
    assert.deepEqual(readReview({ promptFeedback: { blockReason: "PROHIBITED_CONTENT" } }), { ok: false, reason: "otro" });
    assert.deepEqual(readReview(answer({ ok: true, motivo: "ninguno" }, "SAFETY")), { ok: false, reason: "otro" });
    assert.deepEqual(readReview(answer({ ok: true, motivo: "ninguno" }, "IMAGE_SAFETY")), { ok: false, reason: "otro" });
  });

  it("sin respuesta legible, lanza (la foto no se guarda)", () => {
    assert.throws(() => readReview({}));
    assert.throws(() => readReview({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "sí" }] } }] }));
  });
});
