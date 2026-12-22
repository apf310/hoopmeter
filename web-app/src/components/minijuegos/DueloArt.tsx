import { pixelPaths, pixelText, pixelTextWidth, type PixelPath } from "@/lib/pixel-art";

// Carátula de ¿Más o menos? (22-dic): pantalla de "versus" de recreativa, LeBron James contra Stephen Curry en
// caricatura pixel (pedidas por el usuario; los colores de sus equipos y sus dorsales, nunca escudos ni logos).
// Quieta (la tarjeta de compartir, "reducir movimiento"): los dos, VS, 28,4 contra ??,? y las dos flechas.
// En la demo de la recreativa (`.cab-demo`), un bucle de 6,4 s con las clases `demo-duel-*` de `cabinet/cabinet.css`:
// entran los dos, golpe de VS, ??,? parpadea, las flechas dudan y sale 31,0 en verde con +1.

const LEBRON = pixelPaths(
  [
    "....BBBBBBBB....",
    "...BBBBBBBBBB...",
    "...wwwwwwwwww...",
    "...wwwwwwwwww...",
    "...dddddddddd...",
    "..dBBBddddBBBd..",
    "..ddkkddddkkdd..",
    "..DddddDDddddD..",
    "...dddDDDDddd...",
    "...dBBBBBBBBd...",
    "...BBWWWWWWBB...",
    "...BBBBBBBBBB...",
    "....BBBBBBBB....",
    ".....BBBBBB.....",
    "......dddd......",
    ".PPPPPPddPPPPPP.",
    "dyPPPPPPPPPPPPyd",
    "dyPPPPPPPPPPPPyd",
    "ddPPPPPPPPPPPPdd",
    "ddPPPPPPPPPPPPdd",
    "ddPPPPPPPPPPPPdd",
  ],
  { B: "#17100a", d: "#7a4a2c", D: "#4f2e1a", w: "#f4f1ea", k: "#0a0605", W: "#ffffff", y: "#fdb927", P: "#552583" },
  2,
  10,
);

// Más bajo que LeBron (empieza una fila más abajo) y con el protector bucal colgando
const CURRY = pixelPaths(
  [
    "................",
    "....hhhhhhhh....",
    "...hhhhhhhhhh...",
    "...hhhhhhhhhh...",
    "...cccccccccc...",
    "...cchhcchhcc...",
    "..CckkcccckkcC..",
    "...ccccCCcccc...",
    "...cccccccccc...",
    "...bkWWWWWWkbW..",
    "...bbkkkkkkbbW..",
    "....bbbbbbbb.W..",
    ".....bbbbbb.....",
    "......cccc......",
    ".uuuuuuccuuuuuu.",
    "cyuuuuuuuuuuuuyc",
    "cyuuuuuuuuuuuuyc",
    "ccuuuuuuuuuuuucc",
    "ccuuuuuuuuuuuucc",
    "ccuuuuuuuuuuuucc",
    "ccuuuuuuuuuuuucc",
  ],
  { h: "#1c120b", c: "#c48a5c", C: "#93613b", b: "#5b3a22", k: "#0a0605", W: "#ffffff", u: "#1d428a", y: "#ffc72c" },
  46,
  10,
);

const VS = ["yy...yy.yyyyy", "yy...yy.yy...", ".yy.yy..yyyyy", ".yy.yy.....yy", "..yyy...yyyyy"];
const vs = (fill: string) => pixelPaths(VS, { y: fill });
const VS_MAIN = vs("#ffcc00");
const VS_SHADOW = vs("#ff6b00");
const VS_WHITE = vs("#ffffff");

const UP = pixelPaths(["...a...", "..aaa..", ".aaaaa.", "aaaaaaa"], { a: "#39ff14" }, 29, 7);
const DOWN = pixelPaths(["aaaaaaa", ".aaaaa.", "..aaa..", "...a..."], { a: "#ff4040" }, 29, 24);

// La línea entre los dos lados: baja un píxel a la izquierda cada 5 filas
const SEAM = Array.from({ length: 8 }, (_, k) => `M${35 - k} ${5 * k}h1v5h-1z`).join("");
const SEAM_GLOW = Array.from({ length: 8 }, (_, k) => `M${34 - k} ${5 * k}h1v5h-1z`).join("");
const LEFT = "M0 0H35V5H34V10H33V15H32V20H31V25H30V30H29V35H28V40H0Z";
const RIGHT = "M36 0H64V40H29V35H30V30H31V25H32V20H33V15H34V10H35V5H36Z";

// Rayas de velocidad: cada una, repetida 48 píxeles atrás para que el bucle no se note
const streaks = (lines: readonly (readonly [number, number])[], shift: number) =>
  lines.flatMap(([x, y]) => [`M${x} ${y}h6v1h-6z`, `M${x + shift} ${y}h6v1h-6z`]).join("");
const STREAKS_LEFT = streaks([[2, 3], [20, 11], [9, 19], [27, 27]], -48);
const STREAKS_RIGHT = streaks([[40, 6], [52, 15], [44, 23], [57, 29]], 48);

const centered = (text: string, left: number, width: number) => left + Math.floor((width - pixelTextWidth(text)) / 2);

const Paths = ({ paths }: { paths: readonly PixelPath[] }) => paths.map(({ fill, d }) => <path key={fill} d={d} fill={fill} />);

export function DueloArt({ p }: { p: string }) {
  return (
    <>
      <defs>
        <clipPath id={`${p}dl-l`}>
          <path d={LEFT} />
        </clipPath>
        <clipPath id={`${p}dl-r`}>
          <path d={RIGHT} />
        </clipPath>
      </defs>
      <path d={LEFT} fill="#1b0a2e" />
      <path d={RIGHT} fill="#0b1d40" />
      <g clipPath={`url(#${p}dl-l)`}>
        <path className="demo-duel-streak-r" d={STREAKS_LEFT} fill="#3d2266" />
      </g>
      <g clipPath={`url(#${p}dl-r)`}>
        <path className="demo-duel-streak-l" d={STREAKS_RIGHT} fill="#1d428a" />
      </g>
      <path d={SEAM} fill="#000" />
      <g className="demo-duel-flash" visibility="hidden">
        <path d={SEAM} fill="#fff" />
        <path d={SEAM_GLOW} fill="#fff3a0" />
      </g>

      <path d={pixelText("PUNTOS", 20, 1)} fill="#fff6e0" />

      <g className="demo-duel-in-l">
        <Paths paths={LEBRON} />
        <path d={pixelText("23", 6, 26)} fill="#fdb927" />
      </g>
      <g className="demo-duel-in-r">
        <Paths paths={CURRY} />
        <path d={pixelText("30", 50, 26)} fill="#ffc72c" />
      </g>

      <g className="demo-duel-vs">
        <g transform="translate(20 13) scale(2)">
          <Paths paths={VS_SHADOW} />
        </g>
        <g transform="translate(19 12) scale(2)">
          <Paths paths={VS_MAIN} />
        </g>
      </g>
      <g className="demo-duel-vs-flash" visibility="hidden" transform="translate(19 12) scale(2)">
        <Paths paths={VS_WHITE} />
      </g>
      <g className="demo-duel-up">
        <Paths paths={UP} />
      </g>
      <g className="demo-duel-down">
        <Paths paths={DOWN} />
      </g>

      <rect x="1" y="31" width="27" height="8" fill="#000" />
      <rect x="1" y="31" width="27" height="1" fill="#8a5cd6" />
      <path d={pixelText("28,4", centered("28,4", 1, 27), 33)} fill="#ffcc00" />
      <rect x="36" y="31" width="27" height="8" fill="#000" />
      <rect x="36" y="31" width="27" height="1" fill="#3b7bff" />
      <path className="demo-duel-ask" d={pixelText("??,?", centered("??,?", 36, 27), 33)} fill="#ffcc00" />
      <g className="demo-duel-hit" visibility="hidden">
        <rect x="36" y="31" width="27" height="1" fill="#39ff14" />
        <path d={pixelText("31,0", centered("31,0", 36, 27), 33)} fill="#39ff14" />
      </g>
      <path className="demo-duel-plus" visibility="hidden" d={pixelText("+1", 51, 6)} fill="#ffcc00" />
    </>
  );
}
