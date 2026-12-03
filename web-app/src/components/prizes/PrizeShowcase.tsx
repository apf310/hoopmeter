"use client";

import { useState } from "react";
import { PIECES, pieceTitle, pieceWhen, type Piece } from "@/lib/prizes";
import { cn } from "@/lib/utils";
import { loadPrizeStage, PieceInspector } from "./PieceInspector";
import { PieceThumb } from "./PieceThumb";

/** Una pieza en una vitrina o en una lista: su foto en 3D, su nombre y cuándo se ganó. Al tocarla, a pantalla completa. */
export function PieceTile({ piece, onOpen, className, children }: { piece: Piece; onOpen: (piece: Piece) => void; className?: string; children?: React.ReactNode }) {
  return (
    <figure className={cn("relative flex min-w-0 flex-col", className)}>
      <button
        type="button"
        onClick={() => onOpen(piece)}
        onPointerEnter={() => void loadPrizeStage()}
        aria-label={`Ver en 3D: ${PIECES[piece.piece].name}, ${pieceTitle(piece)}, ${pieceWhen(piece)}`}
        className="group flex min-w-0 flex-col items-stretch text-left outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
      >
        <span className="block bg-gradient-to-b from-transparent to-slate-900/60 transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none">
          <PieceThumb piece={piece} />
        </span>
        <figcaption className="mt-1 min-w-0 px-1">
          <span className="block truncate font-display text-lg font-extrabold uppercase leading-tight text-white">{PIECES[piece.piece].name}</span>
          <span className="block truncate text-xs text-slate-400">{piece.league ?? pieceTitle(piece)}</span>
          <span className="block truncate text-xs text-slate-500">{pieceWhen(piece)}</span>
        </figcaption>
      </button>
      {children}
    </figure>
  );
}

/**
 * La vitrina de un perfil (Tarea 8.7): sus tres piezas (las que eligió o sus tres mejores). Nada de aquí depende de
 * partidos: igual en los tres niveles de spoilers.
 */
export function PrizeShowcase({ pieces, total, empty }: { pieces: Piece[]; total: number; empty: string }) {
  const [open, setOpen] = useState<Piece | null>(null);
  if (pieces.length === 0) return <p className="px-5 py-4 text-sm text-slate-400">{empty}</p>;
  return (
    <>
      <div className="grid grid-cols-3 gap-2 px-3 pb-3 pt-2">
        {pieces.map((piece) => (
          <PieceTile key={piece.id} piece={piece} onOpen={setOpen} />
        ))}
      </div>
      {total > pieces.length && (
        <p className="px-5 pb-4 text-xs text-slate-400">
          {total.toLocaleString("es-ES")} piezas en total · en su perfil enseña {pieces.length}
        </p>
      )}
      <PieceInspector piece={open} open={open !== null} onOpenChange={(o) => !o && setOpen(null)} />
    </>
  );
}
