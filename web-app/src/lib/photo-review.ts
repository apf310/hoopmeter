// Revisión de las fotos de perfil (Tarea 8.22). Solo servidor. Antes de guardar una foto, Gemini la mira y dice si se
// puede enseñar a todo el mundo en el ranking. Si no responde, la foto no se guarda (mejor "inténtalo en un rato" que
// publicar algo sin revisar). Solo recibe la imagen: nada de la cuenta.
import type { PhotoMime } from "./avatars";

const API_URL = "https://generativelanguage.googleapis.com/v1beta/models";
const MODELS = [process.env.GEMINI_REVIEW_MODEL || "gemini-3.1-flash-lite", "gemini-flash-lite-latest"];
const TIMEOUT_MS = 15_000;

const REASONS = ["ninguno", "desnudo", "sexual", "violencia", "odio", "drogas", "gesto", "texto", "otro"] as const;
export type RejectReason = Exclude<(typeof REASONS)[number], "ninguno">;

const PROMPT = `Eres el filtro de fotos de perfil de Hoopmeter, una app de baloncesto para todos los públicos. La foto saldrá
pequeña y redonda junto a un alias en un ranking público. Decide si se puede publicar.
Recházala ("ok": false) si tiene: desnudos o ropa interior (desnudo), contenido sexual o insinuante (sexual), sangre,
heridas o armas apuntando (violencia), símbolos o gestos de odio (odio), drogas (drogas), gestos obscenos (gesto),
texto con insultos, datos personales o publicidad (texto), o cualquier otra cosa que no sea apropiada para menores (otro).
Acéptala ("ok": true, "motivo": "ninguno") si es una persona, una mascota, un dibujo, un paisaje, un objeto, un equipo
o cualquier imagen normal. Ante la duda razonable, recházala.`;

const SCHEMA = {
  type: "OBJECT",
  properties: { ok: { type: "BOOLEAN" }, motivo: { type: "STRING", enum: [...REASONS] } },
  required: ["ok", "motivo"],
};

export type PhotoReview = { ok: true } | { ok: false; reason: RejectReason };

/** Lo que se le dice a quien sube una foto rechazada (sin entrar en detalles). */
export const REJECT_MESSAGE = "Esa foto no se puede usar en Hoopmeter: prueba con otra (o elige un avatar).";

type GeminiResponse = {
  promptFeedback?: { blockReason?: string };
  candidates?: { finishReason?: string; content?: { parts?: { text?: string }[] } }[];
};

/** Lo que responde Gemini, en una decisión. Si la propia Google bloquea la imagen, rechazada. */
export function readReview(data: GeminiResponse): PhotoReview {
  if (data.promptFeedback?.blockReason) return { ok: false, reason: "otro" };
  const candidate = data.candidates?.[0];
  if (!candidate) throw new Error("respuesta vacía");
  if (candidate.finishReason && !["STOP", "MAX_TOKENS"].includes(candidate.finishReason)) return { ok: false, reason: "otro" };
  const text = candidate.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  const parsed = JSON.parse(text) as { ok?: unknown; motivo?: unknown };
  if (parsed.ok === true && parsed.motivo === "ninguno") return { ok: true };
  const reason = REASONS.find((r): r is RejectReason => r === parsed.motivo && r !== "ninguno") ?? "otro";
  return { ok: false, reason };
}

async function reviewWith(model: string, apiKey: string, mime: PhotoMime, base64: string): Promise<PhotoReview> {
  const response = await fetch(`${API_URL}/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: PROMPT }] },
      contents: [{ role: "user", parts: [{ inlineData: { mimeType: mime, data: base64 } }, { text: "¿Se puede publicar esta foto de perfil?" }] }],
      generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: SCHEMA, thinkingConfig: { thinkingLevel: "low" } },
    }),
  });
  if (!response.ok) throw new Error(`${model} respondió ${response.status}`);
  return readReview((await response.json()) as GeminiResponse);
}

/** Revisa una foto (en base64). Lanza si ningún modelo responde: entonces no se guarda. */
export async function reviewPhoto(mime: PhotoMime, base64: string): Promise<PhotoReview> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("Falta GEMINI_API_KEY en web-app/.env.local");
  let last: unknown;
  for (const model of MODELS) {
    try {
      return await reviewWith(model, apiKey, mime, base64);
    } catch (error) {
      last = error;
      console.error("[foto] revisión fallida:", error instanceof Error ? error.message : error);
    }
  }
  throw last instanceof Error ? last : new Error("Sin revisión");
}
