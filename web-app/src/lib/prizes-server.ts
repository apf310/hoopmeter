// Premios en el servidor (Tareas 8.7, 8.15 y 8B.1): las funciones de `backend-data/premios.sql`. Solo servidor.
//
// Fundador lo reparte la base de datos cada hora (pg_cron). Aquí: tus piezas y la vitrina de un alias. Desde la Tarea
// 8B.1 la web ya no da la Constancia ni la Cancha ni guarda los puntos de cada temporada (eran del Reto). Lo que sale:
// alias, puntos y el dibujo de cada pieza; nunca ids de usuario.
import { aliasKey } from "./alias";
import { callGameDb, gameSecret } from "./game-runs";
import { parsePieces, type Piece } from "./prizes";

const db = (name: string, args: Record<string, unknown>) => callGameDb(name, { p_secret: gameSecret(), ...args });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isPieceRef = (value: unknown): value is string => typeof value === "string" && UUID.test(value);

/** Tus piezas (de la más reciente a la más antigua) y las que elegiste para tu vitrina. */
export async function myPrizes(user: string): Promise<{ pieces: Piece[]; showcase: string[] }> {
  const raw = (await db("prize_mine", { p_user: user })) as { prizes?: unknown; showcase?: unknown } | null;
  return { pieces: parsePieces(raw?.prizes), showcase: Array.isArray(raw?.showcase) ? raw.showcase.filter(isPieceRef) : [] };
}

export async function markSeen(user: string, ids: readonly string[]): Promise<void> {
  await db("prize_seen", { p_user: user, p_ids: ids });
}

/** Elige las piezas de tu perfil público (como mucho tres; ninguna = tus tres mejores). */
export async function saveShowcase(user: string, ids: readonly string[]): Promise<"ok" | "not-yours"> {
  const raw = (await db("prize_showcase_set", { p_user: user, p_ids: ids })) as { status?: unknown } | null;
  return raw?.status === "ok" ? "ok" : "not-yours";
}

/** La vitrina pública de un alias y cuántas piezas tiene. null si no existe. */
export async function aliasShowcase(alias: string): Promise<{ pieces: Piece[]; total: number } | null> {
  const key = aliasKey(alias.trim());
  if (!/^[a-z0-9_]{3,16}$/.test(key)) return null;
  const raw = (await db("prize_showcase", { p_alias_key: key })) as { prizes?: unknown; total?: unknown } | null;
  if (!raw) return null;
  return { pieces: parsePieces(raw.prizes), total: typeof raw.total === "number" ? raw.total : 0 };
}
