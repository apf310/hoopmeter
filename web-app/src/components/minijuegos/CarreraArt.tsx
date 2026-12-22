import type { CSSProperties } from "react";
import { pixelPaths } from "@/lib/pixel-art";
import { ArcadeQuestion, Paths } from "./ArcadeQuestion";

// Carátula de Carrera oculta (23-dic): Zion Williamson en caricatura pixel (pedido por el usuario, como LeBron y Curry en
// `DueloArt` y LaMelo en `RadarArt`: colores de su equipo y su dorsal, nunca escudos ni logos), su carrera como una
// tabla de cuatro temporadas con la barra de puntos y, en cada una, un escudo de colores propio (nunca el de un equipo):
// el primero y el último a la vista y los de en medio con "?", como la jugada de ver su primer y su último equipo. A la
// derecha, la interrogación de recreativa con el relieve en el rojo de los Pelicans.
// Quieta (la tarjeta de compartir, "reducir movimiento"): todo a la vista. En la demo de la recreativa (`.cab-demo`):
// las barras salen una tras otra, después el primer escudo y el último, y la interrogación flota.

const at = (i: number) => ({ "--i": i }) as CSSProperties;

// Rapado con la línea marcada, cara redonda, sonrisa con bigote y perilla cortos, cuello y hombros enormes; camiseta
// azul marino con ribete dorado y el 1 blanco perfilado en rojo
const ZION = pixelPaths(
  [
    "....HHHHHHHH....",
    "...HHHHHHHHHH...",
    "..HHHHHHHHHHHH..",
    "..HHHssssssHHH..",
    "..HHssssssssHH..",
    ".SssBBssssBBssS.",
    ".SsskksssskkssS.",
    ".SsssssSSsssssS.",
    "..sssSSSSSSsss..",
    "..sssmmmmmmsss..",
    "..sssswwwwssss..",
    "..SssmmmmmmssS..",
    "...SssSmmSssS...",
    "....SSSSSSSS....",
    "..ssssssssssss..",
    ".gNNgssssssgNNg.",
    "sgNNNgssssgNNNgs",
    "sSgNNNgssgNNNgSs",
    "sSgNNNNggNNNNgSs",
    "sSnNNNNrwNNNNnSs",
    "sSnNNNrwwNNNNnSs",
    "sSnNNNNwwNNNNnSs",
    "sSnNNNNwwNNNNnSs",
    "sSnNNNNwwNNNNnSs",
    "sSnNNNrwwrNNNnSs",
    "sSnNNNNNNNNNNnSs",
    "sSnNNNNNNNNNNnSs",
    "sSnNNNNNNNNNNnSs",
  ],
  {
    H: "#120c08",
    s: "#7a4a2c",
    S: "#55321d",
    B: "#1a0f08",
    k: "#0a0605",
    m: "#2e1b10",
    w: "#f4f1ea",
    N: "#0c2340",
    n: "#081a30",
    g: "#b4975a",
    r: "#c8102e",
  },
  0,
  12,
);

// La tabla: cuatro temporadas, de 7 en 7 píxeles, con su barra de puntos (la mejor, en amarillo)
const ROWS = [6, 13, 20, 27] as const;
const BARS = [6, 11, 15, 9] as const;
const PEAK = 2;
const SHIELD_X = 21;
const BAR_X = 28;
const BAR_MAX = 16;

// Escudo de 5×6: canto, cuerpo y un brillo arriba a la izquierda
const SHIELD = ["eeeee", "ehmme", "emmme", "emmme", ".eme.", "..e.."];
const shield = (y: number, edge: string, main: string, shine: string) => pixelPaths(SHIELD, { e: edge, m: main, h: shine }, SHIELD_X, y);
const HIDDEN = ROWS.map((y) => [...shield(y, "#3b4459", "#2a3548", "#2a3548"), ...pixelPaths(["www", "..w", ".ww", "...", ".w."], { w: "#f4f1ea" }, SHIELD_X + 1, y)]);
const FIRST = shield(ROWS[0], "#6b5a33", "#b4975a", "#e3cf9a");
const LAST = shield(ROWS[3], "#6e0717", "#c8102e", "#ff6b7f");

export function CarreraArt() {
  return (
    <>
      <rect width="64" height="40" fill="#0b1830" />
      <Paths paths={ZION} />

      <rect x="19" y="4" width="28" height="32" fill="#101c33" />
      <path d="M19 4h28v1h-28z M19 35h28v1h-28z M19 5h1v30h-1z M46 5h1v30h-1z" fill="#2a3548" />
      {ROWS.map((y, i) => (
        <g key={y}>
          <rect x={BAR_X} y={y + 2} width={BAR_MAX} height="2" fill="#1d2a44" />
          <rect className="demo-pop" style={at(i)} x={BAR_X} y={y + 2} width={BARS[i]} height="2" fill={i === PEAK ? "#fbbf24" : "#fe6e00"} />
          <Paths paths={HIDDEN[i]} />
        </g>
      ))}
      <g className="demo-pop" style={at(5)}>
        <Paths paths={FIRST} />
      </g>
      <g className="demo-pop" style={at(7)}>
        <Paths paths={LAST} />
      </g>

      {/* Relieve en el rojo de los Pelicans */}
      <ArcadeQuestion edge="#c8102e" depth="#5e0a14" />
    </>
  );
}
