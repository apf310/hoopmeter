"use client";

// Piezas comunes de los juegos de adivinar jugadores seguidos (Radar, Tiro Ciego y Carrera oculta) en el estilo del
// portal: los intentos, el "¡era él!" al acertar, el que se ha escapado al perder y los intentos que quedan.
import type { ReactNode } from "react";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import { cn } from "@/lib/utils";
import { teamText, TeamMark, type GuessOption } from "../PlayerSearch";
import { pxPanel } from "../ui";

/** "1.er", "2.º", "3.er"… */
export const ordinal = (n: number) => `${n}.${n === 1 || n === 3 ? "er" : "º"}`;

/** Intentos que quedan con este jugador, en cuadraditos. */
export function Pips({ left, total }: { left: number; total: number }) {
  return (
    <span className="inline-flex items-center gap-[3px]" aria-label={`Quedan ${left} de ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} aria-hidden className={cn("size-2.5 border border-black", i < left ? "bg-px-gold" : "bg-px-line")} />
      ))}
    </span>
  );
}

/** El número del intento: verde si acierta, gris si no. */
export function AttemptNumber({ n, hit }: { n: number; hit?: boolean }) {
  return (
    <span
      className={cn(
        "grid size-6 shrink-0 place-items-center border-2 border-black font-score text-xs font-bold tabular-nums shadow-[2px_2px_0_#000]",
        hit ? "bg-emerald-500 text-px-bg" : "bg-px-row text-px-ink"
      )}
    >
      {n}
    </span>
  );
}

/**
 * Los intentos con el jugador en curso, el último arriba (junto al buscador). `first` = número del primero en la
 * partida: los que ya había al abrirla (`seen`) entran quietos.
 */
export function GuessList<T extends GuessOption & { hit: boolean }>({ guesses, pending, first, seen }: { guesses: T[]; pending: GuessOption | null; first: number; seen: number }) {
  if (guesses.length === 0 && !pending) return null;
  const rows = guesses.map((g, i) => ({ g, n: i + 1, fresh: first + i >= seen })).reverse();
  return (
    <section aria-label="Tus intentos con este jugador" className={pxPanel()}>
      <ol>
        {pending && (
          <GuessShell n={guesses.length + 1} option={pending}>
            <span className="h-4 w-10 animate-pulse bg-px-row" />
          </GuessShell>
        )}
        {rows.map(({ g, n, fresh }) => (
          <GuessShell key={g.id} n={n} option={g} hit={g.hit} fresh={fresh}>
            {g.hit ? <span className="font-pixel text-[13px] font-bold text-emerald-400">SÍ</span> : <span className="font-pixel text-[13px] font-bold text-red-400">NO</span>}
          </GuessShell>
        ))}
      </ol>
    </section>
  );
}

function GuessShell({ n, option, hit, fresh = false, children }: { n: number; option: GuessOption; hit?: boolean; fresh?: boolean; children: ReactNode }) {
  return (
    <li className={cn("flex items-center gap-2.5 border-b-2 border-px-bg px-3 py-2 last:border-b-0", fresh && "animate-in fade-in slide-in-from-left-3 duration-200 motion-reduce:animate-none")}>
      <AttemptNumber n={n} hit={hit} />
      <TeamMark teamId={option.teamId} size={24} />
      <span className={cn("min-w-0 truncate text-[15px] font-semibold", hit === false ? "text-px-mute line-through decoration-red-400/70" : "text-px-ink")}>{option.name}</span>
      <span className="shrink-0 font-score text-xs text-px-mute">{teamText(option)}</span>
      <span className="ml-auto flex shrink-0 items-center">{children}</span>
    </li>
  );
}

/** El jugador acertado con su foto: "¡Era él!" entre un jugador y el siguiente. */
export function Caught({ player }: { player: GuessOption }) {
  return (
    <div role="status" className="flex animate-in items-center gap-3 border-2 border-emerald-500 bg-emerald-950/50 p-2 pr-3 shadow-[3px_3px_0_#000] fade-in zoom-in-95 duration-200 motion-reduce:animate-none">
      <span className="relative h-12 w-16 shrink-0 overflow-hidden bg-px-bg">
        <PlayerPhoto id={player.id} alt="" fill sizes="64px" className="object-cover object-top" />
      </span>
      <span className="min-w-0">
        <span className="block font-pixel text-[12px] font-bold text-emerald-400">¡ERA ÉL! +1</span>
        <span className="block truncate text-[15px] font-bold">{player.name}</span>
      </span>
      <span className="ml-auto hidden shrink-0 font-score text-xs text-px-mute sm:block">Siguiente jugador ↓</span>
    </div>
  );
}

/** Al perder: quién era (con su foto y su equipo). */
export function Escaped({ player, note }: { player: GuessOption; note?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-2 border-px-line bg-px-bg p-2 pr-3">
      <span className="relative h-16 w-22 shrink-0 overflow-hidden bg-px-panel">
        <PlayerPhoto id={player.id} alt="" fill sizes="88px" className="object-cover object-top" />
      </span>
      <span className="min-w-0">
        <span className="block font-pixel text-[11px] text-px-mute">SE TE HA ESCAPADO</span>
        <span className="flex items-center gap-2">
          <TeamMark teamId={player.teamId} size={24} />
          <span className="truncate text-lg font-bold">{player.name}</span>
        </span>
        {note && <span className="block text-[13px] text-px-mute">{note}</span>}
      </span>
    </div>
  );
}

/** Título de una zona del tablero ("SU RADAR", "PISTAS"…) con un detalle a la derecha. */
export function BoardTitle({ id, children, detail }: { id?: string; children: ReactNode; detail?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 id={id} className="shrink-0 whitespace-nowrap font-pixel text-[12px] font-bold uppercase text-px-gold">
        {children}
      </h2>
      {detail && <p className="min-w-0 truncate text-right font-score text-[11px] text-px-mute">{detail}</p>}
    </div>
  );
}
