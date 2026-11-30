import type { Metadata } from "next";
import { LeagueScreen } from "@/components/juegos/LeagueScreen";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = {
  ...pageMetadata({
    title: "Liga privada",
    description: "Te han invitado a una liga privada de los retos diarios de baloncesto de Hoopmeter.",
    path: "/juegos/liga",
  }),
  // Cada liga es de quien tiene el enlace: nada que buscar en Google
  robots: { index: false, follow: false },
};

/**
 * Una liga privada (Tarea 8.6): `/juegos/liga#CODIGO`. El código va detrás de "#", así que nunca llega al servidor ni a la
 * analítica; la página es la misma para todas y lo lee el navegador.
 */
export default function LeaguePage() {
  return (
    // Márgenes negativos: la página ocupa todo el ancho del área de contenido
    <div className="-mx-4 -mt-4 md:-mx-8 md:-mt-8">
      <LeagueScreen />
    </div>
  );
}
