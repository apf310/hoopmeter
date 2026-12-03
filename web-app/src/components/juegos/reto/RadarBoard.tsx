"use client";

// El tablero del Reto los días de radar (Tarea 8.13, sacado de Adivina el jugador, Tarea 8.3): el radar del jugador del
// día y los intentos con sus cinco pistas. Solo pinta lo que devuelve el servidor.
import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { CLUE_LABEL, CLUE_ORDER, clueText, NEAR, type Clue, type ClueKey, type GuessRow, type PublicSuspect, type Radar } from "@/lib/adivina";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { cn } from "@/lib/utils";
import { RadarHuella } from "../RadarHuella";

/** El radar del jugador del día (mismo hueco antes de llegar: nada salta). */
export function RadarPanel({ radar, season }: { radar: Radar | null; season: string | null }) {
  return (
    <section aria-labelledby="radar-del-dia" className="border-b border-slate-800 px-4 pb-3 pt-4 md:px-8 md:pt-6">
      <h2 id="radar-del-dia" className="font-display text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">
        Su radar · temporada {season ?? ""}
      </h2>
      <div className="mx-auto aspect-[400/312] w-full max-w-md">
        {radar ? <RadarHuella radar={radar} /> : <div className="size-full animate-pulse bg-slate-900/60" aria-hidden />}
      </div>
      <p className="text-center text-xs text-slate-500">De 40 a 99 frente a la rotación · discontinua: la mitad de la liga</p>
    </section>
  );
}

export function RadarGuesses({ guesses, pending }: { guesses: GuessRow[]; pending: PublicSuspect | null }) {
  // El último arriba, junto al buscador
  const rows = guesses.map((g, i) => ({ g, n: i + 1 })).reverse();
  const list = useRef<HTMLOListElement>(null);
  const seen = useRef(guesses.length);

  // Un intento nuevo (no los de una partida que se retoma): si su fila queda debajo de la pantalla, se sube hasta ella
  useEffect(() => {
    if (guesses.length <= seen.current) return;
    seen.current = guesses.length;
    const row = list.current?.firstElementChild;
    if (!row || row.getBoundingClientRect().bottom < window.innerHeight - 96) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    row.scrollIntoView({ block: "center", behavior: smooth ? "smooth" : "auto" });
  }, [guesses.length]);

  return (
    <section aria-label="Tus intentos" className="border-t border-slate-800">
      <div className="grid grid-cols-5 gap-1 px-4 pt-2 md:px-8 lg:ml-auto lg:w-[24rem]">
        {CLUE_ORDER.map((k) => (
          <span key={k} className="text-center font-display text-xs font-semibold uppercase tracking-wider text-slate-400">
            {CLUE_LABEL[k]}
          </span>
        ))}
      </div>
      <ol ref={list}>
        {pending && <PendingRow suspect={pending} n={guesses.length + 1} />}
        {rows.map(({ g, n }) => (
          <Row key={g.id} guess={g} n={n} />
        ))}
      </ol>
    </section>
  );
}

function RowShell({ n, suspect, hit, children }: { n: number; suspect: PublicSuspect; hit?: boolean; children: ReactNode }) {
  return (
    <li className="border-b border-slate-800/70 px-4 py-2 last:border-0 md:px-8 lg:flex lg:items-center lg:gap-4">
      <p className="mb-1 flex min-w-0 items-center gap-2 lg:mb-0 lg:flex-1">
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center font-display text-sm font-bold tabular-nums",
            hit ? "bg-emerald-500 text-slate-950" : "bg-slate-800 text-slate-300"
          )}
        >
          {n}
        </span>
        <Image src={teamLogoUrl(suspect.teamId)} alt="" width={24} height={24} unoptimized className="size-6 shrink-0" />
        <span className="min-w-0 truncate text-base font-semibold text-white">{suspect.name}</span>
        <span className="shrink-0 font-display text-sm font-bold uppercase tracking-wide text-slate-400">{suspect.team}</span>
      </p>
      <div className="grid grid-cols-5 gap-1 lg:w-[24rem] lg:shrink-0">{children}</div>
    </li>
  );
}

function Row({ guess, n }: { guess: GuessRow; n: number }) {
  return (
    <RowShell n={n} suspect={guess} hit={guess.hit}>
      {CLUE_ORDER.map((k, i) => (
        <Tile key={k} clueKey={k} clue={guess.clues[k]} text={clueText(k, guess)} delay={i * 70} />
      ))}
    </RowShell>
  );
}

function PendingRow({ suspect, n }: { suspect: PublicSuspect; n: number }) {
  return (
    <RowShell n={n} suspect={suspect}>
      {CLUE_ORDER.map((k) => (
        <span key={k} className="h-12 animate-pulse bg-slate-800 md:h-13" />
      ))}
    </RowShell>
  );
}

const MARK_CLASS = {
  o: "bg-emerald-500 text-slate-950",
  c: "bg-amber-400 text-slate-950",
  x: "bg-red-500/15 text-red-100 ring-1 ring-inset ring-red-500/40",
} as const;

const MARK_WORD = { o: "coincide", c: "cerca", x: "no coincide" } as const;

const DIRECTION_WORD: Record<"age" | "height" | "media", Record<"up" | "down", string>> = {
  age: { up: "es mayor", down: "es más joven" },
  height: { up: "es más alto", down: "es más bajo" },
  media: { up: "tiene más media", down: "tiene menos media" },
};

/** Una pista: el dato del que has dicho, su color y, si no coincide, hacia dónde está el del día. Se destapa en cascada. */
function Tile({ clueKey, clue, text, delay }: { clueKey: ClueKey; clue: Clue; text: string; delay: number }) {
  const Arrow = clue.dir === "up" ? ArrowUp : clue.dir === "down" ? ArrowDown : null;
  const direction = clue.dir && clueKey !== "conf" && clueKey !== "pos" ? `: el del día ${DIRECTION_WORD[clueKey][clue.dir]}` : "";
  return (
    <span
      role="img"
      aria-label={`${CLUE_LABEL[clueKey]} ${text}, ${MARK_WORD[clue.mark]}${direction}`}
      style={{ animationDelay: `${delay}ms` }}
      className={cn(
        "flex h-12 items-center justify-center gap-0.5 px-0.5 font-display font-extrabold uppercase leading-none animate-in fade-in zoom-in-90 fill-mode-both duration-300 motion-reduce:animate-none md:h-13",
        text.length > 5 ? "text-base md:text-lg" : "text-xl md:text-2xl",
        MARK_CLASS[clue.mark]
      )}
    >
      <span className="truncate">{text}</span>
      {Arrow && <Arrow aria-hidden className="size-4 shrink-0 md:size-5" strokeWidth={3} />}
    </span>
  );
}

export function RadarLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-800 px-4 py-3 text-xs text-slate-400 md:px-8">
      <span className="flex items-center gap-1.5">
        <span className="size-3 bg-emerald-500" aria-hidden /> Coincide
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-3 bg-amber-400" aria-hidden /> Cerca: ±{NEAR.age} años, ±{NEAR.height} cm, ±{NEAR.media} de media o posición en parte
      </span>
      <span className="flex items-center gap-1.5">
        <ArrowUp aria-hidden className="size-3.5 text-slate-300" strokeWidth={3} />
        <ArrowDown aria-hidden className="size-3.5 text-slate-300" strokeWidth={3} /> Hacia dónde está el del día
      </span>
    </p>
  );
}
