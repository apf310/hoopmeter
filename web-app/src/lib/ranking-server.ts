// Ranking y ligas en el servidor (Tarea 8.6): las funciones de `backend-data/ranking.sql`. Solo servidor.
//
// La base de datos devuelve alias, puntos y los puntos del Reto guardados de cada uno (nunca el id ni nada de Google); aquí
// se convierte en lo que ve la app: la liga de cada uno (con el reinicio de octubre si su último Reto es de otra temporada),
// los periodos con sus fechas y la racha del perfil. Las ligas privadas, solo con su código (nunca se listan).
// Tarea 8.13: el general es el de los puntos del Reto de esta temporada (`ranking_puntos`).
import { randomBytes } from "node:crypto";
import { aliasKey } from "./alias";
import { callGameDb, gameSecret } from "./game-runs";
import { challengeDay, streakOf } from "./games";
import { isPieceId } from "./prizes";
import { aliasShowcase } from "./prizes-server";
import {
  leagueCodeFrom,
  ligaIdOf,
  periodRange,
  rankingSeason,
  type Board,
  type BoardRow,
  type LeagueSlotsToday,
  type MyLeague,
  type PeriodId,
  type PeriodRange,
  type Profile,
} from "./ranking";
import { isLeagueGame, isRapido, openLeagueMonth, openLeagueName, type LeagueKind } from "./liga-retos";
import { LIGAS, ligaIndexOf, ligaOf, storedPoints } from "./reto";

const db = (name: string, args: Record<string, unknown>) => callGameDb(name, { p_secret: gameSecret(), ...args });

const TOP = 10;
const AROUND = 2;

type RawRow = { pos?: unknown; alias?: unknown; points?: unknown; elo?: unknown; elo_season?: unknown; seal?: unknown; me?: unknown; today?: unknown };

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
    me: raw.me === true,
    ...(int(raw.today) !== null ? { today: int(raw.today)! } : {}),
  };
}

const kindOf = (value: unknown): LeagueKind => (value === "abierta" ? "abierta" : "amigos");

/** Los 2 retos de hoy de una liga, sin fiarse de la forma. */
function slotsOf(raw: unknown): LeagueSlotsToday | null {
  const { rapido, noche } = (raw ?? {}) as { rapido?: unknown; noche?: unknown };
  return isLeagueGame(rapido) && isRapido(rapido) && isLeagueGame(noche) ? { rapido, noche } : null;
}

export type BoardResult = { board: Board } | { error: "not-member" | "not-found" };

/**
 * La tabla de un periodo, del general o de una liga (`league`, hace falta ser miembro). Con `user`, tu fila con los de
 * alrededor y lo que has subido desde ayer; sin él, `points` = en qué puesto irías con lo del dispositivo.
 */
export async function getBoard({
  period,
  league,
  user,
  points,
  porraBefore,
  now = Date.now(),
}: {
  period: PeriodId;
  league: string | null;
  user: string | null;
  points: number | null;
  /** Tarea 8.8: la Porra solo de las jornadas anteriores a esta (Niveles 1 y 2); null = al día. */
  porraBefore: string | null;
  now?: number;
}): Promise<BoardResult> {
  const day = challengeDay(now);
  if (league === null) return { board: await getPuntosBoard(user, points, porraBefore, day) };
  // Tarea 8.14: la tabla de una liga, con sus 2 retos de cada día (`league_board`, ligas.sql)
  const range = periodRange(period, day);
  const raw = (await db("league_board", {
    p_code: league,
    p_user: user,
    p_from: range.from,
    p_to: range.to,
    p_today: day,
    p_porra_before: porraBefore,
  })) as { status?: unknown; total?: unknown; rows?: unknown; league?: unknown; slots?: unknown; mine?: unknown; hidden?: unknown } | null;
  if (raw?.status === "not-member" || raw?.status === "not-found") return { error: raw.status };

  const rows = (Array.isArray(raw?.rows) ? raw.rows : []).map((r) => rowOf(r as RawRow, day)).filter((r) => r !== null);
  const mineRow = rows.find((r) => r.me);
  const lg = raw?.league as { code?: unknown; name?: unknown; members?: unknown; kind?: unknown; month?: unknown } | undefined;
  const mine = raw?.mine as { rapido?: unknown; noche?: unknown; rapido_points?: unknown; noche_points?: unknown } | null | undefined;
  return {
    board: {
      ...rangeOf(range),
      total: int(raw?.total) ?? 0,
      rows,
      me: mineRow ? { rank: mineRow.rank, points: mineRow.points, prior: null } : null,
      as: null,
      league:
        lg && typeof lg.code === "string" && typeof lg.name === "string"
          ? { code: lg.code, name: lg.name, members: int(lg.members) ?? 0, kind: kindOf(lg.kind), month: typeof lg.month === "string" ? lg.month : null }
          : null,
      slots: slotsOf(raw?.slots) ?? undefined,
      mine: mine ? { rapido: mine.rapido === true, noche: mine.noche === true, rapidoPoints: int(mine.rapido_points), nochePoints: int(mine.noche_points) } : null,
      hidden: raw?.hidden === true,
      porraBefore,
    },
  };
}

const rangeOf = (range: PeriodRange) => ({ period: range.period, from: range.from, to: range.to, last: range.last });

/**
 * El ranking general (Tarea 8.13): los puntos del Reto de esta temporada de cada cuenta. Sin sesión, `points` = los del
 * dispositivo (para "irías el 37.º").
 */
async function getPuntosBoard(user: string | null, points: number | null, porraBefore: string | null, day: string): Promise<Board> {
  const raw = (await db("ranking_puntos", {
    p_season: rankingSeason(day),
    p_user: user,
    p_top: TOP,
    p_around: AROUND,
    p_points: user ? null : points,
  })) as { total?: unknown; rows?: unknown; me?: unknown; as?: unknown } | null;
  const rows = (Array.isArray(raw?.rows) ? raw.rows : []).map((r) => rowOf(r as RawRow, day)).filter((r) => r !== null);
  const me = raw?.me as { pos?: unknown; points?: unknown } | null | undefined;
  const meRank = int(me?.pos);
  return {
    ...rangeOf(periodRange("temporada", day)),
    total: int(raw?.total) ?? 0,
    rows,
    me: meRank !== null ? { rank: meRank, points: int(me?.points) ?? 0, prior: null } : null,
    as: int(raw?.as),
    league: null,
    porraBefore,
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
export async function getProfile(alias: string, porraBefore: string | null, now = Date.now()): Promise<Profile | null> {
  const key = aliasKey(alias.trim());
  if (!ALIAS_KEY.test(key)) return null;
  const day = challengeDay(now);
  const [profile, showcase] = await Promise.all([
    db("ranking_profile", { p_alias_key: key, p_today: day, p_periods: [], p_porra_before: porraBefore, p_season: rankingSeason(day) }),
    shownPieces(alias),
  ]);
  const raw = profile as {
    alias?: unknown;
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
    since: typeof raw.created_at === "string" ? raw.created_at.slice(0, 7) : "",
    points,
    liga: ligaOf(points).liga.id,
    streak: streakOf(days, day).days,
    place: { rank: int(raw.place?.pos), points, total: int(raw.place?.total) ?? 0 },
    showcase: showcase?.pieces ?? [],
    pieces: showcase?.total ?? 0,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Ligas

/**
 * Tus ligas (Tarea 8.14: las abiertas, solo la de este mes), cada una con tu puesto y el líder en su periodo principal (la
 * temporada; las abiertas, el mes), sus 2 retos de hoy y si ya los has hecho.
 */
export async function myLeagues(user: string, porraBefore: string | null, now = Date.now()): Promise<MyLeague[]> {
  const day = challengeDay(now);
  const raw = await db("league_list", {
    p_user: user,
    p_season_from: periodRange("temporada", day).from,
    p_month_from: periodRange("mes", day).from,
    p_today: day,
    p_porra_before: porraBefore,
  });
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((l: Record<string, unknown>): MyLeague[] => {
    if (typeof l.code !== "string" || typeof l.name !== "string") return [];
    const leaderPoints = int(l.leader_points);
    const done = (l.mine ?? {}) as { rapido?: unknown; noche?: unknown };
    return [
      {
        code: l.code,
        name: l.name,
        members: int(l.members) ?? 0,
        kind: kindOf(l.kind),
        month: typeof l.month === "string" ? l.month : null,
        rank: int(l.pos),
        points: int(l.points) ?? 0,
        leader: typeof l.leader === "string" && leaderPoints !== null ? { alias: l.leader, points: leaderPoints } : null,
        slots: slotsOf(l.slots),
        done: { rapido: done.rapido === true, noche: done.noche === true },
      },
    ];
  });
}

/**
 * Entra en una liga abierta de este mes de tu liga del Reto (o de la de al lado; si no, abre otra). El nivel lo saca de
 * los puntos guardados en la cuenta, no de lo que diga el dispositivo.
 */
export async function joinOpenLeague(user: string, now = Date.now()): Promise<{ status: "ok" | "already"; code: string; name: string } | { status: "limit" | "no-account" }> {
  const day = challengeDay(now);
  const account = (await db("account_get", { p_user: user })) as { elo?: unknown; elo_season?: unknown } | null;
  if (!account) return { status: "no-account" };
  const tier = ligaIndexOf(storedPoints(int(account.elo) ?? 0, int(account.elo_season), day));
  for (let attempt = 0; attempt < 3; attempt++) {
    const raw = (await db("league_open_join", {
      p_user: user,
      p_month: openLeagueMonth(day),
      p_tier: tier,
      p_code: leagueCodeFrom(randomBytes(12)),
      p_name: openLeagueName(LIGAS[tier].name),
    })) as { status?: unknown; code?: unknown; name?: unknown } | null;
    if ((raw?.status === "ok" || raw?.status === "already") && typeof raw.code === "string" && typeof raw.name === "string") {
      return { status: raw.status, code: raw.code, name: raw.name };
    }
    if (raw?.status === "limit" || raw?.status === "no-account") return { status: raw.status };
  }
  throw new Error("Sin código libre");
}

/** Lo que ve quien abre el enlace antes de entrar: nombre y cuántos son. */
export async function leagueInfo(code: string): Promise<{ name: string; members: number } | null> {
  const raw = (await db("league_info", { p_code: code })) as { name?: unknown; members?: unknown } | null;
  return raw && typeof raw.name === "string" ? { name: raw.name, members: int(raw.members) ?? 0 } : null;
}

export type LeagueStatus = "ok" | "already" | "full" | "limit" | "not-found" | "no-account" | "not-member";

/** Crea una liga con un código nuevo (si coincidiera con otro, se prueba otro). */
export async function createLeague(user: string, name: string): Promise<{ status: "ok"; code: string } | { status: LeagueStatus }> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const code = leagueCodeFrom(randomBytes(12));
    const raw = (await db("league_create", { p_user: user, p_name: name, p_code: code })) as { status?: unknown } | null;
    if (raw?.status === "ok") return { status: "ok", code };
    if (raw?.status !== "code-taken") return { status: raw?.status === "limit" ? "limit" : "no-account" };
  }
  throw new Error("Sin código libre");
}

export async function joinLeague(user: string, code: string): Promise<{ status: LeagueStatus; name: string | null }> {
  const raw = (await db("league_join", { p_user: user, p_code: code })) as { status?: unknown; name?: unknown } | null;
  const status = raw?.status;
  const known: LeagueStatus[] = ["ok", "already", "full", "limit", "not-found", "no-account"];
  return { status: known.includes(status as LeagueStatus) ? (status as LeagueStatus) : "not-found", name: typeof raw?.name === "string" ? raw.name : null };
}

export async function leaveLeague(user: string, code: string): Promise<LeagueStatus> {
  const raw = (await db("league_leave", { p_user: user, p_code: code })) as { status?: unknown } | null;
  return raw?.status === "ok" ? "ok" : "not-member";
}
