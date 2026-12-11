import type { ReactNode } from "react";

/**
 * El fondo de /juegos (rediseño arcade): a todo el ancho del área de contenido (márgenes negativos dentro de `main`),
 * degradados oscuros con profundidad en lugar del color plano, y una columna centrada como la pantalla de un juego. Mide
 * el alto útil (`--arcade-h`, sin las barras): una pantalla corta no obliga a deslizar (Tarea 8.21).
 */
export function ArcadeScreen({ children }: { children: ReactNode }) {
  return (
    <div className="arcade-screen -mx-4 -mb-4 -mt-4 min-h-(--arcade-h) pb-8 md:-mx-8 md:-mb-8 md:-mt-8 md:pb-12">
      <div className="mx-auto w-full max-w-4xl">{children}</div>
    </div>
  );
}
