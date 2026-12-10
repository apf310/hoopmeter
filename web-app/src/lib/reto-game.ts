// La partida del Reto (Tareas 8.13 y 8.17): la foto del día, lo que ve el cliente y los puntos. Puro (tests con `node --test`).
//
// El Reto se juega cada día con uno de los cinco juegos, con sus propias piezas: Adivina el jugador (radar, Tarea 8.3),
// Tiro Ciego (mapa de tiro, 8.11), ¿Más o menos? (8.2), Carrera oculta (8.4) y 3×3 (8.10). Cada uno corrige sus
// jugadas con sus reglas; lo que da cada partida es la escala única de `reto.ts`. Los puntos que traen las vistas de
// cada juego (los de antes, de sus ligas) se quitan: aquí solo cuentan los del Reto.
import {
  guessRun as guessRadar,
  isAdivinaRun,
  isDayPuzzle as isRadarPuzzle,
  newRun as newRadarRun,
  publicPuzzle as publicRadar,
  viewRun as viewRadar,
  type AdivinaRun,
  type DayPuzzle as RadarPuzzle,
  type PublicPuzzle as RadarPublic,
  type RunView as RadarRunView,
} from "./adivina.ts";
import {
  isCarreraRun,
  isDayPuzzle as isCarreraPuzzle,
  newRun as newCarreraRun,
  playRun as playCarrera,
  publicPuzzle as publicCarrera,
  runScore as carreraScore,
  TEAMS_MOVE,
  viewRun as viewCarrera,
  type CarreraRun,
  type DayPuzzle as CarreraPuzzle,
  type PublicPuzzle as CarreraPublic,
  type RunView as CarreraRunView,
} from "./carrera.ts";
import {
  guessRun as guessGrid,
  isCuadriculaRun,
  isDayPuzzle as isGridPuzzle,
  newRun as newGridRun,
  publicPuzzle as publicGrid,
  runScore as gridScore,
  viewRun as viewGrid,
  type CellCounts,
  type CuadriculaRun,
  type DayPuzzle as GridPuzzle,
  type PublicPuzzle as GridPublic,
  type RunView as GridRunView,
} from "./cuadricula.ts";
import {
  answerRows,
  answerRun,
  correctChoice,
  currentQuestion,
  hitsOf,
  isFinished as masFinished,
  isRunState as isMasRun,
  newRun as newMasRun,
  resumeRun,
  runSummary as masSummary,
  type AnswerOutcome,
  type AskedQuestion,
  type Choice,
  type Question,
  type RunState as MasRun,
} from "./mas-o-menos.ts";
import {
  guessRun as guessTiro,
  isDayPuzzle as isTiroPuzzle,
  isTiroRun,
  newRun as newTiroRun,
  publicPuzzle as publicTiro,
  viewRun as viewTiro,
  type DayPuzzle as TiroPuzzle,
  type PublicPuzzle as TiroPublic,
  type RunView as TiroRunView,
  type TiroRun,
} from "./tiro-ciego.ts";
import { GRID_CELLS, gridPoints, guessPoints, isRetoGame, MAS_QUESTIONS, masPoints, RETO_GUESSES, type RetoGame } from "./reto.ts";

export type { Choice };

// ---------------------------------------------------------------------------------------------------------
// La foto del día

/**
 * La foto del día (nunca sale tal cual del servidor): el juego que toca y lo que hace falta para jugarlo. `target` = el
 * jugador del día en los de adivinar; 0 en el 3×3 y en ¿Más o menos? (sus preguntas son de cada partida).
 */
export type RetoDay = { v: 2; day: string; target: number } & (
  | { game: "radar"; radar: RadarPuzzle }
  | { game: "tiro"; tiro: TiroPuzzle }
  | { game: "carrera"; carrera: CarreraPuzzle }
  | { game: "3x3"; grid: GridPuzzle }
  | { game: "mas-o-menos" }
);

/** Lo que ve el cliente antes de jugar: el juego y sus piezas sin la solución. */
export type RetoPublic = { day: string } & (
  | { game: "radar"; radar: RadarPublic }
  | { game: "tiro"; tiro: TiroPublic }
  | { game: "carrera"; carrera: CarreraPublic }
  | { game: "3x3"; grid: GridPublic }
  | { game: "mas-o-menos" }
);

export function publicReto(day: RetoDay): RetoPublic {
  switch (day.game) {
    case "radar":
      return { day: day.day, game: "radar", radar: publicRadar(day.radar) };
    case "tiro":
      return { day: day.day, game: "tiro", tiro: publicTiro(day.tiro) };
    case "carrera":
      return { day: day.day, game: "carrera", carrera: publicCarrera(day.carrera) };
    case "3x3":
      return { day: day.day, game: "3x3", grid: publicGrid(day.grid) };
    case "mas-o-menos":
      return { day: day.day, game: "mas-o-menos" };
  }
}

export function isRetoDay(value: unknown): value is RetoDay {
  const d = value as RetoDay | null;
  if (!d || d.v !== 2 || typeof d.day !== "string" || !Number.isInteger(d.target) || !isRetoGame(d.game)) return false;
  const same = (inner: { day: string; target: number }) => inner.day === d.day && inner.target === d.target;
  switch (d.game) {
    case "radar":
      return isRadarPuzzle(d.radar) && same(d.radar);
    case "tiro":
      return isTiroPuzzle(d.tiro) && same(d.tiro);
    case "carrera":
      return isCarreraPuzzle(d.carrera) && same(d.carrera);
    case "3x3":
      return isGridPuzzle(d.grid) && same(d.grid);
    case "mas-o-menos":
      return d.target === 0;
  }
}

// ---------------------------------------------------------------------------------------------------------
// La partida en el servidor: la de cada juego, con el día y el juego

export type RetoRun = { v: 2; day: string } & (
  | { game: "radar"; run: AdivinaRun }
  | { game: "tiro"; run: TiroRun }
  | { game: "carrera"; run: CarreraRun }
  | { game: "3x3"; run: CuadriculaRun }
  | { game: "mas-o-menos"; run: MasRun }
);

/** Una partida nueva con la foto del día. ¿Más o menos? necesita sus preguntas (de cada partida) y la hora del servidor. */
export function newRetoRun(day: RetoDay, mas?: { questions: Question[]; now: number }): RetoRun {
  const base = { v: 2 as const, day: day.day };
  switch (day.game) {
    case "radar":
      return { ...base, game: "radar", run: newRadarRun(day.radar) };
    case "tiro":
      return { ...base, game: "tiro", run: newTiroRun(day.tiro) };
    case "carrera":
      return { ...base, game: "carrera", run: newCarreraRun(day.carrera) };
    case "3x3":
      return { ...base, game: "3x3", run: newGridRun(day.grid) };
    case "mas-o-menos":
      if (!mas) throw new Error("¿Más o menos? sin preguntas");
      return { ...base, game: "mas-o-menos", run: newMasRun(mas.questions, day.day, mas.now) };
  }
}

export function isRetoRun(value: unknown): value is RetoRun {
  const r = value as RetoRun | null;
  if (!r || r.v !== 2 || typeof r.day !== "string" || !isRetoGame(r.game) || !r.run || r.run.day !== r.day) return false;
  switch (r.game) {
    case "radar":
      return isAdivinaRun(r.run);
    case "tiro":
      return isTiroRun(r.run);
    case "carrera":
      return isCarreraRun(r.run);
    case "3x3":
      return isCuadriculaRun(r.run);
    case "mas-o-menos":
      return isMasRun(r.run) && r.run.questions.length === MAS_QUESTIONS;
  }
}

/** La partida es de la foto de ese día (un juego distinto sería una partida de otra foto). */
export const matchesDay = (run: RetoRun, day: RetoDay): boolean => run.game === day.game && run.day === day.day;

// ---------------------------------------------------------------------------------------------------------
// Cómo va y lo que da

export type RetoScore = {
  solved: boolean;
  finished: boolean;
  points: number;
  /** En los de adivinar: el intento en que acertó (o los que lleva). */
  attempts: number;
  /** En ¿Más o menos? y el 3×3: aciertos. */
  hits: number;
  /** Carrera: con sus equipos a la vista. */
  withTeams: boolean;
  /** ¿Más o menos?: lo que tardó en responder (medido en el servidor). */
  ms: number;
};

function guessScore(run: { target: number; answers: readonly number[] }): Pick<RetoScore, "solved" | "finished" | "attempts"> {
  const hit = run.answers.indexOf(run.target);
  const solved = hit >= 0;
  const attempts = solved ? hit + 1 : run.answers.length;
  return { solved, attempts, finished: solved || attempts >= RETO_GUESSES };
}

export function retoScore(r: RetoRun): RetoScore {
  const none = { attempts: 0, hits: 0, withTeams: false, ms: 0 };
  switch (r.game) {
    case "radar":
    case "tiro": {
      const s = guessScore(r.run);
      return { ...none, ...s, points: guessPoints(s.attempts, s.solved) };
    }
    case "carrera": {
      const s = carreraScore(r.run);
      return { ...none, solved: s.solved, finished: s.finished, attempts: s.attempts, withTeams: s.withTeams, points: guessPoints(s.attempts, s.solved, s.withTeams) };
    }
    case "3x3": {
      const s = gridScore(r.run);
      const points = gridPoints(s.hits);
      return { ...none, hits: s.hits, finished: s.finished, solved: points > 0, points };
    }
    case "mas-o-menos": {
      const finished = masFinished(r.run);
      const hits = hitsOf(r.run);
      const points = finished ? masPoints(hits) : 0;
      return { ...none, hits, finished, solved: points > 0, points, ms: masSummary(r.run).ms };
    }
  }
}

// ---------------------------------------------------------------------------------------------------------
// Lo que se ve

/**
 * Al acabar: lo que da (la escala del Reto) y `rows`, los cuadros para compartir (🟥 fallo, 🟩 acierto, 🟨 acierto con
 * los equipos a la vista): nunca el nombre ni los puntos.
 */
export type RetoSummary = Omit<RetoScore, "finished"> & { game: RetoGame; rows: string[]; /** Solo 3×3: aciertos raros (se enseñan, no puntúan). */ jewels: number; /** Lo añade la API (`game-receipt.ts`). */ receipt?: string };

/** Lo que se ve de una pregunta ya contestada de ¿Más o menos?. */
export type MasReveal = Pick<AnswerOutcome, "index" | "choice" | "hit" | "late" | "value" | "correct">;

/**
 * ¿Más o menos?: la pregunta que toca (sin la cifra del segundo), los aciertos, `marks` (o acierto, x fallo, una por
 * pregunta contestada) y la última contestada.
 */
export type MasBoard = { day: string; question: AskedQuestion | null; hits: number; answered: number; total: number; marks: string; last: MasReveal | null; finished: boolean };

export type RetoView = { day: string; solved: boolean; finished: boolean; summary: RetoSummary | null } & (
  | { game: "radar"; board: Omit<RadarRunView, "summary"> }
  | { game: "tiro"; board: Omit<TiroRunView, "summary"> }
  | { game: "carrera"; board: Omit<CarreraRunView, "summary"> }
  | { game: "3x3"; board: Omit<GridRunView, "summary" | "points"> }
  | { game: "mas-o-menos"; board: MasBoard }
);

/** Las piezas de cada juego sin sus puntos de antes. */
function strip<T extends { summary: unknown }>(view: T): Omit<T, "summary"> {
  const rest: Partial<T> = { ...view };
  delete rest.summary;
  return rest as Omit<T, "summary">;
}

function masBoard(run: MasRun): MasBoard {
  const answered = run.answers.length;
  const lastIndex = answered - 1;
  const lastAnswer = run.answers[lastIndex];
  const lastQuestion = run.questions[lastIndex];
  return {
    day: run.day,
    question: currentQuestion(run),
    hits: hitsOf(run),
    answered,
    total: run.questions.length,
    marks: answerRows(run.answers).join(""),
    last:
      lastAnswer && lastQuestion
        ? {
            index: lastIndex,
            choice: lastAnswer.choice,
            hit: lastAnswer.hit,
            late: lastAnswer.late,
            value: lastQuestion.b.value,
            correct: correctChoice(lastQuestion),
          }
        : null,
    finished: masFinished(run),
  };
}

/** Lo que se ve de una partida. `counts` (3×3): lo puesto en cada casilla, para las más puestas al acabar. */
export function viewReto(r: RetoRun, day: RetoDay, counts?: CellCounts): RetoView {
  const score = retoScore(r);
  const { finished, solved } = score;
  const common = { day: r.day, solved, finished };
  const summaryOf = (rows: string[], jewels = 0): RetoSummary | null =>
    finished ? { game: r.game, points: score.points, solved, attempts: score.attempts, hits: score.hits, withTeams: score.withTeams, ms: score.ms, rows, jewels } : null;
  if (r.game === "radar" && day.game === "radar") {
    return { ...common, game: "radar", board: strip(viewRadar(r.run, day.radar)), summary: summaryOf([marks(r.run.answers, r.run.target)]) };
  }
  if (r.game === "tiro" && day.game === "tiro") {
    return { ...common, game: "tiro", board: strip(viewTiro(r.run, day.tiro)), summary: summaryOf([marks(r.run.answers, r.run.target)]) };
  }
  if (r.game === "carrera" && day.game === "carrera") {
    const view = viewCarrera(r.run, day.carrera);
    return { ...common, game: "carrera", board: strip(view), summary: summaryOf(view.summary?.rows ?? []) };
  }
  if (r.game === "3x3" && day.game === "3x3") {
    const view = viewGrid(r.run, day.grid, counts);
    const board: Partial<typeof view> = { ...view };
    delete board.summary;
    delete board.points;
    return { ...common, game: "3x3", board: board as Omit<typeof view, "summary" | "points">, summary: summaryOf(view.summary?.rows ?? [], view.summary?.jewels ?? 0) };
  }
  if (r.game === "mas-o-menos") {
    return { ...common, game: "mas-o-menos", board: masBoard(r.run), summary: summaryOf(masSummary(r.run).rows) };
  }
  throw new Error("Partida de otro juego");
}

const marks = (answers: readonly number[], target: number): string => answers.map((id) => (id === target ? "o" : "x")).join("");

// ---------------------------------------------------------------------------------------------------------
// Jugadas

/**
 * Una jugada: decir un jugador (en el 3×3, en una casilla), ver los equipos (Carrera) o responder (¿Más o menos?; null
 * = se acabó el tiempo).
 */
export type RetoMove = { kind: "guess"; player: number; cell: number | null } | { kind: "teams" } | { kind: "answer"; choice: Choice | null };

export type RetoMoveError = "out-of-order" | "unknown-player" | "repeated" | "cell-done" | "bad-cell" | "wrong-game";

/** Lo que necesitan algunas jugadas: la hora del servidor (¿Más o menos?) y lo puesto en cada casilla (3×3). */
export type MoveContext = { now: number; counts?: CellCounts };

/**
 * Jugada `index` con las reglas de su juego: una ya hecha devuelve lo que contó (`changed` false); ni un jugador que no
 * está, ni uno ya dicho, ni una casilla ya jugada gastan intento.
 */
export function playReto(
  r: RetoRun,
  day: RetoDay,
  index: number,
  move: RetoMove,
  ctx: MoveContext
): { state: RetoRun; outcome: RetoView; changed: boolean } | { error: RetoMoveError } {
  if (!matchesDay(r, day)) return { error: "wrong-game" };
  const done = (state: RetoRun, changed: boolean) => ({ state, outcome: viewReto(state, day, ctx.counts), changed });
  if (r.game === "radar" && day.game === "radar" && move.kind === "guess") {
    const result = guessRadar(r.run, day.radar, index, move.player);
    return "error" in result ? result : done({ ...r, run: result.state }, result.changed);
  }
  if (r.game === "tiro" && day.game === "tiro" && move.kind === "guess") {
    const result = guessTiro(r.run, day.tiro, index, move.player);
    return "error" in result ? result : done({ ...r, run: result.state }, result.changed);
  }
  if (r.game === "carrera" && day.game === "carrera" && move.kind !== "answer") {
    const result = playCarrera(r.run, day.carrera, index, move.kind === "teams" ? TEAMS_MOVE : move.player);
    return "error" in result ? result : done({ ...r, run: result.state }, result.changed);
  }
  if (r.game === "3x3" && day.game === "3x3" && move.kind === "guess") {
    if (move.cell === null) return { error: "bad-cell" };
    const result = guessGrid(r.run, day.grid, index, move.cell, move.player, ctx.counts);
    return "error" in result ? result : done({ ...r, run: result.state }, result.changed);
  }
  if (r.game === "mas-o-menos" && move.kind === "answer") {
    const result = answerRun(r.run, index, move.choice, ctx.now);
    return result ? done({ ...r, run: result.state }, result.changed) : { error: "out-of-order" };
  }
  return { error: "wrong-game" };
}

/**
 * Seguir una partida de ¿Más o menos? que se cortó: la pregunta que ya estaba en pantalla cuenta como fallo (así nadie
 * puede verla, salir, buscar la cifra y volver con el reloj a cero). En los demás juegos no cambia nada.
 */
export function resumeReto(r: RetoRun, now: number): { state: RetoRun; changed: boolean } {
  if (r.game !== "mas-o-menos") return { state: r, changed: false };
  const result = resumeRun(r.run, now);
  return result.changed ? { state: { ...r, run: result.state }, changed: true } : { state: r, changed: false };
}

/** Lo que tiene cada juego para jugar (intentos, preguntas o casillas). */
export const PLAYS_OF: Readonly<Record<RetoGame, number>> = { radar: RETO_GUESSES, tiro: RETO_GUESSES, carrera: RETO_GUESSES, "mas-o-menos": MAS_QUESTIONS, "3x3": GRID_CELLS };
