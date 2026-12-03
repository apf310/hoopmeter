import Image from "next/image";
import type { LigaId } from "@/lib/reto";
import { cn } from "@/lib/utils";

/**
 * El diorama de una liga (Tarea 8.13): `public/ligas/{id}.svg`, generados con `npm run ligas`. Cuando estén las imágenes
 * definitivas, basta con cambiar el archivo (mismo nombre). Decorativo: el nombre de la liga siempre va en texto al lado.
 */
export function LigaArt({ id, size, className, priority = false, dim = false }: { id: LigaId; size: number; className?: string; priority?: boolean; dim?: boolean }) {
  return (
    <Image
      src={`/ligas/${id}.svg`}
      alt=""
      width={size}
      height={size}
      unoptimized
      priority={priority}
      draggable={false}
      className={cn("select-none", dim && "brightness-50 grayscale", className)}
    />
  );
}

/** El balón de los puntos (Tarea 8.13). */
export function BallIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={className}>
      <circle cx="12" cy="12" r="11" fill="#f97316" />
      <circle cx="8.5" cy="7.5" r="5.5" fill="#fed7aa" opacity="0.35" />
      <path
        d="M1.2 12h21.6M12 1.2v21.6M4.4 4.4c3.4 3 3.4 12.2 0 15.2M19.6 4.4c-3.4 3-3.4 12.2 0 15.2"
        fill="none"
        stroke="#7c2d12"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="11" fill="none" stroke="#7c2d12" strokeWidth="1" />
    </svg>
  );
}
