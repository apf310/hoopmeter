import Image from "next/image";
import type { LigaId } from "@/lib/ligas";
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

/** Silueta de escudo (rediseño arcade). */
const SHIELD = "polygon(50% 0%, 100% 13%, 100% 60%, 50% 100%, 0% 60%, 0% 13%)";

/**
 * El emblema de una liga (rediseño arcade): su diorama dentro de un escudo con marco metálico de su color. `dim`: una liga
 * a la que aún no has llegado (apagada); `art: false`, solo el escudo con la inicial (para los hitos pequeños).
 */
export function LigaShield({ liga, className, dim = false, art = true, priority = false }: { liga: { id: LigaId; name: string; color: string }; className?: string; dim?: boolean; art?: boolean; priority?: boolean }) {
  const metal = dim
    ? "linear-gradient(160deg, #475569 0%, #1e293b 55%, #334155 100%)"
    : `linear-gradient(160deg, #ffffff 0%, ${liga.color} 30%, color-mix(in srgb, ${liga.color} 45%, #0b1020) 70%, ${liga.color} 100%)`;
  return (
    <span
      aria-hidden
      className={cn("relative block shrink-0", !dim && "drop-shadow-[0_6px_10px_rgb(0_0_0/0.6)]", className)}
      style={!dim ? { filter: `drop-shadow(0 0 10px color-mix(in srgb, ${liga.color} 45%, transparent))` } : undefined}
    >
      <span className="absolute inset-0" style={{ clipPath: SHIELD, background: metal }} />
      <span
        className="absolute inset-[7%] grid place-items-center overflow-hidden"
        style={{
          clipPath: SHIELD,
          background: dim
            ? "radial-gradient(circle at 50% 30%, #1e293b 0%, #0b1220 75%)"
            : `radial-gradient(circle at 50% 28%, color-mix(in srgb, ${liga.color} 38%, #13203d) 0%, #0a1226 72%)`,
        }}
      >
        {art ? (
          <LigaArt id={liga.id} size={96} priority={priority} dim={dim} className="mt-[6%] size-[92%]" />
        ) : (
          <span className={cn("arcade-text font-display text-[0.7rem] font-extrabold uppercase leading-none", dim ? "text-slate-500" : "text-white")}>
            {liga.name.slice(0, 1)}
          </span>
        )}
      </span>
    </span>
  );
}
