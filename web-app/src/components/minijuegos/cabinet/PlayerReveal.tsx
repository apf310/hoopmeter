"use client";

// Los jugadores que se destapan en los juegos de adivinar de la recreativa (Radar y Carrera oculta; después Tiro Ciego):
// el "+1" y el "¡ERA ÉL!" al acertar uno, la lista de intentos y, en GAME OVER, el que se ha escapado. Solo llegan cuando
// el servidor ya los ha resuelto.
import type { ReactNode } from "react";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import { cheerText } from "@/lib/minijuegos";
import { cn } from "@/lib/utils";
import { teamText, TeamMark, type GuessOption } from "../PlayerSearch";
import { PixelText } from "./PixelText";

/** El que acabas de acertar, con su foto: entre un jugador y el siguiente. */
export function CaughtBanner({ player }: { player: GuessOption }) {
  return (
    <div role="status" className="flex items-center gap-3 border-2 border-cab-green bg-black/60 p-1.5 pr-3 shadow-[0_0_18px_rgb(57_255_20/0.35)]">
      <span className="relative h-11 w-15 shrink-0 overflow-hidden bg-black lg:h-13 lg:w-18">
        <PlayerPhoto id={player.id} alt="" fill sizes="72px" className="object-cover object-top" />
      </span>
      <span className="flex min-w-0 flex-col gap-1.5">
        <span className="cab-glow font-press text-[10px] leading-none text-cab-green lg:text-[12px]">
          <PixelText>¡Era él! +1</PixelText>
        </span>
        <span className="truncate font-crt text-[21px] leading-none text-cab-ink lg:text-[24px]">{player.name}</span>
      </span>
      <span className="ml-auto hidden shrink-0 font-crt text-[17px] leading-none text-cab-mute sm:block">Siguiente ↓</span>
    </div>
  );
}

/** Al perder: quién era, con su foto y su equipo. */
export function EscapedCard({ player, note }: { player: GuessOption; note?: ReactNode }) {
  return (
    <div className="flex w-full max-w-xl items-center gap-3 border-2 border-cab-red/70 bg-black/50 p-2 pr-3">
      <span className="relative h-16 w-22 shrink-0 overflow-hidden bg-black">
        <PlayerPhoto id={player.id} alt="" fill sizes="88px" className="object-cover object-top" />
      </span>
      <span className="flex min-w-0 flex-col gap-2 text-left">
        <span className="font-press text-[9px] leading-none text-cab-red lg:text-[10px]">
          <PixelText>Se te ha escapado</PixelText>
        </span>
        <span className="flex min-w-0 items-center gap-2">
          <TeamMark teamId={player.teamId} size={24} look="cab" />
          <span className="truncate font-crt text-[24px] leading-none text-white">{player.name}</span>
          <span className="shrink-0 font-press text-[9px] text-cab-mute">{teamText(player)}</span>
        </span>
        {note && <span className="font-crt text-[18px] leading-tight text-cab-mute">{note}</span>}
      </span>
    </div>
  );
}

/** "+1" (y "¡RACHA!") en verde, al acertar, encima del jugador nuevo (el padre lleva `relative`). */
export function StreakBurst({ streak }: { streak: number }) {
  const cheer = cheerText(streak);
  return (
    <span aria-hidden className="cab-float pointer-events-none absolute inset-x-0 top-[30%] z-10 flex flex-col items-center gap-2.5 font-press leading-none">
      <span className="cab-outline text-[40px] text-cab-green lg:text-[64px]">+1</span>
      {cheer && (
        <span className="cab-outline text-[14px] text-cab-yellow lg:text-[22px]">
          <PixelText>{cheer}</PixelText>
        </span>
      )}
    </span>
  );
}

/**
 * Los nombres dichos con el jugador en curso, el último arriba (junto al buscador): número en verde si acierta y en gris
 * si no. `first` = número del primero en la partida: los que ya había al abrirla (`seen`) entran quietos.
 */
export function GuessLog<T extends GuessOption & { hit: boolean }>({ guesses, pending, first, seen }: { guesses: T[]; pending: GuessOption | null; first: number; seen: number }) {
  if (guesses.length === 0 && !pending) return null;
  const rows = guesses.map((g, i) => ({ g, n: i + 1, fresh: first + i >= seen })).reverse();
  return (
    <section aria-label="Tus intentos con este jugador" className="border-2 border-cab-line bg-black/40">
      <ol>
        {pending && (
          <GuessLine n={guesses.length + 1} option={pending}>
            <span className="cab-blink-slow h-4 w-10 bg-cab-line" />
          </GuessLine>
        )}
        {rows.map(({ g, n, fresh }) => (
          <GuessLine key={g.id} n={n} option={g} hit={g.hit} fresh={fresh}>
            <span className={cn("font-press text-[10px] leading-none lg:text-[11px]", g.hit ? "text-cab-green" : "text-cab-red")}>{g.hit ? "SÍ" : "NO"}</span>
          </GuessLine>
        ))}
      </ol>
    </section>
  );
}

function GuessLine({ n, option, hit, fresh = false, children }: { n: number; option: GuessOption; hit?: boolean; fresh?: boolean; children: ReactNode }) {
  return (
    <li className={cn("flex min-w-0 items-center gap-2 border-b-2 border-black/60 px-2.5 py-1.5 last:border-b-0 lg:px-3", fresh && "animate-in fade-in slide-in-from-top-1 duration-200")}>
      <span
        className={cn(
          "grid size-6 shrink-0 place-items-center border-2 border-black font-press text-[9px] leading-none",
          hit ? "bg-cab-green text-black" : hit === false ? "bg-cab-line text-cab-ink" : "bg-black text-cab-mute"
        )}
      >
        {n}
      </span>
      <TeamMark teamId={option.teamId} size={24} look="cab" />
      <span className={cn("min-w-0 truncate font-crt text-[21px] leading-none lg:text-[23px]", hit === false ? "text-cab-mute" : "text-cab-ink")}>{option.name}</span>
      <span className="shrink-0 font-press text-[9px] leading-none text-cab-mute">{teamText(option)}</span>
      <span className="ml-auto shrink-0">{children}</span>
    </li>
  );
}
