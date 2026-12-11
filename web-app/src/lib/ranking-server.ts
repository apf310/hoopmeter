// Ranking general en el servidor (Tareas 8.6, 8.13 y 8.18): las funciones de `backend-data/ranking.sql`. Solo servidor.
//
// La base de datos devuelve alias, puntos del Reto y la temporada de cada uno (nunca el id ni nada de Google); aquí se
// convierte en lo que ve la app: la liga de cada uno (con el reinicio de octubre si su último Reto es de otra temporada),
// la temporada con sus fechas y la racha del perfil. Tarea 8.18: sin ligas privadas, Porra ni Quinteto.
import { aliasKey } from "./alias";
import { parseAvatar } from "./avatars";
import { callGameDb, gameSecret } from "./game-runs";
import { challengeDay, streakOf } from "./games";
import { isPieceId } from "./prizes";
import { aliasShowcase } from "./prizes-server";
import { BOARD_AROUND, BOARD_TOP, ligaIdOf, rankingSeason, seasonRange, type Board, type BoardRow, type Profile } from "./ranking";
import { ligaOf, storedPoints } from "./reto";

const db = (name: string, args: Record<string, unknown>) => callGameDb(name, { p_secret: gameSecret(), ...args });

type RawRow = { pos?: unknown; alias?: unknown; points?: unknown; elo?: unknown; elo_season?: unknown; seal?: unknown; avatar?: unknown; me?: unknown };

const int = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) ? value : null);

function rowOf(raw: RawRow, day: string): BoardRow | null {
  const rank = int(raw.pos);
  const points = int(raw.points);
  if (rank === null || points === null || typeof raw.alias !== "string") return null;
  return {
    rank,
    alias: raw.alias,
    points,
    liga: ligaIdOf(int(raw.elo) ?? 0, int(raw.elo_season), day),
    ...(isPieceId(raw.seal) ? { seal: raw.seal } : {}),
    avatar: parseAvatar(raw.avatar),
    me: raw.me === true,
  };
}

/**
 * El ranking general: los puntos del Reto de esta temporada de cada cuenta (`ranking_puntos`). Los primeros (el podio y
 * los mejores) y, con `user`, tu fila con los de alrededor; sin él, `points` = los del dispositivo (para "irías el 37.º").
 */
export async function getBoard({ user, points, now = Date.now() }: { user: string | null; points: number | null; now?: number }): Promise<Board> {
  const day = challengeDay(now);
  const range = seasonRange(day);
  const raw = (await db("ranking_puntos", {
    p_season: range.season,
    p_user: user,
    p_top: BOARD_TOP,
    p_around: BOARD_AROUND,
    p_points: user ? null : points,
  })) as { total?: unknown; rows?: unknown; me?: unknown; as?: unknown } | null;
  const rows = (Array.isArray(raw?.rows) ? raw.rows : []).map((r) => rowOf(r as RawRow, day)).filter((r) => r !== null);
  const me = raw?.me as { pos?: unknown; points?: unknown } | null | undefined;
  const meRank = int(me?.pos);
  return {
    ...range,
    total: int(raw?.total) ?? 0,
    rows,
    me: meRank !== null ? { rank: meRank, points: int(me?.points) ?? 0 } : null,
    as: int(raw?.as),
  };
}

// ---------------------------------------------------------------------------------------------------------
// Perfil

const ALIAS_KEY = /^[a-z0-9_]{3,16}$/;

/** La vitrina del perfil; si no llega, el perfil sale igual (sin piezas). */
const shownPieces = (alias: string) =>
  aliasShowcase(alias).catch((error) => {
    console.error("[ranking] vitrina sin leer:", error instanceof Error ? error.message : error);
    return null;
  });

/**
 * El perfil público de un alias: su liga y sus puntos, su racha, su puesto en el general y su vitrina (Tarea 8.7, a la
 * vez). null si no existe.
 */
export async function getProfile(alias: string, now = Date.now()): Promise<Profile | null> {
  const key = aliasKey(alias.trim());
  if (!ALIAS_KEY.test(key)) return null;
  const day = challengeDay(now);
  const [profile, showcase] = await Promise.all([
    // `p_periods` vacío: los periodos eran de las ligas (Tarea 8.18)
    db("ranking_profile", { p_alias_key: key, p_today: day, p_periods: [], p_season: rankingSeason(day) }),
    shownPieces(alias),
  ]);
  const raw = profile as {
    alias?: unknown;
    avatar?: unknown;
    created_at?: unknown;
    elo?: unknown;
    elo_season?: unknown;
    days?: unknown;
    place?: { pos?: unknown; total?: unknown } | null;
  } | null;
  if (!raw || typeof raw.alias !== "string") return null;
  const points = storedPoints(int(raw.elo) ?? 0, int(raw.elo_season), day);
  const days = Array.isArray(raw.days) ? raw.days.filter((d): d is string => typeof d === "string") : [];
  return {
    alias: raw.alias,
    avatar: parseAvatar(raw.avatar),
    since: typeof raw.created_at === "string" ? raw.created_at.slice(0, 7) : "",
    points,
    liga: ligaOf(points).liga.id,
    streak: streakOf(days, day).days,
    place: { rank: int(raw.place?.pos), points, total: int(raw.place?.total) ?? 0 },
    showcase: showcase?.pieces ?? [],
    pieces: showcase?.total ?? 0,
  };
}
