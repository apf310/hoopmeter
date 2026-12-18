"use client";

import Link from "next/link";
import { useState } from "react";
import {
  FEATURED_GAME,
  filterCount,
  gamesOn,
  MINIGAME_FILTERS,
  minigameOf,
  minigamePath,
  recordText,
  type DeviceRecords,
  type Minigame,
  type MinigameFilter,
  type MinigameId,
} from "@/lib/minijuegos";
import { useDeviceRecords } from "@/lib/minijuegos-store";
import { cn } from "@/lib/utils";
import { CartArt } from "./CartArt";
import { TopPanel } from "./TopPanel";
import { pxButton, pxPanel, pxTag, PX_FOCUS } from "./ui";

/**
 * Portada del portal de Minijuegos (Tarea 8B.1, prototipo del 17-dic): filtros (Todos · Pizarra · Cancha), el mosaico de
 * cartuchos con su dibujo pixel, tu récord de este dispositivo o "Próximamente", y el panel del juego elegido. En el
 * escritorio, además, el cartucho destacado. La página es la misma para todos: tu récord lo pone el navegador y el top
 * (Tarea 8B.2) se pide aparte.
 */
export function PortalHome() {
  const [filter, setFilter] = useState<MinigameFilter>("todos");
  const [selected, setSelected] = useState<MinigameId>(gamesOn("todos")[0].id);
  const records = useDeviceRecords();
  const games = gamesOn(filter);
  const featured = minigameOf(FEATURED_GAME)!;
  const shown = minigameOf(selected)!;

  const pickFilter = (next: MinigameFilter) => {
    setFilter(next);
    // El panel sigue al juego elegido si sigue a la vista; si no, al primero del filtro
    if (!gamesOn(next).some((g) => g.id === selected)) setSelected(gamesOn(next)[0].id);
  };

  return (
    <div className="flex flex-col gap-4 md:gap-5">
      <div className="flex flex-wrap items-center gap-3">
        <div role="group" aria-label="Filtrar juegos" className="grid w-full grid-cols-3 gap-2.5 md:flex md:w-auto md:gap-3">
          {MINIGAME_FILTERS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => pickFilter(id)}
              className={pxButton({ active: filter === id }, "h-11 font-arcade text-[13px] font-bold uppercase tracking-[0.06em] md:w-[150px]")}
            >
              {label} <span className="font-score opacity-70">{filterCount(id)}</span>
            </button>
          ))}
        </div>
        <p className="hidden flex-1 text-right text-[13px] text-px-mute md:block">Sin límite diario. Sin cuenta, tu récord se queda en este dispositivo.</p>
      </div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <Featured game={featured} records={records} />
          <ul className="grid grid-cols-2 gap-3.5 md:grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] md:gap-4">
            {games.map((game) => (
              <li key={game.id} className="flex">
                <Cartridge game={game} records={records} selected={game.id === selected} onSelect={() => setSelected(game.id)} />
              </li>
            ))}
          </ul>
        </div>
        <RecordsPanel game={shown} records={records} />
      </div>

      <p className="text-xs leading-normal text-px-mute md:hidden">
        Sin cuenta también se juega: tu récord se guarda en este dispositivo. Con la sesión abierta, tus partidas entran en el top.
      </p>
    </div>
  );
}

/** "Tu récord · 14", "Sin récord aún" o "Próximamente" (vacío mientras se lee el dispositivo: nada salta). */
function recordLine(game: Minigame, records: DeviceRecords | null): { text: string; tone: "good" | "mute" } {
  if (!game.ready) return { text: "Próximamente", tone: "mute" };
  if (records === null) return { text: " ", tone: "mute" };
  const record = records[game.id];
  return record ? { text: `Tu récord · ${recordText(game, record)}`, tone: "good" } : { text: "Sin récord aún", tone: "mute" };
}

function Cartridge({ game, records, selected, onSelect }: { game: Minigame; records: DeviceRecords | null; selected: boolean; onSelect: () => void }) {
  const line = recordLine(game, records);
  return (
    <article className={pxPanel("flex w-full flex-col", selected)}>
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        aria-label={`Ver récords de ${game.name}`}
        className={cn("relative block bg-px-bg text-left", PX_FOCUS)}
      >
        <CartArt game={game.id} className={cn(!game.ready && "brightness-[0.6] grayscale-[0.8]")} />
        <span className={pxTag(game.shelf === "cancha" ? "sky" : "gold", "absolute left-1.5 top-1.5 bg-px-bg px-[5px] py-[3px] text-[10px]")}>{game.tag}</span>
      </button>
      <div className="flex flex-1 flex-col gap-1.5 px-2.5 pb-2.5 pt-2">
        <h2 className="min-h-[28px] font-pixel text-[12px] font-bold uppercase leading-[14px] text-px-ink">{game.name}</h2>
        <p className={cn("font-score text-[11px] font-medium", line.tone === "good" ? "text-emerald-500" : "text-px-mute")}>{line.text}</p>
        <div className="mt-auto pt-0.5">
          {game.ready ? (
            <Link href={minigamePath(game.id)} className={pxButton({ tone: "orange" }, "h-10 w-full font-pixel text-[14px] font-bold")}>
              JUGAR
            </Link>
          ) : (
            <span className="grid h-10 place-items-center border-2 border-dashed border-[#3b4459] font-pixel text-[11px] text-px-mute">EN EL TALLER</span>
          )}
        </div>
      </div>
    </article>
  );
}

/** El cartucho grande del escritorio: el próximo en salir del taller (o el último en llegar, ya jugable). */
function Featured({ game, records }: { game: Minigame; records: DeviceRecords | null }) {
  const line = recordLine(game, records);
  return (
    <section aria-label="Destacado" className={pxPanel("hidden md:flex")}>
      <CartArt game={game.id} className={cn("w-[288px] shrink-0", !game.ready && "grayscale-[0.35]")} />
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-2.5 px-6 py-[18px]">
        <span className={pxTag(game.ready ? "gold" : "sky", "self-start px-1.5 py-[3px] font-pixel text-[11px] font-normal tracking-normal")}>{game.ready ? "NUEVO" : "EN EL TALLER"}</span>
        <h2 className="font-pixel text-[30px] font-bold uppercase leading-none text-px-ink">{game.name}</h2>
        <p className="max-w-[560px] text-[15px] leading-[1.45] text-[#d6d3cb]">{game.pitch}</p>
        {game.facts && <p className="font-score text-xs text-px-mute">{game.facts}</p>}
        {game.ready && (
          <div className="flex items-center gap-4 pt-1">
            <Link href={minigamePath(game.id)} className={pxButton({ tone: "orange" }, "h-10 px-6 font-pixel text-[14px] font-bold")}>
              JUGAR
            </Link>
            <span className={cn("font-score text-[11px]", line.tone === "good" ? "text-emerald-500" : "text-px-mute")}>{line.text}</span>
          </div>
        )}
      </div>
    </section>
  );
}

/** El panel del juego elegido: qué mide su récord, el tuyo de este dispositivo y su top; en el taller, qué será. */
function RecordsPanel({ game, records }: { game: Minigame; records: DeviceRecords | null }) {
  const record = game.ready ? records?.[game.id] : undefined;
  return (
    <div className="mt-1.5 flex flex-col gap-4 lg:mt-0 lg:w-[380px] lg:shrink-0">
      <section aria-label="Récords" aria-live="polite" className={pxPanel("flex flex-col gap-3 p-3.5 lg:p-4")}>
        <div className="flex flex-col gap-1">
          <p className="font-pixel text-[13px] font-bold text-px-gold">RÉCORDS</p>
          <h2 className="text-xl font-bold uppercase leading-[1.1] lg:text-[22px]">{game.name}</h2>
          <p className="text-xs text-px-mute">{game.ready ? game.unit : "Próximamente"}</p>
        </div>
        {game.ready ? (
          <div className="flex h-11 items-center gap-2.5 border-2 border-px-orange bg-[#1a1408] px-2">
            <span className="flex-1 text-sm font-bold">Tu récord en este dispositivo</span>
            <span className="whitespace-nowrap font-score text-[13px] font-bold text-px-orange">{record ? recordText(game, record) : records === null ? "" : "—"}</span>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 border-2 border-dashed border-[#3b4459] p-3.5">
            <p className="font-pixel text-xs text-px-sky">EN EL TALLER</p>
            <p className="text-[15px] leading-[1.45]">{game.pitch}</p>
            <p className="text-xs text-px-mute">Cuando salga, aquí verás su top de la semana y el histórico.</p>
          </div>
        )}
      </section>
      {game.ready && <TopPanel key={game.id} game={game} refresh={0} />}
    </div>
  );
}
