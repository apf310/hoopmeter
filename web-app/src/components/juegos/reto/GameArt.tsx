// El dibujo de cada juego del Reto (Tarea 8.17): en la portada de Juegos, en la cabecera del Reto y en la recompensa.
// SVG propios, sin jugadores ni logos: un radar, un mapa de tiro, dos cartas con flechas, una carrera en barras y el 3×3.
import type { RetoGame } from "@/lib/reto";

const BOARD = "#0d1629";
const EDGE = "#334155";
const LINE = "#1e293b";

export function GameArt({ game, className }: { game: RetoGame; className?: string }) {
  switch (game) {
    case "radar":
      return <RadarArt className={className} />;
    case "tiro":
      return <TiroArt className={className} />;
    case "mas-o-menos":
      return <MasArt className={className} />;
    case "carrera":
      return <CarreraArt className={className} />;
    case "3x3":
      return <GridArt className={className} />;
  }
}

function RadarArt({ className }: { className?: string }) {
  const pt = (r: number, k: number): [number, number] => {
    const a = -Math.PI / 2 + (k * Math.PI) / 3;
    return [50 + r * Math.cos(a), 50 + r * Math.sin(a)];
  };
  const ring = (r: number) => [0, 1, 2, 3, 4, 5].map((k) => pt(r, k).map((n) => n.toFixed(1)).join(",")).join(" ");
  const vals = [0.9, 0.68, 0.84, 0.58, 0.88, 0.72];
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={className}>
      <polygon points={ring(46)} fill={BOARD} stroke={EDGE} strokeWidth="1.5" />
      <polygon points={ring(31)} fill="none" stroke={LINE} strokeWidth="1.2" />
      <polygon points={ring(16)} fill="none" stroke={LINE} strokeWidth="1.2" />
      {[0, 1, 2, 3, 4, 5].map((k) => {
        const [x, y] = pt(46, k);
        return <line key={k} x1="50" y1="50" x2={x.toFixed(1)} y2={y.toFixed(1)} stroke={LINE} strokeWidth="1.2" />;
      })}
      <polygon points={vals.map((v, k) => pt(46 * v, k).map((n) => n.toFixed(1)).join(",")).join(" ")} fill="rgb(249 115 22 / 0.42)" stroke="#fb923c" strokeWidth="2.5" strokeLinejoin="round" />
      {vals.map((v, k) => {
        const [x, y] = pt(46 * v, k);
        return <circle key={k} cx={x.toFixed(1)} cy={y.toFixed(1)} r="3" fill="#fdba74" />;
      })}
    </svg>
  );
}

const SHOTS: [number, number, boolean][] = [
  [50, 30, true], [40, 38, false], [61, 36, true], [30, 52, true], [70, 50, false], [50, 56, true], [18, 38, false], [82, 38, true],
  [22, 70, true], [78, 72, false], [50, 80, true], [38, 66, false], [62, 66, true], [12, 26, true], [88, 24, false],
];

function TiroArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={className}>
      <rect x="2" y="10" width="96" height="78" rx="3" fill={BOARD} stroke={EDGE} strokeWidth="1.5" />
      <path d="M9 10V26A41 41 0 0 0 91 26V10" fill="none" stroke={EDGE} strokeWidth="1.5" />
      <circle cx="50" cy="21" r="3.5" fill="none" stroke="#f97316" strokeWidth="1.8" />
      {SHOTS.map(([x, y, made], i) => (
        <circle key={i} cx={x} cy={y} r="3.2" fill={made ? "#34d399" : "#f87171"} opacity="0.9" />
      ))}
    </svg>
  );
}

/** Dos cartas de jugador, la segunda con "?", y las flechas de más y menos entre ellas. */
function MasArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={className}>
      <g transform="rotate(-8 28 52)">
        <rect x="7" y="22" width="40" height="58" rx="5" fill="#1d4ed8" stroke="#0b1d4d" strokeWidth="2" />
        <rect x="9" y="24" width="36" height="24" rx="4" fill="#fff" opacity="0.12" />
        <circle cx="27" cy="42" r="9" fill="#93c5fd" opacity="0.85" />
        <path d="M14 66c2-9 8-12 13-12s11 3 13 12" fill="#93c5fd" opacity="0.85" />
        <rect x="13" y="70" width="28" height="5" rx="2" fill="#e0f2fe" />
      </g>
      <g transform="rotate(8 72 52)">
        <rect x="53" y="22" width="40" height="58" rx="5" fill="#0f172a" stroke="#38bdf8" strokeWidth="2" />
        <text x="73" y="63" textAnchor="middle" fontFamily="var(--font-display), sans-serif" fontWeight="800" fontSize="34" fill="#38bdf8">
          ?
        </text>
      </g>
      <g stroke="#020617" strokeWidth="2" strokeLinejoin="round">
        <path d="M50 14l11 12h-6v8h-10v-8h-6z" fill="#34d399" />
        <path d="M50 92l11-12h-6v-8h-10v8h-6z" fill="#f87171" />
      </g>
    </svg>
  );
}

const SEASONS = [0.28, 0.42, 0.58, 0.74, 0.92, 0.86, 0.7, 0.52];

/** Su carrera en barras (puntos por temporada), con la mejor destacada y una camiseta con "?". */
function CarreraArt({ className }: { className?: string }) {
  const peak = SEASONS.indexOf(Math.max(...SEASONS));
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={className}>
      <rect x="2" y="8" width="96" height="84" rx="4" fill={BOARD} stroke={EDGE} strokeWidth="1.5" />
      {[30, 50, 70].map((y) => (
        <line key={y} x1="8" y1={y} x2="92" y2={y} stroke={LINE} strokeWidth="1" />
      ))}
      {SEASONS.map((v, i) => {
        const h = v * 66;
        return <rect key={i} x={10 + i * 10.4} y={84 - h} width="7.5" height={h} rx="1.5" fill={i === peak ? "#fbbf24" : "#b45309"} opacity={i === peak ? 1 : 0.85} />;
      })}
      <polyline points={SEASONS.map((v, i) => `${(13.75 + i * 10.4).toFixed(1)},${(84 - v * 66 - 3).toFixed(1)}`).join(" ")} fill="none" stroke="#fde68a" strokeWidth="1.6" strokeLinejoin="round" />
      <g transform="translate(66 12)">
        <path d="M6 0l5 3h6l5-3 6 5-4 6h-3v15H5V11H2l-4-6z" fill="#0f172a" stroke="#fbbf24" strokeWidth="1.8" strokeLinejoin="round" />
        <text x="14" y="21" textAnchor="middle" fontFamily="var(--font-display), sans-serif" fontWeight="800" fontSize="13" fill="#fbbf24">
          ?
        </text>
      </g>
    </svg>
  );
}

/** El tablero: aciertos en verde, un fallo, una joya rosa y casillas por jugar. */
function GridArt({ className }: { className?: string }) {
  // o acierto, x fallo, g joya, . sin jugar
  const cells = ["o", ".", "g", ".", "o", "x", "o", ".", "."];
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={className}>
      {cells.map((c, i) => {
        const x = 6 + (i % 3) * 30;
        const y = 6 + Math.floor(i / 3) * 30;
        const fill = c === "o" ? "#059669" : c === "x" ? "#b91c1c" : c === "g" ? "#db2777" : BOARD;
        const stroke = c === "o" ? "#34d399" : c === "x" ? "#f87171" : c === "g" ? "#f9a8d4" : EDGE;
        return (
          <g key={i}>
            <rect x={x} y={y} width="27" height="27" rx="5" fill={fill} stroke={stroke} strokeWidth="1.8" />
            {c === "o" && <path d={`M${x + 7} ${y + 14}l5 5 9-10`} fill="none" stroke="#ecfdf5" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />}
            {c === "x" && <path d={`M${x + 8} ${y + 8}l11 11M${x + 19} ${y + 8}l-11 11`} stroke="#fee2e2" strokeWidth="3.2" strokeLinecap="round" />}
            {c === "g" && <path d={`M${x + 8} ${y + 11}l3-4h7l3 4-6.5 9z`} fill="#fdf2f8" stroke="#831843" strokeWidth="1" strokeLinejoin="round" />}
            {c === "." && <path d={`M${x + 13.5} ${y + 9}v9M${x + 9} ${y + 13.5}h9`} stroke="#475569" strokeWidth="2" strokeLinecap="round" />}
          </g>
        );
      })}
    </svg>
  );
}
