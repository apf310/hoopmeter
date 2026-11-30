// Ranking y ligas en el servidor (Tarea 8.6): las funciones de `backend-data/ranking.sql`. Solo servidor.
//
// La base de datos devuelve alias, puntos y el ELO guardado de cada uno (nunca el id ni nada de Google); aquí se convierte
// en lo que ve la app: la división de cada uno (con el reinicio de octubre si su último reto es de otra temporada), los
// periodos con sus fechas y la racha del perfil. Las ligas, solo con su código (nunca se listan).
import { randomBytes } from "node:crypto";
import { aliasKey } from "./alias";
import { callGameDb, gameSecret } from "./game-runs";
import { challengeDay, streakOf } from "./games";
import {
  divisionIdOf,
  leagueCodeFrom,
  PERIODS,
  periodRange,
  storedElo,
  type Board,
  type BoardRow,
  type MyLeague,
  type PeriodId,
  type PeriodRange,
  type Place,
  type Profile,
} from "./ranking";

const db = (name: string, args: Record<string, unknown>) => callGameDb(name, { p_secret: gameSecret(), ...args });

const TOP = 10;
const AROUND = 2;

type RawRow = { pos?: unknown; alias?: unknown; points?: unknown; elo?: unknown; elo_season?: unknown; me?: unknown };

const int = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) ? value : null);

function rowOf(raw: RawRow, day: string): BoardRow | null {
  const rank = int(raw.pos);
  const points = int(raw.points);
  if (rank === null || points === null || typeof raw.alias !== "string") return null;
  return { rank, alias: raw.alias, points, division: divisionIdOf(int(raw.elo) ?? 0, int(raw.elo_season), day), me: raw.me === true };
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
  now = Date.now(),
}: {
  period: PeriodId;
  league: string | null;
  user: string | null;
  points: number | null;
  now?: number;
}): Promise<BoardResult> {
  const day = challengeDay(now);
  const range = periodRange(period, day);
  const raw = (await db("ranking_board", {
    p_from: range.from,
    p_to: range.to,
    p_best5: range.best5,
    p_league: league,
    p_user: user,
    p_top: TOP,
    p_around: AROUND,
    p_points: user ? null : points,
  })) as { status?: unknown; total?: unknown; rows?: unknown; me?: unknown; as?: unknown; league?: unknown } | null;
  if (raw?.status === "not-member" || raw?.status === "not-found") return { error: raw.status };

  const rows = (Array.isArray(raw?.rows) ? raw.rows : []).map((r) => rowOf(r as RawRow, day)).filter((r) => r !== null);
  const me = raw?.me as { pos?: unknown; points?: unknown; prior?: unknown } | null | undefined;
  const meRank = int(me?.pos);
  const lg = raw?.league as { code?: unknown; name?: unknown; members?: unknown } | undefined;
  return {
    board: {
      ...rangeOf(range),
      total: int(raw?.total) ?? 0,
      rows,
      me: meRank !== null ? { rank: meRank, points: int(me?.points) ?? 0, prior: int(me?.prior) } : null,
      as: int(raw?.as),
      league:
        lg && typeof lg.code === "string" && typeof lg.name === "string" ? { code: lg.code, name: lg.name, members: int(lg.members) ?? 0 } : null,
    },
  };
}

const rangeOf = (range: PeriodRange) => ({ period: range.period, from: range.from, to: range.to, last: range.last });

// ---------------------------------------------------------------------------------------------------------
// Perfil

const ALIAS_KEY = /^[a-z0-9_]{3,16}$/;

/** El perfil público de un alias: su división, su racha y su puesto en cada periodo del general. null si no existe. */
export async function getProfile(alias: string, now = Date.now()): Promise<Profile | null> {
  const key = aliasKey(alias.trim());
  if (!ALIAS_KEY.test(key)) return null;
  const day = challengeDay(now);
  const periods = PERIODS.map((p) => periodRange(p.id, day)).map((r) => ({ id: r.period, from: r.from, to: r.to, best5: r.best5 }));
  const raw = (await db("ranking_profile", { p_alias_key: key, p_today: day, p_periods: periods })) as {
    alias?: unknown;
    created_at?: unknown;
    elo?: unknown;
    elo_season?: unknown;
    days?: unknown;
    places?: Record<string, { pos?: unknown; points?: unknown; total?: unknown }>;
  } | null;
  if (!raw || typeof raw.alias !== "string") return null;
  const elo = storedElo(int(raw.elo) ?? 0, int(raw.elo_season), day);
  const days = Array.isArray(raw.days) ? raw.days.filter((d): d is string => typeof d === "string") : [];
  const places = Object.fromEntries(
    PERIODS.map((p) => {
      const place = raw.places?.[p.id];
      return [p.id, { rank: int(place?.pos), points: int(place?.points) ?? 0, total: int(place?.total) ?? 0 }];
    })
  ) as Record<PeriodId, Place>;
  return {
    alias: raw.alias,
    since: typeof raw.created_at === "string" ? raw.created_at.slice(0, 7) : "",
    elo,
    division: divisionIdOf(elo, null, day),
    streak: streakOf(days, day).days,
    places,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Ligas

/** Tus ligas, cada una con tu puesto y el líder en el periodo. */
export async function myLeagues(user: string, period: PeriodId, now = Date.now()): Promise<MyLeague[]> {
  const range = periodRange(period, challengeDay(now));
  const raw = await db("league_mine", { p_user: user, p_from: range.from, p_to: range.to, p_best5: range.best5 });
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((l: Record<string, unknown>): MyLeague[] => {
    if (typeof l.code !== "string" || typeof l.name !== "string") return [];
    const leaderPoints = int(l.leader_points);
    return [
      {
        code: l.code,
        name: l.name,
        members: int(l.members) ?? 0,
        rank: int(l.pos),
        points: int(l.points) ?? 0,
        leader: typeof l.leader === "string" && leaderPoints !== null ? { alias: l.leader, points: leaderPoints } : null,
      },
    ];
  });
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
