"use client";

// Una partida del modo libre en el navegador (Tarea 8B.2): empezarla (con la sesión, si la hay: solo así entra en el top),
// seguirla al recargar (el número de la partida, en sessionStorage), las jugadas y, al acabar, tu récord del dispositivo.
// Todo lo decide el servidor: aquí solo se pinta lo que devuelve.
import { useCallback, useEffect, useRef, useState } from "react";
import { MINIJUEGOS_RUN_PREFIX, type Minigame, type TopStatus } from "@/lib/minijuegos";
import { saveDeviceRecord } from "@/lib/minijuegos-store";
import { ApiError, errorText, getRun, loadList, postMove, startRun, type RunReply } from "./game-api";

export type RunResult = { score: number; tie?: number };

type State<V> = {
  /** idle = sin partida (pantalla de inicio), loading = empezando o retomando, ready = en juego o acabada. */
  phase: "idle" | "loading" | "ready" | "failed";
  run: string | null;
  view: V | null;
  /** Al acabar: qué ha pasado con el top. */
  top: TopStatus | null;
  /** Al acabar: has batido tu récord de este dispositivo. */
  record: boolean;
  /** Jugadas que ya había al abrir la partida (esas no se animan). */
  seen: number;
  pending: boolean;
  /** No se ha podido empezar o retomar. */
  error: string | null;
  /** Una jugada que no ha valido (se queda la partida como estaba). */
  notice: string | null;
  /** Partidas apuntadas en el top en esta visita (el top se vuelve a pedir). */
  saves: number;
};

const INITIAL = { phase: "idle", run: null, view: null, top: null, record: false, seen: 0, pending: false, error: null, notice: null, saves: 0 } as const;

function readRun(key: string): string | null {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeRun(key: string, run: string | null) {
  try {
    if (run) sessionStorage.setItem(key, run);
    else sessionStorage.removeItem(key);
  } catch {
    // Sin almacenamiento: al recargar se empieza otra.
  }
}

/**
 * `autoStart`: al entrar se empieza sola (los de adivinar); si no, espera a `start` (¿Más o menos?: el reloj corre desde
 * la primera pregunta). `resultOf`: la cifra del récord de una partida acabada. `movesOf`: jugadas que ya tiene una vista.
 */
export function useMinigameRun<V extends { finished: boolean }>(
  game: Minigame,
  { autoStart, resultOf, movesOf }: { autoStart: boolean; resultOf: (view: V) => RunResult; movesOf: (view: V) => number }
) {
  const key = `${MINIJUEGOS_RUN_PREFIX}${game.id}`;
  const [state, setState] = useState<State<V>>(INITIAL);
  const busy = useRef(false);
  // Una partida que se está cerrando (al salir a mitad) o retomando: la nueva espera a que su racha quede apuntada
  const settling = useRef<Promise<void> | null>(null);
  // Las partidas ya apuntadas en tu récord (al volver a una acabada no se celebra otra vez)
  const counted = useRef(new Set<string>());
  const hooks = useRef({ resultOf, movesOf });
  useEffect(() => {
    hooks.current = { resultOf, movesOf };
  });

  /** Lo que llega del servidor: al acabar, tu récord del dispositivo y fuera de la pestaña (al recargar, otra). */
  const settle = useCallback(
    (reply: RunReply<V>, extra: Partial<State<V>> = {}) => {
      const { run, view } = reply;
      if (!run || !view) return;
      let record = false;
      if (view.finished) {
        writeRun(key, null);
        if (!counted.current.has(run)) {
          counted.current.add(run);
          const result = hooks.current.resultOf(view);
          record = result.score > 0 && saveDeviceRecord(game.id, { ...result, at: Date.now() });
        }
      } else {
        writeRun(key, run);
      }
      setState((s) => ({
        ...s,
        ...extra,
        phase: "ready",
        run,
        view,
        top: reply.top ?? (view.finished ? s.top : null),
        saves: s.saves + (reply.top?.status === "saved" && s.top?.status !== "saved" ? 1 : 0),
        record: view.finished ? record || (s.run === run && s.record) : false,
        pending: false,
        error: null,
        notice: null,
      }));
    },
    [game.id, key]
  );

  /** Partida nueva; devuelve su primera vista (null si no se ha podido: el error queda en `error`). */
  const start = useCallback(async (): Promise<V | null> => {
    if (settling.current) await settling.current;
    if (busy.current) return null;
    busy.current = true;
    setState((s) => ({ ...s, phase: "loading", error: null, notice: null }));
    try {
      const reply = await startRun<V>(game.id);
      settle(reply, { seen: 0, top: null, record: false });
      return reply.view;
    } catch (error) {
      setState((s) => ({ ...s, phase: "failed", error: errorText(error) }));
      return null;
    } finally {
      busy.current = false;
    }
  }, [game.id, settle]);

  // Al entrar: la partida de esta pestaña (si la hay) o, en los de adivinar, una nueva
  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    const saved = readRun(key);
    if (!saved) {
      if (autoStart) queueMicrotask(() => void start());
      return;
    }
    busy.current = true;
    queueMicrotask(() => setState((s) => ({ ...s, phase: "loading" })));
    settling.current = getRun<V>(game.id, saved)
      .then((reply) => {
        busy.current = false;
        if (reply.run && reply.view) {
          settle(reply, { seen: hooks.current.movesOf(reply.view) });
          return;
        }
        writeRun(key, null);
        if (autoStart) void start();
        else setState((s) => ({ ...INITIAL, saves: s.saves }));
      })
      .catch((error) => {
        busy.current = false;
        writeRun(key, null);
        if (autoStart) void start();
        else setState((s) => ({ ...INITIAL, saves: s.saves, error: errorText(error) }));
      })
      .finally(() => {
        settling.current = null;
      });
  }, [autoStart, game.id, key, settle, start]);

  /** Una jugada; devuelve la vista nueva (null si no ha valido: el aviso queda en `notice`). */
  const move = useCallback(
    async (body: { action: "answer" | "guess" | "teams"; index: number } & Record<string, unknown>): Promise<V | null> => {
      const run = state.run;
      if (!run || busy.current) return null;
      busy.current = true;
      setState((s) => ({ ...s, pending: true, notice: null }));
      try {
        const reply = await postMove<V>(game.id, { ...body, run });
        settle(reply);
        return reply.view;
      } catch (error) {
        // La partida ya no existe (se borran a los 4 días): se empieza otra
        if (error instanceof ApiError && error.code === "not-found") writeRun(key, null);
        setState((s) => ({ ...s, pending: false, notice: errorText(error) }));
        return null;
      } finally {
        busy.current = false;
      }
    },
    [game.id, key, settle, state.run]
  );

  /**
   * Salir a mitad: se vuelve a pedir la partida y el servidor da por fallada la pregunta que estaba en pantalla, así la
   * racha que llevabas queda apuntada. `delay` = lo que falta para que corra el reloj de la siguiente. Sin conexión, se
   * arregla al volver (el número de la partida sigue en la pestaña).
   */
  const leave = useCallback(
    (delay: number) => {
      const run = state.run;
      if (!run || !state.view || state.view.finished || settling.current) return;
      settling.current = new Promise((resolve) => setTimeout(resolve, delay))
        .then(() => getRun<V>(game.id, run))
        .then((reply) => settle(reply))
        .catch(() => undefined)
        .finally(() => {
          settling.current = null;
        });
    },
    [game.id, settle, state.run, state.view]
  );

  return { ...state, start, move, leave };
}

/** A quién se puede decir en las partidas del día `day` (null mientras llega o sin partida). */
export function usePlayerList<T>(game: Minigame, day: string | null): { list: T[] | null; failure: string | null } {
  const [loaded, setLoaded] = useState<{ day: string; list: T[] | null; failure: string | null } | null>(null);
  useEffect(() => {
    if (!day) return;
    let cancelled = false;
    loadList<T>(game.id, day).then(
      (list) => !cancelled && setLoaded({ day, list, failure: null }),
      (error) => !cancelled && setLoaded({ day, list: null, failure: errorText(error) })
    );
    return () => {
      cancelled = true;
    };
  }, [game.id, day]);
  return loaded && loaded.day === day ? { list: loaded.list, failure: loaded.failure } : { list: null, failure: null };
}

/** En esta pestaña hay una partida a medias de este juego (para seguirla con PRESS START en lugar de empezar otra). */
export function hasSavedRun(id: string): boolean {
  try {
    return sessionStorage.getItem(`${MINIJUEGOS_RUN_PREFIX}${id}`) !== null;
  } catch {
    return false;
  }
}
