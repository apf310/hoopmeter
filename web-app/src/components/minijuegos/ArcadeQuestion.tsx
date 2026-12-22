import type { CSSProperties } from "react";
import { pixelPaths, type PixelPath } from "@/lib/pixel-art";

// La interrogación de recreativa de las carátulas de los juegos de adivinar (Radar, Carrera oculta): contorno oscuro,
// amarillo con brillo arriba, naranja en el canto de abajo, relieve en diagonal con los colores del jugador de cada una y
// cuatro destellos. En la demo (`.cab-demo`) flota y los destellos parpadean; en cualquier otro sitio, quieta.

const at = (i: number) => ({ "--i": i }) as CSSProperties;

const QUESTION = [
  "..kkkkkk..",
  ".kkwwyykk.",
  "kkwyyyyykk",
  "kwyykkyyok",
  "kyokkkkyok",
  "kkkkkkyyok",
  "...kkyyokk",
  "...kyyokk.",
  "...kyokk..",
  "...kyok...",
  "...kkkk...",
  "...kwyk...",
  "...kyok...",
  "...kkkk...",
];
const Q_X = 50;
const Q_Y = 8;
const Q_MAIN = pixelPaths(QUESTION, { k: "#1a0a00", w: "#fff6c0", y: "#ffcc00", o: "#ff8a00" }, Q_X, Q_Y);
const solid = (fill: string, dx: number) => pixelPaths(QUESTION.map((row) => row.replace(/[^.]/g, "x")), { x: fill }, Q_X + dx, Q_Y + dx);

// Destellos de 3×3 alrededor de la interrogación
const SPARKS = [
  [47, 6],
  [60, 3],
  [60, 21],
  [47, 22],
] as const;
const spark = (x: number, y: number) => `M${x + 1} ${y}h1v3h-1z M${x} ${y + 1}h1v1h-1z M${x + 2} ${y + 1}h1v1h-1z`;

export const Paths = ({ paths }: { paths: readonly PixelPath[] }) => paths.map(({ fill, d }) => <path key={fill} d={d} fill={fill} />);

/** En la esquina derecha del dibujo (de x = 47 a 63). `edge` = el canto del relieve; `depth` = su sombra, más oscura. */
export function ArcadeQuestion({ edge, depth }: { edge: string; depth: string }) {
  return (
    <>
      <g className="demo-up">
        <Paths paths={solid(depth, 2)} />
        <Paths paths={solid(edge, 1)} />
        <Paths paths={Q_MAIN} />
      </g>
      {SPARKS.map(([x, y], i) => (
        <path key={i} className="demo-seq" style={at(i * 2)} d={spark(x, y)} fill={i % 2 ? "#ffcc00" : "#fff6c0"} />
      ))}
    </>
  );
}
