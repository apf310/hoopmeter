"use client";

import { useState } from "react";
import { ChevronRight, Sparkles } from "lucide-react";
import { PrizeGlyph } from "@/components/juegos/PrizeGlyph";
import { markSeen, useMyPrizes } from "@/lib/prizes-client";
import { pieceLook, pieceRank, PIECES, pieceTitle, pieceWhen, type Piece } from "@/lib/prizes";
import { loadPrizeStage, PieceInspector } from "./PieceInspector";

/**
 * "Tienes un premio nuevo" en /juegos (Tarea 8.7): solo con la sesión abierta y si hay alguna pieza sin ver. Al tocarla,
 * la entrega (a oscuras, se enciende el foco y sube girando); al acabar queda vista en todos tus dispositivos.
 */
export function NewPrizeBanner() {
  const prizes = useMyPrizes();
  const [open, setOpen] = useState<Piece | null>(null);
  const fresh = (prizes?.pieces ?? []).filter((p) => p.seen === false).sort((a, b) => pieceRank(a) - pieceRank(b));
  const next = fresh[0];

  return (
    <>
      {next && (
        <button
          type="button"
          onClick={() => setOpen(next)}
          onPointerEnter={() => void loadPrizeStage()}
          className="relative flex min-h-18 w-full items-center gap-3 overflow-hidden border-b border-slate-800 bg-gradient-to-r from-orange-500/25 via-amber-400/10 to-transparent px-4 py-3 text-left outline-none transition-colors hover:bg-slate-900/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8"
        >
          <span className="relative shrink-0" style={{ color: pieceLook(next).color }}>
            <PrizeGlyph piece={next.piece} className="size-11" />
            <Sparkles aria-hidden className="absolute -right-2 -top-2 size-5 text-amber-300 motion-safe:animate-pulse" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-display text-xs font-semibold uppercase tracking-[0.25em] text-amber-300">
              ¡Premio nuevo!{fresh.length > 1 ? ` · y ${fresh.length - 1} más` : ""}
            </span>
            <span className="block truncate font-display text-2xl font-extrabold uppercase leading-tight text-white">
              {PIECES[next.piece].name} · {pieceTitle(next)}
            </span>
            <span className="block truncate text-sm text-slate-300">{pieceWhen(next)} · Tócalo para recogerlo</span>
          </span>
          <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-400" />
        </button>
      )}
      <PieceInspector
        piece={open}
        open={open !== null}
        reveal
        onRevealed={() => open && void markSeen([open.id])}
        onOpenChange={(o) => !o && setOpen(null)}
      />
    </>
  );
}
