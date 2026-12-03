import type { Metadata } from "next";
import { Carrera } from "@/components/juegos/Carrera";
import { LeagueGate } from "@/components/juegos/liga/LeagueGate";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Carrera oculta: adivina el jugador NBA por sus temporadas",
    description: "Adivina de quién es la carrera por sus temporadas, con sus equipos o sin ellos, en 6 intentos: uno de los retos de tus ligas de Hoopmeter.",
    path: "/juegos/carrera-oculta",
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
      <LeagueGate game="carrera">
        <Carrera />
      </LeagueGate>
    </div>
  );
}
