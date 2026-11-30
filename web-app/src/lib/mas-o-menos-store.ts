// ¿Más o menos? en el servidor (Tarea 8.2): los jugadores de las preguntas y las partidas. Solo servidor.
//
// Las partidas viven en Supabase (`backend-data/juegos.sql`) a través de `game-runs.ts`: sin la clave, o si Supabase
// falla, siguen en la memoria de la instancia y el juego nunca deja de funcionar.
import { withReceipt } from "./game-receipt";
import { createRunStore } from "./game-runs";
import {
  answerRun,
  buildPool,
  currentQuestion,
  hitsOf,
  isFinished,
  isRunState,
  resumeRun,
  runSummary,
  type AnswerOutcome,
  type AskedQuestion,
  type Choice,
  type Pool,
  type RunState,
  type RunSummary,
  type TeamTag,
} from "./mas-o-menos";
import { getExplorerSeasons, getPlayerExplorer, getTeams } from "./queries";
import { teamAccent, teamBackdrop } from "./team-colors";

const GAME = "mas-o-menos";

// ---------------------------------------------------------------------------------------------------------
// Jugadores: los del explorador (job diario, caché compartida hasta el siguiente) con su equipo de hoy

const POOL_MS = 10 * 60_000;
let pool: { at: number; value: Promise<Pool> } | null = null;

async function loadPool(): Promise<Pool> {
  const [seasons, teams] = await Promise.all([getExplorerSeasons(), getTeams()]);
  const explorer = await getPlayerExplorer(seasons[0]);
  // Solo abreviatura y colores: nunca la clasificación que lleva cada equipo
  const tags = new Map<number, TeamTag>(
    teams.map((team) => [team.id, { abbr: team.abbreviation, color: teamBackdrop(team.primary_color), accent: teamAccent(team) }])
  );
  return buildPool(explorer.current ? explorer.rows : explorer.rows.map((row) => ({ ...row, overall: null })), tags, explorer.season);
}

export function getPool(): Promise<Pool> {
  if (!pool || Date.now() - pool.at > POOL_MS) {
    const value = loadPool();
    pool = { at: Date.now(), value };
    // Si falla, la próxima petición lo vuelve a intentar
    value.catch(() => {
      if (pool?.value === value) pool = null;
    });
  }
  return pool.value;
}

// ---------------------------------------------------------------------------------------------------------
// Partidas (`game-runs.ts`, compartido con Adivina el jugador)

const runs = createRunStore<RunState>(GAME, {
  isState: isRunState,
  score: (state) => {
    const summary = runSummary(state);
    return { score: summary.points, totalMs: summary.ms, finished: isFinished(state) };
  },
});

export type StartResult = {
  run: string;
  day: string;
  /** La que toca (null si ya acabó). */
  question: AskedQuestion | null;
  /** Aciertos hasta ahora (al seguir una partida cortada). */
  hits: number;
  /** Ya acabada (con su recibo): la de hoy de esta cuenta. */
  summary: RunSummary | null;
  /** Era la partida de hoy de esta cuenta, que se había cortado. */
  resumed: boolean;
};

const summaryOf = (id: string, state: RunState): RunSummary | null => {
  if (!isFinished(state)) return null;
  const summary = runSummary(state);
  // Acabada: con su recibo, para pasarla a la cuenta (Tarea 8.5); con la cuenta si se empezó con sesión (8.6)
  return withReceipt(summary, { run: id, game: GAME, day: state.day, ms: summary.ms, user: runs.userOf(id) });
};

/**
 * Empieza la partida del día. Con sesión (`user`), cada cuenta tiene una sola: si ya la tenía, sigue en ella (la pregunta
 * que estaba en pantalla cuenta como fallo: `resumeRun`) o, si ya acabó, devuelve su resultado.
 */
export async function startRun(state: RunState, user: string | null, now: number): Promise<StartResult> {
  const { id, existing } = await runs.create(state, user);
  if (!existing) return { run: id, day: state.day, question: currentQuestion(state), hits: 0, summary: null, resumed: false };
  const result = await runs.play(id, (s) => ({ ...resumeRun(s, now), outcome: null }));
  if ("error" in result) throw new Error(`partida de la cuenta sin seguir: ${result.error}`);
  const stored = await runs.get(id, { fresh: false });
  if (!stored) throw new Error("partida de la cuenta sin leer");
  return { run: id, day: stored.day, question: currentQuestion(stored), hits: hitsOf(stored), summary: summaryOf(id, stored), resumed: true };
}

export type AnswerResult = { outcome: AnswerOutcome } | { error: "not-found" | "out-of-order" };

/**
 * Responde la pregunta `index` de la partida `id` con la hora del servidor. Reenviar una respuesta devuelve la que
 * contó; si la memoria de esta instancia se ha quedado atrás (la partida siguió en otra), manda la base de datos.
 */
export async function answerStoredRun(id: string, index: number, choice: Choice | null, now: number): Promise<AnswerResult> {
  let day = "";
  const result = await runs.play(id, (state) => {
    day = state.day;
    return answerRun(state, index, choice, now) ?? { error: "out-of-order" as const };
  });
  if ("outcome" in result) {
    const { summary } = result.outcome;
    // Acabada: con su recibo, para pasarla a la cuenta (Tarea 8.5); con la cuenta si se empezó con sesión (8.6)
    return summary ? { outcome: { ...result.outcome, summary: withReceipt(summary, { run: id, game: GAME, day, ms: summary.ms, user: runs.userOf(id) }) } } : result;
  }
  return { error: result.error === "not-found" ? "not-found" : "out-of-order" };
}
