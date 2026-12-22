"use client";

import { useAccount } from "@/lib/account-store";
import { initials, recordText, type DeviceRecords, type Minigame, type TopBoard } from "@/lib/minijuegos";
import { useDeviceInitials } from "@/lib/minijuegos-store";
import { FreePlay } from "./GameHud";
import { PixelText } from "./PixelText";

/** Tus iniciales: las de tu alias con la sesión abierta y, sin ella, las que pusiste en este dispositivo. */
export function usePlayerInitials(): string | null {
  const account = useAccount();
  const saved = useDeviceInitials();
  return account.status === "ready" ? initials(account.account.alias) : saved;
}

/**
 * La línea de arriba del menú: 1UP (tu récord en el juego elegido, de este dispositivo, con tus iniciales), HIGH SCORE (el
 * primero del top que se está viendo) y FREE PLAY. Solo cifras de verdad: sin récord o sin nadie en el top, "--".
 */
export function ScoreBar({ game, records, board }: { game: Minigame; records: DeviceRecords | null; board: TopBoard | null }) {
  const mine = records?.[game.id];
  const best = board?.rows[0];
  const me = usePlayerInitials();
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-3 font-press text-[9px] leading-none lg:text-[12px]">
      <p className="flex flex-col gap-1.5 lg:gap-2">
        <span className="cab-glow text-white [text-shadow:0_0_8px_var(--color-cab-cyan)]">
          1UP<span className="sr-only"> · Tu récord en {game.name}:</span>
        </span>
        <span className="text-cab-cyan">
          {mine ? recordText(game, mine) : "--"}
          {mine && me && (
            <span className="ml-2 text-white">
              <PixelText>{me}</PixelText>
            </span>
          )}
        </span>
      </p>
      <p className="flex flex-col items-center gap-1.5 lg:gap-2">
        <span className="cab-glow text-cab-red">HIGH SCORE</span>
        <span className="text-white">
          {best ? recordText(game, { score: best.score }) : "--"}
          {best && (
            <span className="ml-2 text-cab-cyan">
              <PixelText>{initials(best.alias)}</PixelText>
            </span>
          )}
        </span>
      </p>
      <p className="flex flex-col items-end gap-1.5 text-right lg:gap-2">
        <FreePlay full />
      </p>
    </div>
  );
}
