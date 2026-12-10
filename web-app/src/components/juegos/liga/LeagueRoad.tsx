"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight, Lock, Trophy, X } from "lucide-react";
import { useModalDialog } from "@/lib/dialogs";
import { formatPoints, gridPoints, LAST_GUESS_POINTS, LIGAS, ligaOf, masPoints, MAX_RETO_POINTS, MIN_SCORING_HITS } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { arcadePanel, toneStyle } from "../arcade/ui";
import { BallIcon, LigaArt, LigaShield } from "./LigaArt";

/**
 * El camino de las ligas (Tarea 8.13), al tocar la barra: las 8 en una tira que se desliza de lado, empezando en la tuya.
 * Las que ya has pisado, encendidas; las que te quedan, apagadas, con lo que te falta. Abajo, el ranking general y cómo
 * se suben. Hoja inferior en el móvil y ventana en el escritorio.
 */
export function LeagueRoad({ points, onClose }: { points: number | null; onClose: () => void }) {
  // Se cierra también al ir al ranking o al esconderse la página (Tarea 8.16)
  const { dialog, props } = useModalDialog(onClose);
  const strip = useRef<HTMLOListElement>(null);
  const current = points === null ? 0 : ligaOf(points).index;
  const [visible, setVisible] = useState(current);

  // Empieza en tu liga, sin animación (ya abierta: el efecto de `useModalDialog` va antes)
  useEffect(() => {
    if (!dialog) return;
    const card = strip.current?.children[current] as HTMLElement | undefined;
    card?.scrollIntoView({ inline: "center", block: "nearest", behavior: "instant" });
  }, [dialog, current]);

  // Cuál se ve (para las flechas y los puntos de abajo): la del centro, la única entera (de las de al lado asoma un trozo)
  useEffect(() => {
    const list = strip.current;
    if (!list) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) if (entry.intersectionRatio >= 0.9) setVisible(Number((entry.target as HTMLElement).dataset.index));
      },
      { root: list, threshold: 0.9 }
    );
    for (const child of list.children) observer.observe(child);
    return () => observer.disconnect();
  }, [dialog]);

  function go(index: number) {
    const target = Math.max(0, Math.min(LIGAS.length - 1, index));
    const card = strip.current?.children[target] as HTMLElement | undefined;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    card?.scrollIntoView({ inline: "center", block: "nearest", behavior: smooth ? "smooth" : "instant" });
  }

  return (
    <dialog
      {...props}
      aria-labelledby="ligas-titulo"
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") go(visible + 1);
        if (event.key === "ArrowLeft") go(visible - 1);
      }}
      className="fixed inset-0 m-0 mt-auto max-h-[94dvh] w-full max-w-none overflow-y-auto overscroll-contain rounded-t-3xl border-0 border-t-2 border-slate-600 arcade-screen p-0 text-slate-100 md:rounded-3xl backdrop:bg-slate-950/80 backdrop:backdrop-blur-sm md:m-auto md:max-h-[90dvh] md:max-w-3xl md:border"
    >
      <header className="flex items-center gap-3 px-4 pb-1 pt-4 md:px-6">
        <div className="min-w-0 flex-1">
          <p className="font-display text-xs font-bold uppercase tracking-[0.25em] text-orange-400">El Reto · temporada</p>
          <h2 id="ligas-titulo" className="arcade-title font-display text-4xl font-extrabold uppercase leading-none text-white">
            Las ligas
          </h2>
        </div>
        <button type="button" onClick={() => dialog?.close()} aria-label="Cerrar" className="p-2 text-white/80 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-orange-400">
          <X className="size-6" />
        </button>
      </header>

      <div className="relative">
        {/* Cada ficha ocupa el hueco entre los rellenos (78 % del ancho en el móvil, 40 % en el escritorio) para que
            quepan los nombres; de las de al lado asoma un trozo */}
        <ol
          ref={strip}
          aria-label="De Barrio a GOAT"
          className="flex snap-x snap-mandatory gap-3 overflow-x-auto px-[11%] py-4 [scrollbar-width:none] md:px-[30%] [&::-webkit-scrollbar]:hidden"
        >
          {LIGAS.map((liga, i) => {
            const reached = i <= current;
            const here = i === current && points !== null;
            const next = LIGAS[i + 1];
            return (
              <li
                key={liga.id}
                data-index={i}
                aria-current={here ? "step" : undefined}
                className={cn(
                  arcadePanel({ tone: reached ? "custom" : "slate" }),
                  "flex w-full shrink-0 snap-center flex-col items-center gap-1 px-4 pb-4 pt-2 text-center",
                  here && "outline-3 outline-offset-2 outline-white/80"
                )}
                style={reached ? toneStyle(liga.color) : undefined}
              >
                <span className="self-start font-display text-xs font-bold uppercase tracking-[0.2em] text-slate-500">
                  {i + 1} / {LIGAS.length}
                </span>
                <LigaArt id={liga.id} size={220} dim={!reached} className="w-full max-w-56 drop-shadow-[0_14px_22px_rgb(0_0_0/0.55)]" />
                <h3 className="arcade-title flex items-center gap-1.5 font-display text-4xl font-extrabold uppercase leading-none" style={{ color: reached ? liga.color : "#64748b" }}>
                  {liga.name}
                  {liga.lock && <Lock aria-label="con candado" className="size-5 text-slate-300" strokeWidth={2.5} />}
                </h3>
                <p className="font-display text-base font-bold uppercase tracking-wide text-slate-300 tabular-nums">
                  {next ? `${formatPoints(liga.from)} – ${formatPoints(next.from - 1)}` : `${formatPoints(liga.from)} o más`} puntos
                </p>
                <p className="text-sm text-slate-400">
                  Fallar resta <strong className="font-semibold text-red-300">{liga.fail}</strong>
                  {liga.lock && " · al llegar, ya no bajas"}
                </p>
                <p
                  className={cn(
                    "mt-1 flex min-h-[1lh] items-center gap-1.5 font-display text-base font-bold uppercase tracking-wide",
                    here ? "text-white" : reached ? "text-emerald-400" : "text-slate-400"
                  )}
                >
                  {points === null ? null : here ? (
                    <>
                      <BallIcon className="size-4.5" /> Estás aquí · {formatPoints(points)}
                    </>
                  ) : reached ? (
                    <>
                      <Check aria-hidden className="size-4" strokeWidth={3} /> Ya la has pasado
                    </>
                  ) : (
                    <>Te faltan {formatPoints(liga.from - points)}</>
                  )}
                </p>
              </li>
            );
          })}
        </ol>
        <button
          type="button"
          onClick={() => go(visible - 1)}
          disabled={visible === 0}
          aria-label="Liga anterior"
          className="absolute left-1 top-1/2 hidden -translate-y-1/2 bg-slate-900/90 p-2 text-white ring-1 ring-slate-700 outline-none transition-opacity hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-orange-400 disabled:opacity-0 sm:block"
        >
          <ChevronLeft className="size-6" />
        </button>
        <button
          type="button"
          onClick={() => go(visible + 1)}
          disabled={visible === LIGAS.length - 1}
          aria-label="Liga siguiente"
          className="absolute right-1 top-1/2 hidden -translate-y-1/2 bg-slate-900/90 p-2 text-white ring-1 ring-slate-700 outline-none transition-opacity hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-orange-400 disabled:opacity-0 sm:block"
        >
          <ChevronRight className="size-6" />
        </button>
      </div>

      {/* El camino: los 8 escudos unidos por una barra encendida hasta tu liga; al tocar uno, se va a él */}
      <div className="relative mx-4 mb-4 md:mx-6">
        <div className="arcade-well absolute inset-x-4 top-1/2 h-3 -translate-y-1/2 overflow-hidden rounded-full">
          <div
            className="h-full rounded-full bg-gradient-to-r from-orange-500 via-amber-400 to-amber-200 shadow-[0_0_10px_rgb(251_191_36/0.7)]"
            style={{ width: `${(current / (LIGAS.length - 1)) * 100}%` }}
          />
        </div>
        <ol className="relative flex justify-between">
          {LIGAS.map((liga, i) => (
            <li key={liga.id}>
              <button
                type="button"
                onClick={() => go(i)}
                aria-label={`Ver ${liga.name}`}
                aria-current={i === visible ? "true" : undefined}
                className={cn("block rounded-md outline-none transition-transform duration-200 focus-visible:ring-2 focus-visible:ring-white", i === visible && "scale-125")}
              >
                <LigaShield liga={liga} art={false} dim={i > current} className="size-8 md:size-9" />
              </button>
            </li>
          ))}
        </ol>
      </div>

      <Link
        href="/juegos/ranking"
        className={cn(arcadePanel({ tone: "gold", shape: "tight" }), "mx-4 flex min-h-15 items-center gap-3 px-4 py-3 outline-none transition-[filter] hover:brightness-115 focus-visible:ring-4 focus-visible:ring-white/60 md:mx-6")}
      >
        <Trophy aria-hidden className="size-6 shrink-0 text-amber-300" />
        <span className="min-w-0 flex-1">
          <span className="arcade-text block font-display text-xl font-extrabold uppercase leading-tight text-white">Ranking general</span>
          <span className="block text-sm text-slate-300">Todo Hoopmeter por puntos del Reto, esta temporada</span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-500" />
      </Link>

      <div className="grid gap-2 px-4 py-4 text-sm leading-relaxed text-slate-300 md:px-6">
        <p>
          <strong className="font-semibold text-white">Acertar</strong> suma de +{LAST_GUESS_POINTS} a +{MAX_RETO_POINTS}. ¿Quién es? (radar, mapa de tiro y
          Carrera oculta): +{MAX_RETO_POINTS} a la primera y 2 menos por intento. ¿Más o menos?: con {MIN_SCORING_HITS} aciertos, +{masPoints(MIN_SCORING_HITS)}, y 2
          más por acierto. 3×3: con {MIN_SCORING_HITS} casillas, +{gridPoints(MIN_SCORING_HITS)}, y 2 más por casilla. Con menos, es fallo.
        </p>
        <p>
          <strong className="font-semibold text-white">Fallar</strong> resta lo que marque tu liga. Profesional tiene candado y cada 1 de octubre
          empieza temporada: bajas dos ligas.
        </p>
      </div>
    </dialog>
  );
}
