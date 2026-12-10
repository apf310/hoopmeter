// Las ligas en 3D (Tarea 8.19): lo que la pantalla `/juegos/ligas` decide sin dibujar nada. Cómo está cada liga para
// unos puntos (superada, la tuya o bloqueada), dónde va cada isla del carrusel según por dónde va el deslizamiento, qué
// islas se montan y si un gesto es girar la isla o cambiar de liga. Puro y sin dependencias de React ni de Three.js
// (tests con `node --test`); la escena está en `components/juegos/liga3d/`. Igual en los tres niveles de spoilers.
import { formatPoints, LIGAS, ligaOf, type Liga, type LigaId } from "./reto.ts";

// ---------------------------------------------------------------------------------------------------------
// Cómo está cada liga

export type LigaState = "passed" | "current" | "locked";

export type LigaView = {
  liga: Liga;
  index: number;
  state: LigaState;
  /** Lo que te falta para entrar (0 si ya has llegado). */
  missing: number;
  /** "250 – 499 puntos", "3.000 o más puntos". */
  range: string;
};

/** Las 8 ligas para unos puntos: las de antes, superadas; la tuya; las de después, bloqueadas (sin puntos, Barrio). */
export function ligaViews(points: number | null): LigaView[] {
  const safe = points === null ? 0 : Math.max(0, Math.floor(points));
  const current = ligaOf(safe).index;
  return LIGAS.map((liga, index) => {
    const next = LIGAS[index + 1];
    return {
      liga,
      index,
      state: index < current ? "passed" : index === current ? "current" : "locked",
      missing: Math.max(0, liga.from - safe),
      range: next ? `${formatPoints(liga.from)} – ${formatPoints(next.from - 1)} puntos` : `${formatPoints(liga.from)} o más puntos`,
    };
  });
}

/** El cielo de cada liga (arriba, abajo): el fondo detrás de su isla. */
export const LIGA_SKY: Readonly<Record<LigaId, readonly [string, string]>> = {
  barrio: ["#1e3a5f", "#0b1220"],
  amateur: ["#14532d", "#06140c"],
  universidad: ["#4c1515", "#12060a"],
  profesional: ["#172554", "#050a18"],
  allstar: ["#4c1d95", "#120726"],
  mvp: ["#5b3a07", "#120c02"],
  leyenda: ["#7c6a3a", "#1c160b"],
  goat: ["#0e4a5c", "#020b14"],
};

// ---------------------------------------------------------------------------------------------------------
// El carrusel

/** Distancia entre islas (en anchos de la isla de en medio) y tamaño de las de al lado, que asoman por los bordes. */
export const SLOT_SPACING = 0.98;
export const SIDE_SCALE = 0.44;
/** Lo que gira una isla mientras llega (radianes por liga de distancia): la nueva entra dando una vuelta entera, así que
 * las vecinas esperan en la misma postura que la de en medio. */
export const ARRIVAL_SPIN = Math.PI * 2;
/** Hasta qué distancia se dibuja una isla y hasta cuál se conserva montada (más allá, se libera). */
export const VISIBLE_RANGE = 1.9;
export const KEEP_RANGE = 2.5;

export type Slot = {
  /** Posición en anchos de la isla de en medio (x a la derecha, y arriba, z hacia el que mira). */
  x: number;
  y: number;
  z: number;
  scale: number;
  /** Giro extra por estar llegando o yéndose. */
  spin: number;
  visible: boolean;
};

/**
 * Dónde va una isla a `offset` ligas de la que se mira (negativo = a la izquierda; con decimales mientras se desliza). La
 * de en medio, entera; las de al lado, pequeñas, un poco más abajo y más atrás; más allá de `VISIBLE_RANGE`, ocultas.
 */
export function slotOf(offset: number): Slot {
  const d = Math.min(1, Math.abs(offset));
  const scale = 1 - (1 - SIDE_SCALE) * d;
  return {
    x: offset * SLOT_SPACING,
    y: -0.14 * d,
    z: -0.6 * d,
    scale,
    spin: (0 - offset) * ARRIVAL_SPIN,
    visible: Math.abs(offset) < VISIBLE_RANGE,
  };
}

/** Las islas que tienen que estar montadas cuando el carrusel va por `pos` (la de en medio y sus vecinas). */
export function mountedIslands(pos: number, count = LIGAS.length): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) if (Math.abs(i - pos) < KEEP_RANGE) out.push(i);
  return out;
}

/** La liga a la que se va, sin salirse de las 8. */
export const clampLiga = (index: number, count = LIGAS.length): number => Math.max(0, Math.min(count - 1, Math.round(index)));

// ---------------------------------------------------------------------------------------------------------
// Los gestos

/** Un deslizamiento rápido: tanto de lado, en tan poco tiempo y más de lado que de arriba abajo. */
export const FLICK_PX = 55;
export const FLICK_MS = 320;

/**
 * Qué hace un gesto al soltar: 1 = siguiente liga (deslizar hacia la izquierda), -1 = la anterior, 0 = nada (era
 * girar la isla). Solo cuenta como cambio si es rápido; arrastrar despacio siempre gira.
 */
export function swipeIntent({ dx, dy, ms }: { dx: number; dy: number; ms: number }): -1 | 0 | 1 {
  if (ms > FLICK_MS || Math.abs(dx) < FLICK_PX || Math.abs(dx) < Math.abs(dy) * 1.4) return 0;
  return dx < 0 ? 1 : -1;
}

/** Cuánto se puede inclinar la isla al arrastrar en vertical (radianes, sobre la inclinación de reposo). */
export const TILT_MIN = -0.32;
export const TILT_MAX = 0.42;
export const clampTilt = (tilt: number): number => Math.max(TILT_MIN, Math.min(TILT_MAX, tilt));
