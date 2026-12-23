import type { CSSProperties } from "react";
import { pixelPaths, pixelText, pixelTextWidth } from "@/lib/pixel-art";
import { Paths } from "./ArcadeQuestion";

// Carátula de Carrera oculta (rehecha el 23-dic para que no se pareciera a la del Radar y dijera de qué va el juego): una
// hoja de carrera con el nombre tapado en cinco casillas "?" y, debajo, sus temporadas con los puntos (la mejor, en
// amarillo; la que no jugó, en gris con "--", como en la tabla del juego). A la derecha, Zion Williamson en caricatura
// pixel (pedido por el usuario, como LeBron y Curry en `DueloArt` y LaMelo en `RadarArt`: colores de su equipo y su
// dorsal, nunca escudos ni logos). Las cifras son las suyas: 19/20 22,5 · 20/21 27,0 · 21/22 no jugó · 22/23 26,0.
// Quieta (la tarjeta de compartir, "reducir movimiento"): todo a la vista. En la demo de la recreativa (`.cab-demo`):
// las temporadas salen una tras otra y las interrogaciones del nombre parpadean.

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
  48,
  12,
);

// La hoja: de x = 0 a 46, de arriba abajo
const SHEET = { x: 0, w: 47 };
// El nombre tapado: cinco casillas de 7×7
const TILE_Y = 2;
const TILES = [4, 12, 20, 28, 36] as const;
// Columnas de la tabla: temporada ("19/20"), barra de puntos y cifra (pegada a la derecha)
const YEAR_X = 2;
const BAR_X = 23;
const BAR_MAX = 8;
const RIGHT = 44;
// La barra empieza a contar desde aquí: así se ve la diferencia entre 22,5 y 27,0 en 8 píxeles
const BAR_FLOOR = 18;
// Temporadas, de 7 en 7 píxeles, y sus puntos por partido (null = no jugó)
const SEASONS = [
  { y: 12, season: "19/20", pts: 22.5 },
  { y: 19, season: "20/21", pts: 27.0 },
  { y: 26, season: "21/22", pts: null },
  { y: 33, season: "22/23", pts: 26.0 },
] as const;
const PEAK = Math.max(...SEASONS.map((s) => s.pts ?? 0));

const ptsText = (pts: number | null) => (pts === null ? "--" : pts.toFixed(1).replace(".", ","));
const rightText = (text: string, y: number) => pixelText(text, RIGHT - pixelTextWidth(text) + 1, y);
const barWidth = (pts: number) => Math.max(1, Math.round(((pts - BAR_FLOOR) / (PEAK - BAR_FLOOR)) * BAR_MAX));

export function CarreraArt() {
  return (
    <>
      <rect width="64" height="40" fill="#0b1830" />
      {/* Foco detrás de Zion */}
      <path d="M51 0h10l3 40h-17z" fill="#12264a" />
      <Paths paths={ZION} />

      <rect x={SHEET.x} width={SHEET.w} height="40" fill="#101c33" />
      <path d={`M${SHEET.x} 0h${SHEET.w}v1h-${SHEET.w}z M${SHEET.x} 39h${SHEET.w}v1h-${SHEET.w}z M${SHEET.x + SHEET.w - 1} 1h1v38h-1z`} fill="#2a3548" />

      {/* ¿Quién es? El nombre, tapado */}
      {TILES.map((x, i) => (
        <g key={x}>
          <rect x={x} y={TILE_Y} width="7" height="7" fill="#3b4459" />
          <rect x={x + 1} y={TILE_Y + 1} width="5" height="5" fill="#060a12" />
          <path className="demo-seq" style={at(i)} d={pixelText("?", x + 2, TILE_Y + 1)} fill="#ffcc00" />
        </g>
      ))}


      {SEASONS.map((s, i) => {
        const missed = s.pts === null;
        const peak = s.pts === PEAK;
        return (
          <g key={s.season} className="demo-pop" style={at(i * 2)}>
            {i % 2 === 0 && <rect x="1" y={s.y - 1} width={SHEET.w - 2} height="7" fill="#15243f" />}
            <path d={pixelText(s.season, YEAR_X, s.y)} fill={missed ? "#4b5670" : "#9aa7bf"} />
            {missed ? (
              <path d={`M${BAR_X} ${s.y + 2}h${BAR_MAX}v1h-${BAR_MAX}z`} fill="#2a3548" />
            ) : (
              <>
                <rect x={BAR_X} y={s.y + 1} width={BAR_MAX} height="3" fill="#1d2a44" />
                <rect x={BAR_X} y={s.y + 1} width={barWidth(s.pts ?? 0)} height="3" fill={peak ? "#fbbf24" : "#fe6e00"} />
              </>
            )}
            <path d={rightText(ptsText(s.pts), s.y)} fill={missed ? "#4b5670" : peak ? "#fbbf24" : "#f4f1ea"} />
          </g>
        );
      })}
    </>
  );
}
