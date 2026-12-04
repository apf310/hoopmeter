"use client";

import { useEffect, useRef, useState } from "react";
import { m } from "framer-motion";
import { LIGAS, LOCK_INDEX, type Liga } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { celebrate } from "../arcade/confetti";
import { arcadeButton } from "../arcade/ui";
import { LigaArt } from "./LigaArt";

/** Destellos alrededor del diorama al subir (decorativos, fijos: el mismo dibujo siempre). */
const SPARKS: readonly [x: number, y: number, size: number, delay: number][] = [
  [12, 22, 10, 0],
  [86, 18, 8, 180],
  [8, 62, 7, 360],
  [90, 58, 11, 90],
  [24, 84, 6, 270],
  [76, 86, 8, 450],
  [50, 8, 7, 220],
];

/**
 * Subes o bajas de liga (Tarea 8.13): a pantalla completa, con el diorama de la nueva, rayos de su color y lo que cambia
 * (lo que resta fallar ahora o el candado). Se cierra con "Seguir", Escape o tocando fuera.
 */
export function LeagueChange({ liga, dir, onClose }: { liga: Liga; dir: 1 | -1; onClose: () => void }) {
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const up = dir > 0;
  const index = LIGAS.indexOf(liga);
  const confettiCanvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!dialog || dialog.open) return;
    dialog.showModal();
    // Al subir, confeti de su color (en el lienzo del diálogo: la capa superior taparía el de la página)
    if (up) void celebrate({ colors: [liga.color], canvas: confettiCanvas.current });
  }, [dialog, up, liga.color]);

  const detail = up
    ? liga.lock
      ? "Profesional tiene candado: desde aquí ya no bajas."
      : `Fallar el Reto ahora resta ${liga.fail}.`
    : index >= LOCK_INDEX
      ? "Acierta y vuelves a subir."
      : `Aquí fallar resta ${liga.fail}. Acierta y vuelves a subir.`;

  return (
    <dialog
      ref={setDialog}
      aria-labelledby="liga-cambio"
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-slate-950 p-0 text-white backdrop:bg-slate-950"
      style={{ background: `radial-gradient(circle at 50% 40%, color-mix(in srgb, ${liga.color} 32%, #020617) 0%, #020617 68%)` }}
    >
      <canvas ref={confettiCanvas} aria-hidden className="pointer-events-none absolute inset-0 z-10 size-full" />
      <div className="relative flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
        {/* Rayos girando detrás del diorama */}
        <div
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-[40%] size-[900px] -translate-x-1/2 -translate-y-1/2 animate-[spin_40s_linear_infinite] rounded-full motion-reduce:animate-none"
          style={{
            background: `repeating-conic-gradient(from 0deg, color-mix(in srgb, ${liga.color} ${up ? 22 : 10}%, transparent) 0deg 8deg, transparent 8deg 20deg)`,
            maskImage: "radial-gradient(circle, #000 15%, transparent 60%)",
            WebkitMaskImage: "radial-gradient(circle, #000 15%, transparent 60%)",
          }}
        />
        <p className={cn("arcade-text relative font-display text-base font-extrabold uppercase tracking-[0.35em] animate-in fade-in slide-in-from-top-4 duration-700", up ? "text-amber-300" : "text-slate-400")}>
          {up ? "Subes de liga" : "Bajas de liga"}
        </p>
        <div className="relative size-64 md:size-80">
          {up &&
            SPARKS.map(([x, y, size, delay], i) => (
              <span
                key={i}
                aria-hidden
                className="absolute animate-ping rounded-full motion-reduce:hidden"
                style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, background: liga.color, animationDelay: `${delay}ms`, animationDuration: "1.6s" }}
              />
            ))}
          <m.div
            className="relative size-full"
            initial={up ? { scale: 0.3, rotate: -14, opacity: 0 } : { y: -60, opacity: 0 }}
            animate={{ scale: 1, rotate: 0, y: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: up ? 210 : 160, damping: up ? 13 : 18 }}
          >
            <LigaArt id={liga.id} size={320} priority className="size-full drop-shadow-[0_24px_40px_rgb(0_0_0/0.6)]" />
          </m.div>
        </div>
        <h2 id="liga-cambio" className="arcade-title relative font-display text-6xl font-extrabold uppercase leading-none animate-in fade-in zoom-in-90 delay-300 duration-500 fill-mode-both md:text-8xl" style={{ color: liga.color }}>
          {liga.name}
        </h2>
        <p className="relative max-w-xs text-base text-slate-200 animate-in fade-in delay-500 duration-500 fill-mode-both">{detail}</p>
        <button
          type="button"
          autoFocus
          onClick={() => dialog?.close()}
          className={cn(arcadeButton({ tone: up ? "gold" : "royal", size: "lg" }), "relative mt-5 min-w-56")}
        >
          Seguir
        </button>
      </div>
    </dialog>
  );
}
