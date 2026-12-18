// Imagen de perfil (Tarea 8.22): la que sale junto al alias en el top de los minijuegos, el perfil público y tu cuenta.
//
// `accounts.avatar` (cuentas.sql) es una de tres cosas:
//   null        → la inicial del alias sobre un color que sale del propio alias (todas las cuentas la tienen de salida)
//   "a:balon"   → un avatar de dibujo de `AVATARS` (los dibuja `UserAvatar`: nada de jugadores ni logos)
//   "p:<id>"    → una foto que subió su dueño, revisada por Gemini antes de guardarla (`lib/photo-review.ts`) y servida
//                 por `/api/avatar/<id>`. El id es al azar: nunca el de la cuenta. Se denuncia desde el perfil público.
// Nunca la foto ni el nombre de Google. Puro: lo usan el cliente, el servidor y los tests.

export const AVATARS = [
  { id: "balon", label: "Balón", from: "#fb923c", to: "#c2410c" },
  { id: "llama", label: "Llama", from: "#f87171", to: "#b91c1c" },
  { id: "rayo", label: "Rayo", from: "#fde047", to: "#ca8a04" },
  { id: "corona", label: "Corona", from: "#fcd34d", to: "#b45309" },
  { id: "cohete", label: "Cohete", from: "#818cf8", to: "#4338ca" },
  { id: "estrella", label: "Estrella", from: "#fbbf24", to: "#d97706" },
  { id: "diana", label: "Diana", from: "#fb7185", to: "#be123c" },
  { id: "gema", label: "Gema", from: "#67e8f9", to: "#0e7490" },
  { id: "fantasma", label: "Fantasma", from: "#c4b5fd", to: "#6d28d9" },
  { id: "gato", label: "Gato", from: "#f9a8d4", to: "#be185d" },
  { id: "perro", label: "Perro", from: "#fdba74", to: "#9a3412" },
  { id: "pajaro", label: "Pájaro", from: "#7dd3fc", to: "#0369a1" },
  { id: "conejo", label: "Conejo", from: "#bef264", to: "#4d7c0f" },
  { id: "tortuga", label: "Tortuga", from: "#6ee7b7", to: "#047857" },
  { id: "pez", label: "Pez", from: "#93c5fd", to: "#1d4ed8" },
  { id: "robot", label: "Robot", from: "#94a3b8", to: "#334155" },
  { id: "sonrisa", label: "Sonrisa", from: "#fef08a", to: "#eab308" },
  { id: "gafas", label: "Gafas", from: "#5eead4", to: "#0f766e" },
  { id: "sol", label: "Sol", from: "#fdba74", to: "#ea580c" },
  { id: "luna", label: "Luna", from: "#a5b4fc", to: "#312e81" },
  { id: "montana", label: "Montaña", from: "#86efac", to: "#15803d" },
  { id: "mando", label: "Mando", from: "#d8b4fe", to: "#7e22ce" },
  { id: "cascos", label: "Cascos", from: "#f0abfc", to: "#a21caf" },
  { id: "pizza", label: "Pizza", from: "#fca5a5", to: "#c2410c" },
] as const;

export type AvatarId = (typeof AVATARS)[number]["id"];

const BY_ID = new Map<string, (typeof AVATARS)[number]>(AVATARS.map((a) => [a.id, a]));

/** Tamaño de la foto (cuadrada) y lo que puede pesar: bastan para el podio en una pantalla de densidad 3. */
export const PHOTO_SIZE = 192;
export const PHOTO_MAX_BYTES = 48 * 1024;
/** Fotos que se pueden probar al día (cada una pasa por la revisión), y denuncias que la quitan. */
export const PHOTO_TRIES_PER_DAY = 5;
export const REPORTS_TO_REMOVE = 3;

export type PhotoMime = "image/webp" | "image/jpeg";

const PHOTO_ID = /^[0-9a-f]{32}$/;

export const isPhotoId = (value: unknown): value is string => typeof value === "string" && PHOTO_ID.test(value);

export const isAvatarId = (value: unknown): value is AvatarId => typeof value === "string" && BY_ID.has(value);

/** `accounts.avatar` sin fiarse: lo que no cuadra, null (la inicial). */
export function parseAvatar(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value.startsWith("a:") && isAvatarId(value.slice(2))) return value;
  if (value.startsWith("p:") && isPhotoId(value.slice(2))) return value;
  return null;
}

/** Dirección de una foto (la sirve `/api/avatar/[id]`). */
export const photoSrc = (id: string) => `/api/avatar/${id}`;

export type AvatarView =
  | { kind: "letter"; letter: string; hue: number }
  | { kind: "drawn"; id: AvatarId; label: string; from: string; to: string }
  | { kind: "photo"; id: string; src: string };

/** Qué pintar para una cuenta: su foto, su avatar de dibujo o la inicial de su alias. */
export function avatarView(avatar: string | null | undefined, alias: string): AvatarView {
  const value = parseAvatar(avatar);
  if (value?.startsWith("p:")) {
    const id = value.slice(2);
    return { kind: "photo", id, src: photoSrc(id) };
  }
  const drawn = value ? BY_ID.get(value.slice(2)) : undefined;
  if (drawn) return { kind: "drawn", id: drawn.id, label: drawn.label, from: drawn.from, to: drawn.to };
  return letterView(alias);
}

/** La inicial (la primera letra o cifra del alias, sin los "_") y un tono fijo para ese alias. */
export function letterView(alias: string): Extract<AvatarView, { kind: "letter" }> {
  const first = [...alias].find((c) => c !== "_");
  let hash = 0;
  for (const c of alias.toLowerCase()) hash = (hash * 31 + c.codePointAt(0)!) >>> 0;
  return { kind: "letter", letter: first ? first.toLocaleUpperCase("es-ES") : "?", hue: hash % 360 };
}

/** Qué foto es por sus primeros bytes (nunca por lo que diga quien la manda): WebP o JPEG, o null. */
export function sniffPhoto(bytes: Uint8Array): PhotoMime | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.slice(from, to));
  if (bytes.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}

/** Lo que cuenta `account_photo_report` al denunciar una foto, en texto. */
export const REPORT_MESSAGES: Record<"ok" | "removed" | "none" | "self", string> = {
  ok: "Gracias: hemos apuntado tu denuncia. Si más gente la denuncia, se quita.",
  removed: "Gracias: la foto se ha quitado.",
  none: "Esta cuenta ya no tiene foto.",
  self: "No puedes denunciar tu propia foto.",
};
