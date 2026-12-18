// ¿Más o menos? en el servidor (Tarea 8.2; racha del modo libre desde la 8B.2): los jugadores de las preguntas y las
// partidas. Solo servidor.
//
// Cada pregunta la prepara el servidor (al empezar y con cada acierto): al cliente le llega sin la cifra del segundo
// jugador, y el reloj es el del servidor. Volver a una partida cortada (recargar) da por fallada la pregunta que ya estaba
// en pantalla (`resumeStreak`).
import { challengeDay } from "./games";
import { createRunStore } from "./game-runs";
import { answerStreak, buildPool, hitsOf, isFinished, isStreakRun, newStreak, resumeStreak, streakQuestion, viewStreak, type Pool, type StreakRun, type StreakView, type TeamTag } from "./mas-o-menos";
import type { GameStore } from "./minigame-store";
import { serverRng } from "./player-guess-data";
import { getExplorerSeasons, getPlayerExplorer, getTeams } from "./queries";
import { teamAccent, teamBackdrop } from "./team-colors";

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
// Partidas

const runs = createRunStore<StreakRun>("libre:mas-o-menos", {
  isState: isStreakRun,
  score: (run) => ({ score: hitsOf(run), totalMs: run.answers.reduce((sum, a) => sum + a.ms, 0), finished: isFinished(run) }),
});

const finishOf = (view: StreakView) => (view.finished ? { score: view.hits, tie: null, detail: { answered: view.answered, ms: view.ms } } : null);

export const masGame: GameStore<StreakView> = {
  async start(user) {
    const pool = await getPool();
    const first = streakQuestion(pool, 0, new Set(), serverRng);
    if (!first) throw new Error("[minijuegos/mas-o-menos] sin jugadores");
    const run = newStreak(first, challengeDay(Date.now()), Date.now());
    const { id } = await runs.create(run, user);
    return { id, view: viewStreak(run) };
  },

  /** Volver a una partida: la pregunta que ya estaba en pantalla cuenta como fallo. */
  async get(id) {
    const result = await runs.play(id, (run) => {
      const { state, changed } = resumeStreak(run, Date.now());
      return { state, outcome: viewStreak(state), changed };
    });
    return "error" in result ? null : { view: result.outcome, finish: finishOf(result.outcome) };
  },

  async move(id, move) {
    if (move.choice === undefined) return { error: "bad-move" };
    const pool = await getPool();
    const result = await runs.play(id, (run) => {
      const next = streakQuestion(pool, run.answers.length + 1, new Set(run.used), serverRng);
      return answerStreak(run, move.index, move.choice!, Date.now(), next) ?? { error: "out-of-order" as const };
    });
    if ("error" in result) return result;
    return { view: result.outcome, finish: finishOf(result.outcome) };
  },

  list: () => null,

  userOf: (id) => runs.userOf(id),
};
