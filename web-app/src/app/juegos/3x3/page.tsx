import type { Metadata } from "next";
import { Cuadricula } from "@/components/juegos/Cuadricula";
import { LeagueGate } from "@/components/juegos/liga/LeagueGate";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "3×3: franquicias y logros de la NBA",
    description: "Un jugador de la historia de la NBA para cada casilla: franquicias y logros. Uno de los retos de tus ligas de Hoopmeter.",
    path: "/juegos/3x3",
  }),
  // Tarea 8.14: se juega desde una liga (el código va detrás de "#"); nada que buscar en Google
  robots: { index: false, follow: true },
};

/**
 * Reto de las ligas privadas (Tarea 8.14): la página es igual para todos y se sirve estática; se juega desde una liga
 * (`LeagueGate`: el código detrás de "#") y lo jugado cuenta en todas tus ligas que tengan este reto hoy.
 */
export default function Page() {
  return (
    // Márgenes negativos: la página ocupa todo el ancho del área de contenido
    <div className="-mx-4 -mt-4 md:-mx-8 md:-mt-8">
      <LeagueGate game="3x3">
        <Cuadricula />
      </LeagueGate>
    </div>
  );
}
