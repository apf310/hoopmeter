import type { Prize } from "@/lib/ranking";
import { cn } from "@/lib/utils";

/**
 * Dibujo plano de cada pieza en juego (Tarea 8.6) mientras llegan las de verdad en 3D, irrepetibles y con el alias grabado
 * (Tarea 8.7): Pulso (día), Parqué (semana), Prisma (mes) y Espiral (temporada). Propios: sin logos ni jugadores.
 */
export function PrizeGlyph({ piece, className }: { piece: Prize["piece"]; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={cn("shrink-0", className)} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      {piece === "pulso" && (
        <>
          <circle cx="24" cy="24" r="19" opacity="0.45" />
          <path d="M7 25h9l3-8 5 16 4-12 3 4h10" />
        </>
      )}
      {piece === "parque" && (
        <>
          <rect x="6" y="6" width="36" height="36" opacity="0.45" />
          <path d="M6 18 18 6M6 30 30 6M6 42 42 6M18 42 42 18M30 42 42 30" />
          <path d="M12 12l6 6M24 12l6 6M18 24l6 6M30 24l6 6M12 36l6-6" opacity="0.55" />
        </>
      )}
      {piece === "prisma" && (
        <>
          <path d="M24 5 43 39H5Z" />
          <path d="M24 5 30 39M24 5 14 39" opacity="0.55" />
          <path d="M9 31h30" opacity="0.4" />
        </>
      )}
      {piece === "espiral" && (
        <path d="M24 24c0-2 2-3 3.5-2s2 4-.5 6-7 1.5-8-2.5 1.5-9 6.5-9.5 10.5 3.5 10.5 9-5 12-11.5 12-13-5.5-13-13 6.5-15.5 15-15.5 17 7 17 17" />
      )}
    </svg>
  );
}
