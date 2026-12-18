import type { Metadata } from "next";
import { ArcadeMotion } from "@/components/juegos/arcade/ArcadeMotion";
import { PassportScreen } from "@/components/pasaporte/PassportScreen";
import type { StampTeam } from "@/lib/pasaporte";
import { getTeams } from "@/lib/queries";
import { pageMetadata } from "@/lib/seo";
import { teamAccent } from "@/lib/team-colors";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Pasaporte: los partidos NBA que has visto",
    description: "Apunta los partidos que ves, ponles tu nota, sella las 30 franquicias y gana insignias. Sin spoilers.",
    path: "/cuenta/pasaporte",
  }),
  // Es de cada uno: nada que buscar en Google
  robots: { index: false, follow: true },
};

/**
 * Pasaporte (Tarea 8.12; desde la 8B.1, dentro de la cuenta). Página estática: en el HTML solo van los 30 equipos para los
 * sellos (nombre, siglas, conferencia y color; nunca un `Team`, que lleva la clasificación al día). Lo tuyo se pinta al
 * leer el dispositivo.
 */
export default async function PassportPage() {
  const teams: StampTeam[] = (await getTeams())
    .map((t) => ({ id: t.id, name: t.name, abbreviation: t.abbreviation, conference: t.conference, accent: teamAccent(t) }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  return (
    // Márgenes negativos: la página ocupa todo el ancho del área de contenido. Las insignias (cartas) usan framer-motion.
    <div className="-mx-4 -mt-4 md:-mx-8 md:-mt-8">
      <ArcadeMotion>
        <PassportScreen teams={teams} />
      </ArcadeMotion>
    </div>
  );
}
