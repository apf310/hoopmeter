"use client";

// Almacén del Pasaporte (Tarea 8.12) en localStorage: los partidos que has visto y tu nota. Sin cuenta se queda en el
// dispositivo; con ella, `account-store.ts` sube cada cambio y baja los de tus otros dispositivos (gana el más reciente
// de cada partido). El nivel de spoilers nunca va aquí, ni la nota de Hoopmeter: solo "Testigo", que se concede con la
// nota ya a la vista (`grantWitness`).
import { useSyncExternalStore } from "react";
import {
  EMPTY_PASSPORT,
  grantWitness,
  markSeen,
  mergePassport,
  parsePassport,
  PASSPORT_STORAGE_KEY,
  rateSeen,
  serializePassport,
  unmarkSeen,
  type Passport,
  type PassportEntry,
  type PassportGame,
} from "@/lib/pasaporte";
import type { SpoilerLevel } from "@/lib/spoilers";

const listeners = new Set<() => void>();
// En memoria además de en el almacenamiento: en modo privado sin localStorage funciona durante la sesión
let current: Passport | null = null;

function load(): Passport {
  try {
    return parsePassport(localStorage.getItem(PASSPORT_STORAGE_KEY));
  } catch {
    return EMPTY_PASSPORT;
  }
}

function snapshot(): Passport {
  current ??= load();
  return current;
}

function emit(next: Passport) {
  current = next;
  listeners.forEach((listener) => listener());
}

function save(next: Passport) {
  try {
    localStorage.setItem(PASSPORT_STORAGE_KEY, serializePassport(next));
  } catch {
    // Sin almacenamiento: se queda solo en memoria.
  }
  emit(next);
}

// Otra pestaña lo cambió: se relee
function onStorage(event: StorageEvent) {
  if (event.key !== null && event.key !== PASSPORT_STORAGE_KEY) return;
  emit(load());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  if (listeners.size === 1) window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener("storage", onStorage);
  };
}

/** El pasaporte del dispositivo; null en el servidor y al hidratar (no se sabe hasta leer el almacenamiento). */
export function usePassport(): Passport | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** Con la sesión abierta (Tarea 8.5), la cuenta se entera de cada cambio para subirlo. */
let editListener: (() => void) | null = null;

export function setPassportEditListener(listener: (() => void) | null) {
  editListener = listener;
}

function update(change: (passport: Passport, now: number) => Passport): Passport {
  const prev = snapshot();
  const next = change(prev, Date.now());
  if (next !== prev) {
    save(next);
    editListener?.();
  }
  return next;
}

/** "Lo he visto": solo el partido del calendario. */
export const markGameSeen = (game: PassportGame) => update((p, now) => markSeen(p, game, now));
export const unmarkGame = (id: string) => update((p, now) => unmarkSeen(p, id, now));
export const rateGame = (id: string, rating: number | null) => update((p, now) => rateSeen(p, id, rating, now));

// Testigos ganados en esta sesión (para celebrarlo una vez donde se ganaron; nunca se guarda)
const NO_NEWS: ReadonlySet<string> = new Set();
let news: ReadonlySet<string> = NO_NEWS;
const newsListeners = new Set<() => void>();

function setNews(next: ReadonlySet<string>) {
  news = next;
  newsListeners.forEach((listener) => listener());
}

function subscribeNews(listener: () => void) {
  newsListeners.add(listener);
  return () => newsListeners.delete(listener);
}

/** Partidos que acaban de dar "Testigo" en esta sesión (se celebra en Nivel 2 o 3; nunca en Nivel 1). */
export function useWitnessNews(): ReadonlySet<string> {
  return useSyncExternalStore(subscribeNews, () => news, () => NO_NEWS);
}

export function dismissWitnessNews(ids: Iterable<string>) {
  const next = new Set(news);
  for (const id of ids) next.delete(id);
  if (next.size !== news.size) setNews(next);
}

/**
 * "Testigo" para los partidos vistos con 9,5+ cuyas notas ya se ven (Nivel 2 o 3, fuera del diferido). Devuelve los
 * partidos que la acaban de ganar (y los apunta para celebrarlo); en Nivel 1, ninguno.
 */
export function grantWitnessFor(scores: ReadonlyMap<string, number | null>, level: SpoilerLevel): string[] {
  let granted: string[] = [];
  update((p, now) => {
    const result = grantWitness(p, scores, level, now);
    granted = result.granted;
    return result.passport;
  });
  if (granted.length > 0) setNews(new Set([...news, ...granted]));
  return granted;
}

/** El pasaporte de ahora (para la cuenta, fuera de React). */
export const devicePassport = (): Passport => snapshot();

/** Lo que trae la cuenta: para cada partido, el cambio más reciente. `sent` = lo que se acaba de subir (con su hora). */
export function mergeAccountPassport(entries: readonly PassportEntry[], sent?: ReadonlyMap<string, number>) {
  const prev = snapshot();
  const next = mergePassport(prev, entries, sent);
  if (next !== prev) save(next);
}

/** "Borrar los datos de este dispositivo" (/privacidad): el pasaporte fuera (con cuenta, sigue en ella). */
export function clearPassport() {
  try {
    localStorage.removeItem(PASSPORT_STORAGE_KEY);
  } catch {
    // Sin almacenamiento: ya solo estaba en memoria.
  }
  emit(EMPTY_PASSPORT);
}
