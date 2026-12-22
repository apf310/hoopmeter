import Link from "next/link";
import type { CSSProperties, Ref } from "react";
import { filterCount, menuGames, MINIGAME_FILTERS, minigamePath, type Minigame, type MinigameFilter, type MinigameId } from "@/lib/minijuegos";
import { cn } from "@/lib/utils";
import { PixelCursor } from "./icons";
import { PixelText } from "./PixelText";

const PUSH: Record<MinigameFilter, string> = {
  todos: "var(--color-cab-orange)",
  pizarra: "var(--color-cab-yellow)",
  cancha: "var(--color-cab-cyan)",
};

/** Las categorías, como los tres pulsadores del mueble. */
export function CategoryButtons({ filter, onPick }: { filter: MinigameFilter; onPick: (filter: MinigameFilter, byPointer: boolean) => void }) {
  return (
    <div role="group" aria-label="Categoría" className="grid grid-cols-3 gap-1.5">
      {MINIGAME_FILTERS.map(({ id, label }) => {
        const on = filter === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={on}
            // `detail` = 0 si se pulsa con el teclado
            onClick={(event) => onPick(id, event.detail > 0)}
            style={{ "--push": PUSH[id] } as CSSProperties}
            className="cab-push flex min-h-12 items-center gap-2 rounded-[4px] py-1 pr-1 text-left outline-none focus-visible:outline-2 focus-visible:outline-cab-yellow lg:gap-2.5"
          >
            <span aria-hidden className="cab-push-ring size-[34px] shrink-0 lg:size-11">
              <span className="cab-push-cap" />
            </span>
            <span className="flex min-w-0 flex-col gap-1.5 font-press text-[8px] uppercase leading-none lg:text-[10px]">
              <span className={on ? "cab-glow text-[color:var(--push)]" : "text-cab-ink"}>{label}</span>
              <span className="text-cab-mute">{String(filterCount(id)).padStart(2, "0")}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

const optionId = (id: MinigameId) => `juego-${id}`;

/**
 * La lista de juegos, por la que se mueve el cursor (flechas, toque o clic). Es un `listbox` con una sola parada de
 * tabulador. Los que se pueden jugar son enlaces de verdad a su página (para abrirlos en otra pestaña y para Google): un
 * clic normal solo los elige y, con dos, se entra.
 */
export function GameList({
  ref,
  filter,
  selected,
  onSelect,
  onStart,
}: {
  ref: Ref<HTMLDivElement>;
  filter: MinigameFilter;
  selected: MinigameId;
  onSelect: (id: MinigameId) => void;
  onStart: () => void;
}) {
  return (
    <div
      ref={ref}
      role="listbox"
      tabIndex={0}
      aria-label="Elige un juego"
      aria-activedescendant={optionId(selected)}
      className="cab-list flex flex-col gap-0.5 lg:gap-1 lg:low:gap-0.5"
    >
      {menuGames(filter).map((game) => {
        const on = game.id === selected;
        const row = {
          id: optionId(game.id),
          role: "option",
          "aria-selected": on,
          onDoubleClick: onStart,
          className: cn(
            "cab-row flex h-[34px] items-center gap-2 pl-1.5 pr-2 font-press text-[11px] leading-none outline-none lg:h-[42px] lg:gap-3 lg:pl-2.5 lg:pr-3 lg:text-[14px] lg:low:h-8",
            game.ready ? "text-cab-ink" : "text-cab-mute"
          ),
        } as const;
        if (!game.ready) {
          return (
            <div key={game.id} {...row} onClick={() => onSelect(game.id)}>
              <Row game={game} on={on} />
            </div>
          );
        }
        return (
          <Link
            key={game.id}
            {...row}
            href={minigamePath(game.id)}
            tabIndex={-1}
            draggable={false}
            onClick={(event) => {
              if (event.ctrlKey || event.metaKey || event.shiftKey) return;
              event.preventDefault();
              onSelect(game.id);
            }}
          >
            <Row game={game} on={on} />
          </Link>
        );
      })}
    </div>
  );
}

function Row({ game, on }: { game: Minigame; on: boolean }) {
  return (
    <>
      <PixelCursor className={cn("h-[14px] w-2", on ? "cab-cursor" : "invisible")} />
      <span className="whitespace-nowrap">
        <PixelText>{game.name}</PixelText>
      </span>
      <span aria-hidden className="cab-dots" />
      <span className={cn("whitespace-nowrap text-[8px]", !on && (game.ready ? "text-cab-cyan" : "text-cab-mute"))}>
        <PixelText>{game.ready ? game.tag : "En el taller"}</PixelText>
      </span>
    </>
  );
}
