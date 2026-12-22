"use client";

import { useState } from "react";
import { CARD_SIZE, SocialCardExporter, WATERMARK_HEIGHT, type CardFormat } from "@/components/share/SocialCardExporter";
import { isNativeApp, shareTextNatively } from "@/lib/native";
import { minigamePath, recordShareText, scoreText, type DeviceRecord, type Minigame } from "@/lib/minijuegos";
import { SITE_URL } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { CartArt } from "./CartArt";
import { PIXEL_FONTS } from "./pixel-fonts";
import { pxButton } from "./ui";

type ShareRecord = Pick<DeviceRecord, "score" | "tie">;

const PERCENT = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/**
 * Compartir tu récord de un juego (Tarea 8B.2): la tarjeta del Modo Creador (16:9 y 9:16, con la marca de agua) y el
 * texto. Solo el juego, la cifra y tu alias: nunca soluciones (ni jugadores, ni respuestas). Igual en los tres niveles.
 */
export function RecordShare({
  game,
  record,
  alias,
  className,
  tone = "px",
}: {
  game: Minigame;
  record: ShareRecord;
  alias: string | null;
  className?: string;
  /** "cab" = con los mandos de la recreativa. */
  tone?: "px" | "cab";
}) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <SocialCardExporter
        className={
          tone === "cab"
            ? "cab-key size-11.5 rounded-[4px] text-cab-cyan md:size-11"
            : "size-11 rounded-[2px] border-2 border-px-line bg-px-panel shadow-[3px_3px_0_#000] md:size-11"
        }
        fileName={`hoopmeter-${game.id}-record`}
        caption={`Minijuegos · ${game.name}`}
        title={`Tu récord en ${game.name}`}
        includes={["El juego y tu récord", alias ? `Tu alias (@${alias})` : "Sin alias: no has iniciado sesión", "Ninguna solución: ni jugadores ni respuestas"]}
        renderCard={(format) => <RecordCard format={format} game={game} record={record} alias={alias} />}
      />
      <ShareText game={game} record={record} tone={tone} />
    </div>
  );
}

/** El texto (y el enlace al juego): menú de compartir en el móvil y en la app; en el escritorio, al portapapeles. */
function ShareText({ game, record, tone }: { game: Minigame; record: ShareRecord; tone: "px" | "cab" }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const share = async () => {
    const text = recordShareText(game, record, `${SITE_URL}${minigamePath(game.id)}`);
    try {
      if (isNativeApp()) return await shareTextNatively(text);
      if (typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setState("copied");
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setState("failed");
    }
    window.setTimeout(() => setState("idle"), 2_500);
  };
  return (
    <button
      type="button"
      onClick={share}
      className={
        tone === "cab"
          ? "cab-key h-11.5 px-3.5 font-press text-[9px] leading-none text-cab-ink outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cab-yellow md:h-11 md:text-[10px]"
          : pxButton({}, "h-11 px-3.5 font-pixel text-[12px] font-bold")
      }
    >
      <span aria-live="polite">{state === "copied" ? "¡COPIADO!" : state === "failed" ? "NO SE HA PODIDO" : "COMPARTIR TEXTO"}</span>
    </button>
  );
}

/** La tarjeta: el dibujo del cartucho, el juego, la cifra y "¿Lo superas?". */
function RecordCard({ format, game, record, alias }: { format: CardFormat; game: Minigame; record: ShareRecord; alias: string | null }) {
  const vertical = format === "9:16";
  const height = CARD_SIZE[format].height - WATERMARK_HEIGHT[format];
  const grid = game.record === "grid";
  const big = grid ? `${record.score}/9` : record.score.toLocaleString("es-ES");
  const unit = grid ? (record.score === 1 ? "casilla" : "casillas") : scoreText(game, record.score).replace(/^[\d.]+\s/, "");
  return (
    <div className={cn(PIXEL_FONTS, "absolute inset-0 overflow-hidden bg-[#080b11] font-arcade text-[#f4f1ea]")}>
      {/* Rejilla de puntos, como una pantalla de recreativa */}
      <div aria-hidden className="absolute inset-0 opacity-40 [background-image:radial-gradient(#2a3548_2px,transparent_2px)] [background-size:32px_32px]" />
      <div className={cn("relative flex", vertical ? "flex-col justify-center px-16" : "items-center gap-20 px-20")} style={{ height }}>
        <div className={cn("shrink-0 border-[8px] border-[#2a3548] shadow-[16px_16px_0_#000]", vertical ? "w-full" : "w-[44%]")}>
          <CartArt game={game.id} />
        </div>
        <div className={cn("flex min-w-0 flex-col", vertical ? "mt-20 gap-9" : "gap-7")}>
          <p className={cn("font-score font-bold tracking-[0.25em] text-[#8b9bb4]", vertical ? "text-[34px]" : "text-[28px]")}>
            HOOP<span className="text-orange-500">METER</span> {"//"} MINIJUEGOS
          </p>
          <p className={cn("font-pixel font-bold uppercase leading-[1.05] [text-shadow:8px_8px_0_#000]", vertical ? "text-[104px]" : "text-[80px]")}>{game.name}</p>
          <p className={cn("font-pixel text-[#fbbf24]", vertical ? "text-[56px]" : "text-[44px]")}>MI RÉCORD</p>
          <p className="flex flex-wrap items-baseline gap-x-8 gap-y-2">
            <span className={cn("font-pixel font-bold leading-none text-[#fe6e00] [text-shadow:12px_12px_0_#000]", vertical ? "text-[300px]" : "text-[220px]")}>{big}</span>
            <span className={cn("font-bold uppercase", vertical ? "text-[64px]" : "text-[52px]")}>{unit}</span>
          </p>
          {grid && record.tie !== undefined && <p className={cn("font-score text-[#8b9bb4]", vertical ? "text-[48px]" : "text-[40px]")}>Rareza {PERCENT.format(record.tie)} %</p>}
          {alias && <p className={cn("font-bold", vertical ? "text-[56px]" : "text-[44px]")}>@{alias}</p>}
          <p className={cn("font-pixel text-[#38bdf8]", vertical ? "text-[72px]" : "text-[56px]")}>¿LO SUPERAS?</p>
        </div>
      </div>
    </div>
  );
}
