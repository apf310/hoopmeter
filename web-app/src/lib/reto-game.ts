// La partida del Reto (Tarea 8.13): la foto del día, lo que ve el cliente y los puntos. Puro (tests con `node --test`).
//
// El Reto se juega con las piezas de Adivina el jugador (radar, Tarea 8.3) y de Tiro Ciego (mapa de tiro, Tarea 8.11),
// según el día de la semana. Lo nuevo: lo que vale (el tiro, por la media del jugador) vive en la foto del día y en la
// partida del servidor, y **solo sale en la vista al acabar** (`summary`). Lo que devuelven Adivina y Tiro Ciego con sus
// puntos de antes se quita: aquí solo cuentan los del Reto.
import {
  guessRun as guessRadar,
  isDayPuzzle as isRadarPuzzle,
  publicPuzzle as publicRadar,
  viewRun as viewRadar,
  type DayPuzzle as RadarPuzzle,
  type GuessError,
  type PublicPuzzle as RadarPublic,
  type RunView as RadarView,
} from "./adivina.ts";
import {
  guessRun as guessTiro,
  isDayPuzzle as isTiroPuzzle,
  publicPuzzle as publicTiro,
  viewRun as viewTiro,
  type DayPuzzle as TiroPuzzle,
  type PublicPuzzle as TiroPublic,
  type RunView as TiroView,
} from "./tiro-ciego.ts";
import { isShotId, RETO_GUESSES, retoPoints, type ShotId } from "./reto.ts";

export type { GuessError };

/** La foto del día (nunca sale tal cual del servidor): el jugador, lo que vale y su radar o su mapa. */
export type RetoDay = { v: 1; day: string; target: number; shot: ShotId; media: number } & (
  | { format: "radar"; radar: RadarPuzzle }
  | { format: "tiro"; tiro: TiroPuzzle }
);

/** Lo que ve el cliente antes de jugar: el formato, el radar o el mapa y a quién se puede decir. Nunca lo que vale. */
export type RetoPublic = { day: string } & ({ format: "radar"; radar: RadarPublic } | { format: "tiro"; tiro: TiroPublic });

export function publicReto(day: RetoDay): RetoPublic {
  return day.format === "radar" ? { day: day.day, format: "radar", radar: publicRadar(day.radar) } : { day: day.day, format: "tiro", tiro: publicTiro(day.tiro) };
}

export function isRetoDay(value: unknown): value is RetoDay {
  const d = value as RetoDay | null;
  if (!d || d.v !== 1 || typeof d.day !== "string" || !Number.isInteger(d.target) || !isShotId(d.shot) || typeof d.media !== "number") return false;
  if (d.format === "radar") return isRadarPuzzle(d.radar) && d.radar.target === d.target && d.radar.day === d.day;
  if (d.format === "tiro") return isTiroPuzzle(d.tiro) && d.tiro.target === d.target && d.tiro.day === d.day;
  return false;
}

/** La partida en el servidor: el jugador del día, lo que vale y los ids que se han dicho. */
export type RetoRun = { v: 1; day: string; target: number; shot: ShotId; answers: number[] };

export const newRetoRun = (day: Pick<RetoDay, "day" | "target" | "shot">): RetoRun => ({ v: 1, day: day.day, target: day.target, shot: day.shot, answers: [] });

export function isRetoRun(value: unknown): value is RetoRun {
  const run = value as RetoRun | null;
  return (
    !!run &&
    run.v === 1 &&
    typeof run.day === "string" &&
    Number.isInteger(run.target) &&
    isShotId(run.shot) &&
    Array.isArray(run.answers) &&
    run.answers.length <= RETO_GUESSES &&
    run.answers.every((id) => Number.isInteger(id))
  );
}

/** Cómo va: si ha acertado, en qué intento, si ha acabado y sus puntos (los del Reto). */
export function retoScore(run: RetoRun): { solved: boolean; attempts: number; finished: boolean; points: number } {
  const hit = run.answers.indexOf(run.target);
  const solved = hit >= 0;
  const attempts = solved ? hit + 1 : run.answers.length;
  return { solved, attempts, finished: solved || attempts >= RETO_GUESSES, points: retoPoints(run.shot, attempts, solved) };
}

/**
 * Al acabar: lo que valía y lo que da. `marks` = un cuadro por intento (🟥 fallo, 🟩 acierto) para compartir: nunca el
 * nombre, los puntos ni el tiro.
 */
export type RetoSummary = { points: number; attempts: number; solved: boolean; shot: ShotId; media: number; rows: string[]; /** Lo añade la API (`game-receipt.ts`). */ receipt?: string };

export type RetoView = { day: string; solved: boolean; finished: boolean; summary: RetoSummary | null } & (
  | { format: "radar"; board: RadarView }
  | { format: "tiro"; board: TiroView }
);

const marksOf = (answers: readonly number[], target: number): string => answers.map((id) => (id === target ? "o" : "x")).join("");

/** Lo que se ve de una partida. Los puntos de Adivina y Tiro Ciego se quitan (`board.summary` = null). */
export function viewReto(run: RetoRun, day: RetoDay): RetoView {
  const { solved, attempts, finished, points } = retoScore(run);
  const inner = { v: 1 as const, day: run.day, target: run.target, answers: run.answers };
  const summary: RetoSummary | null = finished ? { points, attempts, solved, shot: run.shot, media: day.media, rows: [marksOf(run.answers, run.target)] } : null;
  return day.format === "radar"
    ? { day: run.day, solved, finished, summary, format: "radar", board: { ...viewRadar(inner, day.radar), summary: null } }
    : { day: run.day, solved, finished, summary, format: "tiro", board: { ...viewTiro(inner, day.tiro), summary: null } };
}

/**
 * Intento `index` diciendo `playerId`, con las reglas de Adivina o Tiro Ciego (un intento ya contestado devuelve lo que
 * contó; ni un jugador que no está ni uno ya dicho gastan intento).
 */
export function guessReto(run: RetoRun, day: RetoDay, index: number, playerId: number): { state: RetoRun; outcome: RetoView; changed: boolean } | { error: GuessError } {
  const inner = { v: 1 as const, day: run.day, target: run.target, answers: run.answers };
  const result = day.format === "radar" ? guessRadar(inner, day.radar, index, playerId) : guessTiro(inner, day.tiro, index, playerId);
  if ("error" in result) return result;
  const state: RetoRun = { ...run, answers: result.state.answers };
  return { state, outcome: viewReto(state, day), changed: result.changed };
}
