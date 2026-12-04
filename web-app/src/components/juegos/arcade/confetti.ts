// Confeti al acertar (rediseño arcade): canvas-confetti se descarga solo al celebrar algo. Con "reducir movimiento",
// nada. Dentro de un `<dialog>` hay que pasarle su propio lienzo: la capa superior del diálogo taparía el de la página.

const BRAND = ["#f97316", "#fcd34d", "#fde68a", "#34d399", "#60a5fa", "#ffffff"];

export async function celebrate({ colors = [], canvas = null }: { colors?: readonly string[]; canvas?: HTMLCanvasElement | null } = {}): Promise<void> {
  if (typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const { default: confetti } = await import("canvas-confetti");
  const fire = canvas ? confetti.create(canvas, { resize: true, disableForReducedMotion: true }) : confetti;
  const base = { colors: [...colors, ...BRAND], disableForReducedMotion: true, zIndex: 60, ticks: 260 };
  // Dos cañones desde abajo y una lluvia desde el centro
  fire({ ...base, particleCount: 70, angle: 60, spread: 60, startVelocity: 62, origin: { x: 0, y: 0.95 } });
  fire({ ...base, particleCount: 70, angle: 120, spread: 60, startVelocity: 62, origin: { x: 1, y: 0.95 } });
  window.setTimeout(() => fire({ ...base, particleCount: 90, spread: 110, startVelocity: 38, scalar: 1.1, origin: { x: 0.5, y: 0.35 } }), 260);
}
