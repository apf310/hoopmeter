"use client";

// Piezas comunes de los juegos del portal que aún van en su página (`GameFrame`): el título de una zona del tablero.
// Las de los juegos de adivinar de la recreativa están en `cabinet/PlayerReveal.tsx`.
import type { ReactNode } from "react";

/** "1.er", "2.º", "3.er"… */
export const ordinal = (n: number) => `${n}.${n === 1 || n === 3 ? "er" : "º"}`;

/** Título de una zona del tablero ("SU RADAR", "PISTAS"…) con un detalle a la derecha. */
export function BoardTitle({ id, children, detail }: { id?: string; children: ReactNode; detail?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="shrink-0 whitespace-nowrap font-pixel text-[12px] font-bold uppercase text-px-gold">
        {children}
      </h2>
      {detail && <p className="min-w-0 truncate text-right font-score text-[11px] text-px-mute">{detail}</p>}
    </div>
  );
}
