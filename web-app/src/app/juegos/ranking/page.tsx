import type { Metadata } from "next";
import { RankingScreen } from "@/components/juegos/RankingScreen";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Ranking de Juegos NBA: hoy, semana, mes y temporada",
  description:
    "Quién va primero en los retos diarios de baloncesto de Hoopmeter: ranking general de hoy, la semana, el mes y la temporada, y ligas privadas con tus amigos.",
  path: "/juegos/ranking",
});

/** Ranking de los Juegos (Tarea 8.6). Página estática: la tabla llega de `/api/ranking` al hidratar. */
export default function RankingPage() {
  return (
    // Márgenes negativos: la página ocupa todo el ancho del área de contenido
    <div className="-mx-4 -mt-4 md:-mx-8 md:-mt-8">
      <RankingScreen />
    </div>
  );
}
