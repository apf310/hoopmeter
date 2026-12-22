import { Press_Start_2P, VT323 } from "next/font/google";

// Fuentes de la recreativa: solo las descarga el portal de Minijuegos. VT323 con las letras de Europa del Este: los
// nombres de los jugadores (Jokić, Valančiūnas) van con ella.
const pressStart = Press_Start_2P({ variable: "--font-press-start", subsets: ["latin"], weight: "400" });
const vt323 = VT323({ variable: "--font-vt323", subsets: ["latin", "latin-ext"], weight: "400" });

/** Títulos, menú y cifras (`font-press`) y texto corrido (`font-crt`). */
export const CABINET_FONTS = `${pressStart.variable} ${vt323.variable}`;
