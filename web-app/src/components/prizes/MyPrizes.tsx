"use client";

import { useEffect, useRef, useState } from "react";
import { Star } from "lucide-react";
import { markSeen, PrizesError, saveShowcase, useMyPrizes } from "@/lib/prizes-client";
import { AWARDED_PIECES, FOUNDERS, MIN_ACCOUNT_DAYS, PIECES, showcaseOf, SHOWCASE_SIZE, toggleShowcase, type Piece } from "@/lib/prizes";
import { cn } from "@/lib/utils";
import { PieceInspector } from "./PieceInspector";
import { PieceTile } from "./PrizeShowcase";

/**
 * Tus premios en /cuenta (Tarea 8.7): todas tus piezas y las tres de tu perfil público (★; sin elegir, tus tres mejores).
 * Las nuevas se abren con la entrega (a oscuras, se enciende el foco) y quedan vistas en todos tus dispositivos. Desde la
 * Tarea 8B.1 solo se reparte Fundador: las del Reto (Espiral, Cancha, Constancia) que ganaste se quedan para mirarlas.
 */
export function MyPrizes() {
  const prizes = useMyPrizes();
  const [open, setOpen] = useState<{ piece: Piece; reveal: boolean } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const section = useRef<HTMLElement>(null);

  // `/cuenta#premios` baja hasta aquí (se pinta después de navegar)
  useEffect(() => {
    if (window.location.hash === "#premios") section.current?.scrollIntoView({ block: "start" });
  }, []);

  const pieces = prizes?.pieces ?? [];
  const shown = prizes ? showcaseOf(prizes.pieces, prizes.showcase.length > 0 ? prizes.showcase : null).map((p) => p.id) : [];

  async function toggle(id: string) {
    setSaving(true);
    setFailure(null);
    try {
      await saveShowcase(toggleShowcase(shown, id));
    } catch (error) {
      setFailure(error instanceof PrizesError ? error.message : "No se ha podido guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section ref={section} id="premios" aria-labelledby="my-prizes" className="scroll-mt-16 border-b border-slate-800">
      <div className="flex items-baseline justify-between gap-3 px-4 pt-5 md:px-8">
        <h2 id="my-prizes" className="font-display text-xs font-semibold uppercase tracking-[0.25em] text-slate-300">
          Tus premios
        </h2>
        {pieces.length > 0 && <p className="font-display text-sm font-bold uppercase tracking-wide text-slate-400">{pieces.length.toLocaleString("es-ES")} {pieces.length === 1 ? "pieza" : "piezas"}</p>}
      </div>
      <p className="max-w-2xl px-4 pt-1 text-sm text-slate-400 md:px-8">
        Piezas únicas con tu alias grabado. Las del Reto diario se quedan aquí aunque ya no se repartan. Marca con ★ hasta{" "}
        {SHOWCASE_SIZE} para tu perfil (si no eliges, salen tus {SHOWCASE_SIZE} mejores).
      </p>

      {prizes === undefined ? (
        <div aria-hidden className="grid grid-cols-3 gap-2 px-3 py-4 md:grid-cols-5 md:px-7">
          {[0, 1, 2].map((i) => (
            <span key={i} className="aspect-[4/5] animate-pulse bg-slate-900/60" />
          ))}
        </div>
      ) : prizes === null ? (
        <p className="px-4 py-4 text-sm text-red-300 md:px-8">Tus premios no están disponibles ahora mismo. Inténtalo en un rato.</p>
      ) : pieces.length === 0 ? (
        <ul className="grid gap-x-6 gap-y-2 px-4 py-4 text-sm text-slate-300 md:grid-cols-2 md:px-8">
          {AWARDED_PIECES.map((id) => (
            <li key={id} className="flex gap-2">
              <span className="w-24 shrink-0 font-display font-bold uppercase tracking-wide" style={{ color: PIECES[id].color }}>
                {PIECES[id].name}
              </span>
              <span>{PIECES[id].who}</span>
            </li>
          ))}
          <li className="text-xs text-slate-500 md:col-span-2">
            Si tu cuenta es de las {FOUNDERS} primeras, al cumplir {MIN_ACCOUNT_DAYS} días te llega la de Fundador, con su número.
          </li>
        </ul>
      ) : (
        <div className="grid grid-cols-3 gap-2 px-3 py-4 md:grid-cols-5 md:px-7">
          {pieces.map((piece) => {
            const inShowcase = shown.includes(piece.id);
            return (
              <PieceTile key={piece.id} piece={piece} onOpen={(p) => setOpen({ piece: p, reveal: p.seen === false })}>
                {piece.seen === false && (
                  <span className="pointer-events-none absolute left-1 top-1 bg-orange-500 px-1.5 font-display text-xs font-extrabold uppercase tracking-wide text-slate-950">
                    Nueva
                  </span>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void toggle(piece.id)}
                  aria-pressed={inShowcase}
                  aria-label={inShowcase ? `Quitar ${PIECES[piece.piece].name} de tu perfil` : `Poner ${PIECES[piece.piece].name} en tu perfil`}
                  title={inShowcase ? "En tu perfil" : "Poner en tu perfil"}
                  className="absolute right-0 top-0 flex size-11.5 items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-orange-400 disabled:opacity-60 md:size-10"
                >
                  <Star aria-hidden className={cn("size-5 drop-shadow", inShowcase ? "fill-amber-300 text-amber-300" : "text-slate-500")} />
                </button>
              </PieceTile>
            );
          })}
        </div>
      )}
      {failure && <p className="px-4 pb-4 text-sm text-red-300 md:px-8">{failure}</p>}

      <PieceInspector
        piece={open?.piece ?? null}
        open={open !== null}
        reveal={open?.reveal ?? false}
        onRevealed={() => open?.reveal && void markSeen([open.piece.id])}
        onOpenChange={(o) => !o && setOpen(null)}
      />
    </section>
  );
}
