import { Suspense } from "react";
import type { Metadata } from "next";
import { Porra } from "@/components/juegos/Porra";
import { LeagueGate } from "@/components/juegos/liga/LeagueGate";
import type { TeamLite } from "@/lib/game-day";
import { getTeams } from "@/lib/queries";
import { pageMetadata } from "@/lib/seo";
import { teamAccent } from "@/lib/team-colors";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "La Porra NBA: ganador y nota de cada partido",
    description: "Cada noche, antes del salto inicial, elige quién gana cada partido de la NBA y qué nota tendrá: uno de los retos de tus ligas de Hoopmeter, sin spoilers.",
    path: "/juegos/porra",
  }),
  // Tarea 8.14: se juega desde una liga (el código va detrás de "#"); nada que buscar en Google
  robots: { index: false, follow: true },
};

/**
 * Reto de noche de las ligas privadas (Tarea 8.14), el mismo en todas: lo que eliges cuenta en todas tus ligas. El HTML
 * solo lleva los datos fijos de los 30 equipos (nunca un `Team`, que trae la clasificación al día); lo de cada noche llega
 * de su API con el nivel de spoilers.
 */
export default function Page() {
  return (
    // Márgenes negativos: la página ocupa todo el ancho del área de contenido
    <div className="-mx-4 -mt-4 md:-mx-8 md:-mt-8">
      <LeagueGate game="porra">
        <Suspense fallback={<Porra teams={[]} />}>
          <WithTeams />
        </Suspense>
      </LeagueGate>
    </div>
  );
}

async function WithTeams() {
  const teams: TeamLite[] = (await getTeams()).map((t) => ({ id: t.id, name: t.name, abbreviation: t.abbreviation, accent: teamAccent(t) }));
  return <Porra teams={teams} />;
}
