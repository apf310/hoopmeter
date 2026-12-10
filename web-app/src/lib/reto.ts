// El Reto y las ligas (Tareas 8.13 y 8.17): un reto al día, el mismo para todos, que da puntos y coloca a cada uno en
// una de 8 ligas, de Barrio a GOAT. Puro y sin dependencias de React (tests con `node --test`); la partida está en
// `reto-game.ts`, el servidor en `reto-server.ts` y la pantalla en `components/juegos/`.
//
// Reglas (decididas con el usuario el 2-dic y el 4-dic):
//   - Cada día toca uno de los cinco juegos, al azar: radar, mapa de tiro, ¿Más o menos?, Carrera oculta y 3×3. Lo elige
//     el servidor antes que el jugador o el tablero (nunca depende de ellos) y no repite el del día anterior.
//   - Una escala para los cinco, a la vista: adivinar un jugador (radar, tiro, Carrera), +20 a la primera y 2 menos por
//     intento hasta +10 (en la Carrera, con los equipos a la vista, la mitad); ¿Más o menos?, de 5 aciertos (+10) a 10
//     (+20); 3×3, de 5 casillas (+12) a 9 (+20). Menos de 5 es un fallo.
//   - Fallar resta lo que marque tu liga (5, 5, 10, 10, 15, 15, 20, 20).
//   - Profesional tiene candado: al llegar, ya no se baja de ahí. Cada 1 de octubre se bajan dos ligas (nunca por debajo
//     de Profesional si ya se tenía).
// Los puntos salen enteros de los resultados guardados, en orden: no hay contadores que se desajusten.
// Nada de esto depende de partidos: igual en los tres niveles de spoilers.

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
// Los cinco juegos y cuál toca cada día

export type RetoGame = "radar" | "tiro" | "mas-o-menos" | "carrera" | "3x3";

export const RETO_GAMES: readonly RetoGame[] = ["radar", "tiro", "mas-o-menos", "carrera", "3x3"];

export const isRetoGame = (value: unknown): value is RetoGame => typeof value === "string" && (RETO_GAMES as readonly string[]).includes(value);

export type RetoGameInfo = {
  /** Como se llama el juego (la portada solo dice esto y su dibujo). */
  name: string;
  /** Cómo se juega, en una línea, en la cabecera del Reto. */
  how: string;
  /** Color del juego (acentos sobre fondo oscuro). */
  color: string;
};

export const RETO_GAME_INFO: Readonly<Record<RetoGame, RetoGameInfo>> = {
  radar: { name: "Adivina el jugador", how: "¿Quién es? Por su radar de esta temporada, en 6 intentos.", color: "#fb923c" },
  tiro: { name: "Tiro Ciego", how: "¿Quién es? Por su mapa de tiro de esta temporada, en 6 intentos.", color: "#a3e635" },
  "mas-o-menos": { name: "¿Más o menos?", how: "10 duelos contrarreloj: salarios, medias y promedios.", color: "#38bdf8" },
  carrera: { name: "Carrera oculta", how: "¿Quién es? Por su carrera, temporada a temporada, en 6 intentos.", color: "#fbbf24" },
  "3x3": { name: "3×3", how: "Un jugador de la historia en cada casilla: franquicias y logros.", color: "#f472b6" },
};

/**
 * En qué orden se prueban los juegos de un día: al azar con `rng` (el servidor lo siembra con su clave y el día) y sin
 * el de ayer, que va el último (solo si ningún otro se puede hacer: sin tiros cargados, sin datos). Se decide antes de
 * elegir jugador o tablero, así que nunca depende de ellos.
 */
export function retoGameOrder(rng: () => number, previous: RetoGame | null): RetoGame[] {
  const order = RETO_GAMES.filter((g) => g !== previous);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return previous ? [...order, previous] : order;
}

// ---------------------------------------------------------------------------------------------------------
// La escala: lo que da cada juego, a la vista

/** Intentos para adivinar un jugador (radar, mapa de tiro y Carrera). */
export const RETO_GUESSES = 6;
/** Lo que más da el Reto (en cualquiera de los cinco). */
export const MAX_RETO_POINTS = 20;
/** Lo que da adivinar en el último intento. */
export const LAST_GUESS_POINTS = 10;
/** Lo que menos da un acierto (la Carrera con los equipos en el último intento): por eso 0 siempre es un fallo. */
export const MIN_HIT_POINTS = 5;
/** Preguntas de ¿Más o menos? y casillas del 3×3. */
export const MAS_QUESTIONS = 10;
export const GRID_CELLS = 9;
/** Aciertos para que ¿Más o menos? o el 3×3 cuenten como acierto (menos es un fallo). */
export const MIN_SCORING_HITS = 5;

/** Adivinar un jugador: +20 a la primera y 2 menos por intento hasta +10; con los equipos a la vista, la mitad. Sin acertar, 0. */
export function guessPoints(attempts: number, solved: boolean, withTeams = false): number {
  if (!solved || !Number.isInteger(attempts) || attempts < 1 || attempts > RETO_GUESSES) return 0;
  const points = MAX_RETO_POINTS - 2 * (attempts - 1);
  return withTeams ? Math.ceil(points / 2) : points;
}

/** ¿Más o menos?: 5 aciertos = +10 y 2 más por acierto hasta +20; con menos de 5, 0 (fallo). */
export function masPoints(hits: number): number {
  if (!Number.isInteger(hits) || hits < MIN_SCORING_HITS || hits > MAS_QUESTIONS) return 0;
  return 10 + 2 * (hits - MIN_SCORING_HITS);
}

/** 3×3: 5 casillas = +12 y 2 más por casilla hasta +20; con menos de 5, 0 (fallo). */
export function gridPoints(hits: number): number {
  if (!Number.isInteger(hits) || hits < MIN_SCORING_HITS || hits > GRID_CELLS) return 0;
  return 12 + 2 * (hits - MIN_SCORING_HITS);
}

/** "+20 a la primera, 2 menos por intento hasta +10": la escala de cada juego, como se lee. */
export const SCALE_TEXT: Readonly<Record<RetoGame, string>> = {
  radar: `+${MAX_RETO_POINTS} a la primera y 2 menos por intento hasta +${LAST_GUESS_POINTS}`,
  tiro: `+${MAX_RETO_POINTS} a la primera y 2 menos por intento hasta +${LAST_GUESS_POINTS}`,
  carrera: `+${MAX_RETO_POINTS} a la primera y 2 menos por intento hasta +${LAST_GUESS_POINTS}; con sus equipos a la vista, la mitad`,
  "mas-o-menos": `Con ${MIN_SCORING_HITS} aciertos, +${masPoints(MIN_SCORING_HITS)}, y 2 más por acierto hasta +${MAX_RETO_POINTS}; con menos, fallas`,
  "3x3": `Con ${MIN_SCORING_HITS} casillas, +${gridPoints(MIN_SCORING_HITS)}, y 2 más por casilla hasta +${MAX_RETO_POINTS}; con menos, fallas`,
};

// ---------------------------------------------------------------------------------------------------------
// Quién puede ser el del día (radar y mapa de tiro: jugadores de esta temporada)

/** Partidos para entrar (decidido el 2-dic). Al empezar la temporada, la mitad de los del que más lleva. */
export const RETO_MIN_GAMES = 10;
/** Tiros de campo para que el mapa diga algo. */
export const RETO_MIN_SHOTS = 50;
/** Días sin repetir jugador (en cualquiera de los juegos de adivinar). */
export const REPEAT_DAYS = 60;

export const minGamesFor = (maxGames: number): number => Math.min(RETO_MIN_GAMES, Math.max(1, Math.ceil(maxGames / 2)));

export type PoolRow = { id: number; media: number | null; games: number; shots?: number };

/**
 * Los que pueden salir por su radar o su mapa: con media y partidos suficientes y, en el mapa, con tiros suficientes.
 * Sin repetir a los de `recent`; si ya han salido todos, entre todos.
 */
export function retoCandidates<T extends PoolRow>(rows: readonly T[], format: "radar" | "tiro", recent: ReadonlySet<number>): T[] {
  const maxGames = rows.reduce((max, r) => Math.max(max, r.games), 0);
  const minGames = minGamesFor(maxGames);
  const all = rows.filter((r) => r.media !== null && r.games >= minGames && (format === "radar" || (r.shots ?? 0) >= RETO_MIN_SHOTS));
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
 * Un resultado con puntos es un acierto (siempre da `MIN_HIT_POINTS` o más); con 0, un fallo: resta lo de la liga en la que
 * se estaba.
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
// Compartir: los intentos, nunca los puntos ni el nombre

const DAY_TEXT = new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" });
const EMOJI: Readonly<Record<string, string>> = { o: "🟩", c: "🟨", x: "🟥" };

/** La línea de debajo de los cuadros: "Acertado en 3 intentos", "7 de 10", "6 de 9 casillas". */
export function retoShareLine(game: RetoGame, rows: readonly string[], solved: boolean): string {
  const marks = rows.join("");
  const hits = [...marks].filter((m) => m !== "x").length;
  if (game === "mas-o-menos") return `${hits} de ${MAS_QUESTIONS}`;
  if (game === "3x3") return `${hits} de ${GRID_CELLS} casillas`;
  return solved ? `Acertado en ${marks.length} ${marks.length === 1 ? "intento" : "intentos"}` : `Sin acertar en ${RETO_GUESSES}`;
}

export function retoShareText({
  day,
  game,
  rows,
  solved,
  streakDays,
  url,
}: {
  day: string;
  game: RetoGame;
  rows: readonly string[];
  solved: boolean;
  streakDays: number;
  url: string;
}): string {
  return [
    `Hoopmeter · El Reto del ${DAY_TEXT.format(new Date(`${day}T12:00:00Z`))} · ${RETO_GAME_INFO[game].name}`,
    ...rows.map((row) => [...row].map((m) => EMOJI[m] ?? "").join("")),
    retoShareLine(game, rows, solved),
    streakDays > 0 ? `🔥 ${streakDays} ${streakDays === 1 ? "día" : "días"}` : null,
    url,
  ]
    .filter(Boolean)
    .join("\n");
}
