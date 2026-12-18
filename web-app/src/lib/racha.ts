// Partidas de "adivina jugadores seguidos" del modo libre (Tarea 8B.2): el Radar, Carrera oculta y Tiro Ciego. Puro y
// sin dependencias (tests con `node --test` en los de cada juego).
//
// Cada partida es una ristra de jugadores al azar (sin repetir en la partida) que elige el servidor: acertar uno suma 1 a
// la racha y trae el siguiente; cómo se pierde lo dice cada juego (6 intentos por jugador en el Radar y la Carrera; 3
// vidas para toda la partida en Tiro Ciego). Todas las jugadas van en orden en `answers` (la jugada n.º `index` es la
// `index`): así `game_run_advance` (`juegos.sql`) solo guarda una jugada si la partida seguía donde estaba.

export type Rng = () => number;

export type PlayerStreak<M, T extends { id: number }> = {
  v: 2;
  /** Día del portal en que empezó (lo pide la tabla de partidas y la foto del día). */
  day: string;
  /** Todas las jugadas en orden, también las de los jugadores ya acertados. */
  answers: M[];
  /** Los acertados, en orden: la racha. */
  done: number[];
  /** El jugador en curso, con lo que hace falta para jugarlo (nunca sale tal cual); null si ya no quedan. */
  current: T | null;
  /** Jugada con la que empezó el jugador en curso. */
  start: number;
  /** Perdida: el jugador en curso se queda para destaparlo. */
  over: boolean;
};

export const newPlayerStreak = <M, T extends { id: number }>(day: string, first: T): PlayerStreak<M, T> => ({
  v: 2,
  day,
  answers: [],
  done: [],
  current: first,
  start: 0,
  over: false,
});

/** Acabada: perdida, o sin más jugadores (los acertó todos). */
export const isStreakOver = (run: Pick<PlayerStreak<unknown, { id: number }>, "over" | "current">): boolean => run.over || run.current === null;

/** Las jugadas del jugador en curso. */
export const currentMoves = <M>(run: Pick<PlayerStreak<M, { id: number }>, "answers" | "start">): M[] => run.answers.slice(run.start);

/** Los que ya han salido en la partida (los acertados y el de ahora). */
export const usedIds = (run: Pick<PlayerStreak<unknown, { id: number }>, "done" | "current">): Set<number> =>
  new Set(run.current ? [...run.done, run.current.id] : run.done);

/** Al azar entre los candidatos que aún no han salido en la partida; null si ya han salido todos. */
export function pickNext(candidates: readonly number[], used: ReadonlySet<number>, rng: Rng): number | null {
  const left = candidates.filter((id) => !used.has(id));
  return left.length === 0 ? null : left[Math.floor(rng() * left.length)];
}

/**
 * Qué hacer con la jugada `index`: repetir una ya hecha (devuelve lo que contó), jugarla o rechazarla (saltarse una, o
 * seguir con la partida acabada).
 */
export function indexCheck(run: PlayerStreak<unknown, { id: number }>, index: number): "replay" | "play" | "out-of-order" {
  if (!Number.isInteger(index) || index < 0) return "out-of-order";
  if (index < run.answers.length) return "replay";
  return index === run.answers.length && !isStreakOver(run) ? "play" : "out-of-order";
}

/**
 * Apunta una jugada: si acierta, el jugador pasa a la racha y entra `next` (null = no quedan: se acaba); si con ella se
 * pierde (`lost`, lo decide cada juego), la partida se acaba con el jugador a la vista.
 */
export function applyMove<M, T extends { id: number }>(
  run: PlayerStreak<M, T>,
  move: M,
  { hit, lost }: { hit: boolean; lost: boolean },
  next: T | null
): PlayerStreak<M, T> {
  const answers = [...run.answers, move];
  if (hit && run.current) return { ...run, answers, done: [...run.done, run.current.id], current: next, start: answers.length };
  return { ...run, answers, over: lost };
}

/** La forma común de una partida guardada (lo de cada juego lo comprueba él). */
export function isPlayerStreak(value: unknown, isMove: (m: unknown) => boolean, isCurrent: (c: unknown) => boolean): boolean {
  const run = value as PlayerStreak<unknown, { id: number }> | null;
  return (
    !!run &&
    run.v === 2 &&
    typeof run.day === "string" &&
    Array.isArray(run.answers) &&
    run.answers.every(isMove) &&
    Array.isArray(run.done) &&
    run.done.every((id) => Number.isInteger(id)) &&
    Number.isInteger(run.start) &&
    run.start >= 0 &&
    run.start <= run.answers.length &&
    typeof run.over === "boolean" &&
    (run.current === null || (isCurrent(run.current) && Number.isInteger(run.current.id)))
  );
}
