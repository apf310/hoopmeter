"use client";

// Sonidos de la recreativa de los Minijuegos (menú y juegos): sintetizados con Web Audio, sin archivos. Suenan flojo y solo
// después de un toque o una tecla. Silenciarlos se recuerda en el dispositivo (`hoopmeter:minijuegos-sonido`).
import { useSyncExternalStore } from "react";
import { MINIJUEGOS_SOUND_KEY } from "@/lib/minijuegos";

export type CabinetSound = "move" | "filter" | "start" | "locked" | "back" | "hit" | "streak" | "miss" | "tick" | "over" | "record";

/** Una nota: cuándo empieza y cuánto dura (s), la frecuencia (y a cuál se desliza) y la forma de la onda. */
type Note = { at: number; length: number; from: number; to?: number; wave?: OscillatorType };

const SOUNDS: Record<CabinetSound, readonly Note[]> = {
  move: [{ at: 0, length: 0.045, from: 620, to: 540 }],
  filter: [
    { at: 0, length: 0.04, from: 190, to: 120, wave: "triangle" },
    { at: 0.035, length: 0.05, from: 440 },
  ],
  // La moneda y el arranque
  start: [
    { at: 0, length: 0.07, from: 1047 },
    { at: 0.07, length: 0.22, from: 1568 },
    { at: 0.24, length: 0.07, from: 784 },
    { at: 0.31, length: 0.28, from: 1175 },
  ],
  locked: [
    { at: 0, length: 0.09, from: 150 },
    { at: 0.12, length: 0.14, from: 110 },
  ],
  // Volver al menú: el arranque al revés
  back: [
    { at: 0, length: 0.07, from: 784 },
    { at: 0.07, length: 0.16, from: 392 },
  ],
  hit: [
    { at: 0, length: 0.07, from: 988 },
    { at: 0.07, length: 0.2, from: 1319 },
  ],
  streak: [
    { at: 0, length: 0.07, from: 784 },
    { at: 0.07, length: 0.07, from: 988 },
    { at: 0.14, length: 0.07, from: 1175 },
    { at: 0.21, length: 0.26, from: 1568 },
  ],
  miss: [
    { at: 0, length: 0.3, from: 233, to: 82, wave: "sawtooth" },
    { at: 0.04, length: 0.26, from: 116, to: 58 },
  ],
  // Los últimos segundos
  tick: [{ at: 0, length: 0.035, from: 1480 }],
  over: [
    { at: 0, length: 0.16, from: 523 },
    { at: 0.17, length: 0.16, from: 415 },
    { at: 0.34, length: 0.16, from: 349 },
    { at: 0.51, length: 0.5, from: 262, to: 247 },
  ],
  record: [
    { at: 0, length: 0.09, from: 784 },
    { at: 0.1, length: 0.09, from: 784 },
    { at: 0.2, length: 0.09, from: 1047 },
    { at: 0.3, length: 0.18, from: 1319 },
    { at: 0.5, length: 0.09, from: 1175 },
    { at: 0.6, length: 0.45, from: 1568 },
  ],
};

const VOLUME = 0.045;

// ---------------------------------------------------------------------------------------------------------
// Silencio

const listeners = new Set<() => void>();
let muted: boolean | null = null;

function isMuted(): boolean {
  if (muted === null) {
    try {
      muted = localStorage.getItem(MINIJUEGOS_SOUND_KEY) === "off";
    } catch {
      muted = false;
    }
  }
  return muted;
}

function emit(next: boolean) {
  muted = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function useSoundMuted(): boolean {
  return useSyncExternalStore(subscribe, isMuted, () => false);
}

export function setSoundMuted(next: boolean) {
  try {
    if (next) localStorage.setItem(MINIJUEGOS_SOUND_KEY, "off");
    else localStorage.removeItem(MINIJUEGOS_SOUND_KEY);
  } catch {
    // Sin almacenamiento: vale para esta visita.
  }
  emit(next);
}

/** "Borrar los datos de este dispositivo". */
export const forgetSoundChoice = () => setSoundMuted(false);

// ---------------------------------------------------------------------------------------------------------
// Sintetizador

let context: AudioContext | null = null;
let idle = 0;

export function playSound(sound: CabinetSound) {
  if (isMuted() || typeof AudioContext === "undefined") return;
  try {
    context ??= new AudioContext();
    const audio = context;
    void audio.resume();
    const now = audio.currentTime + 0.005;
    for (const { at, length, from, to, wave = "square" } of SOUNDS[sound]) {
      const start = now + at;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = wave;
      oscillator.frequency.setValueAtTime(from, start);
      if (to) oscillator.frequency.linearRampToValueAtTime(to, start + length);
      gain.gain.setValueAtTime(VOLUME, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + length);
    }
    // En reposo no deja el audio del móvil abierto
    window.clearTimeout(idle);
    idle = window.setTimeout(() => void audio.suspend(), 1_500);
  } catch {
    // Sin audio se juega igual.
  }
}
