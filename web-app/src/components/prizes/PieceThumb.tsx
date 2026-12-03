"use client";

import { useEffect, useRef, useState } from "react";
import { PrizeGlyph } from "@/components/juegos/PrizeGlyph";
import { LigaArt } from "@/components/juegos/liga/LigaArt";
import { canchaLiga, pieceLook, type Piece } from "@/lib/prizes";
import { cn } from "@/lib/utils";

/** Tamaño de las miniaturas (4:5, como la pieza con su peana). */
export const THUMB = { width: 320, height: 400 } as const;

/**
 * Miniatura de una pieza: su foto en 3D (Three.js solo se descarga al acercarse a la pantalla) y, mientras tanto o sin
 * WebGL, su dibujo plano en el mismo hueco (nada salta).
 */
export function PieceThumb({ piece, className }: { piece: Piece; className?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [image, setImage] = useState<{ id: string; url: string | null } | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let alive = true;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        import("./prize-stage")
          .then((stage) => (stage.hasWebGL() ? stage.pieceSnapshot(piece, THUMB.width, THUMB.height) : null))
          .then(
            (url) => alive && setImage({ id: piece.id, url }),
            (error) => {
              console.error(error);
              if (alive) setImage({ id: piece.id, url: null });
            }
          );
      },
      { rootMargin: "200px" }
    );
    observer.observe(el);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [piece]);

  const url = image?.id === piece.id ? image.url : undefined;
  return (
    <div ref={box} className={cn("relative aspect-[4/5] w-full", className)} style={{ color: pieceLook(piece).color }}>
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element -- foto de la pieza dibujada en el dispositivo (data URL)
        <img src={url} alt="" className="absolute inset-0 size-full object-contain" />
      ) : piece.piece === "cancha" ? (
        <LigaArt id={canchaLiga(piece).id} size={160} className={cn("absolute inset-[18%] size-[64%] object-contain", url === undefined && "animate-pulse")} />
      ) : (
        <PrizeGlyph piece={piece.piece} className={cn("absolute inset-[22%] size-[56%]", url === undefined && "animate-pulse")} />
      )}
    </div>
  );
}
