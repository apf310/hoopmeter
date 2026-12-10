import type { Metadata } from "next";
import { GamesHub } from "@/components/juegos/GamesHub";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Juegos NBA: el Reto diario de baloncesto",
  description:
    "Cada día, un juego de la NBA igual para todos: radar, mapa de tiro, Carrera oculta, ¿Más o menos? o 3×3. Suma puntos, sube de liga, de Barrio a GOAT, y compite en el ranking.",
  path: "/juegos",
});

/**
 * Juegos (Tareas 8.1 y 8.13): la página es igual para todos y se sirve estática; día del reto, puntos, liga y racha
 * los pone el navegador (reloj y almacenamiento del dispositivo).
 */
export default function JuegosPage() {
  return (
    // El fondo y el ancho de la pantalla los pone `juegos/layout.tsx` (rediseño arcade)
    <>
      <GamesHub />
    </>
  );
}
