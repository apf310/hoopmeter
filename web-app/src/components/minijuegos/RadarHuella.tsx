import { RADAR_KEYS, type Radar } from "@/lib/adivina";
import { RADAR_LABEL, RATING_MIDDLE, ratingShare, tierOf } from "@/lib/player-profile";
import { cn } from "@/lib/utils";

const W = 440;
const H = 312;
const CX = W / 2;
const CY = 160;
const R = 100;
const RINGS = [0.25, 0.5, 0.75, 1];

/** Vértice del eje `i` (el primero arriba y en el sentido del reloj, como el radar de la ficha) a `share` del centro. */
function point(i: number, share: number): [number, number] {
  const angle = ((-90 + 60 * i) * Math.PI) / 180;
  return [CX + R * share * Math.cos(angle), CY + R * share * Math.sin(angle)];
}

const polygon = (shares: readonly number[]) => shares.map((s, i) => point(i, s).map((n) => n.toFixed(1)).join(",")).join(" ");

/** Dónde va la etiqueta de cada eje: arriba, a los lados o debajo del vértice. */
function labelAt(i: number): { x: number; y: number; anchor: "start" | "middle" | "end" } {
  const [x, y] = point(i, 1);
  if (i === 0) return { x, y: y - 34, anchor: "middle" };
  if (i === 3) return { x, y: y + 18, anchor: "middle" };
  return { x: x + (i < 3 ? 12 : -12), y: y - 12, anchor: i < 3 ? "start" : "end" };
}

/**
 * El Radar de la recreativa (Tareas 8.3 y 8B.2c): el radar del jugador sin nombre ni colores de equipo (en el naranja del
 * fósforo), con la misma escala que la ficha (40 en el centro, 99 en el borde) y la mitad de la rotación de referencia.
 * Letra de la recreativa: VT323 en los nombres, Press Start 2P en las cifras (con el color de su nivel).
 */
export function RadarHuella({ radar, className }: { radar: Radar; className?: string }) {
  const shares = RADAR_KEYS.map((k) => ratingShare(radar[k]));
  const middle = RADAR_KEYS.map(() => ratingShare(RATING_MIDDLE));
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Radar del jugador: ${RADAR_KEYS.map((k) => `${RADAR_LABEL[k]} ${radar[k]}`).join(", ")}`}
      className={cn("h-auto w-full", className)}
    >
      <g fill="none" stroke="#27304a">
        {RINGS.map((ring) => (
          <polygon key={ring} points={polygon(RADAR_KEYS.map(() => ring))} />
        ))}
        {RADAR_KEYS.map((k, i) => {
          const [x, y] = point(i, 1);
          return <line key={k} x1={CX} y1={CY} x2={x} y2={y} />;
        })}
      </g>
      <polygon points={polygon(middle)} fill="none" stroke="#8f9cb8" strokeDasharray="4 4" strokeWidth={1.5} />
      {/* La huella: entra creciendo desde el centro */}
      <g className="origin-[200px_160px] animate-in fade-in zoom-in-50 duration-500 ease-out motion-reduce:animate-none">
        <polygon points={polygon(shares)} fill="#ff6b00" fillOpacity={0.34} stroke="#ff8f1f" strokeWidth={2.5} strokeLinejoin="round" />
        {shares.map((s, i) => {
          const [x, y] = point(i, s);
          return <rect key={RADAR_KEYS[i]} x={x - 4} y={y - 4} width={8} height={8} fill="#ffcc00" stroke="#000" strokeWidth={1.5} />;
        })}
      </g>
      {RADAR_KEYS.map((k, i) => {
        const { x, y, anchor } = labelAt(i);
        return (
          <text key={k} x={x} y={y} textAnchor={anchor}>
            <tspan x={x} fontSize={18} fill="#fff6e0" className="font-crt">
              {RADAR_LABEL[k]}
            </tspan>
            <tspan x={x} dy={23} fontSize={16} fill={tierOf(radar[k]).color} className="font-press">
              {radar[k]}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
}
