import type { ReactNode } from "react";
import type { BadgeId } from "@/lib/pasaporte";
import { cn } from "@/lib/utils";

/** Color de cada insignia ganada (sin ganar, gris pizarra). */
export const BADGE_COLORS: Record<BadgeId, string> = {
  "primer-sello": "#fb923c",
  abonado: "#38bdf8",
  socio: "#2dd4bf",
  palco: "#a78bfa",
  "cien-noches": "#fcd34d",
  "media-liga": "#34d399",
  "pasaporte-completo": "#facc15",
  "doble-sesion": "#f472b6",
  trasnochador: "#a5b4fc",
  incondicional: "#f87171",
  critico: "#bef264",
  testigo: "#fbbf24",
};

const LOCKED = "#475569";

// Borde dentado de sello (28 dientes entre r = 30 y r = 27,4), centrado en 32,32
const SERRATED = (() => {
  const points: string[] = [];
  const teeth = 28;
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? 30 : 27.4;
    const a = (Math.PI * i) / teeth - Math.PI / 2;
    points.push(`${(32 + r * Math.cos(a)).toFixed(2)},${(32 + r * Math.sin(a)).toFixed(2)}`);
  }
  return `M${points.join("L")}Z`;
})();

const DISPLAY_FONT = "var(--font-barlow-condensed), 'Barlow Condensed', sans-serif";

function Numeral({ value }: { value: string }) {
  return (
    <>
      <text
        x="24"
        y="29"
        textAnchor="middle"
        style={{ fontFamily: DISPLAY_FONT }}
        fontSize={value.length > 2 ? 19 : 23}
        fontWeight={800}
        fill="currentColor"
        stroke="none"
      >
        {value}
      </text>
      <path d="M14 36h20" strokeDasharray="2.5 3" opacity="0.7" />
      <path d="M17 12h14" opacity="0.7" />
    </>
  );
}

/** Dibujo de cada insignia en una caja de 48 (propio: sin fotos ni logos de nadie). */
const GLYPHS: Record<BadgeId, ReactNode> = {
  // Un tampón de sellar
  "primer-sello": (
    <>
      <path d="M19 7h10v7l3 5H16l3-5Z" />
      <path d="M11 20h26v7H11Z" />
      <path d="M8 36h32" />
      <path d="M14 41h20" opacity="0.6" />
    </>
  ),
  abonado: <Numeral value="10" />,
  socio: <Numeral value="25" />,
  palco: <Numeral value="50" />,
  "cien-noches": <Numeral value="100" />,
  // Media pista (la mitad del círculo, rellena)
  "media-liga": (
    <>
      <circle cx="24" cy="24" r="15" />
      <path d="M24 9a15 15 0 0 0 0 30Z" fill="currentColor" fillOpacity="0.45" />
      <path d="M24 9v30" />
      <circle cx="24" cy="24" r="4.5" />
    </>
  ),
  // Librito de pasaporte con un globo
  "pasaporte-completo": (
    <>
      <rect x="12" y="6" width="24" height="36" rx="2" />
      <circle cx="24" cy="21" r="7" />
      <path d="M17 21h14M24 14c-3 3.5-3 10.5 0 14M24 14c3 3.5 3 10.5 0 14" />
      <path d="M18 35h12" />
    </>
  ),
  // Dos pantallas
  "doble-sesion": (
    <>
      <rect x="5" y="9" width="23" height="16" rx="2" />
      <rect x="20" y="20" width="23" height="16" rx="2" fill="currentColor" fillOpacity="0.18" />
      <path d="M27 41h9" />
    </>
  ),
  // Luna y estrellas
  trasnochador: (
    <>
      <path d="M28 8a16 16 0 1 0 12 25A13 13 0 0 1 28 8Z" />
      <path d="M37 9v6M34 12h6" />
      <path d="M41 20v3M39.5 21.5h3" opacity="0.7" />
    </>
  ),
  // Corazón con la costura del balón
  incondicional: (
    <>
      <path d="M24 40S8 30.5 8 19a8 8 0 0 1 16-3 8 8 0 0 1 16 3c0 11.5-16 21-16 21Z" />
      <path d="M12 22h24" opacity="0.6" />
      <path d="M24 16v22" opacity="0.6" />
    </>
  ),
  // Lápiz que puntúa
  critico: (
    <>
      <path d="M11 37l2.5-8.5L31 11l6 6-17.5 17.5Z" />
      <path d="M28 14l6 6" />
      <path d="M11 37l8.5-2.5" />
      <path d="M26 41h12" opacity="0.7" />
    </>
  ),
  // Entrada de pista con un ojo: "yo estuve allí"
  testigo: (
    <>
      <path d="M5 13h38v7a4 4 0 0 0 0 8v7H5v-7a4 4 0 0 0 0-8Z" />
      <path d="M13 24s4-6 11-6 11 6 11 6-4 6-11 6-11-6-11-6Z" />
      <circle cx="24" cy="24" r="2.6" fill="currentColor" />
    </>
  ),
};

/**
 * Insignia del Pasaporte (Tarea 8.12): sello dentado con su dibujo. Propia: sin fotos ni logos de la NBA. Sin ganar, gris.
 */
export function BadgeMedal({ id, earned, className }: { id: BadgeId; earned: boolean; className?: string }) {
  const color = earned ? BADGE_COLORS[id] : LOCKED;
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={cn("shrink-0", className)} style={{ color }}>
      <path d={SERRATED} fill="currentColor" fillOpacity={earned ? 0.16 : 0.05} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="32" cy="32" r="22.5" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="1.6 2.4" opacity={earned ? 0.7 : 0.5} />
      <g
        transform="translate(14 14) scale(0.75)"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={earned ? 1 : 0.75}
      >
        {GLYPHS[id]}
      </g>
    </svg>
  );
}
