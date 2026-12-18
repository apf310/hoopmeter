// Lo común de los almacenes de cada minijuego del modo libre (Tarea 8B.2): lo que espera de ellos la API
// (`/api/minijuegos/[juego]`) y `minijuegos-server.ts`. Solo servidor.

/** Una jugada tal como llega a la API (cada juego usa lo suyo). */
export type MoveInput = {
  index: number;
  /** ¿Más o menos?: "mas", "menos" o null (sin tiempo). */
  choice?: "mas" | "menos" | null;
  /** El jugador que se dice. */
  player?: number;
  /** 3×3: la casilla. */
  cell?: number;
  /** Carrera oculta: ver sus equipos. */
  teams?: boolean;
};

export type MoveError = "not-found" | "conflict" | "out-of-order" | "unknown-player" | "repeated" | "cell-done" | "bad-cell" | "last-move" | "bad-move";

/** Lo que pasa al top al acabar: la cifra, el desempate (menos es mejor) y lo de la partida (nunca sale en el top). */
export type Finish = { score: number; tie: number | null; detail: Record<string, unknown> | null };

export type GameStore<V> = {
  /** Empieza una partida (con `user`, de esa cuenta: la única forma de entrar en el top). */
  start(user: string | null): Promise<{ id: string; view: V }>;
  /** Una partida empezada (`finish` si ha acabado: en ¿Más o menos?, volver a ella puede acabarla); null si ya no existe. */
  get(id: string): Promise<{ view: V; finish: Finish | null } | null>;
  /** Una jugada. `finish` = la partida ha acabado (también al repetir la última jugada). */
  move(id: string, move: MoveInput): Promise<{ view: V; finish: Finish | null } | { error: MoveError }>;
  /** A quién se puede decir en las partidas de ese día (igual para todos); null si el juego no tiene buscador. */
  list(day: string): Promise<unknown> | null;
  /** La cuenta con la que se empezó (tras `get` o `move`). */
  userOf(id: string): string | null;
};

/** Lo que pasa al top en los juegos de adivinar jugadores seguidos: la racha y quiénes fueron (nunca sale en el top). */
export const streakFinish = (view: { finished: boolean; score: number }, run: { done: number[] } | null): Finish | null =>
  view.finished ? { score: view.score, tie: null, detail: run ? { players: run.done } : null } : null;
