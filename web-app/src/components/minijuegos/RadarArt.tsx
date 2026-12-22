import type { CSSProperties } from "react";
import { pixelPaths, type PixelPath } from "@/lib/pixel-art";

// Carátula del Radar (22-dic): LaMelo Ball en caricatura pixel (pedido por el usuario, como LeBron y Curry en
// `DueloArt`: colores de su equipo y su dorsal, nunca escudos ni logos), el radar de siempre y una interrogación de
// recreativa (contorno, brillo, sombra en relieve y destellos).
// Quieta (la tarjeta de compartir, "reducir movimiento"): LaMelo, el radar y la interrogación. En la demo de la
// recreativa (`.cab-demo`, `cabinet/cabinet.css`): el radar late, sus vértices se encienden, la interrogación flota y
// los destellos parpadean.

const at = (i: number) => ({ "--i": i }) as CSSProperties;

// Pelo rizado con las puntas teñidas, bigote fino, tatuajes en cuello y brazos, camiseta turquesa con el 1
const LAMELO = pixelPaths(
  [
    "....oHo..oHo....",
    "...oHHHooHHHo...",
    "..oHHoHHHHoHHo..",
    ".oHHHHoHHoHHHHo.",
    ".HHoHHHHHHHHoHH.",
    "..HHHHHHHHHHHH..",
    "..HHssssssssHH..",
    "..HsmmmssmmmsH..",
    "..SskksssskksS..",
    "..SssssSSssssS..",
    "...sssSSSSsss...",
    "...ssnnnnnnss...",
    "...sssssSkkss...",
    "....ssssssss....",
    ".....ssssss.....",
    "......stts......",
    ".TTTTpwsswpTTTT.",
    "spTTTTpwwpTTTTps",
    "spTTTTTppTTTTTps",
    "stDTTTTwwTTTTDts",
    "tsDTTTwwwTTTTDst",
    "ssDTTTTwwTTTTDss",
    "stDTTTTwwTTTTDts",
    "tsDTTTwwwwTTTDst",
    "ssDTTTTTTTTTTDss",
    "stDTTTTTTTTTTDts",
    "tsDTTTTTTTTTTDst",
    "ssDTTTTTTTTTTDss",
  ],
  {
    H: "#1a120c",
    o: "#d9a24a",
    s: "#b9805a",
    S: "#8f5c3b",
    m: "#3a2416",
    n: "#5e3a22",
    k: "#0a0605",
    t: "#4b3a3f",
    T: "#00788c",
    D: "#005a69",
    p: "#1d1160",
    w: "#f4f1ea",
  },
  0,
  12,
);

// La interrogación: contorno oscuro, amarillo con brillo arriba y naranja en el canto de abajo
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
// Relieve: la misma figura dos veces detrás, desplazada en diagonal, en el turquesa de LaMelo
const solid = (fill: string, dx: number) => pixelPaths(QUESTION.map((row) => row.replace(/[^.]/g, "x")), { x: fill }, Q_X + dx, Q_Y + dx);
const Q_DEPTH = solid("#003c46", 2);
const Q_EDGE = solid("#00a3b4", 1);

// Destellos de 3×3 alrededor de la interrogación
const SPARKS = [
  [47, 6],
  [60, 3],
  [60, 21],
  [47, 22],
] as const;
const spark = (x: number, y: number) => `M${x + 1} ${y}h1v3h-1z M${x} ${y + 1}h1v1h-1z M${x + 2} ${y + 1}h1v1h-1z`;

const Paths = ({ paths }: { paths: readonly PixelPath[] }) => paths.map(({ fill, d }) => <path key={fill} d={d} fill={fill} />);

export function RadarArt() {
  return (
    <>
      <rect width="64" height="40" fill="#0f1a2e" />
      <Paths paths={LAMELO} />
      <polygon points="32,4 46,12 46,28 32,36 18,28 18,12" fill="#16243d" stroke="#2a3548" strokeWidth="1" />
      <polygon points="32,12 39,16 39,24 32,28 25,24 25,16" fill="none" stroke="#2a3548" strokeWidth="1" />
      <path d="M32 4V36M18 12L46 28M46 12L18 28" stroke="#2a3548" strokeWidth="1" fill="none" />
      <polygon className="demo-pulse" points="32,6 43,14 41,26 32,31 21,27 23,14" fill="#fe6e00" fillOpacity=".55" stroke="#fe6e00" strokeWidth="1" />
      <g fill="#fbbf24">
        <rect className="demo-seq" style={at(0)} x="31" y="5" width="2" height="2" />
        <rect className="demo-seq" style={at(1)} x="42" y="13" width="2" height="2" />
        <rect className="demo-seq" style={at(2)} x="40" y="25" width="2" height="2" />
        <rect className="demo-seq" style={at(3)} x="31" y="30" width="2" height="2" />
        <rect className="demo-seq" style={at(4)} x="20" y="26" width="2" height="2" />
        <rect className="demo-seq" style={at(5)} x="22" y="13" width="2" height="2" />
      </g>
      <g className="demo-up">
        <Paths paths={Q_DEPTH} />
        <Paths paths={Q_EDGE} />
        <Paths paths={Q_MAIN} />
      </g>
      {SPARKS.map(([x, y], i) => (
        <path key={i} className="demo-seq" style={at(i * 2)} d={spark(x, y)} fill={i % 2 ? "#ffcc00" : "#fff6c0"} />
      ))}
    </>
  );
}
