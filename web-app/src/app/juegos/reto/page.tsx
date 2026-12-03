import type { Metadata } from "next";
import { Reto } from "@/components/juegos/Reto";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "El Reto NBA: ¿quién es? Un jugador al día",
  description: "Cada día, un jugador de la NBA para todos: adivínalo por su radar o su mapa de tiro en 6 intentos, suma puntos y sube de liga, de Barrio a GOAT.",
  path: "/juegos/reto",
});

/**
 * El Reto del día (Tarea 8.13): la página es igual para todos y se sirve estática; el jugador y su radar o su mapa los da
 * el servidor (`/api/juegos/reto`) al abrirla, y lo jugado hoy lo pone el navegador.
 */
export default function RetoPage() {
  return (
    // Márgenes negativos: la página ocupa todo el ancho del área de contenido
    <div className="-mx-4 -mt-4 md:-mx-8 md:-mt-8">
      <Reto />
    </div>
  );
}
