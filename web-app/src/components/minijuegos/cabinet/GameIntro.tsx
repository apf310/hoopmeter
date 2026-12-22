"use client";

import type { ReactNode } from "react";
import type { MinigameId } from "@/lib/minijuegos";
import { cn } from "@/lib/utils";
import { CartArt } from "../CartArt";
import { PixelArrow } from "./icons";

export type IntroRule = { big: string; text: string };

// En una pantalla ancha (el escritorio o el móvil tumbado) no cabe en columna: la demo a un lado y el resto al otro,
// con PRESS START siempre a la vista. En columna, el contenedor del texto no existe (`contents`)
const BESIDE =
  "flat:grid flat:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] flat:content-center flat:items-center flat:gap-x-6 lg:grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] lg:content-center lg:items-center lg:gap-x-12";
const BESIDE_TEXT = "flat:flex flat:flex-col flat:items-center flat:gap-3 lg:flex lg:flex-col lg:items-center lg:gap-5 lg:low:gap-4";

/**
 * Antes de jugar, igual en todos los juegos de la recreativa: la demo del juego, cómo se juega, tres reglas en grande y
 * PRESS START (o "¡PREPARADO!" mientras empieza, si se viene del menú). `resume` = hay una partida a medias en esta pestaña.
 */
export function GameIntro({
  game,
  text,
  rules,
  extra,
  warming,
  resume,
  resumeNote,
  failure,
  notice,
  onStart,
}: {
  game: MinigameId;
  text: ReactNode;
  rules: readonly IntroRule[];
  /** Una línea más, solo en el escritorio. */
  extra?: ReactNode;
  warming: boolean;
  resume: boolean;
  resumeNote: string;
  failure: string | null;
  notice: string | null;
  onStart: () => void;
}) {
  return (
    <section aria-label="Cómo se juega" className={cn("flex flex-1 flex-col items-center justify-center gap-5 text-center", BESIDE)}>
      <div className="cab-demo w-full max-w-[300px] flat:justify-self-center lg:max-w-[420px] lg:justify-self-end lg:low:max-w-[330px]">
        <CartArt game={game} className="aspect-[8/5] bg-black" />
        <span aria-hidden className="cab-roll" />
      </div>
      <div className={cn("contents", BESIDE_TEXT)}>
        <p className="max-w-2xl font-crt text-[21px] leading-[1.1] text-cab-ink flat:text-[18px] lg:text-[26px]">{text}</p>
        <ul className="grid w-full max-w-2xl grid-cols-3 gap-2 lg:gap-4">
          {rules.map((rule) => (
            <li key={rule.text} className="flex flex-col items-center gap-2 border-2 border-cab-line bg-black/40 px-1.5 py-2.5 flat:py-1.5 lg:py-3.5">
              <span className="cab-glow font-press text-[20px] leading-none text-cab-cyan lg:text-[28px]">{rule.big}</span>
              <span className="font-crt text-[17px] leading-none text-cab-ink lg:text-[20px]">{rule.text}</span>
            </li>
          ))}
        </ul>
        {extra && <p className="hidden font-crt text-[18px] leading-none text-cab-mute lg:block">{extra}</p>}

        <div className="flex min-h-16 w-full max-w-md flex-col items-center justify-center gap-3">
          {warming ? (
            <p role="status" className="cab-blink cab-glow font-press text-[18px] leading-none text-cab-yellow lg:text-[26px]">
              ¡PREPARADO!
            </p>
          ) : (
            <button type="button" onClick={onStart} className="cab-start flex h-14 w-full items-center justify-center gap-3 font-press text-[16px] leading-none outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cab-cyan lg:h-16 lg:text-[22px]">
              <PixelArrow to="right" className="cab-blink size-[10px] lg:size-[14px]" />
              <span className="cab-start-text">{failure ? "REINTENTAR" : resume ? "CONTINUAR" : "PRESS START"}</span>
              <PixelArrow to="left" className="cab-blink size-[10px] lg:size-[14px]" />
            </button>
          )}
        </div>
        {(failure || notice || resume) && (
          <p role={failure ? "alert" : undefined} className={cn("max-w-md font-crt text-[19px] leading-tight", failure ? "text-cab-red" : notice ? "text-cab-yellow" : "text-cab-mute")}>
            {failure ?? notice ?? resumeNote}
          </p>
        )}
      </div>
    </section>
  );
}
