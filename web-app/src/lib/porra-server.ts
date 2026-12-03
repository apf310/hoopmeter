// La Porra en el servidor (Tarea 8.8): qué jornada se juega, la porra de cada uno y guardar una elección, con las funciones
// de `backend-data/porra.sql`. Solo servidor.
//
// Qué jornada: la primera con partidos desde la de hoy (fecha de Nueva York: de madrugada en España sigue siendo la de la
// noche). La anterior con partidos es "tu porra de anoche". Cómo acabaron sus partidos solo se pide a la base de datos si
// ese nivel puede verlo (`outcomesVisible`): en los Niveles 1 y 2, nunca la jornada que se está jugando ni la última.
import { callGameDb, gameSecret } from "./game-runs";
import { addDays, gameDayOf, gameDayUtcRange, todayGameDay } from "./game-day";
import { outcomesVisible, porraCutoff, toPorraDay, type Band, type PorraCounts, type PorraDay, type PorraPick } from "./porra";
import { getLastStartedDay } from "./queries";
import type { SpoilerLevel } from "./spoilers";
import { getSupabase } from "./supabase";

const db = (name: string, args: Record<string, unknown>) => callGameDb(name, { p_secret: gameSecret(), ...args });

/** Hasta dónde se mira para buscar la jornada siguiente o la anterior (parones del All-Star, verano…). */
const LOOK_DAYS = 14;

/** La primera jornada con partidos desde `from` (o null si no hay ninguna en dos semanas). */
export async function nextGameDay(from: string): Promise<string | null> {
  const { data, error } = await getSupabase()
    .from("games")
    .select("game_datetime_utc")
    .gte("game_datetime_utc", gameDayUtcRange(from).from)
    .lt("game_datetime_utc", gameDayUtcRange(addDays(from, LOOK_DAYS)).to)
    .order("game_datetime_utc", { ascending: true })
    .limit(30);
  if (error) throw new Error(`Calendario: ${error.message}`);
  const days = (data as { game_datetime_utc: string }[]).map((g) => gameDayOf(g.game_datetime_utc)).filter((d) => d >= from);
  return days[0] ?? null;
}

/** La última jornada con partidos antes de `before` (o null). */
export async function previousGameDay(before: string): Promise<string | null> {
  const { data, error } = await getSupabase()
    .from("games")
    .select("game_datetime_utc")
    .lt("game_datetime_utc", gameDayUtcRange(before).to)
    .gte("game_datetime_utc", gameDayUtcRange(addDays(before, -LOOK_DAYS)).from)
    .order("game_datetime_utc", { ascending: false })
    .limit(30);
  if (error) throw new Error(`Calendario: ${error.message}`);
  const days = (data as { game_datetime_utc: string }[]).map((g) => gameDayOf(g.game_datetime_utc)).filter((d) => d < before);
  return days[0] ?? null;
}

async function porraDay(day: string, user: string | null, outcomes: boolean): Promise<PorraDay> {
  return toPorraDay(await db("porra_day", { p_user: user, p_day: day, p_outcomes: outcomes }), day, outcomes);
}

export type PorraView = {
  /** La jornada que se juega ahora. */
  current: PorraDay;
  /** Con sesión: la jornada anterior con partidos ("tu porra de anoche"); null sin sesión o si no la hay. */
  last: PorraDay | null;
  /** Hora del servidor al responder (la cuenta atrás la ajusta a ella). */
  now: number;
};

/**
 * La porra de ahora y la de la jornada anterior para ese nivel de spoilers. Sin `user`, solo la de ahora (sin cuenta no se
 * juega: es la previa, con los porcentajes de los partidos ya cerrados).
 */
export async function getPorra({ user, level, now = Date.now() }: { user: string | null; level: SpoilerLevel; now?: number }): Promise<PorraView> {
  const today = todayGameDay();
  const [currentDay, lastStarted] = await Promise.all([nextGameDay(today), level === 3 ? null : getLastStartedDay()]);
  const day = currentDay ?? today;
  const cutoff = porraCutoff(level, lastStarted, today);
  const lastDay = user ? await previousGameDay(day) : null;
  const [current, last] = await Promise.all([
    porraDay(day, user, outcomesVisible(level, day, cutoff)),
    lastDay ? porraDay(lastDay, user, outcomesVisible(level, lastDay, cutoff)) : Promise.resolve(null),
  ]);
  return { current, last, now };
}

/** Hasta qué jornada (sin incluirla) suma la Porra en el ranking de ese nivel (null = todas, Nivel 3). */
export async function porraCutoffFor(level: SpoilerLevel): Promise<string | null> {
  if (level === 3) return null;
  return porraCutoff(level, await getLastStartedDay(), todayGameDay());
}

export type PickStatus =
  | { status: "ok"; mine: PorraPick | null; counts: PorraCounts | null }
  | { status: "closed" | "not-found" | "no-account" };

const count = (value: unknown) => (Number.isInteger(value) && (value as number) >= 0 ? (value as number) : 0);

/** Guarda (o borra, sin ganador ni franja) una elección. El cierre lo decide la base de datos con su hora. */
export async function savePick(user: string, game: string, winner: number | null, band: Band | null): Promise<PickStatus> {
  const raw = (await db("porra_pick", { p_user: user, p_game: game, p_winner: winner, p_band: band })) as {
    status?: unknown;
    mine?: { winner?: unknown; band?: unknown } | null;
    counts?: Record<string, unknown> | null;
  } | null;
  if (raw?.status === "closed" || raw?.status === "not-found" || raw?.status === "no-account") return { status: raw.status };
  if (raw?.status !== "ok") throw new Error("Respuesta no válida");
  const c = raw.counts;
  return {
    status: "ok",
    mine: raw.mine ? { winner: winner, band } : null,
    counts: c ? { n: count(c.n), home: count(c.home), away: count(c.away), alta: count(c.alta), media: count(c.media), baja: count(c.baja) } : null,
  };
}
