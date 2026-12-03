"use client";

// Notas de Hoopmeter de los partidos del pasaporte (Tarea 8.12), solo en Nivel 2 o 3: se piden a
// `/api/pasaporte/notas` (id y nota, nada más) y se guardan en memoria (nunca en el dispositivo). En Nivel 1 no se pide
// nada y el hook devuelve null.
import { useEffect, useSyncExternalStore } from "react";
import { MAX_SCORE_IDS, readScores } from "@/lib/pasaporte";

/** Una nota que aún no existe (partido sin terminar) se vuelve a pedir pasado este rato. */
const RETRY_NULL_MS = 5 * 60_000;

type Known = { score: number | null; at: number };

const known = new Map<string, Known>();
const inflight = new Set<string>();
const listeners = new Set<() => void>();
let snapshot: ReadonlyMap<string, number | null> = new Map();

function emit() {
  snapshot = new Map([...known].map(([id, k]) => [id, k.score]));
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function load(ids: readonly string[]) {
  const now = Date.now();
  const missing = ids.filter((id) => {
    if (inflight.has(id)) return false;
    const k = known.get(id);
    return !k || (k.score === null && now - k.at > RETRY_NULL_MS);
  });
  for (let i = 0; i < missing.length; i += MAX_SCORE_IDS) {
    const chunk = missing.slice(i, i + MAX_SCORE_IDS);
    chunk.forEach((id) => inflight.add(id));
    try {
      const response = await fetch(`/api/pasaporte/notas?ids=${chunk.join(",")}`);
      if (!response.ok) continue;
      const scores = readScores(await response.json());
      const at = Date.now();
      for (const id of chunk) known.set(id, { score: scores.get(id) ?? null, at });
      emit();
    } catch {
      // Sin conexión: se vuelve a intentar la próxima vez
    } finally {
      chunk.forEach((id) => inflight.delete(id));
    }
  }
}

const NONE: ReadonlyMap<string, number | null> = new Map();

/** Notas de Hoopmeter que ya se saben (de estos partidos o de otros); null si no se pueden ver (Nivel 1). */
export function usePassportScores(ids: readonly string[], visible: boolean): ReadonlyMap<string, number | null> | null {
  const scores = useSyncExternalStore(subscribe, () => snapshot, () => NONE);
  const key = visible ? ids.join(",") : "";
  useEffect(() => {
    if (key) void load(key.split(","));
  }, [key]);
  return visible ? scores : null;
}
