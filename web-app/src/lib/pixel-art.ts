// Dibujos pixel escritos como texto (una fila por cadena, una letra por color, "." = vacío) y cifras de 3×5, pasados a
// trazos de SVG: un `path` por color, con las tiradas de píxeles iguales de cada fila juntas. Puro, sin React: lo usan
// los dibujos de los cartuchos del portal (`components/minijuegos/CartArt.tsx`).

export type Palette = Readonly<Record<string, string>>;
export interface PixelPath {
  fill: string;
  d: string;
}

/** Los trazos de un dibujo, colocado en (x, y). Una letra que no está en la paleta es un error del dibujo: se lanza. */
export function pixelPaths(rows: readonly string[], palette: Palette, x = 0, y = 0): PixelPath[] {
  const byColor = new Map<string, string>();
  rows.forEach((row, j) => {
    let i = 0;
    while (i < row.length) {
      const key = row[i];
      let end = i + 1;
      while (end < row.length && row[end] === key) end++;
      if (key !== ".") {
        const fill = palette[key];
        if (!fill) throw new Error(`pixelPaths: la letra "${key}" no está en la paleta`);
        byColor.set(fill, (byColor.get(fill) ?? "") + run(x + i, y + j, end - i));
      }
      i = end;
    }
  });
  return [...byColor].map(([fill, d]) => ({ fill, d }));
}

const run = (x: number, y: number, width: number) => `M${x} ${y}h${width}v1h${-width}z`;

// Letra de 3×5 (la coma y el espacio, de 1 de ancho; la N, de 4): una cadena por fila
const FONT: Record<string, readonly string[]> = {
  "0": ["111", "101", "101", "101", "111"],
  "1": ["010", "110", "010", "010", "111"],
  "2": ["111", "001", "111", "100", "111"],
  "3": ["111", "001", "111", "001", "111"],
  "4": ["101", "101", "111", "001", "001"],
  "5": ["111", "100", "111", "001", "111"],
  "6": ["111", "100", "111", "101", "111"],
  "7": ["111", "001", "001", "010", "010"],
  "8": ["111", "101", "111", "101", "111"],
  "9": ["111", "101", "111", "001", "111"],
  "?": ["111", "001", "011", "000", "010"],
  "+": ["000", "010", "111", "010", "000"],
  "-": ["000", "000", "111", "000", "000"],
  "/": ["001", "001", "010", "100", "100"],
  ",": ["0", "0", "0", "1", "1"],
  " ": ["0", "0", "0", "0", "0"],
  N: ["1001", "1101", "1011", "1001", "1001"],
  O: ["111", "101", "101", "101", "111"],
  P: ["110", "101", "110", "100", "100"],
  S: ["011", "100", "010", "001", "110"],
  T: ["111", "010", "010", "010", "010"],
  U: ["101", "101", "101", "101", "111"],
};

/** Ancho en píxeles de un texto con la letra de 3×5 (un píxel entre letras). */
export function pixelTextWidth(text: string): number {
  return [...text].reduce((sum, char) => sum + glyph(char)[0].length + 1, 0) - 1;
}

/** El trazo de un texto con la letra de 3×5, desde su esquina de arriba a la izquierda. */
export function pixelText(text: string, x: number, y: number): string {
  let d = "";
  let left = x;
  for (const char of text) {
    const rows = glyph(char);
    rows.forEach((row, j) => {
      for (let i = 0; i < row.length; i++) if (row[i] === "1") d += run(left + i, y + j, 1);
    });
    left += rows[0].length + 1;
  }
  return d;
}

function glyph(char: string): readonly string[] {
  const rows = FONT[char];
  if (!rows) throw new Error(`pixelText: no hay letra para "${char}"`);
  return rows;
}
