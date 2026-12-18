import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { MinigameScreen } from "@/components/minijuegos/MinigameScreen";
import { minigameOf, minigamePath, readyGames } from "@/lib/minijuegos";
import { pageMetadata } from "@/lib/seo";

/** Los juegos que ya se pueden jugar, hechos al publicar; los del taller (o cualquier otro nombre), 404. */
export function generateStaticParams() {
  return readyGames().map((g) => ({ juego: g.id }));
}

export async function generateMetadata({ params }: PageProps<"/minijuegos/[juego]">): Promise<Metadata> {
  const { juego } = await params;
  const game = minigameOf(juego);
  if (!game?.ready) return pageMetadata({ title: "Minijuegos NBA", path: "/minijuegos" });
  return pageMetadata({
    title: `${game.name} · Minijuegos NBA`,
    description: `${game.pitch} Gratis y sin límite diario: bate tu récord y entra en el top de la semana.`,
    path: minigamePath(game.id),
  });
}

/**
 * Cada juego del portal (Tarea 8B.2). Página estática, igual para todos y en los tres niveles: la partida la pide el
 * navegador a `/api/minijuegos/{id}` y tu récord sale del dispositivo.
 */
export default function MinigamePage({ params }: PageProps<"/minijuegos/[juego]">) {
  return (
    <Suspense fallback={null}>
      <Game params={params} />
    </Suspense>
  );
}

async function Game({ params }: { params: PageProps<"/minijuegos/[juego]">["params"] }) {
  const { juego } = await params;
  const game = minigameOf(juego);
  if (!game?.ready) notFound();
  return <MinigameScreen id={game.id} />;
}
