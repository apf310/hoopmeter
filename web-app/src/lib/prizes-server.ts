// Premios en el servidor (Tareas 8.7 y 8.15): las funciones de `backend-data/premios.sql`. Solo servidor.
//
// El reparto de semana, temporada y Fundador lo hace la base de datos cada hora (pg_cron). Aquí: tus piezas, la vitrina
// de un alias, la Constancia, que se da al ver la racha de la cuenta (la misma que ve el usuario: `streakPrizes` con
// `streakOf`), y la cancha y los puntos de cada temporada, con los puntos del Reto (`puntosOf`). Lo que sale: alias,
// puntos y el dibujo de cada pieza; nunca ids de usuario.
import { aliasKey } from "./alias";
import { callGameDb, gameSecret } from "./game-runs";
import type { ChallengeResult } from "./games";
import { canchaPrizes, parsePieces, retoSeasonPoints, streakPrizes, type Piece } from "./prizes";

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

// Constancias ya dadas (o que la cuenta ya tenía) en esta instancia: no se vuelven a pedir en cada sincronización
const knownStreaks = new Set<string>();

/**
 * Las Constancias que da la racha de la cuenta (30 y 100 días, una por temporada de cada). La cuenta tiene que tener una
 * semana: si aún no la tiene, se da en una sincronización posterior. Nunca hace fallar la petición.
 */
export async function keepStreakPrizes(user: string, results: readonly ChallengeResult[], today: string): Promise<void> {
  for (const prize of streakPrizes(results, today)) {
    const key = `${user}|${prize.season}|${prize.target}`;
    if (knownStreaks.has(key)) continue;
    try {
      const raw = (await db("prize_grant_streak", { p_user: user, p_target: prize.target, p_season: prize.season, p_data: prize.data })) as { status?: unknown } | null;
      if (raw?.status === "ok" || raw?.status === "exists") knownStreaks.add(key);
    } catch (error) {
      console.error("[premios] Constancia sin dar:", error instanceof Error ? error.message : error);
    }
  }
}

// Canchas ya dadas y puntos de temporada ya guardados en esta instancia: no se vuelven a pedir en cada sincronización
const knownCanchas = new Set<string>();
const savedSeasons = new Map<string, string>();

/**
 * Lo que dan los puntos del Reto de la cuenta (Tarea 8.15): los puntos con que va cada temporada (`reto_seasons`, para
 * el podio de la Espiral, que se reparte ya empezada la siguiente) y la cancha de cada liga a la que sube, la primera vez
 * en cada temporada. Nunca hace fallar la petición: lo que no se guarde, se guarda en la siguiente sincronización.
 */
export async function keepLigaPrizes(user: string, results: readonly ChallengeResult[]): Promise<void> {
  const seasons = retoSeasonPoints(results);
  const key = JSON.stringify(seasons);
  if (seasons.length > 0 && savedSeasons.get(user) !== key) {
    try {
      await db("reto_seasons_save", { p_user: user, p_seasons: seasons });
      savedSeasons.set(user, key);
    } catch (error) {
      console.error("[premios] temporadas sin guardar:", error instanceof Error ? error.message : error);
    }
  }
  for (const cancha of canchaPrizes(results)) {
    const id = `${user}|${cancha.season}|${cancha.tier}`;
    if (knownCanchas.has(id)) continue;
    try {
      const raw = (await db("prize_grant_cancha", { p_user: user, p_season: cancha.season, p_tier: cancha.tier, p_day: cancha.day, p_points: cancha.points })) as { status?: unknown } | null;
      if (raw?.status === "ok" || raw?.status === "exists") knownCanchas.add(id);
    } catch (error) {
      console.error("[premios] cancha sin dar:", error instanceof Error ? error.message : error);
    }
  }
}
