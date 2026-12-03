import type { Metadata } from "next";
import { GamesHub } from "@/components/juegos/GamesHub";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Juegos NBA: el Reto diario de baloncesto",
  description:
    "Cada día, un jugador de la NBA para todos: adivínalo por su radar o su mapa de tiro, suma puntos y sube de liga, de Barrio a GOAT. Y tus ligas con amigos.",
  path: "/juegos",
});

/**
 * Juegos (Tareas 8.1 y 8.13): la página es igual para todos y se sirve estática; día del reto, puntos, liga y racha
 * los pone el navegador (reloj y almacenamiento del dispositivo).
 */
export default function JuegosPage() {
  return (
    // Márgenes negativos: la página ocupa todo el ancho del área de contenido
    <div className="-mx-4 -mt-4 md:-mx-8 md:-mt-8">
      <GamesHub />
    </div>
  );
}
