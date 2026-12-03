// El Reto y las ligas (Tarea 8.13): un reto al día, el mismo para todos, que da puntos y coloca a cada uno en una de
// 8 ligas, de Barrio a GOAT. Puro y sin dependencias de React (tests con `node --test`); el servidor del reto está en
// `reto-server.ts` y la pantalla en `components/juegos/`.
//
// Reglas (decididas con el usuario el 2-dic):
//   - Jugador del día: cualquiera con media esta temporada y 10 partidos o más. Sus datos, también de esta temporada.
//   - Cuánto vale acertar lo pone su media: 80+ = tiro libre (10), 60-79 = tiro de dos (15), <60 = triple (20). Cada
//     pista que necesitas (cada fallo antes de acertar) cuesta un punto.
//   - **Lo que vale es secreto hasta acabar**: ni la tarjeta, ni la partida, ni lo que se comparte lo dicen antes. Lo
//     decide el servidor con una mezcla semanal (3 tiros libres, 3 de dos y 1 triple) en un orden que sale de su clave.
//   - El formato (radar o mapa de tiro) va por día de la semana, nunca por el jugador: así no da pistas.
//   - Sin acertar en 6 intentos, se resta lo que marque tu liga (5, 5, 10, 10, 15, 15, 20, 20).
//   - Profesional tiene candado: al llegar, ya no se baja de ahí. Cada 1 de octubre se bajan dos ligas (nunca por debajo
//     de Profesional si ya se tenía).
// Los puntos salen enteros de los resultados guardados, en orden: no hay contadores que se desajusten.
// Nada de esto depende de partidos: igual en los tres niveles de spoilers.
import { addDays } from "./game-day.ts";

/** El id del Reto en los resultados, las partidas y las fotos del día. */
export const RETO_ID = "reto";

// ---------------------------------------------------------------------------------------------------------
// Ligas

export type LigaId = "barrio" | "amateur" | "universidad" | "profesional" | "allstar" | "mvp" | "leyenda" | "goat";

export type Liga = {
  id: LigaId;
  name: string;
  /** Puntos con los que se entra. */
  from: number;
  /** Lo que resta no acertar el Reto estando en ella. */
  fail: number;
  /** Color de la liga (texto y barra sobre fondo oscuro). */
  color: string;
  /** Al llegar, ya no se baja de aquí. */
  lock?: true;
};

export const LIGAS: readonly Liga[] = [
  { id: "barrio", name: "Barrio", from: 0, fail: 5, color: "#cbd5e1" },
  { id: "amateur", name: "Amateur", from: 30, fail: 5, color: "#4ade80" },
  { id: "universidad", name: "Universidad", from: 100, fail: 10, color: "#f87171" },
  { id: "profesional", name: "Profesional", from: 250, fail: 10, color: "#60a5fa", lock: true },
  { id: "allstar", name: "All-Star", from: 500, fail: 15, color: "#d8b4fe" },
  { id: "mvp", name: "MVP", from: 1_000, fail: 15, color: "#fbbf24" },
  { id: "leyenda", name: "Leyenda", from: 1_700, fail: 20, color: "#fde68a" },
  { id: "goat", name: "GOAT", from: 3_000, fail: 20, color: "#67e8f9" },
];

/** La liga con candado (Profesional). */
export const LOCK_INDEX = LIGAS.findIndex((l) => l.lock);

const ligaById = new Map(LIGAS.map((l) => [l.id, l]));
export const isLigaId = (value: unknown): value is LigaId => typeof value === "string" && ligaById.has(value as LigaId);
export const ligaWithId = (id: LigaId): Liga => ligaById.get(id)!;

/** Posición de la liga de unos puntos (0 = Barrio … 7 = GOAT). */
export function ligaIndexOf(points: number): number {
  const safe = Number.isFinite(points) ? Math.max(0, Math.floor(points)) : 0;
  return LIGAS.findLastIndex((l) => safe >= l.from);
}

export type LigaStanding = {
  liga: Liga;
  index: number;
  next: Liga | null;
  /** Los puntos con los que se entra en esta liga (el principio de la barra). */
  min: number;
  /** Los de la siguiente (el final de la barra); null en GOAT. */
  max: number | null;
  /** Dónde está el balón en la barra, de 0 a 1 (1 en GOAT). */
  progress: number;
  /** Lo que falta para la siguiente (0 en GOAT). */
  toNext: number;
};

export function ligaOf(points: number): LigaStanding {
  const safe = Number.isFinite(points) ? Math.max(0, Math.floor(points)) : 0;
  const index = ligaIndexOf(safe);
  const liga = LIGAS[index];
  const next = LIGAS[index + 1] ?? null;
  return {
    liga,
    index,
    next,
    min: liga.from,
    max: next?.from ?? null,
    progress: next ? (safe - liga.from) / (next.from - liga.from) : 1,
    toNext: next ? next.from - safe : 0,
  };
}

/** "1.700": los puntos como se leen en España. */
export const formatPoints = (n: number): string => Math.round(n).toLocaleString("es-ES");

/** "+18", "−10", "0". */
export const signedPoints = (n: number): string => (n > 0 ? `+${formatPoints(n)}` : n < 0 ? `−${formatPoints(-n)}` : "0");

// ---------------------------------------------------------------------------------------------------------
// Lo que vale cada reto: el tiro, por la media del jugador

export type ShotId = "libre" | "dos" | "triple";

export type Shot = { id: ShotId; name: string; points: number; /** Medias que entran (de `minMedia` a `maxMedia`). */ minMedia: number; maxMedia: number };

export const SHOTS: Readonly<Record<ShotId, Shot>> = {
  libre: { id: "libre", name: "Tiro libre", points: 10, minMedia: 80, maxMedia: 99 },
  dos: { id: "dos", name: "Tiro de dos", points: 15, minMedia: 60, maxMedia: 79 },
  triple: { id: "triple", name: "Triple", points: 20, minMedia: 0, maxMedia: 59 },
};

export const SHOT_ORDER: readonly ShotId[] = ["libre", "dos", "triple"];
export const isShotId = (value: unknown): value is ShotId => typeof value === "string" && value in SHOTS;

/** Lo que más da el Reto (un triple a la primera). */
export const MAX_RETO_POINTS = SHOTS.triple.points;
/** Lo que menos da un acierto (un tiro libre en el último intento): por eso 0 siempre es un fallo. */
export const MIN_HIT_POINTS = SHOTS.libre.points - 5;

/** El tiro de una media (redondeada como se enseña). */
export function shotOfMedia(media: number): ShotId {
  const m = Math.round(media);
  return m >= SHOTS.libre.minMedia ? "libre" : m >= SHOTS.dos.minMedia ? "dos" : "triple";
}

/** Intentos del Reto. */
export const RETO_GUESSES = 6;

/** Puntos de un Reto acabado: los del tiro menos uno por pista (cada intento antes del bueno); sin acertar, 0. */
export function retoPoints(shot: ShotId, attempts: number, solved: boolean): number {
  if (!solved || !Number.isInteger(attempts) || attempts < 1 || attempts > RETO_GUESSES) return 0;
  return SHOTS[shot].points - (attempts - 1);
}

// ---------------------------------------------------------------------------------------------------------
// La semana: mezcla secreta de tiros y formato por día

/** Cada semana (de lunes a domingo): 3 tiros libres, 3 de dos y 1 triple. */
export const WEEK_MIX: Readonly<Record<ShotId, number>> = { libre: 3, dos: 3, triple: 1 };

/** 0 = domingo … 6 = sábado. */
export const weekdayOf = (day: string): number => new Date(`${day}T12:00:00Z`).getUTCDay();

/** El lunes de la semana de un día. */
export const mondayOf = (day: string): string => addDays(day, -((weekdayOf(day) + 6) % 7));

/** Los 7 tiros de una semana, de lunes a domingo, barajados con `rng` (el servidor lo siembra con su clave y el lunes). */
export function weekShots(rng: () => number): ShotId[] {
  const week = SHOT_ORDER.flatMap((id) => Array<ShotId>(WEEK_MIX[id]).fill(id));
  for (let i = week.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [week[i], week[j]] = [week[j], week[i]];
  }
  return week;
}

/** El tiro de un día, con el `rng` de su semana. */
export const shotOfDay = (day: string, weekRng: () => number): ShotId => weekShots(weekRng)[(weekdayOf(day) + 6) % 7];

export type RetoFormat = "radar" | "tiro";

/** Formato de cada día (de domingo a sábado): radar el domingo, lunes, miércoles y viernes; mapa de tiro el resto. */
export const FORMAT_BY_WEEKDAY: readonly RetoFormat[] = ["radar", "radar", "tiro", "radar", "tiro", "radar", "tiro"];

export const formatOfDay = (day: string): RetoFormat => FORMAT_BY_WEEKDAY[weekdayOf(day)];

export const FORMAT_TEXT: Readonly<Record<RetoFormat, string>> = {
  radar: "por su radar de esta temporada",
  tiro: "por su mapa de tiro de esta temporada",
};

// ---------------------------------------------------------------------------------------------------------
// Quién puede ser el del día

/** Partidos para entrar (decidido el 2-dic). Al empezar la temporada, la mitad de los del que más lleva. */
export const RETO_MIN_GAMES = 10;
/** Tiros de campo para que el mapa diga algo (solo los días de mapa). */
export const RETO_MIN_SHOTS = 50;
/** Días sin repetir jugador. */
export const REPEAT_DAYS = 60;

export const minGamesFor = (maxGames: number): number => Math.min(RETO_MIN_GAMES, Math.max(1, Math.ceil(maxGames / 2)));

export type PoolRow = { id: number; media: number | null; games: number; shots?: number };

/**
 * Los que pueden salir un día: con media y partidos suficientes, del tiro del día y, los días de mapa, con tiros
 * suficientes. Sin repetir a los de `recent`; si ya han salido todos, entre todos.
 */
export function retoCandidates<T extends PoolRow>(rows: readonly T[], shot: ShotId, format: RetoFormat, recent: ReadonlySet<number>): T[] {
  const maxGames = rows.reduce((max, r) => Math.max(max, r.games), 0);
  const minGames = minGamesFor(maxGames);
  const { minMedia, maxMedia } = SHOTS[shot];
  const all = rows.filter(
    (r) =>
      r.media !== null &&
      r.games >= minGames &&
      Math.round(r.media) >= minMedia &&
      Math.round(r.media) <= maxMedia &&
      (format === "radar" || (r.shots ?? 0) >= RETO_MIN_SHOTS)
  );
  const fresh = all.filter((r) => !recent.has(r.id));
  return fresh.length > 0 ? fresh : all;
}

// ---------------------------------------------------------------------------------------------------------
// Puntos y liga a partir de los resultados

/** Mes en que empieza la temporada (octubre, con la NBA). */
export const SEASON_START_MONTH = 10;

/** Temporada de un día del reto: 2026 va del 1-oct-2026 al 30-sep-2027. */
export function retoSeason(day: string): number {
  const [y, m] = day.split("-").map(Number);
  return m >= SEASON_START_MONTH ? y : y - 1;
}

/** Al empezar temporada: dos ligas menos, al principio de la liga; nunca por debajo de Profesional si ya se tenía. */
export function seasonReset(points: number): number {
  const index = ligaIndexOf(points);
  const floor = index >= LOCK_INDEX ? LOCK_INDEX : 0;
  return LIGAS[Math.max(floor, index - 2)].from;
}

/** Los puntos guardados de una cuenta como valen hoy: si son de una temporada anterior, con el reinicio de octubre. */
export function storedPoints(points: number, season: number | null, day: string): number {
  if (!Number.isFinite(points) || points < 0) return 0;
  let value = Math.floor(points);
  if (season === null) return value;
  for (let s = season; s < retoSeason(day); s++) value = seasonReset(value);
  return value;
}

export type RetoResult = { day: string; game: string; points: number };

export type PuntosEntry = {
  day: string;
  /** Lo que dio (o quitó) ese Reto, ya con el candado. */
  delta: number;
  before: number;
  after: number;
  solved: boolean;
};

export type PuntosState = {
  points: number;
  /** Lo más alto de esta temporada. */
  best: number;
  /** Cada Reto, en orden. */
  entries: PuntosEntry[];
};

/**
 * Los puntos a partir de los resultados guardados (solo los del Reto: los de las ligas privadas son otra cosa), por días.
 * Un resultado con puntos es un acierto (siempre da 5 o más); con 0, un fallo: resta lo de la liga en la que se estaba.
 */
export function puntosOf(results: readonly RetoResult[]): PuntosState {
  const retos = results.filter((r) => r.game === RETO_ID).sort((a, b) => (a.day === b.day ? 0 : a.day < b.day ? -1 : 1));
  const state: PuntosState = { points: 0, best: 0, entries: [] };
  let season: number | null = null;
  let lastDay: string | null = null;
  for (const r of retos) {
    if (r.day === lastDay) continue; // uno por día
    lastDay = r.day;
    const s = retoSeason(r.day);
    if (season !== null && s !== season) {
      state.points = seasonReset(state.points);
      state.best = state.points;
    }
    season = s;
    const before = state.points;
    const solved = r.points > 0;
    const locked = ligaIndexOf(before) >= LOCK_INDEX ? LIGAS[LOCK_INDEX].from : 0;
    const after = solved ? before + Math.min(r.points, MAX_RETO_POINTS) : Math.max(locked, before - LIGAS[ligaIndexOf(before)].fail);
    state.points = after;
    state.best = Math.max(state.best, after);
    state.entries.push({ day: r.day, delta: after - before, before, after, solved });
  }
  return state;
}

/** El Reto de un día en los puntos (null si no se jugó). */
export const entryOfDay = (state: PuntosState, day: string): PuntosEntry | null => state.entries.find((e) => e.day === day) ?? null;

/** El cambio de liga de un Reto: 1 si sube, -1 si baja, 0 si se queda. */
export function ligaChange(entry: Pick<PuntosEntry, "before" | "after">): -1 | 0 | 1 {
  const a = ligaIndexOf(entry.before);
  const b = ligaIndexOf(entry.after);
  return b > a ? 1 : b < a ? -1 : 0;
}

// ---------------------------------------------------------------------------------------------------------
// Compartir: los intentos, nunca los puntos ni el tiro (dirían lo que valía a quien aún no ha jugado)

const DAY_TEXT = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });

export function retoShareText({ day, marks, solved, streakDays, url }: { day: string; marks: string; solved: boolean; streakDays: number; url: string }): string {
  const tries = marks.length;
  return [
    `Hoopmeter · El Reto del ${DAY_TEXT.format(new Date(`${day}T12:00:00Z`))}`,
    [...marks].map((m) => (m === "o" ? "🟩" : "🟥")).join(""),
    solved ? `Acertado en ${tries} ${tries === 1 ? "intento" : "intentos"}` : `Sin acertar en ${RETO_GUESSES}`,
    streakDays > 0 ? `🔥 ${streakDays} ${streakDays === 1 ? "día" : "días"}` : null,
    url,
  ]
    .filter(Boolean)
    .join("\n");
}
