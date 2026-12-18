import { Chakra_Petch, JetBrains_Mono, Silkscreen } from "next/font/google";

// Fuentes del portal (Tareas 8B.1 y 8B.2): solo se descargan al entrar en él. Aparte del layout para que las tarjetas de
// compartir (que se pintan fuera del portal, en la capa de la ventana) también las tengan.
const silkscreen = Silkscreen({ variable: "--font-silkscreen", subsets: ["latin"], weight: ["400", "700"] });
const chakraPetch = Chakra_Petch({ variable: "--font-chakra-petch", subsets: ["latin"], weight: ["500", "600", "700"] });
const jetbrainsMono = JetBrains_Mono({ variable: "--font-jetbrains-mono", subsets: ["latin"], weight: ["500", "700"] });

/** Las variables de las tres fuentes (`font-pixel`, `font-arcade`, `font-score`). */
export const PIXEL_FONTS = `${silkscreen.variable} ${chakraPetch.variable} ${jetbrainsMono.variable}`;
