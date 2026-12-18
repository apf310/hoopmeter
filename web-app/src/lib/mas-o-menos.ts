// ¿Más o menos? (Tarea 8.2): preguntas, dificultad y partida. Puro y sin dependencias (tests con `node --test`).
//
// Desde la Tarea 8B.2, en el portal de Minijuegos (`/minijuegos/mas-o-menos`) y en modo libre: preguntas contrarreloj
// hasta el primer fallo, distintas en cada partida pero con la misma dificultad para todos (el mismo orden de categorías
// y la misma banda de diferencia en cada posición). La solución y el reloj viven en el servidor (`mas-o-menos-store.ts`
// y `/api/minijuegos/mas-o-menos`): el cliente recibe la cifra escondida solo al responder, y volver a mandar una
// respuesta devuelve la que ya contó. Así no hay solución que copiar.
//
// Datos: salario de la temporada del GM (solo contratos `confirmed` con cifra exacta), media de 40 a 99 y promedios de
// la temporada, todo del job diario. Nada depende del último partido: es igual en los tres niveles de spoilers.
import { SEASON } from "./trade-rules.ts";

export type Category = "salario" | "media" | "puntos" | "rebotes" | "asistencias";
export type Level = "facil" | "media" | "dificil";
export type Choice = "mas" | "menos";

export const CATEGORY_ORDER: readonly Category[] = ["salario", "media", "puntos", "rebotes", "asistencias"];

type CategoryInfo = {
  /** Qué se compara, en grande en la cabecera de la pregunta ("Salario")... */
  title: string;
  /** ...y debajo, en pequeño ("Temporada 2026-27"). */
  detail: (season: string) => string;
  /** En el repaso de la partida. */
  short: string;
  /** "¿Reaves cobra más o menos que Aldama?", "¿… promedia más o menos puntos que …?". */
  verb: string;
  noun: string;
  /** Cómo se mide la diferencia: proporción (salarios) o resta. */
  gap: "ratio" | "diff";
  /** Diferencia mínima (más cerca sería lanzar una moneda), y desde dónde es "media" y "fácil". */
  bands: readonly [min: number, medium: number, easy: number];
};

/**
 * Bandas medidas con la temporada 2026-27 (241 jugadores de rotación, noviembre): en cada categoría, "difícil" es un
 * par cercano pero claro, "media" la distancia típica entre dos jugadores y "fácil" una figura frente a un suplente.
 */
export const CATEGORIES: Readonly<Record<Category, CategoryInfo>> = {
  salario: { title: "Salario", detail: () => `Temporada ${SEASON}`, short: "Salario", verb: "cobra", noun: "", gap: "ratio", bands: [1.25, 1.7, 3] },
  media: { title: "Media Hoopmeter", detail: () => "De 40 a 99", short: "Media", verb: "tiene", noun: "media", gap: "diff", bands: [3, 8, 14] },
  puntos: { title: "Puntos", detail: (s) => `Por partido · ${s}`, short: "Puntos", verb: "promedia", noun: "puntos", gap: "diff", bands: [2, 5, 9] },
  rebotes: { title: "Rebotes", detail: (s) => `Por partido · ${s}`, short: "Rebotes", verb: "promedia", noun: "rebotes", gap: "diff", bands: [1, 2, 4] },
  asistencias: { title: "Asistencias", detail: (s) => `Por partido · ${s}`, short: "Asistencias", verb: "promedia", noun: "asistencias", gap: "diff", bands: [1, 2, 4] },
};

/** Apellido para la pregunta ("Michael Porter Jr." → "Porter Jr."; los paneles llevan el nombre entero). */
export function surname(name: string): string {
  const [, ...rest] = name.trim().split(/\s+/);
  return rest.length > 0 ? rest.join(" ") : name.trim();
}

/** "¿Reaves cobra más o menos que Aldama?" (con el nombre entero si se apellidan igual). */
export function questionText(category: Category, a: { name: string }, b: { name: string }): string {
  const [nameA, nameB] = surname(a.name) === surname(b.name) ? [a.name, b.name] : [surname(a.name), surname(b.name)];
  const { verb, noun } = CATEGORIES[category];
  return `¿${nameB} ${verb} más o menos${noun ? ` ${noun}` : ""} que ${nameA}?`;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Distancia entre dos cifras de una categoría (salarios: cuántas veces cobra uno lo del otro). */
export function gapOf(category: Category, a: number, b: number): number {
  if (CATEGORIES[category].gap === "ratio") {
    const [low, high] = a < b ? [a, b] : [b, a];
    return low > 0 ? Math.round((high / low) * 100) / 100 : Infinity;
  }
  return round1(Math.abs(a - b));
}

/** Dificultad de un par; null si están tan cerca que no sería justo preguntarlo. */
export function levelOf(category: Category, a: number, b: number): Level | null {
  const [min, medium, easy] = CATEGORIES[category].bands;
  const gap = gapOf(category, a, b);
  if (gap < min) return null;
  return gap >= easy ? "facil" : gap >= medium ? "media" : "dificil";
}

const MILLION = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const DECIMAL = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "18,4 M$", "84", "24,6". */
export function formatValue(category: Category, value: number): string {
  if (category === "salario") return `${MILLION.format(value / 1e6)} M$`;
  if (category === "media") return String(Math.round(value));
  return DECIMAL.format(value);
}

/** "52,4 s". */
export const formatSeconds = (ms: number) => `${DECIMAL.format(Math.round(ms / 100) / 10)} s`;

// ---------------------------------------------------------------------------------------------------------
// Jugadores que salen: los de la rotación (todo el mundo los conoce un poco)

/** Lo que hace falta de cada fila del explorador de jugadores (`getPlayerExplorer`). */
export type PoolRow = {
  id: number;
  name: string;
  teamId: number | null;
  salary: number | null;
  salaryStatus: "confirmed" | "approx" | "pending" | null;
  overall: number | null;
  totals: { gp: number; min: number | null; pts: number | null; reb: number | null; ast: number | null };
};

/** Abreviatura y colores del equipo (`teamBackdrop` para el fondo con texto blanco, `teamAccent` para las franjas). */
export type TeamTag = { abbr: string; color: string; accent: string };

export type PoolPlayer = { id: number; name: string; teamId: number; team: TeamTag; values: Partial<Record<Category, number>> };

export type Pool = { season: string; players: PoolPlayer[] };

/** Minutos por partido para entrar: los de la rotación. */
export const MIN_MINUTES = 18;
/** Partidos jugados para entrar (menos al empezar la temporada: una cuarta parte de los del que más lleva). */
export const MAX_MIN_GAMES = 5;

export function buildPool(rows: readonly PoolRow[], teams: ReadonlyMap<number, TeamTag>, season: string): Pool {
  const maxGames = rows.reduce((max, r) => Math.max(max, r.totals.gp), 0);
  const minGames = Math.min(MAX_MIN_GAMES, Math.max(1, Math.ceil(maxGames / 4)));
  const players = rows.flatMap((row): PoolPlayer[] => {
    const team = row.teamId === null ? undefined : teams.get(row.teamId);
    const { gp, min, pts, reb, ast } = row.totals;
    if (!team || gp < minGames || min === null || min / gp < MIN_MINUTES) return [];
    const values: Partial<Record<Category, number>> = {};
    // Solo cifras exactas: ni pendientes ni aproximadas (Tarea 4.4)
    if (row.salaryStatus === "confirmed" && row.salary !== null && row.salary > 0) values.salario = row.salary;
    if (typeof row.overall === "number") values.media = Math.round(row.overall);
    if (pts !== null) values.puntos = round1(pts / gp);
    if (reb !== null) values.rebotes = round1(reb / gp);
    if (ast !== null) values.asistencias = round1(ast / gp);
    return [{ id: row.id, name: row.name, teamId: row.teamId!, team, values }];
  });
  return { season, players };
}

// ---------------------------------------------------------------------------------------------------------
// Preguntas

export type Side = { id: number; name: string; teamId: number; team: TeamTag; value: number };
export type HiddenSide = Omit<Side, "value">;
export type Question = { category: Category; season: string; level: Level; a: Side; b: Side };
/** Lo que ve el cliente antes de responder: sin la cifra del segundo. */
export type AskedQuestion = { index: number; category: Category; season: string; a: Side; b: HiddenSide };

export const correctChoice = (q: Pick<Question, "a" | "b">): Choice => (q.b.value > q.a.value ? "mas" : "menos");

export type Rng = () => number;

/** Generador con semilla (mulberry32): la misma semilla da las mismas preguntas (tests). */
export function seededRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = <T>(list: readonly T[], rng: Rng): T => list[Math.floor(rng() * list.length)];

export type Slot = { category: Category; level: Level };

const ATTEMPTS = 40;

/** Un par de esa categoría y esa dificultad, sin repetir jugadores si se puede. */
function pickQuestion(pool: Pool, slot: Slot, rng: Rng, used: ReadonlySet<number>): Question | null {
  const { category, level } = slot;
  const withValue = pool.players.filter((p) => p.values[category] !== undefined);
  for (const fresh of [true, false]) {
    const candidates = fresh ? withValue.filter((p) => !used.has(p.id)) : withValue;
    if (candidates.length < 2) continue;
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const a = pick(candidates, rng);
      const value = a.values[category]!;
      const options = candidates.filter((b) => b.id !== a.id && levelOf(category, value, b.values[category]!) === level);
      if (options.length === 0) continue;
      const b = pick(options, rng);
      const side = (p: PoolPlayer): Side => ({ id: p.id, name: p.name, teamId: p.teamId, team: p.team, value: p.values[category]! });
      return { category, season: pool.season, level, a: side(a), b: side(b) };
    }
  }
  return null;
}

/** Una pregunta de ese hueco. Si su categoría no da (principio de temporada), otra con la misma dificultad; null si ninguna. */
export function questionFor(pool: Pool, slot: Slot, rng: Rng, used: ReadonlySet<number> = new Set()): Question | null {
  for (const category of [slot.category, ...CATEGORY_ORDER.filter((c) => c !== slot.category)]) {
    const question = pickQuestion(pool, { category, level: slot.level }, rng, used);
    if (question) return question;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------
// Modo libre (Tarea 8B.2): racha hasta el primer fallo
//
// Las preguntas las hace el servidor de una en una (`mas-o-menos-store.ts`): la que está en pantalla viaja sin la cifra
// del segundo jugador, el reloj es el suyo y reenviar una respuesta devuelve la que contó. Igual de difícil para todos:
// la pregunta n.º 1 de cualquier partida es de la misma categoría y la misma banda (`streakSlot`).

/** Tiempo para cada pregunta. */
export const ANSWER_MS = 15_000;
/** Margen del servidor para la red: más tarde, la respuesta no cuenta. */
export const GRACE_MS = 2_000;
/** Lo que se enseña la cifra antes de la siguiente pregunta (su reloj empieza después). */
export const REVEAL_MS = 1_400;
/** Tope de una racha: así la partida guardada nunca crece sin fin (nadie llega). */
export const MAX_STREAK = 250;
/** Preguntas fáciles y medias del principio: después, todas difíciles. */
export const EASY_QUESTIONS = 3;
export const MEDIUM_UNTIL = 10;

// Las cinco categorías repartidas igual en cada tanda de diez (tres de salarios y tres de media)
const ROTATION: readonly Category[] = ["salario", "media", "puntos", "salario", "rebotes", "media", "asistencias", "salario", "puntos", "media"];

/** La pregunta `index` de cualquier racha: 3 fáciles, 7 medias y después difíciles, con las categorías en el mismo orden. */
export function streakSlot(index: number): Slot {
  return {
    category: ROTATION[index % ROTATION.length],
    level: index < EASY_QUESTIONS ? "facil" : index < MEDIUM_UNTIL ? "media" : "dificil",
  };
}

/** La pregunta `index` de una racha, sin repetir jugadores de la partida mientras queden; null si no hay con quién. */
export const streakQuestion = (pool: Pool, index: number, used: ReadonlySet<number>, rng: Rng): Question | null => questionFor(pool, streakSlot(index), rng, used);

export type Answer = {
  choice: Choice | null;
  hit: boolean;
  /** Llegó fuera de tiempo (cuenta como fallo). */
  late: boolean;
  /** Lo que tardó, medido en el servidor y como mucho `ANSWER_MS`. */
  ms: number;
};

/** La partida en el servidor (nunca sale tal cual). */
export type StreakRun = {
  v: 2;
  /** Día del portal en que empezó (lo pide la tabla de partidas). */
  day: string;
  answers: Answer[];
  /** La pregunta en pantalla, con su solución; null al acabar. */
  current: Question | null;
  /** La última contestada (para devolver lo que contó si se reenvía la respuesta). */
  last: Question | null;
  /** Cuándo empezó a correr el reloj de la pregunta en curso (hora del servidor). */
  askedAt: number;
  /** Los jugadores que ya han salido. */
  used: number[];
};

/** Lo que se ve de la última pregunta contestada. */
export type Reveal = { index: number; choice: Choice | null; hit: boolean; late: boolean; value: number; correct: Choice };

/** Lo que ve el cliente: la pregunta (sin la cifra del segundo), la racha y la última contestada. */
export type StreakView = {
  day: string;
  question: AskedQuestion | null;
  /** Aciertos seguidos: el récord de la partida. */
  hits: number;
  answered: number;
  last: Reveal | null;
  finished: boolean;
  /** Al acabar, lo que tardó en todas (medido en el servidor). */
  ms: number | null;
};

const idsOf = (q: Question) => [q.a.id, q.b.id];

export const newStreak = (first: Question, day: string, now: number): StreakRun => ({
  v: 2,
  day,
  answers: [],
  current: first,
  last: null,
  askedAt: now,
  used: idsOf(first),
});

export const isFinished = (run: StreakRun): boolean => run.current === null;

/** Aciertos seguidos (en una racha, todos menos el fallo que la acaba). */
export const hitsOf = (run: StreakRun): number => run.answers.filter((a) => a.hit).length;

function asked(q: Question, index: number): AskedQuestion {
  const b: HiddenSide = { id: q.b.id, name: q.b.name, teamId: q.b.teamId, team: q.b.team };
  return { index, category: q.category, season: q.season, a: q.a, b };
}

export function viewStreak(run: StreakRun): StreakView {
  const answered = run.answers.length;
  const answer = run.answers[answered - 1];
  const finished = isFinished(run);
  return {
    day: run.day,
    question: run.current ? asked(run.current, answered) : null,
    hits: hitsOf(run),
    answered,
    last:
      answer && run.last
        ? { index: answered - 1, choice: answer.choice, hit: answer.hit, late: answer.late, value: run.last.b.value, correct: correctChoice(run.last) }
        : null,
    finished,
    ms: finished ? run.answers.reduce((sum, a) => sum + a.ms, 0) : null,
  };
}

/**
 * Responde la pregunta `index` (choice null = se acabó el tiempo en el cliente). Lo decide el servidor con su hora: fuera
 * de tiempo es fallo, y un fallo acaba la racha. `next` = la pregunta siguiente, que el servidor prepara antes (solo se
 * usa si acierta; null = ya no hay con quién: se acaba como acierto). Una pregunta ya contestada devuelve lo que hay
 * (`changed` false): ni reintentar ni cambiar la respuesta. null si `index` aún no ha llegado.
 */
export function answerStreak(
  run: StreakRun,
  index: number,
  choice: Choice | null,
  now: number,
  next: Question | null
): { state: StreakRun; outcome: StreakView; changed: boolean } | null {
  if (!Number.isInteger(index) || index < 0) return null;
  if (index < run.answers.length) return { state: run, outcome: viewStreak(run), changed: false };
  const q = run.current;
  if (index !== run.answers.length || !q) return null;

  const elapsed = Math.max(0, now - run.askedAt);
  const late = elapsed > ANSWER_MS + GRACE_MS;
  const hit = !late && choice !== null && choice === correctChoice(q);
  const answers = [...run.answers, { choice, hit, late, ms: Math.min(elapsed, ANSWER_MS) }];
  const goOn = hit && next !== null && answers.length < MAX_STREAK;
  const state: StreakRun = {
    ...run,
    answers,
    last: q,
    current: goOn ? next : null,
    askedAt: now + REVEAL_MS,
    used: goOn ? [...run.used, ...idsOf(next)] : run.used,
  };
  return { state, outcome: viewStreak(state), changed: true };
}

/**
 * Seguir una partida que se cortó (recargar, cerrar la app): la pregunta que ya estaba en pantalla cuenta como fallo y
 * acaba la racha. Así nadie puede verla, salir, buscar la cifra y volver con el reloj a cero. Si aún no se veía (pausa
 * entre preguntas) o ya acabó, no cambia nada.
 */
export function resumeStreak(run: StreakRun, now: number): { state: StreakRun; changed: boolean } {
  if (isFinished(run) || now <= run.askedAt) return { state: run, changed: false };
  const result = answerStreak(run, run.answers.length, null, now, null);
  return result ? { state: result.state, changed: true } : { state: run, changed: false };
}

export const parseChoice = (value: unknown): Choice | null | undefined =>
  value === "mas" || value === "menos" ? value : value === null ? null : undefined;

const isSide = (s: unknown): s is Side => {
  const side = s as Side | null;
  return !!side && Number.isInteger(side.id) && typeof side.name === "string" && Number.isInteger(side.teamId) && typeof side.value === "number" && !!side.team;
};

const isQuestion = (q: unknown): q is Question => {
  const x = q as Question | null;
  return !!x && CATEGORY_ORDER.includes(x.category) && isSide(x.a) && isSide(x.b);
};

/** Lo que vuelve de la base de datos, sin fiarse de la forma. */
export function isStreakRun(value: unknown): value is StreakRun {
  const run = value as StreakRun | null;
  return (
    !!run &&
    run.v === 2 &&
    typeof run.day === "string" &&
    typeof run.askedAt === "number" &&
    Array.isArray(run.answers) &&
    run.answers.length <= MAX_STREAK &&
    run.answers.every((a) => !!a && typeof a.hit === "boolean" && typeof a.ms === "number") &&
    (run.current === null || isQuestion(run.current)) &&
    (run.last === null || isQuestion(run.last)) &&
    Array.isArray(run.used) &&
    run.used.every((id) => Number.isInteger(id))
  );
}
