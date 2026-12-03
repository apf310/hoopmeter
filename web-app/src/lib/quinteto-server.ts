// El Quinteto en el servidor (Tarea 8.9): qué jornada se juega, quién se puede fichar, el quinteto de cada uno y guardarlo,
// con las funciones de `backend-data/quinteto.sql`. Solo servidor.
//
// Qué jornada: la misma que la Porra (la primera con partidos desde la de hoy, fecha de Nueva York). La anterior con
// partidos es "tu quinteto de anoche". Cómo les fue a los elegidos solo se pide a la base de datos si ese nivel puede
// verlo (`outcomesVisible`): en los Niveles 1 y 2, nunca la jornada que se está jugando ni la última.
//
// Quién se puede fichar: jugadores en activo de los equipos que juegan esa jornada, con contrato con cifra (los `pending`
// no tienen salario). Su valoración media sale de los totales del job diario: igual en los tres niveles. La base de datos
// lo vuelve a comprobar todo al guardar.
import { callGameDb, gameSecret } from "./game-runs";
import { gameDayOf, gameDayUtcRange, todayGameDay } from "./game-day";
import { outcomesVisible, porraCutoff } from "./porra";
import { nextGameDay, previousGameDay } from "./porra-server";
import { getLastStartedDay, selectPages } from "./queries";
import { rolesOf, seasonValuation, toQuintetoDay, type Lineup, type PoolPlayer, type QuintetoDay, type QuintetoPick, type SlotProblem } from "./quinteto";
import type { SpoilerLevel } from "./spoilers";
import { getSupabase } from "./supabase";
import { SEASON } from "./trade-rules";

const db = (name: string, args: Record<string, unknown>) => callGameDb(name, { p_secret: gameSecret(), ...args });

/** Un partido de la jornada: para enseñar contra quién y a qué hora juega cada uno. */
export type QuintetoGame = { id: string; utc: string; home: number; away: number };

async function gamesOf(day: string): Promise<QuintetoGame[]> {
  const range = gameDayUtcRange(day);
  const { data, error } = await getSupabase()
    .from("games")
    .select("id, game_datetime_utc, home_team_id, away_team_id")
    .gte("game_datetime_utc", range.from)
    .lt("game_datetime_utc", range.to)
    .order("game_datetime_utc", { ascending: true });
  if (error) throw new Error(`Calendario: ${error.message}`);
  return (data as { id: string; game_datetime_utc: string; home_team_id: number; away_team_id: number }[])
    .filter((g) => gameDayOf(g.game_datetime_utc) === day)
    .map((g) => ({ id: g.id, utc: new Date(g.game_datetime_utc).toISOString(), home: g.home_team_id, away: g.away_team_id }));
}

/** Los que se pueden fichar para esos partidos. */
async function poolOf(games: readonly QuintetoGame[]): Promise<PoolPlayer[]> {
  const teams = [...new Set(games.flatMap((g) => [g.home, g.away]))];
  if (teams.length === 0) return [];
  const supabase = getSupabase();
  const { data: players, error } = await supabase.from("players").select("id, full_name, position, team_id").eq("is_active", true).in("team_id", teams);
  if (error) throw new Error(`Jugadores: ${error.message}`);
  const ids = (players as { id: number }[]).map((p) => p.id);
  if (ids.length === 0) return [];
  const [contracts, stats] = await Promise.all([
    selectPages<{ player_id: number; salary_current: number | null; status: string }>("contratos", (from, to) =>
      supabase.from("player_contracts").select("player_id, salary_current, status").in("player_id", ids).order("player_id").range(from, to)
    ),
    selectPages<{ player_id: number; totals: Record<string, unknown> | null }>("estadísticas", (from, to) =>
      supabase
        .from("player_season_stats")
        .select("player_id, totals")
        .eq("season_id", SEASON)
        .eq("season_type", "Regular Season")
        .in("player_id", ids)
        .order("id")
        .range(from, to)
    ),
  ]);
  const salary = new Map(contracts.filter((c) => c.status !== "pending" && typeof c.salary_current === "number" && c.salary_current > 0).map((c) => [c.player_id, c.salary_current as number]));
  const totals = new Map(stats.map((s) => [s.player_id, s.totals]));
  return (players as { id: number; full_name: string; position: string | null; team_id: number }[]).flatMap((p): PoolPlayer[] => {
    const pay = salary.get(p.id);
    if (!pay) return [];
    const { val, gp } = seasonValuation(totals.get(p.id));
    return [{ id: p.id, name: p.full_name, team: p.team_id, position: p.position, roles: rolesOf(p.position), salary: pay, val, gp }];
  });
}

async function quintetoDay(day: string, user: string | null, outcomes: boolean): Promise<QuintetoDay> {
  return toQuintetoDay(await db("quinteto_day", { p_user: user, p_day: day, p_outcomes: outcomes }), day, outcomes);
}

export type QuintetoView = {
  /** La jornada que se juega ahora. */
  current: QuintetoDay;
  /** Sus partidos y quién se puede fichar (vacío si ya está cerrada). */
  games: QuintetoGame[];
  pool: PoolPlayer[];
  /** Con sesión: la jornada anterior con partidos ("tu quinteto de anoche"); null sin sesión o si no la hay. */
  last: QuintetoDay | null;
  /** Hora del servidor al responder (la cuenta atrás la ajusta a ella). */
  now: number;
};

/**
 * El quinteto de ahora y el de la jornada anterior para ese nivel de spoilers. Sin `user`, solo la jornada de ahora (sin
 * cuenta no se juega: se puede montar, pero no se guarda).
 */
export async function getQuinteto({ user, level, now = Date.now() }: { user: string | null; level: SpoilerLevel; now?: number }): Promise<QuintetoView> {
  const today = todayGameDay();
  const [currentDay, lastStarted] = await Promise.all([nextGameDay(today), level === 3 ? null : getLastStartedDay()]);
  const day = currentDay ?? today;
  const cutoff = porraCutoff(level, lastStarted, today);
  const [games, lastDay] = await Promise.all([gamesOf(day), user ? previousGameDay(day) : Promise.resolve(null)]);
  const [current, last] = await Promise.all([
    quintetoDay(day, user, outcomesVisible(level, day, cutoff)),
    lastDay ? quintetoDay(lastDay, user, outcomesVisible(level, lastDay, cutoff)) : Promise.resolve(null),
  ]);
  // Cerrada, ya no se ficha a nadie: solo hacen falta los elegidos (que vienen con su nombre)
  const pool = current.closed ? [] : await poolOf(games);
  return { current, games, pool, last, now };
}

export type SaveStatus = { status: "ok"; picks: QuintetoPick[] } | { status: "closed" | "no-account" } | { status: "invalid"; reason: SlotProblem };

const REASONS: readonly SlotProblem[] = ["position", "cap", "sixth-cap", "repeated", "unknown"];

/** Guarda el quinteto entero (todo null lo borra). El cierre y las reglas los comprueba la base de datos con su hora. */
export async function saveLineup(user: string, day: string, lineup: Lineup): Promise<SaveStatus> {
  const raw = (await db("quinteto_save", { p_user: user, p_day: day, p_players: lineup })) as { status?: unknown; reason?: unknown; picks?: unknown } | null;
  if (raw?.status === "closed" || raw?.status === "no-account") return { status: raw.status };
  if (raw?.status === "invalid") return { status: "invalid", reason: REASONS.includes(raw.reason as SlotProblem) ? (raw.reason as SlotProblem) : "unknown" };
  if (raw?.status !== "ok") throw new Error("Respuesta no válida");
  return { status: "ok", picks: toQuintetoDay({ picks: raw.picks }, day, false).picks };
}
