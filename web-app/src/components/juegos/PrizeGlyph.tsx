import type { PieceId } from "@/lib/prizes";
import { cn } from "@/lib/utils";

/**
 * Dibujo plano de cada pieza (Tareas 8.6, 8.7 y 8.15): el premio en juego, el sello junto al alias en el ranking y la
 * miniatura mientras carga el 3D (o sin WebGL). Parqué (semana), Espiral (temporada), Cancha (liga del Reto), Fundador y
 * Constancia. Propios: sin logos ni jugadores.
 */
export function PrizeGlyph({ piece, className }: { piece: PieceId; className?: string }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className={cn("shrink-0", className)} fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      {piece === "parque" && (
        <>
          <rect x="6" y="6" width="36" height="36" opacity="0.45" />
          <path d="M6 18 18 6M6 30 30 6M6 42 42 6M18 42 42 18M30 42 42 30" />
          <path d="M12 12l6 6M24 12l6 6M18 24l6 6M30 24l6 6M12 36l6-6" opacity="0.55" />
        </>
      )}
      {piece === "cancha" && (
        <>
          <path d="M24 6 43 17 24 28 5 17Z" />
          <path d="M5 17v12l19 11 19-11V17M24 28v12" opacity="0.55" />
          <path d="M14.5 11.5 33.5 22.5M18 17.5c2-1.5 5-1.6 7.5-.2" opacity="0.7" />
        </>
      )}
      {piece === "espiral" && (
        <path d="M24 24c0-2 2-3 3.5-2s2 4-.5 6-7 1.5-8-2.5 1.5-9 6.5-9.5 10.5 3.5 10.5 9-5 12-11.5 12-13-5.5-13-13 6.5-15.5 15-15.5 17 7 17 17" />
      )}
      {piece === "fundador" && (
        <>
          <path d="M10 4h28l4 4v32l-4 4H10l-4-4V8Z" opacity="0.45" />
          <rect x="14" y="10" width="20" height="28" />
          <path d="M14 24h20" />
          <circle cx="24" cy="24" r="4" />
        </>
      )}
      {piece === "constancia" && (
        <>
          <circle cx="24" cy="21" r="13" />
          <path d="M11 21h26M24 8v26M15 11c4 5 4 15 0 20M33 11c-4 5-4 15 0 20" opacity="0.6" />
          <path d="M8 42c5-3 27-3 32 0" />
        </>
      )}
    </svg>
  );
}
