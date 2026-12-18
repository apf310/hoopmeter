import type { Metadata } from "next";
import { PortalHome } from "@/components/minijuegos/PortalHome";
import { pageMetadata } from "@/lib/seo";

export const metadata: Metadata = pageMetadata({
  title: "Minijuegos NBA: el portal arcade de Hoopmeter",
  description:
    "Minijuegos de baloncesto NBA gratis y sin límite diario: ¿Más o menos?, Tiro Ciego, el Radar, Carrera oculta, 3×3 y los que vienen. Bate tu récord y entra en el top.",
  path: "/minijuegos",
});

/** Portal de Minijuegos (Tarea 8B.1). Página estática, igual para todos: tu récord de cada juego lo pone el navegador. */
export default function MinijuegosPage() {
  return <PortalHome />;
}
