// Premios de los Juegos (Tarea 8.7, rehechos en la 8.15): cinco piezas 3D propias e irrepetibles, con el alias y la
// fecha grabados y el dibujo sacado de los resultados de quien la gana. Puro y sin dependencias de React (tests con
// `node --test`); el reparto está en `backend-data/premios.sql` y el 3D en `components/prizes/`.
//
//   Parqué     semana     el campeón de la semana de cada liga privada de 5 o más (también las abiertas). Tarea 8.18:
//                         ya no se reparte (fuera las ligas); las que se ganaron se siguen viendo
//   Espiral    temporada  el podio del ranking general (puntos del Reto). La de una liga con amigos (de acero) tampoco
//                         se reparte desde la Tarea 8.18
//   Cancha     liga       el diorama de una liga del Reto, la primera vez que llegas en cada temporada
//   Fundador   lanzamiento las 500 primeras cuentas, numeradas por orden de alta
//   Constancia racha      30 y 100 días seguidos, una vez por temporada cada una
//
// La Espiral pueden ganarla las cuentas con una semana o más al cierre de la temporada (si el primero no la tiene, pasa
// al siguiente). Desde la Porra (Tarea 8.8), cada periodo se reparte 48 h después de cerrar: para entonces
// ya ha empezado la jornada siguiente y nada destripa la Porra de una noche. Por eso las piezas se ven igual en los
// tres niveles de spoilers.
import { formatPoints, isLigaId, LIGAS, ligaIndexOf, ligaWithId, puntosOf, retoSeason, type Liga, type RetoResult } from "./reto.ts";
import { addDays } from "./game-day.ts";
import { CHALLENGES, streakOf, type ChallengeResult } from "./games.ts";

export type PieceId = "parque" | "espiral" | "cancha" | "fundador" | "constancia";

export type PieceInfo = {
  id: PieceId;
  name: string;
  /** Cuándo se gana. */
  when: string;
  who: string;
  rare: string;
  /** Brillo del fondo detrás de la pieza. */
  glow: string;
  /** Color del dibujo plano (sello y miniatura sin 3D). */
  color: string;
};

export const PIECES: Readonly<Record<PieceId, PieceInfo>> = {
  parque: { id: "parque", name: "Parqué", when: "Semana", who: "El campeón de la semana de una liga privada (ya no se reparte)", rare: "Una por liga y semana", glow: "rgba(245,195,92,.26)", color: "#fcd34d" },
  espiral: { id: "espiral", name: "Espiral", when: "Temporada", who: "El podio de la temporada en el ranking general", rare: "La de oro, una sola al año", glow: "rgba(249,115,22,.3)", color: "#fb923c" },
  cancha: { id: "cancha", name: "Cancha", when: "Liga", who: "Quien llega a una liga del Reto (la primera vez cada temporada)", rare: "Una por liga y temporada", glow: "rgba(134,239,172,.26)", color: "#86efac" },
  fundador: { id: "fundador", name: "Fundador", when: "Lanzamiento", who: "Las 500 primeras cuentas", rare: "500 numeradas", glow: "rgba(45,212,191,.22)", color: "#5eead4" },
  constancia: { id: "constancia", name: "Constancia", when: "Racha", who: "Quien juega 30 o 100 días seguidos", rare: "Abierta a todos", glow: "rgba(255,106,19,.3)", color: "#fdba74" },
};

/** Las piezas en el orden en que se explican. */
export const PIECE_IDS = Object.keys(PIECES) as PieceId[];
/** Las que aún se reparten (Tarea 8.18: el Parqué era de las ligas privadas). */
export const AWARDED_PIECES: readonly PieceId[] = PIECE_IDS.filter((id) => id !== "parque");
export const isPieceId = (value: unknown): value is PieceId => typeof value === "string" && value in PIECES;

/** La Espiral (y antes el Parqué): pueden ganarla las cuentas con una semana o más al cierre del periodo. */
export const MIN_ACCOUNT_DAYS = 7;
export const FOUNDERS = 500;
export const STREAK_TARGETS = [30, 100] as const;
export type StreakTarget = (typeof STREAK_TARGETS)[number];

/** Lo más que se saca en un día: el Reto (20) o los 2 retos de una liga (10 cada uno). La escala de las tablas del Parqué y la cinta de la Espiral. */
export const DAY_MAX = 20;

// ---------------------------------------------------------------------------------------------------------
// Una pieza ganada (tal como la devuelve premios.sql: nunca el usuario ni la liga, solo lo grabado y su dibujo)

export type Piece = {
  id: string;
  piece: PieceId;
  /** Semana (su lunes) "2026-11-30", temporada "2026", "fundador", Constancia "2026:30" o cancha "2026:mvp". */
  period: string;
  /** Puesto (1-3); en Fundador, su número; en la cancha, la liga (1 = Amateur … 7 = GOAT). */
  place: number;
  /** El alias grabado: el que tenía al ganarla. */
  alias: string;
  /** El nombre de la liga privada, en el Parqué y en la Espiral de una liga. */
  league: string | null;
  points: number | null;
  data: Record<string, unknown>;
  awardedAt: string;
  /** Solo en las tuyas: si ya la has visto (la entrega con foco sale una vez). */
  seen?: boolean;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const int = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) ? value : null);

/** Una fila de premios.sql como pieza; null si no es válida. */
export function parsePiece(row: unknown): Piece | null {
  const r = (row ?? {}) as Record<string, unknown>;
  const place = int(r.place);
  if (typeof r.id !== "string" || !UUID.test(r.id) || !isPieceId(r.piece) || typeof r.period !== "string" || place === null || typeof r.alias !== "string") return null;
  return {
    id: r.id,
    piece: r.piece,
    period: r.period,
    place,
    alias: r.alias,
    league: typeof r.league === "string" && r.league ? r.league : null,
    points: int(r.points),
    data: r.data && typeof r.data === "object" && !Array.isArray(r.data) ? (r.data as Record<string, unknown>) : {},
    awardedAt: typeof r.awarded_at === "string" ? r.awarded_at : typeof r.awardedAt === "string" ? r.awardedAt : "",
    ...(typeof r.seen === "boolean" ? { seen: r.seen } : {}),
  };
}

export const parsePieces = (rows: unknown): Piece[] => (Array.isArray(rows) ? rows.map(parsePiece).filter((p) => p !== null) : []);

/** En Constancia, los días de la racha (30 o 100). */
export const streakTargetOf = (p: Pick<Piece, "piece" | "data">): number => (p.piece === "constancia" ? (int(p.data.target) ?? 30) : 0);

/** En la cancha, su liga del Reto (por el dato grabado o, si no, por el puesto). */
export function canchaLiga(p: Pick<Piece, "piece" | "place" | "data">): Liga {
  if (isLigaId(p.data.liga)) return ligaWithId(p.data.liga);
  return LIGAS[Math.min(LIGAS.length - 1, Math.max(1, p.place))];
}

/** Color y brillo de una pieza: los de la pieza o, en la cancha, los de su liga. */
export function pieceLook(p: Pick<Piece, "piece" | "place" | "data">): { color: string; glow: string } {
  if (p.piece !== "cancha") return { color: PIECES[p.piece].color, glow: PIECES[p.piece].glow };
  const { color } = canchaLiga(p);
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return { color, glow: `rgba(${r},${g},${b},.3)` };
}

// ---------------------------------------------------------------------------------------------------------
// Orden: el sello del ranking y la vitrina por defecto (el mismo que `private.prize_rank` en premios.sql)

/** Cuanto menor, mejor pieza: Espiral general, canchas de MVP a GOAT, Espiral de liga, Parqué, el resto de canchas… */
export function pieceRank(p: Pick<Piece, "piece" | "place" | "league" | "data">): number {
  switch (p.piece) {
    case "espiral":
      return p.league ? 10 : p.place;
    case "cancha":
      return p.place >= 5 ? 12 - p.place : 29 - p.place;
    case "parque":
      return 20;
    case "constancia":
      return streakTargetOf(p) >= 100 ? 50 : 70;
    case "fundador":
      return 60;
  }
}

const byRank = (a: Piece, b: Piece) => pieceRank(a) - pieceRank(b) || (a.awardedAt < b.awardedAt ? 1 : a.awardedAt > b.awardedAt ? -1 : 0);

/** El sello junto al alias en el ranking: su mejor pieza. */
export const bestPiece = (pieces: readonly Piece[]): Piece | null => [...pieces].sort(byRank)[0] ?? null;

export const SHOWCASE_SIZE = 3;

/** La vitrina del perfil público: las que eligió (en su orden) o, si no eligió, sus tres mejores. */
export function showcaseOf(pieces: readonly Piece[], chosen: readonly string[] | null): Piece[] {
  const picked = (chosen ?? []).map((id) => pieces.find((p) => p.id === id)).filter((p) => p !== undefined);
  return (picked.length > 0 ? picked : [...pieces].sort(byRank)).slice(0, SHOWCASE_SIZE);
}

/** Elegir o quitar una pieza de la vitrina (como mucho tres; al llenarla, la nueva sustituye a la última). */
export function toggleShowcase(current: readonly string[], id: string): string[] {
  if (current.includes(id)) return current.filter((x) => x !== id);
  return [...current.slice(0, SHOWCASE_SIZE - 1), id];
}

// ---------------------------------------------------------------------------------------------------------
// Textos

const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** "1 dic 2026". */
function dayText(day: string): string {
  if (!DAY.test(day)) return "";
  const [y, m, d] = day.split("-").map(Number);
  return `${d} ${MONTHS_SHORT[m - 1]} ${y}`;
}

/** "Semana del 30 nov al 6 dic". */
function weekText(monday: string): string {
  if (!DAY.test(monday)) return "";
  const sunday = addDays(monday, 6);
  const [, m1, d1] = monday.split("-").map(Number);
  const [, m2, d2] = sunday.split("-").map(Number);
  return m1 === m2 ? `Semana del ${d1} al ${d2} ${MONTHS_SHORT[m2 - 1]}` : `Semana del ${d1} ${MONTHS_SHORT[m1 - 1]} al ${d2} ${MONTHS_SHORT[m2 - 1]}`;
}

/** "2026-27". */
export const seasonText = (season: number): string => `${season}-${String((season + 1) % 100).padStart(2, "0")}`;

const seasonOfPeriod = (period: string): number => Number(period.split(":")[0]);

const PLACE_NAME = ["Campeón", "Subcampeón", "Tercero"];

/** "Campeón de la semana", "Subcampeón de la temporada", "Liga MVP", "Miembro fundador", "30 días seguidos". */
export function pieceTitle(p: Pick<Piece, "piece" | "place" | "league" | "data">): string {
  const who = PLACE_NAME[p.place - 1] ?? "Campeón";
  switch (p.piece) {
    case "parque":
      return "Campeón de la semana";
    case "espiral":
      return p.league ? "Campeón de la temporada" : `${who} de la temporada`;
    case "cancha":
      return `Liga ${canchaLiga(p).name}`;
    case "fundador":
      return "Miembro fundador";
    case "constancia":
      return `${streakTargetOf(p)} días seguidos`;
  }
}

const canchaDay = (p: Pick<Piece, "data">): string => (typeof p.data.day === "string" ? dayText(p.data.day) : "");

/** Cuándo se ganó: "Semana del 30 nov al 6 dic", "Temporada 2026-27", "14 dic 2026", "N.º 7 de 500". */
export function pieceWhen(p: Pick<Piece, "piece" | "period" | "place" | "data">): string {
  switch (p.piece) {
    case "parque":
      return weekText(p.period);
    case "cancha":
      return canchaDay(p) || `Temporada ${seasonText(seasonOfPeriod(p.period))}`;
    case "espiral":
    case "constancia":
      return `Temporada ${seasonText(seasonOfPeriod(p.period))}`;
    case "fundador":
      return `N.º ${p.place} de ${FOUNDERS}`;
  }
}

/** Las tres líneas grabadas en la peana: qué, quién y cuándo. */
export function engraving(p: Piece): [string, string, string] {
  const alias = `@${p.alias.toUpperCase()}`;
  const up = (text: string) => text.toUpperCase();
  const season = seasonText(seasonOfPeriod(p.period));
  switch (p.piece) {
    case "parque":
      return [p.league ? `CAMPEÓN · ${up(p.league)}` : "CAMPEÓN DE LA SEMANA", alias, up(weekText(p.period))];
    case "espiral":
      if (p.league) return [`CAMPEÓN · ${up(p.league)}`, alias, `TEMPORADA ${season}`];
      return [up(pieceTitle(p)), alias, p.place === 1 ? `${season} · ÚNICA EN TODO HOOPMETER` : `TEMPORADA ${season} · ${p.place} DE 3`];
    case "cancha":
      return [up(pieceTitle(p)), alias, [up(canchaDay(p)), season].filter(Boolean).join(" · ")];
    case "fundador":
      return ["MIEMBRO FUNDADOR", alias, `N.º ${String(p.place).padStart(3, "0")} DE ${FOUNDERS}`];
    case "constancia":
      return [`${streakTargetOf(p)} DÍAS SEGUIDOS`, alias, `CONSTANCIA · ${season}`];
  }
}

/** Nombre del archivo al compartirla ("parque-triple_23-2026-11-30"). */
export const pieceFileName = (p: Piece): string => `${p.piece}-${p.alias.toLowerCase()}-${p.period.replace(":", "-")}`;

// ---------------------------------------------------------------------------------------------------------
// Con lo que se dibuja cada pieza (normalizado: el 3D solo dibuja)

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const numbers = (value: unknown): number[] => (Array.isArray(value) ? value.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : 0)) : []);

/** Los puntos de cada día (Parqué: 7; Espiral: los de la temporada), de 0 a 1. */
export function dayShares(data: Record<string, unknown>, length?: number): number[] {
  const days = numbers(data.days).map((p) => clamp01(p / DAY_MAX));
  if (length === undefined) return days;
  return Array.from({ length }, (_, i) => days[i] ?? 0);
}

/**
 * Espiral: la forma de cada día de la temporada (media de la última semana, para que la cinta se abra en las buenas
 * rachas y se cierre en las malas). 0 = día sin jugar (una muesca).
 */
export function seasonForm(data: Record<string, unknown>): number[] {
  const days = dayShares(data);
  return days.map((v, i) => {
    if (v === 0) return 0;
    const week = days.slice(Math.max(0, i - 6), i + 1);
    return Math.max(0.08, week.reduce((s, x) => s + x, 0) / week.length);
  });
}

/** Retos que se pueden jugar al día: la marca más alta de la Constancia (cada marca de la corona, un día de la racha;
 * 0 = lo salvó un escudo). */
export const STREAK_MAX_MARK = CHALLENGES.length;

export const streakMarks = (data: Record<string, unknown>): number[] => numbers(data.days).map((n) => Math.max(0, Math.min(STREAK_MAX_MARK, Math.round(n))));

/** Un número estable por pieza para los detalles que no salen de los resultados (inclinación de los cristales…). */
export function pieceSeed(text: string): number {
  let h = 2166136261;
  for (const ch of text) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return h >>> 0;
}

/** Qué significa el dibujo de la pieza (debajo del visor). */
export function pieceFacts(p: Piece): string[] {
  switch (p.piece) {
    case "parque":
      return [
        "Siete tablas, una por día: sobresalen más cuantos más puntos en la liga",
        "La marca incrustada es la puntuación de ese día",
        p.league ? `Campeón de la semana en ${p.league}` : "Campeón de la semana",
      ];
    case "espiral":
      return [
        "Una cinta con una muesca por cada día de la temporada",
        "Se abre en las buenas rachas y se cierra en las malas",
        p.league ? `Acero: campeón de la temporada en ${p.league}` : p.place === 1 ? "La de oro, con el balón dentro: una sola al año" : "Plata o bronce: el podio de la temporada",
      ];
    case "cancha": {
      const liga = canchaLiga(p);
      return [
        `La cancha de la liga ${liga.name}, dentro del cristal`,
        p.points !== null ? `Llegaste con ${formatPoints(p.points)} puntos del Reto` : "La primera vez que llegaste esta temporada",
        "Una por liga y temporada: en octubre, a por ella otra vez",
      ];
    }
    case "fundador":
      return [`Número ${p.place} de ${FOUNDERS}, por orden de llegada`, "La pista está dentro del cristal: al girar se separa en dos", `Al llegar a ${FOUNDERS}, se cierra para siempre`];
    case "constancia": {
      const marks = streakMarks(p.data);
      const saved = marks.filter((m) => m === 0).length;
      return [
        `${streakTargetOf(p)} de las 100 marcas de la corona, encendidas: más altas cuantos más retos jugaste ese día`,
        saved > 0 ? `${saved} ${saved === 1 ? "día lo salvó un escudo" : "días los salvaron los escudos"} (las marcas bajas)` : "Sin gastar ni un escudo",
        streakTargetOf(p) >= 100 ? "Cien días: corona de oro y costuras doradas" : "A los 100 días, corona de oro y costuras doradas",
      ];
    }
  }
}

// ---------------------------------------------------------------------------------------------------------
// Constancia: la da el servidor al ver la racha de la cuenta (la misma que ve el usuario: `streakOf`)

/** Los días de la racha actual, del primero a hoy (o ayer): los jugados y los que salvó un escudo. */
export function streakSpan(playedDays: Iterable<string>, today: string): string[] {
  const played = new Set([...playedDays].filter((d) => DAY.test(d) && d <= today));
  const streak = streakOf(played, today);
  if (streak.days === 0) return [];
  const saved = new Set(streak.saved);
  const span: string[] = [];
  let count = 0;
  for (let day = played.has(today) ? today : addDays(today, -1); count < streak.days; day = addDays(day, -1)) {
    if (played.has(day)) count += 1;
    else if (!saved.has(day)) break;
    span.push(day);
  }
  return span.reverse();
}

export type StreakPrize = { target: StreakTarget; season: number; data: { from: string; days: number[] } };

/**
 * Las Constancias que da la racha actual: para cada objetivo alcanzado, sus días hasta el que lo cumplió (cuántos retos
 * se jugaron cada uno; 0 = lo salvó un escudo) y la temporada de ese día (una por temporada de cada).
 */
export function streakPrizes(results: readonly Pick<ChallengeResult, "day" | "game">[], today: string): StreakPrize[] {
  const games = new Map<string, Set<string>>();
  for (const r of results) {
    if (!DAY.test(r.day) || r.day > today) continue;
    games.set(r.day, (games.get(r.day) ?? new Set()).add(r.game));
  }
  const span = streakSpan(games.keys(), today);
  const out: StreakPrize[] = [];
  for (const target of STREAK_TARGETS) {
    let count = 0;
    for (const [i, day] of span.entries()) {
      if (games.has(day)) count += 1;
      if (count === target) {
        const days = span.slice(0, i + 1);
        out.push({ target, season: retoSeason(day), data: { from: days[0], days: days.map((d) => games.get(d)?.size ?? 0) } });
        break;
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Cancha y temporadas: las da el servidor con los puntos del Reto de la cuenta (los mismos que ve el usuario: `puntosOf`)

export type CanchaPrize = { season: number; /** 1 = Amateur … 7 = GOAT. */ tier: number; day: string; points: number };

/**
 * Las canchas que dan los Retos de la cuenta: cada vez que sube a una liga, la primera de esa temporada (con el día y los
 * puntos con que llegó). La liga en la que empieza la temporada tras el reinicio de octubre no cuenta: hay que subir.
 */
export function canchaPrizes(results: readonly RetoResult[]): CanchaPrize[] {
  const out: CanchaPrize[] = [];
  const seen = new Set<string>();
  for (const e of puntosOf(results).entries) {
    const from = ligaIndexOf(e.before);
    const to = ligaIndexOf(e.after);
    if (to <= from) continue;
    const season = retoSeason(e.day);
    // Solo se sube de una en una (+20 como mucho), pero por si acaso, cada liga que se cruza
    for (let tier = from + 1; tier <= to; tier++) {
      const key = `${season}|${tier}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ season, tier, day: e.day, points: e.after });
    }
  }
  return out;
}

/** Los puntos del Reto con que acaba (o va) cada temporada: lo que guarda `reto_seasons` para el podio de la Espiral. */
export function retoSeasonPoints(results: readonly RetoResult[]): { season: number; points: number }[] {
  const bySeason = new Map<number, number>();
  for (const e of puntosOf(results).entries) bySeason.set(retoSeason(e.day), e.after);
  return [...bySeason].map(([season, points]) => ({ season, points }));
}
