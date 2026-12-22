"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { ControlLegend, type Control } from "./ControlLegend";

/** En qué está la recreativa: eligiendo juego, jugando (o a punto) o con la partida acabada. */
export type Stage = "MENU" | "PLAYING" | "GAME_OVER";

const EXIT: Control = { keys: ["ESC"], label: "Salir" };

/** Las teclas de cada momento. Mientras se juega, las del juego (y siempre ESC para salir). */
function legend(stage: Stage, controls: readonly Control[]): readonly Control[] {
  if (stage === "MENU") return controls;
  if (stage === "PLAYING") return [...controls, EXIT];
  return [{ keys: ["up", "down"], label: "Elegir" }, { keys: ["ENTER"], label: "Aceptar" }, EXIT];
}

/**
 * Lo que hay dentro del cristal, igual para el menú y para todos los juegos: el marcador de arriba (`ScoreBar` en el menú,
 * `GameHud` en los juegos), la pantalla y la barra de mandos, que cambia con el juego y el momento. `jolt` = acaba de
 * fallar: sacudida corta y destello rojo. El mueble (marquesina, sonido, ESC y transición) es `Cabinet`.
 */
export function ArcadeScreen({
  stage,
  hud,
  controls = [],
  touch,
  jolt = false,
  children,
}: {
  stage: Stage;
  hud: ReactNode;
  controls?: readonly Control[];
  /** Qué tocar, en una pantalla táctil. Sin esto, la barra no sale en el móvil: los botones ya lo dicen. */
  touch?: string;
  jolt?: boolean;
  children: ReactNode;
}) {
  return (
    <div data-stage={stage} className={cn("cab-screen flex min-h-0 flex-1 flex-col", jolt && "cab-jolt")}>
      <div className="px-3 pt-3 flat:pt-2 lg:px-7 lg:pt-5 lg:low:pt-3.5">{hud}</div>
      {/* En el escritorio el mueble no cambia de tamaño: si algo no cabe (la tabla entera, el repaso), se desplaza aquí dentro */}
      <div className="cab-scroll flex flex-1 flex-col px-3 pb-3 pt-3 flat:pb-2 flat:pt-2 lg:px-7 lg:pb-5 lg:pt-5 lg:low:pb-3 lg:low:pt-3.5">{children}</div>
      <ControlLegend controls={legend(stage, controls)} touch={touch} />
    </div>
  );
}
