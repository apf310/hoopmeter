"use client";

import { useRef, useState } from "react";
import { keepPick, minigameOf, stepFilter, stepGame, type MinigameFilter, type MinigameId, type TopPeriod } from "@/lib/minijuegos";
import { playSound } from "@/lib/minijuegos-sound";
import { useDeviceRecords } from "@/lib/minijuegos-store";
import { ArcadeScreen } from "./cabinet/ArcadeScreen";
import { useCabinet } from "./cabinet/cabinet-context";
import type { Control } from "./cabinet/ControlLegend";
import { CategoryButtons, GameList } from "./cabinet/GameMenu";
import { HighScores } from "./cabinet/HighScores";
import { Preview } from "./cabinet/Preview";
import { ScoreBar } from "./cabinet/ScoreBar";
import { useArcadeKeys } from "./cabinet/use-arcade-keys";
import { useTopBoard } from "./use-top-board";

/** Al recorrer la lista con las flechas, el top se pide solo del juego en el que te paras. */
const TOP_DELAY_MS = 180;

const CONTROLS: readonly Control[] = [
  { keys: ["up", "down"], label: "Elegir juego" },
  { keys: ["ENTER"], label: "Jugar" },
  { keys: ["left", "right"], label: "Categoría" },
];

/**
 * El menú de la recreativa (dentro del mueble, `Cabinet`): a la izquierda, las categorías y la lista; a la derecha, la demo
 * del juego elegido con PRESS START y sus HIGH SCORES. En el móvil se apilan, con la demo encima para que se vea lo que se
 * toca. Se maneja también con el teclado. La página es la misma para todos: tu récord lo pone el navegador y el top se
 * pide aparte. Nada depende de partidos.
 */
export function PortalHome() {
  const { launch } = useCabinet();
  const [filter, setFilter] = useState<MinigameFilter>("todos");
  const [selected, setSelected] = useState<MinigameId>(() => keepPick("todos", null));
  const [period, setPeriod] = useState<TopPeriod>("semana");
  const list = useRef<HTMLDivElement>(null);
  const preview = useRef<HTMLElement>(null);
  const records = useDeviceRecords();
  const game = minigameOf(selected)!;
  const top = useTopBoard(game.ready ? game.id : null, period, { delay: TOP_DELAY_MS });

  // Con el foco en la lista, Enter arranca el juego aunque antes se haya pulsado otro botón
  const focusList = () => list.current?.focus({ preventScroll: true });

  const pickCategory = (next: MinigameFilter) => {
    playSound("filter");
    setFilter(next);
    setSelected(keepPick(next, selected));
  };

  const start = () => (game.ready ? launch(game.id) : playSound("locked"));

  useArcadeKeys((key) => {
    if (key === "up" || key === "down") {
      playSound("move");
      setSelected(stepGame(filter, selected, key === "up" ? -1 : 1));
      focusList();
    } else if (key === "left" || key === "right") {
      pickCategory(stepFilter(filter, key === "left" ? -1 : 1));
      focusList();
    } else if (key === "enter") start();
    else return false;
    return true;
  });

  return (
    <ArcadeScreen stage="MENU" hud={<ScoreBar game={game} records={records} board={top.board} />} controls={CONTROLS} touch="Toca un juego y pulsa start">
      <div className="grid gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,390px)_minmax(0,1fr)] xl:grid-cols-[minmax(0,410px)_minmax(0,1fr)_minmax(0,300px)]">
        <div className="flex min-w-0 flex-col gap-3 lg:gap-4 lg:low:gap-3">
          <CategoryButtons
            filter={filter}
            onPick={(next, byPointer) => {
              pickCategory(next);
              if (byPointer) focusList();
            }}
          />
          <GameList
            ref={list}
            filter={filter}
            selected={selected}
            onSelect={(id) => {
              playSound("move");
              setSelected(id);
              focusList();
              preview.current?.scrollIntoView({ block: "nearest" });
            }}
            onStart={start}
          />
        </div>
        <div className="order-first min-w-0 lg:order-none">
          <Preview ref={preview} game={game} onStart={start} />
        </div>
        <div className="min-w-0 lg:col-span-2 xl:col-span-1">
          <HighScores
            game={game}
            period={period}
            top={top}
            onPeriod={(next) => {
              playSound("filter");
              setPeriod(next);
            }}
          />
        </div>
      </div>
    </ArcadeScreen>
  );
}
