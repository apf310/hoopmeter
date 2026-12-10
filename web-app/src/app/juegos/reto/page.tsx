import type { Metadata } from "next";
import { Reto } from "@/components/juegos/Reto";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "El Reto NBA: un juego al día",
  description: "Cada día, un juego de la NBA igual para todos: adivina al jugador por su radar, su mapa de tiro o su carrera, ¿Más o menos? o el 3×3. Suma puntos y sube de liga, de Barrio a GOAT.",
  path: "/juegos/reto",
});

/**
 * El Reto del día (Tareas 8.13 y 8.17): la página es igual para todos y se sirve estática; el juego de hoy y sus piezas los
 * da el servidor (`/api/juegos/reto`) al abrirla, y lo jugado hoy lo pone el navegador.
 */
export default function RetoPage() {
  return (
    // El fondo y el ancho de la pantalla los pone `juegos/layout.tsx` (rediseño arcade)
    <>
      <Reto />
    </>
  );
}
