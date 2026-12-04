"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { m } from "framer-motion";
import { cn } from "@/lib/utils";
import { BallIcon } from "../liga/LigaArt";
import { celebrate } from "./confetti";
import { arcadeButton } from "./ui";
import { useCountUp } from "./use-count-up";

/**
 * "Recompensa obtenida" (rediseño arcade): a pantalla completa, con confeti, rayos y los puntos contando rápido de 0 al
 * total. Solo se abre al acabar algo bien (nunca antes: lo que vale un reto es secreto hasta acabar). Se cierra con el
 * botón, Escape o tocando fuera; `onClose` llega después de cerrarse.
 */
export function RewardModal({
  points,
  title,
  art,
  detail,
  color = "#fcd34d",
  cta = "¡Genial!",
  onClose,
}: {
  points: number;
  title: ReactNode;
  art: ReactNode;
  detail?: ReactNode;
  color?: string;
  cta?: string;
  onClose: () => void;
}) {
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [counting, setCounting] = useState(false);
  const shown = useCountUp(points, { run: counting, ms: 1_000 });
  const done = counting && shown === points;

  useEffect(() => {
    if (!dialog || dialog.open) return;
    dialog.showModal();
    void celebrate({ colors: [color], canvas: canvas.current });
    // Los puntos empiezan a contar cuando ya se ve la recompensa
    const timer = window.setTimeout(() => setCounting(true), 380);
    return () => window.clearTimeout(timer);
  }, [dialog, color]);

  return (
    <dialog
      ref={setDialog}
      aria-labelledby="recompensa-titulo"
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-white backdrop:bg-slate-950/85"
      style={{ background: `radial-gradient(circle at 50% 42%, color-mix(in srgb, ${color} 30%, #0a1330) 0%, rgb(2 6 23 / 0.94) 62%)` }}
    >
      <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-0 z-10 size-full" />
      <div className="pointer-events-none relative flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
        {/* Rayos girando detrás */}
        <div
          aria-hidden
          className="absolute left-1/2 top-[42%] size-[860px] -translate-x-1/2 -translate-y-1/2 animate-[spin_36s_linear_infinite] rounded-full motion-reduce:animate-none"
          style={{
            background: `repeating-conic-gradient(from 0deg, color-mix(in srgb, ${color} 24%, transparent) 0deg 8deg, transparent 8deg 20deg)`,
            maskImage: "radial-gradient(circle, #000 12%, transparent 58%)",
            WebkitMaskImage: "radial-gradient(circle, #000 12%, transparent 58%)",
          }}
        />
        <m.p
          className="arcade-title relative font-display text-xl font-extrabold uppercase tracking-[0.3em] text-amber-200"
          initial={{ y: -24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 18 }}
        >
          ¡Recompensa obtenida!
        </m.p>
        <m.div
          className="relative my-2"
          initial={{ scale: 0.2, rotate: -18, opacity: 0 }}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 240, damping: 11, delay: 0.08 }}
        >
          {art}
        </m.div>
        <m.h2
          id="recompensa-titulo"
          className="arcade-title relative font-display text-5xl font-extrabold uppercase leading-none text-white md:text-6xl"
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 300, damping: 16, delay: 0.18 }}
        >
          {title}
        </m.h2>
        <m.p
          className="relative mt-1 flex items-center gap-2 font-display font-extrabold uppercase"
          animate={done ? { scale: [1, 1.18, 1] } : { scale: 1 }}
          transition={{ type: "spring", stiffness: 420, damping: 12 }}
          aria-live="polite"
        >
          <BallIcon className="size-12 drop-shadow-[0_4px_6px_rgb(0_0_0/0.6)] md:size-14" />
          <span className="arcade-gold-text text-8xl leading-none tabular-nums md:text-9xl">+{shown}</span>
        </m.p>
        <span className="arcade-text relative font-display text-lg font-bold uppercase tracking-[0.2em] text-slate-200">puntos</span>
        {detail && <p className="relative mt-1 max-w-xs text-base text-slate-200">{detail}</p>}
        <m.div className="pointer-events-auto relative mt-6" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 20, delay: 0.5 }}>
          <button type="button" autoFocus onClick={() => dialog?.close()} className={cn(arcadeButton({ tone: "gold", size: "lg" }), "min-w-60")}>
            {cta}
          </button>
        </m.div>
      </div>
    </dialog>
  );
}
