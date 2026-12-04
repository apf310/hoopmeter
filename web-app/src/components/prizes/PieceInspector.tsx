"use client";

import { useEffect, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
import { LoaderCircle, X } from "lucide-react";
import { PrizeGlyph } from "@/components/juegos/PrizeGlyph";
import { PrizeShareExport } from "@/components/share/PrizeShareCard";
import { usePortalContainer } from "@/components/ui/portal-container";
import { useCloseOnHide } from "@/lib/dialogs";
import { pieceFacts, pieceLook, PIECES, pieceTitle, pieceWhen, type Piece } from "@/lib/prizes";
import { cn } from "@/lib/utils";

type Stage = typeof import("./prize-stage");

// El 3D (Three.js) solo se descarga al abrir una pieza (o al acercarse al botón que la abre)
let stageModule: Promise<Stage> | null = null;
export const loadPrizeStage = () => (stageModule ??= import("./prize-stage"));

/**
 * Una pieza a pantalla completa y en 3D de verdad (Tarea 8.7): arrastrar la gira y en reposo da vueltas despacio. Con
 * `reveal` (la primera vez que la ves), la entrega: a oscuras, se enciende el foco y sube girando. Debajo, qué es, de
 * quién y qué significa su dibujo, y el botón de compartir (imagen y vídeo). Sin WebGL, su dibujo plano.
 */
export function PieceInspector({
  piece,
  open,
  onOpenChange,
  reveal = false,
  onRevealed,
}: {
  piece: Piece | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reveal?: boolean;
  onRevealed?: () => void;
}) {
  const container = usePortalContainer();
  useCloseOnHide(open && piece !== null, () => onOpenChange(false));
  return (
    <Dialog.Root open={open && piece !== null} onOpenChange={onOpenChange}>
      <Dialog.Portal container={container}>
        <Dialog.Backdrop className="fixed inset-0 z-40 bg-slate-950 transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
        <Dialog.Popup className="fixed inset-0 z-50 flex flex-col bg-slate-950 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] outline-none transition-opacity duration-150 data-[ending-style]:opacity-0 data-[starting-style]:opacity-0">
          {piece && <InspectorBody key={piece.id} piece={piece} reveal={reveal} onRevealed={onRevealed} />}
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

function InspectorBody({ piece, reveal, onRevealed }: { piece: Piece; reveal: boolean; onRevealed?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<"loading" | "3d" | "flat" | "failed">("loading");
  const [revealed, setRevealed] = useState(!reveal);
  const done = useRef(onRevealed);
  useEffect(() => {
    done.current = onRevealed;
  }, [onRevealed]);

  useEffect(() => {
    let alive = true;
    let destroy: (() => void) | null = null;
    const finish = () => {
      if (!alive) return;
      setRevealed(true);
      done.current?.();
    };
    loadPrizeStage()
      .then(async (stage) => {
        if (!stage.hasWebGL()) {
          if (alive) setMode("flat");
          finish();
          return;
        }
        const object = await stage.preparePiece(piece);
        if (!alive || !host.current) return;
        destroy = stage.createPieceViewer(host.current, object, piece, { reveal, onRevealed: finish }).destroy;
        setMode("3d");
      })
      .catch((error) => {
        console.error(error);
        if (alive) setMode("failed");
        finish();
      });
    return () => {
      alive = false;
      destroy?.();
    };
  }, [piece, reveal]);

  const info = { ...PIECES[piece.piece], ...pieceLook(piece) };
  const facts = pieceFacts(piece);

  return (
    <>
      <div className="flex shrink-0 items-start gap-3 border-b border-slate-800 px-4 py-3 md:px-8">
        <div className="min-w-0 flex-1">
          <p className="font-display text-[11px] font-semibold uppercase tracking-[0.25em] text-orange-400">
            {reveal && !revealed ? "Tu premio" : `Premio Hoopmeter · ${info.name}`}
          </p>
          <Dialog.Title className="truncate font-display text-2xl font-extrabold uppercase leading-tight text-white">{pieceTitle(piece)}</Dialog.Title>
          <Dialog.Description className="truncate text-xs text-slate-400">
            @{piece.alias} · {pieceWhen(piece)}
          </Dialog.Description>
        </div>
        <Dialog.Close
          aria-label="Cerrar"
          className="flex size-11.5 shrink-0 items-center justify-center text-slate-300 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-orange-400 md:size-10"
        >
          <X className="size-6" />
        </Dialog.Close>
      </div>

      <div ref={host} className="relative min-h-0 flex-1 select-none">
        {mode === "loading" && (
          <p className="absolute inset-0 flex items-center justify-center gap-2 font-display text-sm font-semibold uppercase tracking-[0.2em] text-slate-400">
            <LoaderCircle className="size-5 animate-spin text-orange-400" aria-hidden />
            Preparando la pieza…
          </p>
        )}
        {(mode === "flat" || mode === "failed") && (
          <div className="absolute inset-0 flex items-center justify-center p-10" style={{ color: info.color }}>
            <PrizeGlyph piece={piece.piece} className="size-full max-h-72 max-w-72" />
          </div>
        )}
      </div>

      <div className={cn("shrink-0 border-t border-slate-800 transition-opacity duration-500", revealed ? "opacity-100" : "opacity-0")}>
        <ul className="space-y-1 px-4 pt-3 text-sm leading-snug text-slate-300 md:px-8">
          {facts.map((fact) => (
            <li key={fact} className="flex gap-2">
              <span aria-hidden className="mt-2 size-1.5 shrink-0 bg-orange-400" />
              {fact}
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-between gap-3 px-4 py-3 md:px-8">
          <p className="text-xs text-slate-400">{mode === "3d" ? "Arrastra para girarla · pieza única, con el alias grabado" : "Pieza única, con el alias grabado"}</p>
          <PrizeShareExport piece={piece} className="shrink-0" />
        </div>
      </div>
    </>
  );
}
