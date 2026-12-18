import { hexCenter, hexCorners, hexScales, hexTones, HEX_R, MAP_MAX_Y, type HexBin } from "@/lib/tiro-ciego";

// Media pista en décimas de pie con el aro en (0, 0) y el fondo arriba, como `ShotCourt` (ficha del partido), cortada
// un poco más allá de donde acaban los hexágonos.
const VIEW = { x: -250, y: -52.5, width: 500, height: MAP_MAX_Y + 52.5 + 22 };
const COURT_BG = "#0b1222";
const LINE = "#334155";
const ARC_Y = 89.48;

// Escala divergente: azul (frío), gris claro (en la media de la liga), naranja y rojo (caliente). Sin pasar por verdes:
// en la media no hay nada que destacar.
const COLD = [37, 99, 235];
const MID = [203, 213, 225];
const WARM = [251, 146, 60];
const HOT = [220, 38, 38];

const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));

/** Color de un hexágono según lo caliente o frío que está (de -1 a 1). */
export function toneColor(tone: number): string {
  const c = tone < 0 ? mix(MID, COLD, -tone) : tone < 0.5 ? mix(MID, WARM, tone * 2) : mix(WARM, HOT, (tone - 0.5) * 2);
  return `rgb(${c.join(" ")})`;
}

/**
 * El mapa de tiro del jugador del día en hexágonos: el tamaño, cuánto tira desde ahí; el color, cuánto acierta frente
 * a la media de la liga en esa zona (con pocos tiros, cerca de la media). Sin nombre, equipo ni colores de equipo.
 */
export function ShotHexMap({ bins, attempts }: { bins: HexBin[]; attempts: number }) {
  const scales = hexScales(bins);
  const tones = hexTones(bins);
  return (
    <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`} className="block w-full select-none" role="img" aria-label={`Mapa de tiro: ${attempts} tiros de campo en hexágonos`}>
      <rect x={VIEW.x} y={VIEW.y} width={VIEW.width} height={VIEW.height} fill={COURT_BG} />
      <g fill="none" stroke={LINE} strokeWidth={2}>
        <path d={`M -250 -47.5 H 250 M -250 -47.5 V ${VIEW.y + VIEW.height} M 250 -47.5 V ${VIEW.y + VIEW.height}`} />
        <path d={`M -220 -47.5 L -220 ${ARC_Y} A 237.5 237.5 0 0 0 220 ${ARC_Y} L 220 -47.5`} />
        <rect x={-80} y={-47.5} width={160} height={190} />
        <path d="M -60 142.5 A 60 60 0 0 0 60 142.5" />
        <path d="M -40 0 A 40 40 0 0 0 40 0" />
      </g>
      <g>
        {bins.map((bin, i) => {
          const [cx, cy] = hexCenter(bin[0], bin[1]);
          return (
            <polygon
              key={`${bin[0]},${bin[1]}`}
              points={hexCorners(cx, cy, HEX_R * 0.94 * scales[i])}
              fill={toneColor(tones[i])}
              className="animate-in fade-in zoom-in-50 fill-mode-both duration-500 motion-reduce:animate-none"
              style={{ transformOrigin: `${cx}px ${cy}px`, transformBox: "view-box", animationDelay: `${Math.min(600, Math.max(0, cy + 50))}ms` }}
            />
          );
        })}
      </g>
      {/* Aro y tablero, encima de los hexágonos */}
      <g fill="none" stroke="#e2e8f0" strokeWidth={2.5} opacity={0.8}>
        <line x1={-30} y1={-7.5} x2={30} y2={-7.5} />
        <circle cx={0} cy={0} r={7.5} />
      </g>
    </svg>
  );
}

/** Leyenda del mapa: tamaño y color. */
export function ShotHexLegend() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-xs text-slate-400">
      <span className="flex items-center gap-1.5">
        <svg viewBox="-40 -14 80 28" className="h-4 w-11" aria-hidden>
          {[0.35, 0.65, 1].map((s, i) => (
            <polygon key={i} points={hexCorners(-26 + i * 24, 0, 12 * s)} fill="#94a3b8" />
          ))}
        </svg>
        Más grande, más tiros
      </span>
      <span className="flex items-center gap-1.5">
        Frío
        <span className="h-2.5 w-20" style={{ background: `linear-gradient(90deg, ${toneColor(-1)}, ${toneColor(0)}, ${toneColor(0.5)}, ${toneColor(1)})` }} aria-hidden />
        Caliente
        <span className="text-slate-500">· frente a la media de la liga</span>
      </span>
    </div>
  );
}
