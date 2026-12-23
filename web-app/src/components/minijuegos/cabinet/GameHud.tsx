import type { ReactNode } from "react";
import { initials, type Minigame, type scoreToBeat } from "@/lib/minijuegos";
import { cn } from "@/lib/utils";
import { PixelText } from "./PixelText";

const LABEL = "cab-glow text-[9px] lg:text-[12px]";
const FIGURE = "text-[18px] lg:text-[24px] lg:low:text-[20px]";

/**
 * El marcador de una partida, igual en todos los juegos: 1UP (lo que llevas), el título con el HIGH SCORE (lo mejor entre
 * el primero del top y tu récord; si lo superas, sube contigo) y a la derecha lo propio de cada juego (`aside`: el reloj o
 * las vidas).
 */
export function GameHud({ game, score, best, aside }: { game: Minigame; score: number; best: ReturnType<typeof scoreToBeat>; aside: ReactNode }) {
  const beaten = score > (best?.score ?? 0);
  const high = beaten ? { score, alias: null } : best;
  return (
    <div className="grid grid-cols-[1fr_auto_1fr] items-start gap-2 font-press leading-none">
      <p className="flex flex-col gap-1.5 lg:gap-2">
        <span className={cn(LABEL, "text-white")}>
          1UP<span className="sr-only"> · Llevas</span>
        </span>
        <span key={score} className={cn(FIGURE, "cab-glow text-cab-cyan", score > 0 && "cab-bump")}>
          {score}
        </span>
      </p>
      <div className="flex flex-col items-center gap-2 lg:gap-2.5">
        <h1 className="cab-glow whitespace-nowrap text-[11px] text-cab-yellow lg:text-[16px]">
          <PixelText>{game.name}</PixelText>
        </h1>
        <p className="flex items-center gap-2 whitespace-nowrap text-[9px] lg:text-[12px]">
          <span className="text-cab-red">HIGH SCORE</span>
          <span className={beaten ? "cab-glow text-cab-green" : "text-white"}>{high ? high.score : "--"}</span>
          {high && (
            <span className="text-cab-cyan">
              <PixelText>{high.alias ? initials(high.alias) : "TÚ"}</PixelText>
            </span>
          )}
        </p>
      </div>
      <div className="flex flex-col items-end gap-1.5 text-right lg:gap-2">{aside}</div>
    </div>
  );
}

/** El reloj de los juegos contrarreloj: en los últimos segundos, en rojo y parpadeando. */
export function HudTimer({ left, urgent }: { left: number; urgent: boolean }) {
  return (
    <>
      <span className={cn(LABEL, "text-white")}>TIEMPO</span>
      <span aria-hidden className={cn(FIGURE, "cab-glow tabular-nums", urgent ? "cab-blink-fast text-cab-red" : "text-cab-yellow")}>
        {String(left).padStart(2, "0")}
      </span>
    </>
  );
}

/** Sin partida en marcha: se juega gratis y sin límite (en el marcador de un juego, en el móvil, solo FREE PLAY). */
export function FreePlay({ full = false }: { full?: boolean }) {
  return (
    <>
      <span className={cn(LABEL, "cab-breathe text-cab-green")}>FREE PLAY</span>
      <span className={cn("text-[9px] text-white lg:text-[12px]", !full && "hidden sm:inline")}>
        <PixelText>Sin límite</PixelText>
      </span>
    </>
  );
}

/** Las vidas de la partida en corazones pixel: rojos los que quedan; el último parpadea. */
export function HudLives({ left, total }: { left: number; total: number }) {
  return (
    <>
      <span className={cn(LABEL, "text-white")}>VIDAS</span>
      <span role="img" aria-label={`Quedan ${left} de ${total} vidas`} className="flex h-[18px] items-center gap-1 lg:h-6 lg:gap-1.5 lg:low:h-5">
        {Array.from({ length: total }, (_, i) => (
          <svg
            key={i}
            viewBox="0 0 7 6"
            shapeRendering="crispEdges"
            aria-hidden
            className={cn("h-[13px] w-[15px] lg:h-[18px] lg:w-[21px]", i < left ? (left === 1 ? "cab-blink-fast text-cab-red" : "cab-glow text-cab-red") : "text-cab-line")}
          >
            <path fill="currentColor" d="M1 0h2v1H1zM4 0h2v1H4zM0 1h7v2H0zM1 3h5v1H1zM2 4h3v1H2zM3 5h1v1H3z" />
          </svg>
        ))}
      </span>
    </>
  );
}

/** Lo que queda (intentos, vidas) en bloques: llenos los que quedan, en rojo el último. */
export function HudPips({ label, left, total }: { label: string; left: number; total: number }) {
  return (
    <>
      <span className={cn(LABEL, "text-white")}>
        <PixelText>{label}</PixelText>
      </span>
      <span role="img" aria-label={`Quedan ${left} de ${total}`} className="flex h-[18px] items-center gap-[3px] lg:h-6 lg:gap-1 lg:low:h-5">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            aria-hidden
            className={cn("h-full w-[7px] border border-black lg:w-2.5", i < left ? (left === 1 ? "cab-blink-fast bg-cab-red" : "bg-cab-yellow") : "bg-cab-line")}
          />
        ))}
      </span>
    </>
  );
}
