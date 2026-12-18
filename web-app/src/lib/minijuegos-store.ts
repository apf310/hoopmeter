"use client";

// Tu récord de cada minijuego en este dispositivo (Tarea 8B.1), en localStorage (`hoopmeter:minijuegos`). Sin cuenta se
// juega igual y el récord se queda aquí; el top de cada juego (Tarea 8B.2) lo valida el servidor. El nivel de spoilers
// nunca va aquí.
import { useSyncExternalStore } from "react";
import {
  keepRecord,
  MINIJUEGOS_STORAGE_KEY,
  parseRecords,
  serializeRecords,
  type DeviceRecord,
  type DeviceRecords,
  type MinigameId,
} from "@/lib/minijuegos";

const listeners = new Set<() => void>();
// En memoria además de en el almacenamiento: en modo privado sin localStorage se juega igual durante la sesión
let current: DeviceRecords | null = null;

function load(): DeviceRecords {
  try {
    return parseRecords(localStorage.getItem(MINIJUEGOS_STORAGE_KEY));
  } catch {
    return {};
  }
}

function snapshot(): DeviceRecords {
  current ??= load();
  return current;
}

function emit(next: DeviceRecords) {
  current = next;
  listeners.forEach((listener) => listener());
}

// Otra pestaña batió un récord: se relee
function onStorage(event: StorageEvent) {
  if (event.key !== null && event.key !== MINIJUEGOS_STORAGE_KEY) return;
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

/** Tus récords en este dispositivo; null en el servidor y al hidratar (no se sabe hasta leer el almacenamiento). */
export function useDeviceRecords(): DeviceRecords | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** Apunta una partida: si supera tu récord, pasa a serlo. Devuelve si lo ha batido. */
export function saveDeviceRecord(id: MinigameId, record: DeviceRecord): boolean {
  const before = snapshot();
  const next = keepRecord(before, id, record);
  if (next === before) return false;
  try {
    localStorage.setItem(MINIJUEGOS_STORAGE_KEY, serializeRecords(next));
  } catch {
    // Sin almacenamiento: se queda solo en memoria.
  }
  emit(next);
  return true;
}

/** "Borrar los datos de este dispositivo". */
export function forgetDeviceRecords() {
  try {
    localStorage.removeItem(MINIJUEGOS_STORAGE_KEY);
  } catch {
    // Nada que borrar.
  }
  emit({});
}
