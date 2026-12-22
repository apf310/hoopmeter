import { cn } from "@/lib/utils";

// Iconos pixel de la recreativa, sin suavizar y del color del texto.

type IconProps = { className?: string };

const svg = { shapeRendering: "crispEdges", "aria-hidden": true, fill: "currentColor" } as const;

/** El cursor de la lista (▶). */
export function PixelCursor({ className }: IconProps) {
  return (
    <svg {...svg} viewBox="0 0 4 7" className={cn("shrink-0", className)}>
      <path d="M0 0h1v7h-1zM1 1h1v5h-1zM2 2h1v3h-1zM3 3h1v1h-1z" />
    </svg>
  );
}

export function PixelSpeaker({ muted, className }: IconProps & { muted: boolean }) {
  return (
    <svg {...svg} viewBox="0 0 13 11" className={cn("shrink-0", className)}>
      <path d="M0 4h2v3h-2zM2 3h1v5h-1zM3 2h1v7h-1zM4 1h1v9h-1zM5 0h1v11h-1z" />
      {muted ? (
        <path d="M8 3h1v1h-1zM9 4h1v1h-1zM10 5h1v1h-1zM11 6h1v1h-1zM12 7h1v1h-1zM12 3h1v1h-1zM11 4h1v1h-1zM9 6h1v1h-1zM8 7h1v1h-1z" />
      ) : (
        <path d="M8 3h1v1h-1zM9 4h1v3h-1zM8 7h1v1h-1zM10 1h1v1h-1zM11 2h1v2h-1zM12 4h1v3h-1zM11 7h1v2h-1zM10 9h1v1h-1z" />
      )}
    </svg>
  );
}

const ARROWS = {
  up: "M3 1h1v1h-1zM2 2h3v1h-3zM1 3h5v1h-5zM0 4h7v1h-7z",
  down: "M0 2h7v1h-7zM1 3h5v1h-5zM2 4h3v1h-3zM3 5h1v1h-1z",
  left: "M1 3h1v1h-1zM2 2h1v3h-1zM3 1h1v5h-1zM4 0h1v7h-1z",
  right: "M2 0h1v7h-1zM3 1h1v5h-1zM4 2h1v3h-1zM5 3h1v1h-1z",
} as const;

export function PixelArrow({ to, className }: IconProps & { to: keyof typeof ARROWS }) {
  return (
    <svg {...svg} viewBox="0 0 7 7" className={cn("shrink-0", className)}>
      <path d={ARROWS[to]} />
    </svg>
  );
}
