import type { ReactNode } from "react";
import { ArcadeMotion } from "@/components/juegos/arcade/ArcadeMotion";
import { ArcadeScreen } from "@/components/juegos/arcade/ArcadeScreen";

/**
 * Juegos (rediseño arcade): fondo de videojuego a todo el ancho y framer-motion bajo demanda para todas sus pantallas. Se
 * queda montado al pasar de una a otra (el fondo no parpadea).
 */
export default function JuegosLayout({ children }: { children: ReactNode }) {
  return (
    <ArcadeMotion>
      <ArcadeScreen>{children}</ArcadeScreen>
    </ArcadeMotion>
  );
}
