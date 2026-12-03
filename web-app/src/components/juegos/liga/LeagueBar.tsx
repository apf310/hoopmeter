"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronRight, Lock } from "lucide-react";
import { formatPoints, LIGAS, ligaOf, signedPoints, type Liga } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { BallIcon, LigaArt } from "./LigaArt";
import { LeagueChange } from "./LeagueChange";

/** Lo que tarda el balón en ir de un sitio a otro de la barra. */
const MOVE_MS = 1_100;
/** Pausa antes de moverse (para que se vea de dónde sale). */
const WAIT_MS = 450;

/** Lo que se pinta en un momento: la liga, dónde está el balón (de 0 a 1) y los puntos. */
type Frame = { liga: number; pos: number; value: number; instant: boolean };

const frameOf = (points: number): Frame => {
  const s = ligaOf(points);
  return { liga: s.index, pos: s.progress, value: points, instant: true };
};

const reducedMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Los puntos contando hasta la cifra nueva a la vez que se mueve el balón. */
function useCountUp(target: number, instant: boolean): number {
  const [shown, setShown] = useState(target);
  const prev = useRef(target);
  useEffect(() => {
    const start = prev.current;
    prev.current = target;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = instant || start === target ? 1 : Math.min(1, (t - t0) / MOVE_MS);
      const eased = 1 - (1 - k) ** 3;
      setShown(Math.round(start + (target - start) * eased));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, instant]);
  return shown;
}

/**
 * La barra de tu liga (Tarea 8.13): arriba, el diorama de la liga y tus puntos; abajo, la barra de la liga con el balón
 * donde estás, los puntos con los que se entra a la izquierda y los de la siguiente a la derecha. Con `from` (al acabar
 * el Reto), el balón sale de ahí y va hasta `points` y, si cambia de liga, lo anuncia a pantalla completa antes de pintar
 * la nueva. Al tocarla, `onOpen` (el recorrido por las ligas). Mismo alto mientras no se sabe (`points` null).
 */
export function LeagueBar({ points, from = null, onOpen, className }: { points: number | null; from?: number | null; onOpen?: () => void; className?: string }) {
  const [frame, setFrame] = useState<Frame | null>(() => (points === null ? null : frameOf(from ?? points)));
  const [change, setChange] = useState<{ liga: Liga; dir: 1 | -1; points: number } | null>(null);
  const [delta, setDelta] = useState<number | null>(null);
  const afterChange = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (points === null) return;
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => timers.push(window.setTimeout(fn, ms));
    const reduce = reducedMotion();

    if (from === null || from === points) {
      later(() => setFrame(frameOf(points)), 0);
      return () => timers.forEach(clearTimeout);
    }

    const a = ligaOf(from);
    const b = ligaOf(points);
    later(() => {
      setFrame(frameOf(from));
      setDelta(points - from);
    }, 0);
    later(() => setDelta(null), WAIT_MS + MOVE_MS + 2_200);
    if (a.index === b.index) {
      later(() => setFrame({ liga: b.index, pos: b.progress, value: points, instant: reduce }), WAIT_MS);
    } else {
      // Hasta el borde de la liga de antes, el anuncio y, al cerrarlo, la nueva desde el otro borde
      const up = b.index > a.index;
      later(() => setFrame({ liga: a.index, pos: up ? 1 : 0, value: up ? (a.max ?? points) : a.min, instant: reduce }), WAIT_MS);
      later(
        () => {
          afterChange.current = () => {
            setFrame({ liga: b.index, pos: up ? 0 : 1, value: up ? b.min : (b.max ?? points), instant: true });
            window.setTimeout(() => setFrame({ liga: b.index, pos: b.progress, value: points, instant: reduce }), 80);
          };
          setChange({ liga: b.liga, dir: up ? 1 : -1, points });
        },
        WAIT_MS + (reduce ? 100 : MOVE_MS + 150)
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [points, from]);

  const shown = useCountUp(frame?.value ?? 0, frame?.instant ?? true);
  const liga = frame ? LIGAS[frame.liga] : null;
  const next = frame ? (LIGAS[frame.liga + 1] ?? null) : null;
  const move = frame && !frame.instant ? `${MOVE_MS}ms cubic-bezier(0.22, 1, 0.36, 1)` : "0ms";

  return (
    <section aria-label="Tu liga" className={cn("relative overflow-hidden border-b border-slate-800", className)}>
      {/* Brillo del color de la liga detrás del diorama */}
      <div
        aria-hidden
        className="pointer-events-none absolute -left-20 -top-24 size-80 rounded-full opacity-25 blur-3xl transition-colors duration-700"
        style={{ background: liga?.color ?? "transparent" }}
      />
      <button
        type="button"
        onClick={onOpen}
        disabled={!onOpen}
        aria-label={liga ? `Tu liga: ${liga.name}, ${formatPoints(frame!.value)} puntos. Ver todas las ligas` : "Tu liga"}
        className="relative block w-full text-left outline-none transition-colors enabled:hover:bg-slate-900/40 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400"
      >
        <div className="flex items-center gap-3 px-4 pt-3 md:gap-5 md:px-8 md:pt-5">
          <div className="size-20 shrink-0 md:size-28">
            {liga ? (
              <LigaArt key={liga.id} id={liga.id} size={112} priority className="size-full drop-shadow-[0_10px_18px_rgb(0_0_0/0.55)] animate-in fade-in zoom-in-90 duration-500 motion-reduce:animate-none" />
            ) : (
              <div className="size-full animate-pulse rounded-full bg-slate-900/60" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-display text-[0.7rem] font-bold uppercase tracking-[0.25em] text-slate-400 md:text-xs">Tu liga</p>
            <p className="flex min-h-[1lh] items-center gap-1.5 font-display text-3xl font-extrabold uppercase leading-none md:text-5xl" style={{ color: liga?.color }}>
              {liga?.name ?? ""}
              {liga?.lock && <Lock aria-label="con candado: ya no bajas de aquí" className="size-4 text-slate-300 md:size-5" strokeWidth={2.5} />}
            </p>
            <p className="mt-1 flex items-center gap-1.5 font-display uppercase">
              <BallIcon className="size-5 shrink-0 md:size-6" />
              <span className="text-2xl font-extrabold leading-none text-white tabular-nums md:text-3xl">{frame ? formatPoints(shown) : "–"}</span>
              <span className="text-sm font-semibold tracking-wide text-slate-400">puntos</span>
            </p>
          </div>
          {onOpen && <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-500" />}
        </div>

        <div className="px-4 pb-3 pt-2 md:px-8 md:pb-5">
          <div className="relative mx-2.5 h-8">
            <div className="absolute inset-x-0 top-1/2 h-2.5 -translate-y-1/2 overflow-hidden rounded-full bg-slate-800 ring-1 ring-inset ring-white/5">
              <div
                className="h-full rounded-full"
                style={{
                  width: `${(frame?.pos ?? 0) * 100}%`,
                  background: liga ? `linear-gradient(90deg, ${liga.color}55, ${liga.color})` : undefined,
                  transition: `width ${move}`,
                }}
              />
            </div>
            {frame && (
              <div
                className="absolute top-1/2"
                style={{ left: `${frame.pos * 100}%`, transform: "translate(-50%, -50%)", transition: `left ${move}` }}
              >
                <div style={{ transform: `rotate(${frame.pos * 540 + frame.liga * 90}deg)`, transition: `transform ${move}` }}>
                  <BallIcon className="size-8 drop-shadow-[0_3px_6px_rgb(0_0_0/0.6)]" />
                </div>
                {delta !== null && (
                  <span
                    aria-hidden
                    className={cn(
                      "absolute -top-7 left-1/2 -translate-x-1/2 whitespace-nowrap font-display text-lg font-extrabold tabular-nums animate-in fade-in slide-in-from-bottom-3 duration-500 motion-reduce:animate-none",
                      delta > 0 ? "text-emerald-400" : "text-red-400"
                    )}
                  >
                    {signedPoints(delta)}
                  </span>
                )}
              </div>
            )}
          </div>
          <div className="mx-2.5 flex justify-between gap-3 font-display text-sm font-bold uppercase tabular-nums text-slate-400 md:text-base">
            <span>{liga ? formatPoints(liga.from) : ""}</span>
            <span className="truncate">{next ? `${formatPoints(next.from)} · ${next.name}` : liga ? "Lo más alto" : ""}</span>
          </div>
        </div>
      </button>

      {change && (
        <LeagueChange
          liga={change.liga}
          dir={change.dir}
          onClose={() => {
            setChange(null);
            afterChange.current?.();
            afterChange.current = null;
          }}
        />
      )}
    </section>
  );
}
