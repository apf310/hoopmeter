import type { Metadata } from "next";
import { LeaguesScreen } from "@/components/juegos/liga3d/LeaguesScreen";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Las ligas del Reto diario de baloncesto: de Barrio a GOAT",
  description:
    "Las 8 ligas del Reto diario de Hoopmeter en 3D: gira la isla de tu liga, mira cuántos puntos te faltan para la siguiente y cómo se sube de Barrio a GOAT.",
  path: "/juegos/ligas",
});

/** Las ligas en 3D (Tarea 8.19). Página estática: tus puntos salen de tus resultados del Reto al hidratar. */
export default function LigasPage() {
  // El fondo y el ancho de la pantalla los pone `juegos/layout.tsx` (rediseño arcade)
  return <LeaguesScreen />;
}
