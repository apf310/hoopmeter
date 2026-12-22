"use client";

import { minigameOf, type MinigameId } from "@/lib/minijuegos";
import { CarreraGame } from "./games/CarreraGame";
import { GridGame } from "./games/GridGame";
import { MasGame } from "./games/MasGame";
import { RadarGame } from "./games/RadarGame";
import { TiroGame } from "./games/TiroGame";

const SCREENS: Partial<Record<MinigameId, typeof RadarGame>> = {
  "mas-o-menos": MasGame,
  "tiro-ciego": TiroGame,
  radar: RadarGame,
  "carrera-oculta": CarreraGame,
  "3x3": GridGame,
};

/** La pantalla de un juego del portal (Tarea 8B.2): los de la recreativa (`CABINET_GAMES`), con `ArcadeScreen`; el resto, dentro de `GameFrame`. */
export function MinigameScreen({ id }: { id: MinigameId }) {
  const game = minigameOf(id);
  const Screen = SCREENS[id];
  if (!game || !Screen) return null;
  return <Screen game={game} />;
}
