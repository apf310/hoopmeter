// Ranking general de los Juegos (Tareas 8.6, 8.13 y 8.18). Puro y sin dependencias de React (tests con `node --test`).
//
// El ranking ordena a todo Hoopmeter por los **puntos del Reto de esta temporada** (los que dan la liga, `reto.ts`),
// guardados en cada cuenta (`accounts.elo`, que ya no es un ELO) y ordenados por `ranking_puntos` (`ranking.sql`):
//   - Temporada del 1 de octubre al 30 de septiembre, como el Reto. Quien aún no ha jugado el Reto esta temporada no sale.
//   - Empates (Tarea 8.18): a igualdad de puntos, va delante quien llegó antes a ellos (`accounts.elo_at`, cuándo
//     cambiaron por última vez), nunca el orden alfabético.
//   - Solo cuentan las partidas empezadas con la sesión abierta (decidido el 28-nov): con sesión hay una sola partida
//     por cuenta, reto y día (si se corta, se sigue donde iba), así que nadie puede quedarse con la mejor de varias. Lo
//     jugado sin cuenta pasa a ella para los puntos del Reto y la racha, pero no puntúa (`countsForRanking`).
// El Reto no depende de partidos: el ranking es igual en los tres niveles de spoilers.
// Tarea 8.18: fuera las ligas privadas y abiertas, la Porra y el Quinteto (con los periodos hoy, semana y mes de las
// ligas). Su código vuelve del historial de git (commit 3e7ddfd, el último con ellas) y sus tablas siguen en la base de datos.
import { challengeStart } from "./games.ts";
import { LIGAS, ligaOf, retoSeason, storedPoints, type LigaId } from "./reto.ts";
import { addDays, formatDayMonth } from "./game-day.ts";
import type { Piece, PieceId } from "./prizes.ts";

// ---------------------------------------------------------------------------------------------------------
// La temporada

/** La temporada del ranking general de un día (2026 = del 1-oct-2026 al 30-sep-2027). */
export const rankingSeason = (day: string): number => retoSeason(day);

export type SeasonRange = { season: number; from: string; last: string };

/** Primer y último día de la temporada de un día. */
export function seasonRange(day: string): SeasonRange {
  const season = rankingSeason(day);
  return { season, from: `${season}-10-01`, last: `${season + 1}-09-30` };
}

/** "Temporada 2026-27". */
export const seasonTitle = (season: number): string => `Temporada ${season}-${String((season + 1) % 100).padStart(2, "0")}`;

/** "Hasta el 30 de septiembre" (el último día de la temporada; cierra a las 7:00 del 1 de octubre). */
export const seasonClosesText = (range: SeasonRange): string => `Hasta el ${formatDayMonth(range.last, "long")}`;

// ---------------------------------------------------------------------------------------------------------
// Qué puntúa

/** Margen para apuntar un resultado tras el cierre del día (una partida empezada a las 6:55 acaba después de las 7:00). */
export const RANKING_GRACE_MS = 60 * 60_000;

/**
 * Si un resultado cuenta en el ranking: su partida se empezó con la sesión de esa cuenta abierta (lo dice el recibo,
 * firmado por el servidor del reto) y llega a la cuenta antes de que cierre su día (más el margen).
 */
export function countsForRanking({ receiptUser, user, day, at }: { receiptUser: string | undefined; user: string; day: string; at: number }): boolean {
  return receiptUser !== undefined && receiptUser === user && at < challengeStart(addDays(day, 1)) + RANKING_GRACE_MS;
}

// ---------------------------------------------------------------------------------------------------------
// La tabla

/** Cuántos primeros trae la tabla (el podio y los mejores) y cuántos por encima y por debajo de ti. */
export const BOARD_TOP = 20;
export const BOARD_AROUND = 2;
/** El podio: los 3 primeros (y la Espiral de la temporada, Tarea 8.15). */
export const PODIUM_SIZE = 3;

export type BoardRow = {
  /** Puesto (sin empates: a igualdad de puntos, quien llegó antes). */
  rank: number;
  alias: string;
  points: number;
  /** Su liga por los puntos del Reto (la calcula el servidor con los resultados de la cuenta). */
  liga: LigaId;
  /** Su mejor pieza (Tarea 8.7), junto al alias. */
  seal?: PieceId;
  /** Su imagen de perfil (Tarea 8.22, `lib/avatars.ts`): null = la inicial del alias. */
  avatar: string | null;
  me: boolean;
};

export type Board = {
  /** La temporada (2026 = la 2026-27), su primer y su último día. */
  season: number;
  from: string;
  last: string;
  /** Personas en la tabla (las que han jugado el Reto esta temporada con su cuenta). */
  total: number;
  /** Los primeros y, si estás, los de tu alrededor (en orden). */
  rows: BoardRow[];
  /** Tu sitio; null si aún no puntúas esta temporada (o sin sesión). */
  me: { rank: number; points: number } | null;
  /** Sin cuenta: en qué puesto irías con tus puntos del dispositivo. */
  as: number | null;
};

export type BoardLine = BoardRow | { gap: number };

/**
 * La tabla para pintar: el podio (los 3 primeros) y debajo el resto, con "···" donde hay hueco hasta tu alrededor. Sin
 * filas repetidas (si estás entre los primeros, tu alrededor ya va dentro).
 */
export function boardSections(rows: readonly BoardRow[]): { podium: BoardRow[]; lines: BoardLine[] } {
  const sorted = [...rows].sort((a, b) => a.rank - b.rank).filter((r, i, all) => i === 0 || all[i - 1].rank !== r.rank);
  const podium = sorted.filter((r) => r.rank <= PODIUM_SIZE);
  const lines: BoardLine[] = [];
  let previous = podium.at(-1)?.rank ?? 0;
  for (const row of sorted.filter((r) => r.rank > PODIUM_SIZE)) {
    if (row.rank > previous + 1) lines.push({ gap: previous });
    lines.push(row);
    previous = row.rank;
  }
  return { podium, lines };
}

/** "128.º". */
export const rankText = (n: number): string => `${n.toLocaleString("es-ES")}.º`;

const pointsText = (n: number) => `${n.toLocaleString("es-ES")} ${n === 1 ? "punto" : "puntos"}`;

/** "A 7 puntos de pasar a @base_tirador" (o el empate: va delante quien llegó antes). */
export function gapText(mine: number, above: { alias: string; points: number }): string {
  const diff = above.points - mine;
  return diff <= 0 ? `Empatado con @${above.alias}, que llegó antes` : `A ${pointsText(diff)} de pasar a @${above.alias}`;
}

/** "12 compiten" ("1 persona compite"). */
export const crowdText = (total: number): string => (total === 1 ? "1 persona compite" : `${total.toLocaleString("es-ES")} compiten`);

/** Lo que resta fallar en cada liga: "−5 en Barrio y Amateur, −10 en Universidad y Profesional…". */
export function failText(): string {
  const groups: { fail: number; names: string[] }[] = [];
  for (const liga of LIGAS) {
    const last = groups.at(-1);
    if (last?.fail === liga.fail) last.names.push(liga.name);
    else groups.push({ fail: liga.fail, names: [liga.name] });
  }
  const parts = groups.map((g) => `−${g.fail} en ${g.names.length > 1 ? `${g.names.slice(0, -1).join(", ")} y ${g.names.at(-1)}` : g.names[0]}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} y ${parts.at(-1)}` : parts[0];
}

// ---------------------------------------------------------------------------------------------------------
// Perfil público de un alias (al tocarlo en la tabla)

export type Place = { rank: number | null; points: number; total: number };

/** El perfil público de un alias: nada más que esto. */
export type Profile = {
  alias: string;
  /** Su imagen (Tarea 8.22): null = la inicial del alias. */
  avatar: string | null;
  /** Mes de alta ("2026-11"): nada más exacto. */
  since: string;
  /** Puntos del Reto esta temporada y su liga. */
  points: number;
  liga: LigaId;
  /** Días de racha (cualquier reto cuenta, como en la tuya). */
  streak: number;
  /** Su puesto en el ranking general (esta temporada); sin puesto si aún no ha jugado el Reto esta temporada. */
  place: Place;
  /** Su vitrina (Tarea 8.7): las tres piezas que eligió (o sus tres mejores) y cuántas tiene. */
  showcase: Piece[];
  pieces: number;
};

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "En Hoopmeter desde noviembre de 2026". */
export function sinceText(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return Number.isInteger(y) && m >= 1 && m <= 12 ? `En Hoopmeter desde ${MONTHS[m - 1]} de ${y}` : "";
}

/** La liga de una cuenta por sus puntos guardados (con el reinicio de octubre si su último Reto es de otra temporada). */
export const ligaIdOf = (points: number, season: number | null, day: string): LigaId => ligaOf(storedPoints(points, season, day)).liga.id;
