import { cn } from "@/lib/utils";

/**
 * El logo de Hoopmeter en pixel (20×18), para el portal de Minijuegos (Tarea 8B.1): el balón naranja y la sonrisa con las
 * pestañas de la nota en rojo, ámbar y esmeralda, como el de la app. Con sombra dura, como todo el portal.
 */
export function PixelLogo({ className, label = true }: { className?: string; label?: boolean }) {
  return (
    <svg
      viewBox="0 0 20 18"
      shapeRendering="crispEdges"
      role={label ? "img" : undefined}
      aria-label={label ? "Logo de Hoopmeter" : undefined}
      aria-hidden={label ? undefined : true}
      className={cn("shrink-0 drop-shadow-[3px_3px_0_#000]", className)}
    >
      <g fill="#f97316">
        <rect x="8" width="5" height="1" />
        <rect x="7" y="1" width="7" height="1" />
        <rect x="6" y="2" width="9" height="5" />
        <rect x="7" y="7" width="7" height="1" />
        <rect x="8" y="8" width="5" height="1" />
      </g>
      <g fill="#080b11">
        <rect x="10" width="1" height="9" />
        <rect x="6" y="4" width="9" height="1" />
        <rect x="7" y="1" width="1" height="1" />
        <rect x="8" y="2" width="1" height="5" />
        <rect x="7" y="7" width="1" height="1" />
        <rect x="13" y="1" width="1" height="1" />
        <rect x="12" y="2" width="1" height="5" />
        <rect x="13" y="7" width="1" height="1" />
      </g>
      <g fill="#f8fafc">
        <rect y="10" width="2" height="2" />
        <rect x="2" y="11" width="2" height="2" />
        <rect x="4" y="12" width="2" height="2" />
        <rect x="6" y="13" width="2" height="2" />
        <rect x="8" y="14" width="4" height="2" />
        <rect x="12" y="13" width="2" height="2" />
        <rect x="14" y="12" width="2" height="2" />
        <rect x="16" y="11" width="2" height="2" />
        <rect x="18" y="10" width="2" height="2" />
      </g>
      <g fill="#ef4444">
        <rect x="1" y="13" width="2" height="1" />
        <rect y="14" width="2" height="2" />
      </g>
      <g fill="#f59e0b">
        <rect x="5" y="15" width="2" height="2" />
        <rect x="4" y="17" width="2" height="1" />
        <rect x="9" y="16" width="2" height="2" />
      </g>
      <g fill="#10b981">
        <rect x="13" y="15" width="2" height="2" />
        <rect x="14" y="17" width="2" height="1" />
        <rect x="17" y="13" width="2" height="1" />
        <rect x="18" y="14" width="2" height="2" />
      </g>
    </svg>
  );
}

/** Corona pixel de la insignia de Fundador. */
export function PixelCrown({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 9 7" shapeRendering="crispEdges" aria-hidden className={className}>
      <g fill="currentColor">
        <rect x="4" width="1" height="1" />
        <rect x="3" y="1" width="3" height="1" />
        <rect y="2" width="9" height="1" />
        <rect x="1" y="3" width="7" height="1" />
        <rect x="2" y="4" width="5" height="1" />
        <rect x="2" y="5" width="2" height="1" />
        <rect x="5" y="5" width="2" height="1" />
        <rect x="1" y="6" width="2" height="1" />
        <rect x="6" y="6" width="2" height="1" />
      </g>
    </svg>
  );
}

/** Flecha pixel de "volver". */
export function PixelArrowLeft({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 5 5" shapeRendering="crispEdges" aria-hidden className={className}>
      <g fill="#fe6e00">
        <rect x="2" width="1" height="1" />
        <rect x="1" y="1" width="1" height="1" />
        <rect y="2" width="5" height="1" />
        <rect x="1" y="3" width="1" height="1" />
        <rect x="2" y="4" width="1" height="1" />
      </g>
    </svg>
  );
}
