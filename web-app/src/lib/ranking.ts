// Ranking de los Juegos (Tarea 8.6): el general de toda la app y las ligas privadas. Puro y sin dependencias de React
// (tests con `node --test`).
//
// Tarea 8.13: el **ranking general** es el de los puntos del Reto de esta temporada (los que dan la liga, `reto.ts`),
// guardados en cada cuenta (`accounts.elo`, que ya no es un ELO) y ordenados por `ranking_puntos` (`ranking.sql`). Lo de
// abajo (periodos, Porra y Quinteto) queda para las ligas privadas hasta que la Tarea 8.14 les dé sus propios retos.
//
// La tabla la calcula la base de datos (`backend-data/ranking.sql`) con las fechas y las reglas de aquí:
//   - Periodos: Hoy, Semana (de lunes a domingo), Mes y Temporada (desde el 1 de octubre, como el Reto). Los tres primeros
//     empiezan de cero; la temporada suma los 5 mejores días de cada semana (faltar un día no hunde a nadie). Los días
//     son los del reto (cambian a las 7:00 de España).
//   - Puntos de un día = los de sus cinco retos (60 + 20 × 4 como mucho) y los de la Porra (2 + 1 por partido) y el Quinteto
//     (1 por cada 5 de valoración) de esa noche.
//   - Empates: menos tiempo de respuesta (el de ¿Más o menos?, medido en el servidor), después quien llegó antes.
//   - Solo cuentan las partidas empezadas con la sesión abierta (decidido el 28-nov): con sesión hay una sola partida
//     por cuenta, reto y día (si se corta, se sigue donde iba), así que nadie puede quedarse con la mejor de varias. Lo
//     jugado sin cuenta pasa a ella para los puntos del Reto y la racha, pero no puntúa (`countsForRanking`).
// Los cinco retos no dependen de partidos; la Porra (Tarea 8.8, `porra.ts`) y el Quinteto (Tarea 8.9, `quinteto.ts`) sí: en
// los Niveles 1 y 2 sus puntos solo suman las jornadas anteriores a la última empezada ("antes de la jornada", como la
// clasificación) y al día solo en el Nivel 3 (`porraBefore` de cada tabla, que vale para los dos).
import { challengeStart, formatCountdown, type ChallengeResult } from "./games.ts";
import { ligaOf, retoSeason, storedPoints, type LigaId } from "./reto.ts";
import { addDays, formatDayMonth } from "./game-day.ts";
import { isOffensive, normalizeForFilter } from "./alias.ts";
import type { Piece, PieceId } from "./prizes.ts";
import type { LeagueGame, LeagueKind, RapidoGame } from "./liga-retos.ts";

export type PeriodId = "hoy" | "semana" | "mes" | "temporada";

export const PERIODS: readonly { id: PeriodId; label: string }[] = [
  { id: "hoy", label: "Hoy" },
  { id: "semana", label: "Semana" },
  { id: "mes", label: "Mes" },
  { id: "temporada", label: "Temporada" },
];

/** El que se ve al entrar: un mes da tiempo a remontar y no espera a nadie un año. */
export const DEFAULT_PERIOD: PeriodId = "mes";

export const isPeriod = (value: unknown): value is PeriodId => PERIODS.some((p) => p.id === value);

/** En la temporada, los mejores días de cada semana que suman. */
export const BEST_DAYS_PER_WEEK = 5;

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const noon = (day: string) => new Date(`${day}T12:00:00Z`);

/** El lunes de la semana de ese día. */
export function weekStart(day: string): string {
  return addDays(day, -((noon(day).getUTCDay() + 6) % 7));
}

/** El último día del mes de ese día. */
function monthEnd(day: string): string {
  const [y, m] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0, 12)).toISOString().slice(0, 10);
}

export type PeriodRange = {
  period: PeriodId;
  /** Primer día del periodo. */
  from: string;
  /** Hasta qué día cuenta (hoy: los días siguientes aún no tienen resultados). */
  to: string;
  /** Último día del periodo. */
  last: string;
  /** Solo los 5 mejores días de cada semana (la temporada). */
  best5: boolean;
};

/** Los días de un periodo, hasta `day` (el día del reto de hoy). */
export function periodRange(period: PeriodId, day: string): PeriodRange {
  switch (period) {
    case "hoy":
      return { period, from: day, to: day, last: day, best5: false };
    case "semana": {
      const from = weekStart(day);
      return { period, from, to: day, last: addDays(from, 6), best5: false };
    }
    case "mes":
      return { period, from: `${day.slice(0, 8)}01`, to: day, last: monthEnd(day), best5: false };
    case "temporada": {
      const season = retoSeason(day);
      return { period, from: `${season}-10-01`, to: day, last: `${season + 1}-09-30`, best5: true };
    }
  }
}

/** Cuándo cierra el periodo: las 7:00 del día siguiente al último. */
export const periodClosesAt = (range: PeriodRange): number => challengeStart(addDays(range.last, 1));

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "Hoy", "Semana del 23 al 29 nov", "Noviembre", "Temporada 2026-27". */
export function periodTitle(range: PeriodRange): string {
  switch (range.period) {
    case "hoy":
      return "Hoy";
    case "semana": {
      const sameMonth = range.from.slice(0, 7) === range.last.slice(0, 7);
      const from = sameMonth ? String(Number(range.from.slice(8))) : formatDayMonth(range.from, "short");
      return `Semana del ${from} al ${formatDayMonth(range.last, "short")}`;
    }
    case "mes": {
      const name = MONTHS[Number(range.from.slice(5, 7)) - 1];
      return name[0].toUpperCase() + name.slice(1);
    }
    case "temporada": {
      const season = Number(range.from.slice(0, 4));
      return `Temporada ${season}-${String((season + 1) % 100).padStart(2, "0")}`;
    }
  }
}

/** "Cierra en 3 h 12 min", "Cierra el domingo", "Quedan 5 días", "Último día". */
export function closesText(range: PeriodRange, now: number): string {
  const left = Math.round((noon(range.last).getTime() - noon(range.to).getTime()) / 86_400_000);
  if (range.period === "hoy" || left === 0) {
    const ms = periodClosesAt(range) - now;
    return ms > 0 && ms < 86_400_000 ? `Cierra en ${formatCountdown(ms)}` : "Último día";
  }
  if (range.period === "semana") return left === 1 ? "Cierra mañana" : "Cierra el domingo";
  if (range.period === "temporada") return `Hasta el ${formatDayMonth(range.last, "long")}`;
  return left === 1 ? "Cierra mañana" : `Quedan ${left} días`;
}

// ---------------------------------------------------------------------------------------------------------
// Puntos de un periodo (los mismos que suma `ranking.sql`)

type DayPoints = { day: string; points: number };

/** Los puntos de cada día (sus cinco retos), en orden. */
export function dayTotals(results: readonly Pick<ChallengeResult, "day" | "points">[], range: Pick<PeriodRange, "from" | "to">): DayPoints[] {
  const byDay = new Map<string, number>();
  for (const r of results) {
    if (!DAY.test(r.day) || r.day < range.from || r.day > range.to) continue;
    byDay.set(r.day, (byDay.get(r.day) ?? 0) + r.points);
  }
  return [...byDay].map(([day, points]) => ({ day, points })).sort((a, b) => (a.day < b.day ? -1 : 1));
}

/** Lo que suma un periodo: todos sus días o, en la temporada, los 5 mejores de cada semana. */
export function periodPoints(results: readonly Pick<ChallengeResult, "day" | "points">[], range: PeriodRange): number {
  const days = dayTotals(results, range);
  if (!range.best5) return days.reduce((sum, d) => sum + d.points, 0);
  const weeks = new Map<string, number[]>();
  for (const d of days) {
    const week = weekStart(d.day);
    weeks.set(week, [...(weeks.get(week) ?? []), d.points]);
  }
  let total = 0;
  for (const points of weeks.values()) total += points.sort((a, b) => b - a).slice(0, BEST_DAYS_PER_WEEK).reduce((s, p) => s + p, 0);
  return total;
}

// ---------------------------------------------------------------------------------------------------------
// Qué puntúa

/** Margen para apuntar un resultado tras el cierre del día (una partida empezada a las 6:55 acaba después de las 7:00). */
export const RANKING_GRACE_MS = 60 * 60_000;

/**
 * Si un resultado cuenta en el ranking: su partida se empezó con la sesión de esa cuenta abierta (lo dice el recibo,
 * firmado por el servidor del reto) y llega a la cuenta antes de que cierre su día (más el margen): lo que aparece días
 * después no cambia rankings ya cerrados (ni el campeón del día).
 */
export function countsForRanking({ receiptUser, user, day, at }: { receiptUser: string | undefined; user: string; day: string; at: number }): boolean {
  return receiptUser !== undefined && receiptUser === user && at < challengeStart(addDays(day, 1)) + RANKING_GRACE_MS;
}

// ---------------------------------------------------------------------------------------------------------
// Premios en juego (Tareas 8.7 y 8.15, `prizes.ts`: piezas propias, irrepetibles, con el alias grabado; pueden ganarlas
// las cuentas con una semana o más)

/** Ligas con premio: las de 5 o más. */
export const LEAGUE_PRIZE_MIN = 5;

export type Prize = { piece: "parque" | "espiral"; name: string; text: string };

/**
 * Lo que se lleva el ganador del periodo: en el general (la temporada), la Espiral para el podio; en una liga de 5 o
 * más, el Parqué para el 1.º de la semana y, en las de amigos, la Espiral para el 1.º de la temporada.
 */
export function prizeOf(period: PeriodId, league: { members: number; kind?: string } | null): Prize | null {
  if (!league) return period === "temporada" ? { piece: "espiral", name: "Espiral", text: "Espiral para el podio" } : null;
  if (league.members < LEAGUE_PRIZE_MIN) return null;
  if (period === "semana") return { piece: "parque", name: "Parqué", text: "Parqué para el 1.º de la semana" };
  if (period === "temporada" && league.kind !== "abierta") return { piece: "espiral", name: "Espiral", text: "Espiral para el 1.º" };
  return null;
}

// ---------------------------------------------------------------------------------------------------------
// Filas de la tabla

export type BoardRow = {
  /** Puesto (sin empates: el tiempo de respuesta los deshace). */
  rank: number;
  alias: string;
  points: number;
  /** Su liga por los puntos del Reto (Tarea 8.13: la calcula el servidor con los resultados de la cuenta). */
  liga: LigaId;
  /** Su mejor pieza (Tarea 8.7), junto al alias. */
  seal?: PieceId;
  me: boolean;
  /** En una liga (Tarea 8.14): cuántos de los 2 retos de hoy ha hecho (sin sus puntos hasta que juegues tú). */
  today?: number;
};

/** Los 2 retos de hoy de una liga (Tarea 8.14). */
export type LeagueSlotsToday = { rapido: RapidoGame; noche: LeagueGame };

/** Lo tuyo de hoy en una liga: si ya has hecho cada reto y sus puntos (los rápidos; la Porra y el Quinteto, al acabar la noche). */
export type MyToday = { rapido: boolean; noche: boolean; rapidoPoints: number | null; nochePoints: number | null };

export type BoardLeague = { code: string; name: string; members: number; kind: LeagueKind; month: string | null };

export type Board = {
  period: PeriodId;
  from: string;
  to: string;
  last: string;
  /** Personas en la tabla (en una liga, sus miembros). */
  total: number;
  /** Los primeros y, si estás, los de tu alrededor (en orden). */
  rows: BoardRow[];
  /** Tu sitio; null si no puntúas en este periodo (o sin sesión). */
  me: { rank: number; points: number; prior: number | null } | null;
  /** Sin cuenta: en qué puesto irías con tus puntos del dispositivo. */
  as: number | null;
  league: BoardLeague | null;
  /** En una liga (Tarea 8.14): sus 2 retos de hoy, lo tuyo de hoy y si lo de hoy de los demás aún no suma (no has jugado el rápido). */
  slots?: LeagueSlotsToday;
  mine?: MyToday | null;
  hidden?: boolean;
  /**
   * Tareas 8.8 y 8.9: la Porra y el Quinteto solo suman las jornadas anteriores a esta (Niveles 1 y 2: "antes de la jornada"); null = al día
   * (Nivel 3).
   */
  porraBefore: string | null;
};

export type Place = { rank: number | null; points: number; total: number };

/** El perfil público de un alias (al tocarlo en una tabla): nada más que esto. */
export type Profile = {
  alias: string;
  /** Mes de alta ("2026-11"): nada más exacto. */
  since: string;
  /** Puntos del Reto esta temporada y su liga (Tarea 8.13). */
  points: number;
  liga: LigaId;
  /** Días de racha (cualquier reto cuenta, como en la tuya). */
  streak: number;
  /** Su puesto en el ranking general (por puntos, esta temporada); sin puesto si aún no ha jugado el Reto esta temporada. */
  place: Place;
  /** Su vitrina (Tarea 8.7): las tres piezas que eligió (o sus tres mejores) y cuántas tiene. */
  showcase: Piece[];
  pieces: number;
};

export type MyLeague = {
  code: string;
  name: string;
  members: number;
  /** Tarea 8.14: de amigos o abierta (de un mes). */
  kind: LeagueKind;
  month: string | null;
  /** Tu puesto en su periodo principal: la temporada (las abiertas, el mes); null si aún no puntúas. */
  rank: number | null;
  points: number;
  leader: { alias: string; points: number } | null;
  /** Sus 2 retos de hoy y si ya los has hecho. */
  slots: LeagueSlotsToday | null;
  done: { rapido: boolean; noche: boolean };
};

/** "En Hoopmeter desde noviembre de 2026". */
export function sinceText(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return Number.isInteger(y) && m >= 1 && m <= 12 ? `En Hoopmeter desde ${MONTHS[m - 1]} de ${y}` : "";
}

/** "8 personas · vas 2.º" y "A 14 puntos del líder" (o "Vas líder"), para la lista de tus ligas. */
export function leagueLine(league: MyLeague): { status: string; detail: string } {
  const people = `${league.members.toLocaleString("es-ES")} ${league.members === 1 ? "persona" : "personas"}`;
  if (league.rank === null) return { status: people, detail: league.leader ? `Líder: @${league.leader.alias}` : "Aún no ha puntuado nadie" };
  const status = `${people} · vas ${rankText(league.rank)}`;
  if (league.rank === 1 || !league.leader) return { status, detail: "Vas líder" };
  const diff = league.leader.points - league.points;
  return { status, detail: diff <= 0 ? `Empatado con @${league.leader.alias}` : `A ${pointsText(diff)} del líder` };
}

/** Las filas para pintar: los primeros, "···" si hay hueco y tu alrededor. */
export function boardLines(rows: readonly BoardRow[]): (BoardRow | { gap: number })[] {
  const sorted = [...rows].sort((a, b) => a.rank - b.rank).filter((r, i, all) => i === 0 || all[i - 1].rank !== r.rank);
  const lines: (BoardRow | { gap: number })[] = [];
  for (const [i, row] of sorted.entries()) {
    if (i > 0 && row.rank > sorted[i - 1].rank + 1) lines.push({ gap: sorted[i - 1].rank });
    lines.push(row);
  }
  return lines;
}

/** "128.º". */
export const rankText = (n: number): string => `${n.toLocaleString("es-ES")}.º`;

const pointsText = (n: number) => `${n.toLocaleString("es-ES")} ${n === 1 ? "punto" : "puntos"}`;

/** "A 7 puntos de pasar a @base_tirador" (o el empate, que deshace el tiempo). */
export function gapText(mine: number, above: { alias: string; points: number }): string {
  const diff = above.points - mine;
  return diff <= 0 ? `Empatado con @${above.alias}: te gana por tiempo` : `A ${pointsText(diff)} de pasar a @${above.alias}`;
}

export type Movement = { kind: "up" | "down" | "same" | "new"; places: number };

/** Lo que has subido desde ayer: `prior` = tu puesto con lo de hasta ayer (null si aún no estabas). */
export function movementOf(prior: number | null, now: number): Movement {
  if (prior === null) return { kind: "new", places: 0 };
  return prior > now ? { kind: "up", places: prior - now } : prior < now ? { kind: "down", places: now - prior } : { kind: "same", places: 0 };
}

/** La liga de una cuenta por sus puntos guardados (con el reinicio de octubre si su último Reto es de otra temporada). */
export const ligaIdOf = (points: number, season: number | null, day: string): LigaId => ligaOf(storedPoints(points, season, day)).liga.id;

/** La temporada del ranking general de un día (2026 = del 1-oct-2026 al 30-sep-2027). */
export const rankingSeason = (day: string): number => retoSeason(day);

// ---------------------------------------------------------------------------------------------------------
// Ligas privadas: por enlace, con código secreto (nunca se listan)

/** Sin letras ni números que se confundan (ni I, ni O, ni 0, ni 1): 32 símbolos. */
export const LEAGUE_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
/** 12 símbolos = 60 bits: imposible de adivinar. */
export const LEAGUE_CODE_LENGTH = 12;
const LEAGUE_CODE = new RegExp(`^[${LEAGUE_CODE_ALPHABET}]{${LEAGUE_CODE_LENGTH}}$`);

/** La invitación pendiente mientras se entra con Google (sessionStorage: se borra al cerrar la pestaña). */
export const LEAGUE_INVITE_KEY = "hoopmeter:liga-invitacion";

export const MAX_LEAGUES = 10;
export const MAX_LEAGUE_MEMBERS = 100;

export const isLeagueCode = (value: unknown): value is string => typeof value === "string" && LEAGUE_CODE.test(value);

/** Un código nuevo a partir de 12 bytes al azar (256 es múltiplo de 32: todos los símbolos igual de probables). */
export function leagueCodeFrom(bytes: Uint8Array): string {
  if (bytes.length < LEAGUE_CODE_LENGTH) throw new Error("Faltan bytes");
  return Array.from(bytes.slice(0, LEAGUE_CODE_LENGTH), (b) => LEAGUE_CODE_ALPHABET[b & 31]).join("");
}

/** El código tal como lo pega o lo escribe la gente: el enlace entero, con guiones, espacios o en minúsculas. */
export function parseLeagueCode(input: string): string | null {
  const raw = input.includes("#") ? input.slice(input.lastIndexOf("#") + 1) : input;
  const code = raw.toUpperCase().replace(/[\s-]/g, "");
  return isLeagueCode(code) ? code : null;
}

/** "K7Q2-M9XW-PB4T": más fácil de dictar. */
export const formatLeagueCode = (code: string): string => code.match(/.{1,4}/g)?.join("-") ?? code;

/**
 * El enlace de la liga. El código va detrás de "#": el navegador nunca lo manda al servidor, así que no sale en los
 * registros ni en la analítica (que solo cuenta la ruta).
 */
export const leaguePath = (code: string): string => `/juegos/liga#${code}`;

export const LEAGUE_NAME_MIN = 3;
export const LEAGUE_NAME_MAX = 24;
const LEAGUE_NAME = /^[\p{L}\p{N} .'&-]+$/u;

export type LeagueNameCheck = { ok: true; name: string } | { ok: false; message: string };

/** Nombre de una liga ("Peña Basket"): letras, números y espacios, sin insultos y sin hacerse pasar por la app. */
export function checkLeagueName(input: string): LeagueNameCheck {
  const name = input.trim().replace(/\s+/g, " ");
  const length = [...name].length;
  if (length < LEAGUE_NAME_MIN) return { ok: false, message: `Mínimo ${LEAGUE_NAME_MIN} caracteres.` };
  if (length > LEAGUE_NAME_MAX) return { ok: false, message: `Máximo ${LEAGUE_NAME_MAX} caracteres.` };
  if (!LEAGUE_NAME.test(name) || !/\p{L}/u.test(name)) return { ok: false, message: "Solo letras, números y espacios." };
  const squashed = normalizeForFilter(name);
  if (squashed.includes("hoopmeter") || squashed === "nba") return { ok: false, message: "Ese nombre está reservado." };
  if (isOffensive(name)) return { ok: false, message: "Ese nombre no está permitido. Prueba con otro." };
  return { ok: true, name };
}
