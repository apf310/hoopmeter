import type { CSSProperties } from "react";
import { pixelPaths, type PixelPath } from "@/lib/pixel-art";
import { Paths } from "./ArcadeQuestion";

// Carátula de Tiro Ciego (23-dic): la media pista del juego a todo el ancho, con sus medidas de verdad (zona, tiro libre y
// línea de tres, en píxeles nítidos) y el mapa de tiro en hexágonos con los colores de `ShotHexMap` (azul frío, gris en la
// media, naranja y rojo caliente; tamaño = cuánto tira), con relieve de recreativa. Delante, abajo a la izquierda, Luka
// Dončić en caricatura pixel (pedido por el usuario, como los de las otras carátulas: colores de su equipo y su dorsal,
// nunca escudos ni logos), con un perfil oscuro de sprite: sin foco ni raya que lo separe de la pista.
// Quieta (la tarjeta de compartir, "reducir movimiento"): todo a la vista. En la demo de la recreativa (`.cab-demo`): los
// hexágonos salen en oleadas desde el aro hacia fuera.

const at = (i: number) => ({ "--i": i }) as CSSProperties;

// Pelo castaño corto con volumen arriba, cejas rectas, ojos claros, sonrisa, barba de pocos días casi del tono de la piel;
// camiseta dorada con cuello de pico morado y el 77 grueso en morado con perfil blanco. "o" = perfil del sprite
const LUKA = pixelPaths(
  [
    "........oooooooo........",
    "......oohhlllhhhoo......",
    ".....ohhllhlllhhhho.....",
    "....oHhhlllhhhlhhhho....",
    "....oHHhhhhhhhhhhHHo....",
    "....oHHttttttttttHHo....",
    "....oHsttttttttttsSo....",
    "....oSsBBBBttBBBBsSo....",
    "...oSsswikstSskiwssSo...",
    "...oSsssssstSssssssSo...",
    "....osssssSDDSssssso....",
    "....ossssuuuuuusssso....",
    "....oSsssrwwwwrsssSo....",
    "....ouSsssuuuusssSuo....",
    ".....ouusssuusssuuo.....",
    "......ouuSssssSuuo......",
    ".......ouuSSSSuuo.......",
    ".......oDSSSSSSDo.......",
    "...oooooSssssssSooooo...",
    "..oYYYYPPssssssPPYYYYo..",
    ".osYYYYYPPssssPPYYYYYso.",
    "ossYYYYYYPPssPPYYYYYYsso",
    "osSPyYYYYYPPPPYYYYYyPSso",
    "osSPyWWWWWYPPYWWWWWyPSso",
    "osSPWPPPPPWYYWPPPPPWPSso",
    "osSPWPPPPPWYYWPPPPPWPSso",
    "osSPyWWWPPWYYYWWWPPWPSso",
    "osSPyYYWPPWYYYYYWPPWPSso",
    "osSPyYWPPWYYYYYWPPWyPSso",
    "osSPyYWPPWYYYYYWPPWyPSso",
    "osSPyYYWWYYYYYYYWWYyPSso",
  ],
  {
    o: "#03050a",
    H: "#4a3220",
    h: "#6b4a2e",
    l: "#8f6744",
    t: "#f7d4b6",
    s: "#ecbf9c",
    S: "#d29f7e",
    D: "#b3805f",
    B: "#7a5536",
    w: "#f4efe9",
    i: "#7096bd",
    k: "#1c130d",
    u: "#c09070",
    r: "#c0796a",
    Y: "#fdb927",
    y: "#e0a21c",
    P: "#552583",
    W: "#f4f1ea",
  },
  0,
  9,
);

// ---------------------------------------------------------------------------------------------------------
// La media pista a 1 píxel por pie, con el aro en la columna 41 y a 5 del fondo: la banda izquierda, debajo de Luka, y la
// derecha, justo fuera del dibujo

const CX = 41;
const RIM_Y = 5;
const THREE = 23.75;
const CORNER = 22;
const CORNER_END = 14;

type Pixel = [x: number, y: number];

/** Los píxeles de un arco de circunferencia: uno por columna y otro por fila, para que no queden huecos. */
function arc(cx: number, cy: number, r: number, keep: (x: number, y: number) => boolean): Pixel[] {
  const out: Pixel[] = [];
  for (let x = Math.ceil(cx - r); x <= Math.floor(cx + r); x++) out.push([x, Math.round(cy + Math.sqrt(Math.max(0, r * r - (x - cx) ** 2)))]);
  for (let y = Math.ceil(cy - r); y <= Math.floor(cy + r); y++) {
    const dx = Math.sqrt(Math.max(0, r * r - (y - cy) ** 2));
    out.push([Math.round(cx + dx), y], [Math.round(cx - dx), y]);
  }
  return out.filter(([x, y]) => keep(x, y));
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const LINES: Pixel[] = [
  // Fondo y bandas (50 pies)
  ...range(CX - 25, CX + 25).map((x): Pixel => [x, 0]),
  ...range(0, 39).flatMap((y): Pixel[] => [
    [CX - 25, y],
    [CX + 25, y],
  ]),
  // Zona (16 × 19 pies) y semicírculo del tiro libre
  ...range(0, 19).flatMap((y): Pixel[] => [
    [CX - 8, y],
    [CX + 8, y],
  ]),
  ...range(CX - 8, CX + 8).map((x): Pixel => [x, 19]),
  ...arc(CX, 19, 6, (_, y) => y > 19),
  // Línea de tres: las rectas de las esquinas y el arco
  ...range(0, CORNER_END).flatMap((y): Pixel[] => [
    [CX - CORNER, y],
    [CX + CORNER, y],
  ]),
  ...arc(CX, RIM_Y, THREE, (x, y) => y > CORNER_END && Math.abs(x - CX) <= CORNER),
];

/** Un trazo con un píxel por punto (sin repetir y dentro del dibujo). */
function dots(pixels: readonly Pixel[]): string {
  const seen = new Set<string>();
  let d = "";
  for (const [x, y] of pixels) {
    const key = `${x},${y}`;
    if (seen.has(key) || x < 0 || x > 63 || y < 0 || y > 39) continue;
    seen.add(key);
    d += `M${x} ${y}h1v1h-1z`;
  }
  return d;
}

const LINES_D = dots(LINES);

// ---------------------------------------------------------------------------------------------------------
// El mapa de tiro: hexágonos con punta arriba en una rejilla de 7 × 6 píxeles (las filas impares, desplazadas), como el
// del juego. Tamaño = cuánto tira; color = cómo acierta. Los grandes, con relieve: claro arriba y oscuro abajo

type Tone = "cold" | "cool" | "mid" | "warm" | "hot";
const TONE: Record<Tone, readonly [light: string, base: string, dark: string]> = {
  cold: ["#5b8cff", "#2563eb", "#1a44a8"],
  cool: ["#b4c8f5", "#7f9ee6", "#5672b8"],
  mid: ["#f1f5f9", "#cbd5e1", "#8e9bb0"],
  warm: ["#ffc07a", "#fb923c", "#c8641d"],
  hot: ["#ff5a4e", "#dc2626", "#99161a"],
};
type Size = "l" | "m" | "s" | "x";
const SHAPE: Record<Size, readonly string[]> = {
  l: ["..xx..", ".xxxx.", "xxxxxx", "xxxxxx", ".xxxx.", "..xx.."],
  m: [".xx.", "xxxx", "xxxx", ".xx."],
  s: ["xx", "xx"],
  x: ["x"],
};

/** Los de un base anotador: mucho al aro y de tres por arriba y el ala izquierda, poco en las esquinas y a media distancia. */
const HEXES: readonly (readonly [row: number, dx: number, size: Size, tone: Tone])[] = [
  ...hexRow(0, [[-21, "s", "cool"], [-14, "s", "cold"], [-7, "m", "mid"], [0, "l", "warm"], [7, "m", "cool"], [14, "x", "cold"], [21, "s", "cold"]]),
  ...hexRow(1, [[-18, "x", "cool"], [-11, "s", "cold"], [-4, "l", "hot"], [3, "l", "mid"], [10, "s", "cool"], [17, "x", "cold"]]),
  ...hexRow(2, [[-21, "m", "cool"], [-14, "m", "warm"], [-7, "s", "mid"], [0, "m", "cool"], [7, "s", "cold"], [14, "s", "cool"], [21, "s", "mid"]]),
  ...hexRow(3, [[-18, "l", "hot"], [-11, "s", "cold"], [-4, "s", "mid"], [3, "x", "cold"], [10, "s", "cool"], [17, "m", "mid"]]),
  ...hexRow(4, [[-14, "l", "warm"], [-7, "l", "hot"], [0, "l", "warm"], [7, "m", "mid"], [14, "m", "cool"], [21, "x", "cool"]]),
  ...hexRow(5, [[-11, "s", "cool"], [-4, "m", "warm"], [3, "s", "mid"], [10, "x", "cool"]]),
];

function hexRow(row: number, list: readonly (readonly [dx: number, size: Size, tone: Tone])[]) {
  return list.map(([dx, size, tone]) => [row, dx, size, tone] as const);
}

type Cell = { paths: PixelPath[]; wave: number };

const CELLS: Cell[] = HEXES.map(([row, dx, size, tone]) => {
  const rows = SHAPE[size];
  const cy = 7 + row * 6;
  const x = CX + dx - Math.floor(rows[0].length / 2);
  const y = cy - Math.floor(rows.length / 2);
  // Relieve: el primer píxel de cada columna, claro; el último, oscuro (los pequeños, lisos)
  const shaded =
    size === "l" || size === "m"
      ? rows.map((line, j) => [...line].map((c, i) => (c !== "x" ? "." : rows[j - 1]?.[i] !== "x" ? "a" : rows[j + 1]?.[i] !== "x" ? "c" : "b")).join(""))
      : rows.map((line) => line.replaceAll("x", "b"));
  const [a, b, c] = TONE[tone];
  return { paths: pixelPaths(shaded, { a, b, c }, x, y), wave: Math.min(9, Math.floor(Math.hypot(dx, cy - RIM_Y) / 4)) };
});

export function TiroArt() {
  return (
    <>
      {/* Fuera de la pista, un poco más oscuro */}
      <rect width="64" height="40" fill="#070c18" />
      <rect x={CX - 25} width="51" height="40" fill="#0b1222" />
      <path d={LINES_D} fill="#3b4b66" />

      {CELLS.map((cell, i) => (
        <g key={i} className="demo-pop" style={at(cell.wave)}>
          <Paths paths={cell.paths} />
        </g>
      ))}

      {/* Tablero y aro, encima de los hexágonos, como en el juego */}
      <rect x={CX - 3} y="3" width="7" height="1" fill="#e2e8f0" />
      <path d={`M${CX - 1} 4h3v1h-3z M${CX - 2} 5h1v1h-1z M${CX + 2} 5h1v1h-1z M${CX - 1} 6h3v1h-3z`} fill="#fe6e00" />

      {/* Luka, delante de la pista */}
      <Paths paths={LUKA} />
    </>
  );
}
