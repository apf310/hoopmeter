import type { Metadata } from "next";
import { RankingScreen } from "@/components/juegos/RankingScreen";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Ranking de Juegos NBA: el Reto diario, temporada a temporada",
  description:
    "Quién va primero en el Reto diario de baloncesto de Hoopmeter: el podio de la temporada, los mejores y tu puesto, por los puntos del Reto.",
  path: "/juegos/ranking",
});

/** Ranking general de los Juegos (Tareas 8.6 y 8.18). Página estática: la tabla llega de `/api/ranking` al hidratar. */
export default function RankingPage() {
  return (
    // El fondo y el ancho de la pantalla los pone `juegos/layout.tsx` (rediseño arcade)
    <>
      <RankingScreen />
    </>
  );
}
