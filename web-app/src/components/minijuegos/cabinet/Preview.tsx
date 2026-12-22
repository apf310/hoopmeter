import Link from "next/link";
import type { MouseEvent, Ref } from "react";
import { minigamePath, type Minigame } from "@/lib/minijuegos";
import { cn } from "@/lib/utils";
import { CartArt } from "../CartArt";
import { PixelArrow } from "./icons";
import { PixelText } from "./PixelText";

/**
 * La demo del juego elegido (sus piezas se mueven en bucle, como el modo de atracción de una recreativa), qué es y PRESS
 * START (o COMING SOON, si aún está en el taller). PRESS START es un enlace de verdad: con Ctrl o Mayús se abre aparte.
 */
export function Preview({ ref, game, onStart }: { ref: Ref<HTMLElement>; game: Minigame; onStart: () => void }) {
  const start = (event: MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    onStart();
  };
  return (
    <section ref={ref} aria-label={`Vista previa: ${game.name}`} className="flex min-w-0 scroll-mt-3 flex-col gap-2.5 lg:gap-3.5">
      <div className="cab-demo">
        {/* En el móvil y en pantallas bajas, con franjas negras a los lados: cabe todo sin bajar */}
        <CartArt
          key={game.id}
          game={game.id}
          className={cn("aspect-auto h-[168px] bg-black sm:h-[240px] lg:aspect-[8/5] lg:h-auto lg:low:aspect-auto lg:low:h-[34vh]", !game.ready && "brightness-[0.62]")}
        />
        <span key={`corte-${game.id}`} aria-hidden className="cab-cut" />
        <span aria-hidden className="cab-roll" />
        <span className="absolute left-2 top-2 border-2 border-black bg-cab-orange px-1.5 pb-1 pt-1.5 font-press text-[8px] leading-none text-black lg:text-[11px]">
          <PixelText>{game.tag}</PixelText>
        </span>
        <span aria-hidden className="cab-blink-slow absolute right-2 top-2 bg-black/80 px-1.5 py-1 font-press text-[8px] leading-none text-[#ff4d4d] lg:text-[10px]">
          DEMO
        </span>
        {!game.ready && (
          <span className="absolute inset-x-0 bottom-0 border-t-[3px] border-black bg-cab-yellow py-2 text-center font-press text-[10px] leading-none text-black lg:py-2.5 lg:text-[16px]">
            COMING SOON
          </span>
        )}
      </div>

      <h2 className="cab-glow mt-0.5 whitespace-nowrap font-press text-[14px] leading-none text-cab-yellow lg:text-[22px] lg:low:text-[18px]">
        <PixelText>{game.name}</PixelText>
      </h2>
      {/* Siempre el mismo alto: al pasar de un juego a otro no salta nada */}
      <div className="flex min-h-[58px] flex-col gap-1 font-crt lg:min-h-[97px] lg:low:min-h-[68px]">
        <p className="text-[17px] leading-[1.12] text-cab-ink lg:text-[22px] lg:low:text-[20px]">{game.pitch}</p>
        {game.facts && <p className="hidden text-[18px] leading-none text-cab-cyan lg:block lg:low:hidden">{game.facts}</p>}
      </div>

      {game.ready ? (
        <Link
          href={minigamePath(game.id)}
          onClick={start}
          aria-label={`Press start: jugar a ${game.name}`}
          className="cab-start mb-1.5 flex h-12 items-center justify-center gap-3 font-press text-[16px] leading-none outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cab-cyan lg:h-16 lg:gap-5 lg:text-[22px] lg:low:h-12"
        >
          <PixelArrow to="right" className="cab-blink size-[10px] lg:size-[14px]" />
          <span className="cab-start-text">PRESS START</span>
          <PixelArrow to="left" className="cab-blink size-[10px] lg:size-[14px]" />
        </Link>
      ) : (
        <p className="mb-1.5 flex h-12 items-center justify-center border-[3px] border-dashed border-cab-line font-press text-[12px] leading-none text-cab-mute lg:h-16 lg:text-[16px] lg:low:h-12">
          EN EL TALLER
        </p>
      )}
    </section>
  );
}
