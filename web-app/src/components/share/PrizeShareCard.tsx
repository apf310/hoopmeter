"use client";

/* eslint-disable @next/next/no-img-element -- html-to-image necesita <img> planas del mismo origen */
import { useEffect, useState } from "react";
import { PrizeGlyph } from "@/components/juegos/PrizeGlyph";
import { CARD_SIZE, SocialCardExporter, WATERMARK_HEIGHT, type CardFormat, type ShareVideo } from "@/components/share/SocialCardExporter";
import { PRIZE_VIDEO_DURATION, PRIZE_VIDEO_FPS } from "@/lib/prize-video";
import { pieceFacts, pieceFileName, pieceLook, PIECES, pieceTitle, pieceWhen, type Piece } from "@/lib/prizes";

type Stage = typeof import("@/components/prizes/prize-stage");
let stage: Promise<Stage> | null = null;
const loadStage = () => (stage ??= import("@/components/prizes/prize-stage"));

function canvasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

/** La pieza en 3D para la tarjeta: undefined mientras se hace; null sin WebGL (entonces su dibujo plano). */
function usePieceImage(piece: Piece, width: number, height: number): string | null | undefined {
  const key = `${piece.id}|${width}x${height}`;
  const [image, setImage] = useState<{ key: string; url: string | null } | null>(null);
  useEffect(() => {
    let alive = true;
    loadStage()
      .then((s) => (s.hasWebGL() ? s.pieceSnapshot(piece, width, height) : null))
      .catch((error) => {
        console.error(error);
        return null;
      })
      .then((url) => alive && setImage({ key, url }));
    return () => {
      alive = false;
    };
  }, [key, piece, width, height]);
  return image?.key === key ? image.url : undefined;
}

/** Uno por pieza: el exportador prepara el vídeo una sola vez mientras el objeto sea el mismo. */
const videos = new Map<string, ShareVideo>();
function pieceVideo(piece: Piece): ShareVideo {
  let video = videos.get(piece.id);
  if (!video) {
    video = {
      prepare: () => import("@/components/prizes/piece-video").then((m) => m.preparePieceVideo(piece)),
      duration: PRIZE_VIDEO_DURATION,
      fps: PRIZE_VIDEO_FPS,
      caption: `Premio Hoopmeter · ${PIECES[piece.piece].name}`,
      includes: ["La entrega: se enciende el foco y la pieza sube girando", "Tu alias y lo que ganaste"],
    };
    videos.set(piece.id, video);
  }
  return video;
}

/** Botón de compartir una pieza: imagen (16:9 y 9:16) y vídeo de la entrega. Nada depende de partidos. */
export function PrizeShareExport({ piece, className }: { piece: Piece; className?: string }) {
  const [webgl, setWebgl] = useState(false);
  useEffect(() => {
    let alive = true;
    queueMicrotask(() => alive && setWebgl(canvasWebGL()));
    return () => {
      alive = false;
    };
  }, []);
  const name = PIECES[piece.piece].name;
  return (
    <SocialCardExporter
      className={className}
      fileName={pieceFileName(piece)}
      caption={`Premio · ${name}`}
      title={`${name} de @${piece.alias}`}
      includes={["La pieza en 3D", "Tu alias y lo que ganaste", "Qué significa su dibujo"]}
      renderCard={(format) => <PrizeShareCard format={format} piece={piece} />}
      video={webgl ? pieceVideo(piece) : undefined}
    />
  );
}

function PieceImage({ piece, width, height }: { piece: Piece; width: number; height: number }) {
  const image = usePieceImage(piece, width, height);
  if (image === undefined) return <div data-share-pending style={{ width, height }} />;
  if (image) return <img src={image} alt="" width={width} height={height} style={{ width, height, filter: "drop-shadow(0 30px 40px rgba(0,0,0,.5))" }} />;
  return (
    <div className="flex items-center justify-center" style={{ width, height, color: pieceLook(piece).color }}>
      <PrizeGlyph piece={piece.piece} className="size-1/2" />
    </div>
  );
}

function PrizeShareCard({ format, piece }: { format: CardFormat; piece: Piece }) {
  const vertical = format === "9:16";
  const { height } = CARD_SIZE[format];
  const contentHeight = height - WATERMARK_HEIGHT[format];
  const info = { ...PIECES[piece.piece], ...pieceLook(piece) };
  const facts = pieceFacts(piece);
  const glow = info.glow.replace(/[\d.]+\)$/, "0.55)");

  const text = (
    <div className={vertical ? "px-16" : "flex min-w-0 flex-1 flex-col justify-center pr-20"}>
      <p className="font-display font-semibold uppercase tracking-[0.25em] text-orange-400" style={{ fontSize: vertical ? 40 : 34 }}>
        Premio Hoopmeter · {info.name}
      </p>
      <p className="mt-3 font-display font-extrabold uppercase leading-[0.9] text-white" style={{ fontSize: vertical ? 120 : 112 }}>
        @{piece.alias}
      </p>
      <p className="mt-4 font-display font-bold uppercase text-slate-200" style={{ fontSize: vertical ? 52 : 48 }}>
        {pieceTitle(piece)}
      </p>
      <p className="font-display font-semibold uppercase tracking-wide text-slate-400" style={{ fontSize: vertical ? 40 : 36 }}>
        {pieceWhen(piece)}
      </p>
      <ul className="mt-8 space-y-3 border-t border-white/15 pt-8 text-slate-300" style={{ fontSize: vertical ? 34 : 30 }}>
        {facts.slice(0, 2).map((fact) => (
          <li key={fact} className="leading-snug">
            {fact}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="absolute inset-0 overflow-hidden bg-slate-950" style={{ background: `radial-gradient(ellipse at ${vertical ? "50% 38%" : "28% 50%"}, ${glow}, #020617 65%)` }}>
      {vertical ? (
        <div className="relative flex flex-col" style={{ height: contentHeight }}>
          <div className="flex flex-1 items-center justify-center pt-10">
            <PieceImage piece={piece} width={880} height={1100} />
          </div>
          <div className="pb-16">{text}</div>
        </div>
      ) : (
        <div className="relative flex items-center gap-6" style={{ height: contentHeight }}>
          <div className="shrink-0 pl-16">
            <PieceImage piece={piece} width={760} height={950} />
          </div>
          {text}
        </div>
      )}
    </div>
  );
}
