"use client";

// Los jugadores que se destapan en los juegos de adivinar de la recreativa (Radar; después Carrera oculta y Tiro Ciego):
// el "¡ERA ÉL!" al acertar uno y, en GAME OVER, el que se ha escapado. Solo llegan cuando el servidor ya los ha resuelto.
import type { ReactNode } from "react";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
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
