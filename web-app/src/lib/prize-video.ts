// Entrega y vídeo de una pieza (Tarea 8.7): a oscuras, se enciende el foco y la pieza sube girando hasta el reposo; en
// el vídeo, después da una vuelta entera despacio y aparece debajo qué es y de quién. Línea de tiempo pura: la usan el
// visor (`components/prizes/prize-stage.ts`, la entrega al verla por primera vez) y el vídeo de compartir.

export const PRIZE_VIDEO_FPS = 30;
export const PRIZE_VIDEO_DURATION = 9;

/** Ángulo de reposo: un poco girada, como en el prototipo. */
export const PRIZE_REST = -0.5;
/** Lo que dura la entrega (subir y encenderse). */
export const REVEAL_SECONDS = 2.6;

const TURN = [3.4, 7.4] as const;
const CAPTION_START = 2.2;

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOut = (v: number) => 1 - (1 - clamp01(v)) ** 3;
const easeInOut = (v: number) => {
  const x = clamp01(v);
  return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2;
};

export type PrizePose = {
  /** Giro alrededor del eje vertical (radianes). */
  ry: number;
  rx: number;
  /** 0 → 1: sube desde abajo. */
  rise: number;
  /** 0 → 1: se enciende el foco. */
  light: number;
  /** 0 → 1: aparece el texto. */
  caption: number;
};

/** La entrega: los primeros `REVEAL_SECONDS` (a oscuras, se enciende y sube girando hasta el reposo). */
export function revealPose(t: number): PrizePose {
  const k = clamp01(t / REVEAL_SECONDS);
  const lit = k < 0.28 ? 0 : clamp01((k - 0.28) / 0.35);
  const rise = easeOut((k - 0.12) / 0.8);
  return { ry: PRIZE_REST - 2.1 * (1 - rise), rx: 0.06, rise, light: lit * lit, caption: 0 };
}

/** El vídeo: la entrega, una vuelta entera despacio y el texto debajo. */
export function prizeVideoPose(t: number): PrizePose {
  const reveal = revealPose(t);
  const turn = easeInOut((t - TURN[0]) / (TURN[1] - TURN[0])) * Math.PI * 2;
  return {
    ...reveal,
    ry: reveal.ry + turn,
    rx: 0.06 + Math.sin(t * 0.8) * 0.025,
    caption: easeOut((t - CAPTION_START) / 0.7),
  };
}
