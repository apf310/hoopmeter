"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, Crown, Lock } from "lucide-react";
import { formatPoints, LIGAS, ligaOf, signedPoints, type Liga } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { arcadePanel, toneStyle } from "../arcade/ui";
import { BallIcon, LigaShield } from "./LigaArt";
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

/** Los hitos de la barra: cada cuarto de liga. */
const MILESTONES = [0.25, 0.5, 0.75] as const;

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
 * la nueva. Con `href`, es un enlace (a las ligas en 3D, Tarea 8.19). Mismo alto mientras no se sabe (`points` null).
 */
export function LeagueBar({ points, from = null, href, className }: { points: number | null; from?: number | null; href?: string; className?: string }) {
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
  const pos = frame?.pos ?? 0;

  return (
    <section aria-label="Tu liga" className={cn("px-3 pt-3 md:px-6", className)}>
      <BarShell
        href={href}
        label={liga ? `Tu liga: ${liga.name}, ${formatPoints(frame!.value)} puntos${href ? ". Ver todas las ligas" : ""}` : "Tu liga"}
        color={liga?.color ?? "#475569"}
      >
        <div className="flex items-center gap-3 px-3 pt-3 md:gap-5 md:px-5 md:pt-4">
          {liga ? (
            <LigaShield key={liga.id} liga={liga} priority className="size-20 animate-in fade-in zoom-in-75 duration-500 motion-reduce:animate-none md:size-26" />
          ) : (
            <span className="size-20 shrink-0 animate-pulse rounded-2xl bg-slate-900/70 md:size-26" />
          )}
          <div className="min-w-0 flex-1">
            <p className="font-display text-[0.7rem] font-extrabold uppercase tracking-[0.28em] text-slate-300 md:text-xs">Tu liga</p>
            <p className="arcade-title flex min-h-[1lh] items-center gap-1.5 font-display text-3xl font-extrabold uppercase leading-none md:text-5xl" style={{ color: liga?.color }}>
              {liga?.name ?? ""}
              {liga?.lock && <Lock aria-label="con candado: ya no bajas de aquí" className="size-4.5 text-slate-200 md:size-6" strokeWidth={3} />}
            </p>
            <p className="mt-1.5 flex items-center gap-1.5 font-display uppercase">
              <BallIcon className="size-7 shrink-0 drop-shadow-[0_2px_3px_rgb(0_0_0/0.6)] md:size-8" />
              <span className="arcade-gold-text text-4xl font-extrabold leading-none tabular-nums md:text-5xl">{frame ? formatPoints(shown) : "–"}</span>
              <span className="arcade-text text-sm font-bold tracking-wider text-slate-200">puntos</span>
            </p>
          </div>
          {href && <ChevronRight aria-hidden className="size-6 shrink-0 text-white/70" strokeWidth={3} />}
        </div>

        {/* El camino de la liga: emblema de la tuya, barra gruesa con hitos y emblema de la siguiente */}
        <div className="px-3 pb-3 pt-2 md:px-5 md:pb-4">
          <div className="flex items-center gap-1.5">
            {liga ? <LigaShield liga={liga} art={false} className="size-8 md:size-9" /> : <span className="size-8 md:size-9" />}
            <div className="relative h-10 min-w-0 flex-1">
              <div className="arcade-well absolute inset-x-0 top-1/2 h-5 -translate-y-1/2 overflow-hidden rounded-full border-2 border-[#040815] md:h-6">
                <div
                  className="relative h-full overflow-hidden rounded-full"
                  style={{
                    width: `${pos * 100}%`,
                    background: liga ? `linear-gradient(180deg, color-mix(in srgb, ${liga.color} 55%, #fff) 0%, ${liga.color} 45%, color-mix(in srgb, ${liga.color} 60%, #000) 100%)` : undefined,
                    boxShadow: liga ? `0 0 12px ${liga.color}` : undefined,
                    transition: `width ${move}`,
                  }}
                >
                  {/* Brillo interior arriba y un destello que la recorre */}
                  <span className="absolute inset-x-1.5 top-[3px] h-[30%] rounded-full bg-white/50" />
                  <span className="arcade-sheen absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
                </div>
              </div>
              {/* Hitos: un rombo cada cuarto de liga, encendido al pasarlo */}
              {MILESTONES.map((m) => {
                const lit = liga !== null && pos >= m;
                return (
                  <span
                    key={m}
                    aria-hidden
                    className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-[3px] border-2 transition-colors duration-500 md:size-3.5"
                    style={{
                      left: `${m * 100}%`,
                      borderColor: lit ? "#fff" : "#1e293b",
                      background: lit ? liga!.color : "#0b1226",
                      boxShadow: lit ? `0 0 8px ${liga!.color}` : "inset 0 1px 2px rgb(0 0 0 / 0.8)",
                    }}
                  />
                );
              })}
              {frame && (
                <div className="absolute top-1/2 z-10" style={{ left: `${frame.pos * 100}%`, transform: "translate(-50%, -50%)", transition: `left ${move}` }}>
                  <div style={{ transform: `rotate(${frame.pos * 540 + frame.liga * 90}deg)`, transition: `transform ${move}` }}>
                    <BallIcon className="size-9 drop-shadow-[0_4px_5px_rgb(0_0_0/0.7)] md:size-10" />
                  </div>
                  {delta !== null && (
                    <span
                      aria-hidden
                      className={cn(
                        "arcade-title absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap font-display text-2xl font-extrabold tabular-nums animate-in fade-in zoom-in-50 slide-in-from-bottom-3 duration-500 motion-reduce:animate-none",
                        delta > 0 ? "text-emerald-300" : "text-red-300"
                      )}
                    >
                      {signedPoints(delta)}
                    </span>
                  )}
                </div>
              )}
            </div>
            {next ? (
              <LigaShield liga={next} art={false} dim className="size-8 md:size-9" />
            ) : liga ? (
              <Crown aria-hidden className="size-7 shrink-0 text-amber-300 drop-shadow-[0_0_6px_rgb(252_211_77/0.7)]" strokeWidth={2.5} />
            ) : (
              <span className="size-8 md:size-9" />
            )}
          </div>
          <div className="flex justify-between gap-3 px-1 font-display text-sm font-extrabold uppercase tabular-nums text-slate-300 md:text-base">
            <span>{liga ? formatPoints(liga.from) : ""}</span>
            <span className="truncate">{next ? `${formatPoints(next.from)} · ${next.name}` : liga ? "Lo más alto" : ""}</span>
          </div>
        </div>
      </BarShell>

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

/** El marco de la barra: un enlace a las ligas o, sin `href`, solo el panel. */
function BarShell({ href, label, color, children }: { href?: string; label: string; color: string; children: ReactNode }) {
  const className = cn(arcadePanel({ tone: "custom" }), "block w-full text-left outline-none", href && "transition-[filter] hover:brightness-110 focus-visible:ring-4 focus-visible:ring-white/60");
  return href ? (
    <Link href={href} aria-label={label} className={className} style={toneStyle(color)}>
      {children}
    </Link>
  ) : (
    <div role="group" aria-label={label} className={className} style={toneStyle(color)}>
      {children}
    </div>
  );
}
