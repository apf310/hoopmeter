"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { BoardView, RankingRules, useBoard } from "./RankingBoard";
import { ProfileSheet } from "./ProfileSheet";

/**
 * Ranking general de los Juegos (Tareas 8.6, 8.13 y 8.18): todo Hoopmeter por los puntos del Reto de esta temporada. El
 * podio (con la Espiral en juego), tu puesto, los mejores y tu alrededor, con tu fila siempre a la vista. Página
 * estática: todo llega de `/api/ranking` al hidratar. Nada depende de partidos: igual en los tres niveles de spoilers.
 * Tarea 8.18: fuera "Mis ligas" (las ligas privadas y abiertas).
 */
export function RankingScreen() {
  const state = useBoard();
  const [profile, setProfile] = useState<string | null>(null);
  return (
    <>
      <header className="px-4 pb-1 pt-4 md:px-6 md:pt-8">
        <Link
          href="/juegos"
          className="mb-2 inline-flex h-8 max-w-full items-center gap-1 rounded-full border border-white/10 bg-slate-900/80 pl-2 pr-3 font-display text-xs font-extrabold uppercase tracking-[0.15em] text-slate-200 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] outline-none transition-colors hover:border-orange-400/60 hover:text-white focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          <ArrowLeft aria-hidden className="size-3.5 shrink-0 text-orange-400" strokeWidth={3} />
          Juegos
        </Link>
        <h1 className="arcade-title font-display text-5xl font-extrabold uppercase leading-[0.92] text-white md:text-7xl">Ranking</h1>
      </header>
      <BoardView state={state} onAlias={setProfile} signInPath="/juegos/ranking" />
      <RankingRules />
      {profile && <ProfileSheet alias={profile} onClose={() => setProfile(null)} />}
    </>
  );
}
