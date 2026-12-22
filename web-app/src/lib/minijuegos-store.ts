"use client";

// Tu récord de cada minijuego en este dispositivo (Tarea 8B.1), en localStorage (`hoopmeter:minijuegos`). Sin cuenta se
// juega igual y el récord se queda aquí; el top de cada juego (Tarea 8B.2) lo valida el servidor. El nivel de spoilers
// nunca va aquí.
import { useSyncExternalStore } from "react";
import {
  keepRecord,
  MINIJUEGOS_INITIALS_KEY,
  MINIJUEGOS_STORAGE_KEY,
  parseInitials,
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

// ---------------------------------------------------------------------------------------------------------
// Tus tres iniciales, sin cuenta (solo en este dispositivo: el top enseña las del alias)

const initialsListeners = new Set<() => void>();
// undefined = aún sin leer
let initials: string | null | undefined;

function initialsSnapshot(): string | null {
  if (initials === undefined) {
    try {
      initials = parseInitials(localStorage.getItem(MINIJUEGOS_INITIALS_KEY));
    } catch {
      initials = null;
    }
  }
  return initials;
}

function subscribeInitials(listener: () => void) {
  initialsListeners.add(listener);
  return () => void initialsListeners.delete(listener);
}

/** Las que pusiste en este dispositivo, o null. */
export function useDeviceInitials(): string | null {
  return useSyncExternalStore(subscribeInitials, initialsSnapshot, () => null);
}

export function saveDeviceInitials(next: string | null) {
  try {
    if (next) localStorage.setItem(MINIJUEGOS_INITIALS_KEY, next);
    else localStorage.removeItem(MINIJUEGOS_INITIALS_KEY);
  } catch {
    // Sin almacenamiento: valen para esta visita.
  }
  initials = next;
  initialsListeners.forEach((listener) => listener());
}

/** "Borrar los datos de este dispositivo": los récords y tus iniciales. */
export function forgetDeviceRecords() {
  try {
    localStorage.removeItem(MINIJUEGOS_STORAGE_KEY);
  } catch {
    // Nada que borrar.
  }
  emit({});
  saveDeviceInitials(null);
}
