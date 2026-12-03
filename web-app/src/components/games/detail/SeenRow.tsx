"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { Check, ChevronRight, Eye, X } from "lucide-react";
import { BadgeMedal } from "@/components/pasaporte/BadgeMedal";
import type { GameMatchup } from "@/lib/game-day";
import { formatRating, RATING_MAX, RATING_MIN, RATING_STEP, roundRating, seenEntry } from "@/lib/pasaporte";
import { dismissWitnessNews, grantWitnessFor, markGameSeen, rateGame, unmarkGame, usePassport, useWitnessNews } from "@/lib/pasaporte-store";
import type { SpoilerLevel } from "@/lib/spoilers";
import { cn } from "@/lib/utils";

/** Donde empieza la barra mientras aún no le has puesto nota. */
const RATING_START = 5.5;
const COMMIT_MS = 500;

/**
 * "Lo he visto" en la ficha del partido (Tarea 8.12): lo apunta en tu pasaporte con tu nota (del 1 al 10, de medio en
 * medio). No desbloquea nada: la ficha sigue en su nivel. Solo desde la hora del salto inicial (quien llama lo decide).
 * `score` = la nota de Hoopmeter si se está viendo (Nivel 2 o 3, fuera del diferido); con ella llega "Testigo" (9,5+).
 * En Nivel 1 o en diferido, `score` es undefined: nada aquí cambia según cómo fuera el partido.
 */
export function SeenRow({ game, day, level, score }: { game: GameMatchup; day: string; level: SpoilerLevel; score: number | null | undefined }) {
  const passport = usePassport();
  const news = useWitnessNews();
  const entry = passport ? seenEntry(passport, game.id) : undefined;
  const scoreVisible = level >= 2 && score !== undefined;
  const sliderId = useId();

  // Mientras se arrastra la barra: el valor en pantalla, y se guarda al soltar (o medio segundo después)
  const [draft, setDraft] = useState<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // "Testigo", solo con la nota a la vista
  const seen = entry !== undefined;
  const witness = entry?.witness ?? false;
  useEffect(() => {
    if (!scoreVisible || typeof score !== "number" || !seen || witness) return;
    grantWitnessFor(new Map([[game.id, score]]), level);
  }, [scoreVisible, score, seen, witness, game.id, level]);

  function commit(value: number | null) {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (value === null) return;
    rateGame(game.id, value);
    setDraft(null);
  }

  function onSlide(value: number) {
    const next = roundRating(value);
    setDraft(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => commit(next), COMMIT_MS);
  }

  const rating = draft ?? entry?.rating ?? null;
  const celebrate = scoreVisible && witness && news.has(game.id);

  return (
    <section aria-label="Tu pasaporte" className="border-b border-slate-800 px-4 py-3 md:px-8">
      {passport === null ? (
        <div aria-hidden className="h-10" />
      ) : (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5">
          {entry ? (
            <span className="inline-flex h-10 items-center gap-2 bg-emerald-500/15 px-3.5 font-display text-base font-bold uppercase tracking-wide text-emerald-300 ring-1 ring-inset ring-emerald-500/40">
              <Check aria-hidden className="size-4.5" />
              Visto
            </span>
          ) : (
            <button
              type="button"
              onClick={() => markGameSeen({ id: game.id, day, utc: game.game_datetime_utc, away: game.away_team_id, home: game.home_team_id })}
              className="inline-flex h-10 items-center gap-2 bg-slate-900 px-3.5 font-display text-base font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-slate-700 outline-none transition-colors hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-orange-400"
            >
              <Eye aria-hidden className="size-4.5 text-orange-400" />
              Lo he visto
            </button>
          )}

          {entry ? (
            <div className="order-3 flex min-w-0 basis-full items-center gap-3 sm:order-2 sm:basis-auto sm:flex-1">
              <label htmlFor={sliderId} className="shrink-0 font-display text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
                Tu nota
              </label>
              <input
                id={sliderId}
                type="range"
                min={RATING_MIN}
                max={RATING_MAX}
                step={RATING_STEP}
                value={rating ?? RATING_START}
                aria-valuetext={rating === null ? "Sin nota" : `${formatRating(rating)} sobre 10`}
                onChange={(e) => onSlide(Number(e.target.value))}
                // Al soltar se guarda lo que se movió (llegar con el tabulador no pone nota)
                onPointerUp={(e) => timer.current && commit(roundRating(Number(e.currentTarget.value)))}
                onKeyUp={(e) => timer.current && commit(roundRating(Number(e.currentTarget.value)))}
                className={cn("h-2 min-w-0 flex-1 cursor-pointer accent-orange-500 sm:max-w-80", rating === null && "opacity-50")}
              />
              <output htmlFor={sliderId} className={cn("w-11 text-right font-display text-2xl font-extrabold tabular-nums", rating === null ? "text-slate-500" : "text-white")}>
                {rating === null ? "–" : formatRating(rating)}
              </output>
              {entry.rating !== null && draft === null && (
                <button
                  type="button"
                  onClick={() => rateGame(game.id, null)}
                  aria-label="Quitar tu nota"
                  title="Quitar tu nota"
                  className="-m-1.5 p-1.5 text-slate-500 outline-none hover:text-white focus-visible:text-orange-300"
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
          ) : (
            <p className="order-2 min-w-0 flex-1 truncate text-sm text-slate-400">
              <span className="hidden sm:inline">Para tu pasaporte · no destapa nada</span>
              <span className="sm:hidden">No destapa nada</span>
            </p>
          )}

          <div className="order-2 ml-auto flex items-center gap-4 sm:order-3">
            {entry && (
              <button
                type="button"
                onClick={() => unmarkGame(game.id)}
                className="text-sm text-slate-400 outline-none transition-colors hover:text-white focus-visible:text-orange-300"
              >
                Quitar
              </button>
            )}
            <Link
              href="/juegos/pasaporte"
              className="inline-flex items-center gap-0.5 font-display text-sm font-bold uppercase tracking-wider text-orange-400 outline-none transition-colors hover:text-orange-300 focus-visible:text-orange-300"
            >
              Pasaporte
              <ChevronRight aria-hidden className="size-4" />
            </Link>
          </div>
        </div>
      )}

      {/* Solo con la nota a la vista (Nivel 2 o 3): en Nivel 1 nunca se dice que fue un 9,5 */}
      {celebrate && (
        <div role="status" className="mt-3 flex items-center gap-3 bg-gradient-to-r from-amber-400/15 to-transparent py-2 pl-2 pr-1">
          <BadgeMedal id="testigo" earned className="size-11" />
          <p className="min-w-0 flex-1 text-sm text-slate-300">
            <strong className="block font-display text-base font-bold uppercase tracking-wide text-amber-300">Insignia nueva: Testigo</strong>
            Has visto un partido de 9.5 o más.
          </p>
          <button
            type="button"
            onClick={() => dismissWitnessNews([game.id])}
            aria-label="Cerrar"
            className="p-2 text-slate-400 outline-none hover:text-white focus-visible:text-orange-300"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </section>
  );
}
