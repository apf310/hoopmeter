"use client";

import { useEffect, useState } from "react";

const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Una cifra que cuenta rápido de `from` a `to` en `ms` (frenando al final) cuando `run` es true; antes, `from`. Con
 * "reducir movimiento", directamente la cifra final.
 */
export function useCountUp(to: number, { from = 0, ms = 900, run = true }: { from?: number; ms?: number; run?: boolean } = {}): number {
  const [value, setValue] = useState(from);
  useEffect(() => {
    if (!run) return;
    let raf = 0;
    const t0 = performance.now();
    const instant = reduced() || from === to;
    const step = (t: number) => {
      const k = instant ? 1 : Math.min(1, (t - t0) / ms);
      setValue(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, from, ms, run]);
  return run ? value : from;
}
