// Partidas de los retos en el servidor (Tareas 8.2-8.4, 8.10 y 8.11): ¿Más o menos?, Adivina el jugador, Carrera oculta, 3×3 y Tiro Ciego. Solo servidor.
//
// Viven en Supabase (`game_runs`, `backend-data/juegos.sql`), con la clave del GM (`GM_DB_SECRET`), para que cualquier
// instancia de Vercel pueda seguir una partida empezada en otra. Cada instancia recuerda además las suyas: lo normal es
// una sola llamada a la base de datos por jugada, la que la guarda (y solo si la partida seguía donde estaba: así
// reenviar una jugada, o mandar dos a la vez desde dos pestañas, nunca cuenta dos veces).
// Sin la clave, o si Supabase falla, la partida sigue en la memoria de la instancia: el juego nunca deja de funcionar.
//
// Con la sesión abierta (Tarea 8.6), la partida se guarda con la cuenta y cada cuenta tiene una sola por reto y día:
// empezar otra devuelve la que ya tenía (`create` → `existing`). Solo esas puntúan en el ranking (su recibo lleva la
// cuenta). Si Supabase no responde al crearla, la partida sigue en memoria pero sin cuenta: no puntúa (sin la base de
// datos no se puede asegurar que sea la única).
import { randomUUID } from "node:crypto";
import { saveAppError } from "./app-errors";
import { buildReport } from "./error-report";
import { getSupabase } from "./supabase";

export type RunGame = "mas-o-menos" | "adivina" | "carrera" | "3x3" | "tiro" | "reto";

const TIMEOUT_MS = 2_500;
const MEMORY_MS = 24 * 3_600_000;
const MEMORY_SIZE = 2_000;

export const gameSecret = () => process.env.GM_DB_SECRET || null;

/** Llamada a una función de la base de datos con tiempo máximo. */
export async function callGameDb(name: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await getSupabase().rpc(name, args).abortSignal(AbortSignal.timeout(TIMEOUT_MS));
  if (error) throw new Error(error.message);
  return data;
}

/**
 * Una partida que no se ha podido guardar en Supabase se juega solo en esta instancia: recargar en otra la pierde (y
 * deja empezar de cero). Se avisa en `app_errors` (Tarea 6.27) para que no pase días sin que nadie lo vea.
 */
function reportMemoryOnly(game: RunGame, what: string, error: unknown) {
  const message = `[juegos/${game}] ${what}: ${error instanceof Error ? error.message : String(error)}`;
  console.error(message);
  const report = buildReport({ message, path: "/api/juegos/reto" });
  if (report) void saveAppError("web-server", report);
}

/** Lo que guarda la base de datos de cada partida, además de su estado. */
export type RunScore = { score: number; totalMs: number; finished: boolean };

/** Resultado de aplicar una jugada: el estado nuevo y lo que se responde, o por qué no vale. */
export type Applied<S, O, E extends string> = { state: S; outcome: O; changed: boolean } | { error: E };

export type PlayResult<O, E extends string> = { outcome: O } | { error: E | "not-found" | "conflict" };

/** `user` = la cuenta con la que se empezó (solo si se guardó en la base de datos). */
type Entry<S> = { state: S; at: number; shared: boolean; user: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Almacén de las partidas de un reto. `step` = jugadas ya hechas (por defecto, las respuestas del estado; el Reto las
 * lleva dentro de la partida de su juego); `score` = lo que se guarda en sus columnas (puntos, tiempo y si ha acabado).
 */
export function createRunStore<S extends { day: string }>(
  game: RunGame,
  {
    isState,
    score,
    step = (state) => (state as S & { answers: unknown[] }).answers.length,
  }: { isState: (value: unknown) => value is S; score: (state: S) => RunScore; step?: (state: S) => number }
) {
  const memory = new Map<string, Entry<S>>();

  function remember(id: string, state: S, shared: boolean, user: string | null) {
    memory.delete(id);
    memory.set(id, { state, shared, user, at: Date.now() });
    if (memory.size > MEMORY_SIZE) memory.delete(memory.keys().next().value!);
  }

  function recall(id: string): Entry<S> | null {
    const entry = memory.get(id);
    if (entry && Date.now() - entry.at < MEMORY_MS) return entry;
    memory.delete(id);
    return null;
  }

  /** La partida tal como está en la base de datos. */
  async function loadShared(id: string): Promise<Entry<S> | null> {
    const key = gameSecret();
    if (!key) return null;
    try {
      const run = (await callGameDb("game_run_get", { p_secret: key, p_id: id })) as { game?: unknown; state?: unknown; user?: unknown } | null;
      if (!run || (run.game !== undefined && run.game !== game) || !isState(run.state)) return null;
      remember(id, run.state, true, typeof run.user === "string" && UUID.test(run.user) ? run.user : null);
      return recall(id);
    } catch (error) {
      console.error(`[juegos/${game}] partida no leída:`, error instanceof Error ? error.message : error);
      return null;
    }
  }

  /** Guarda la jugada `step` solo si la partida seguía ahí. false = otra petición la contestó antes. */
  async function advance(id: string, step: number, state: S, user: string | null): Promise<boolean> {
    const { score: points, totalMs, finished } = score(state);
    try {
      const saved = await callGameDb("game_run_advance", {
        p_secret: gameSecret(),
        p_id: id,
        p_step: step,
        p_state: state,
        p_score: points,
        p_total_ms: totalMs,
        p_finished: finished,
      });
      if (saved !== true) {
        memory.delete(id);
        return false;
      }
      remember(id, state, true, user);
    } catch (error) {
      // Supabase no responde: la partida sigue en esta instancia
      reportMemoryOnly(game, "jugada solo en esta instancia", error);
      remember(id, state, false, user);
    }
    return true;
  }

  return {
    /**
     * Guarda una partida nueva y devuelve su id. Con `user` (sesión abierta), si esa cuenta ya tenía una de este reto ese
     * día, devuelve esa (`existing`) en lugar de crear otra.
     */
    async create(state: S, user: string | null = null): Promise<{ id: string; existing: boolean }> {
      const id = randomUUID();
      const key = gameSecret();
      if (key) {
        try {
          // Sin sesión, sin `p_user`: así también vale con el `juegos.sql` de antes de la Tarea 8.6
          const saved = await callGameDb("game_run_create", { p_secret: key, p_id: id, p_game: game, p_day: state.day, p_state: state, ...(user ? { p_user: user } : {}) });
          if (typeof saved === "string" && saved !== id && UUID.test(saved)) {
            // La que ya tenía esa cuenta: se trae de la base de datos
            if (await loadShared(saved)) return { id: saved, existing: true };
            throw new Error("partida de la cuenta sin leer");
          }
          remember(id, state, true, user);
          return { id, existing: false };
        } catch (error) {
          reportMemoryOnly(game, "partida solo en esta instancia", error);
        }
      }
      remember(id, state, false, null);
      return { id, existing: false };
    },

    /** La cuenta con la que se empezó la partida (tras `get` o `play`), o null si se jugó sin sesión. */
    userOf(id: string): string | null {
      return recall(id)?.user ?? null;
    },

    /**
     * La partida, de esta instancia o de la base de datos; null si no existe o es de hace más de un día. Con `fresh`, la
     * de la base de datos aunque esté en memoria (la memoria puede ir por detrás si la partida siguió en otra instancia).
     */
    async get(id: string, { fresh = true }: { fresh?: boolean } = {}): Promise<S | null> {
      const entry = recall(id);
      if (entry?.shared && fresh) return (await loadShared(id))?.state ?? entry.state;
      return entry?.state ?? (await loadShared(id))?.state ?? null;
    },

    /**
     * Hace una jugada con `apply` (que decide con la hora del servidor). Repetir una jugada devuelve la que contó; si la
     * memoria de esta instancia se ha quedado atrás (la partida siguió en otra), manda la base de datos.
     */
    async play<O, E extends string>(id: string, apply: (state: S) => Applied<S, O, E>): Promise<PlayResult<O, E>> {
      let entry = recall(id) ?? (await loadShared(id));
      if (!entry) return { error: "not-found" };

      let result = apply(entry.state);
      if (("error" in result || !result.changed) && entry.shared) {
        const fresh = await loadShared(id);
        if (fresh) {
          entry = fresh;
          result = apply(entry.state);
        }
      }
      if ("error" in result) return { error: result.error };
      if (!result.changed) return { outcome: result.outcome };

      if (!entry.shared) {
        remember(id, result.state, false, entry.user);
        return { outcome: result.outcome };
      }
      if (await advance(id, step(entry.state), result.state, entry.user)) return { outcome: result.outcome };

      // Otra petición hizo esta jugada a la vez: vale la primera
      const winner = await loadShared(id);
      const replay = winner && apply(winner.state);
      return replay && !("error" in replay) && !replay.changed ? { outcome: replay.outcome } : { error: "conflict" };
    },
  };
}
