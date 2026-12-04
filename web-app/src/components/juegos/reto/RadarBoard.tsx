"use client";

// El tablero del Reto los días de radar (Tarea 8.13, sacado de Adivina el jugador, Tarea 8.3): el radar del jugador del
// día y los intentos con sus cinco pistas, que se voltean en cascada con un muelle (rediseño arcade). Solo pinta lo que
// devuelve el servidor.
import Image from "next/image";
import { useEffect, useRef, type ReactNode } from "react";
import { m } from "framer-motion";
import { ArrowDown, ArrowUp } from "lucide-react";
import { CLUE_LABEL, CLUE_ORDER, clueText, NEAR, type Clue, type ClueKey, type GuessRow, type PublicSuspect, type Radar } from "@/lib/adivina";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { cn } from "@/lib/utils";
import { arcadeKicker, arcadePanel } from "../arcade/ui";
import { RadarHuella } from "../RadarHuella";

/** El radar del jugador del día (mismo hueco antes de llegar: nada salta). */
export function RadarPanel({ radar, season }: { radar: Radar | null; season: string | null }) {
  return (
    <section aria-labelledby="radar-del-dia" className="px-3 pb-3 pt-3 md:px-5 md:pt-4">
      <h2 id="radar-del-dia" className={cn(arcadeKicker, "text-sky-300")}>
        Su radar · temporada {season ?? ""}
      </h2>
      <div className="mx-auto aspect-[400/312] w-full max-w-md">
        {radar ? <RadarHuella radar={radar} /> : <div className="size-full animate-pulse rounded-xl bg-slate-900/60" aria-hidden />}
      </div>
      <p className="text-center text-xs text-slate-400">De 40 a 99 frente a la rotación · discontinua: la mitad de la liga</p>
    </section>
  );
}

/** `animateFrom`: intentos que ya había al abrir la partida (esos no se voltean, solo los nuevos). */
export function RadarGuesses({ guesses, pending, animateFrom }: { guesses: GuessRow[]; pending: PublicSuspect | null; animateFrom: number }) {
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
    <section aria-label="Tus intentos" className={arcadePanel({ tone: "slate" })}>
      <div className="grid grid-cols-5 gap-1.5 px-3 pt-2.5">
        {CLUE_ORDER.map((k) => (
          <span key={k} className="text-center font-display text-xs font-bold uppercase tracking-wider text-slate-300">
            {CLUE_LABEL[k]}
          </span>
        ))}
      </div>
      <ol ref={list}>
        {pending && <PendingRow suspect={pending} n={guesses.length + 1} />}
        {rows.map(({ g, n }) => (
          <Row key={g.id} guess={g} n={n} fresh={n > animateFrom} />
        ))}
      </ol>
    </section>
  );
}

function RowShell({ n, suspect, hit, children }: { n: number; suspect: PublicSuspect; hit?: boolean; children: ReactNode }) {
  return (
    <li className="border-b border-white/5 px-3 py-2.5 last:border-0">
      <p className="mb-1.5 flex min-w-0 items-center gap-2">
        <span
          className={cn(
            "arcade-text flex size-6 shrink-0 items-center justify-center rounded-md border font-display text-sm font-extrabold tabular-nums text-white",
            hit ? "border-emerald-900 bg-gradient-to-b from-emerald-300 to-emerald-600" : "border-slate-950 bg-gradient-to-b from-slate-500 to-slate-700"
          )}
        >
          {n}
        </span>
        <Image src={teamLogoUrl(suspect.teamId)} alt="" width={24} height={24} unoptimized className="size-6 shrink-0" />
        <span className="min-w-0 truncate text-base font-semibold text-white">{suspect.name}</span>
        <span className="shrink-0 font-display text-sm font-bold uppercase tracking-wide text-slate-400">{suspect.team}</span>
      </p>
      <div className="grid grid-cols-5 gap-1.5" style={{ perspective: 600 }}>
        {children}
      </div>
    </li>
  );
}

function Row({ guess, n, fresh }: { guess: GuessRow; n: number; fresh: boolean }) {
  return (
    <RowShell n={n} suspect={guess} hit={guess.hit}>
      {CLUE_ORDER.map((k, i) => (
        <Tile key={k} clueKey={k} clue={guess.clues[k]} text={clueText(k, guess)} index={fresh ? i : null} />
      ))}
    </RowShell>
  );
}

function PendingRow({ suspect, n }: { suspect: PublicSuspect; n: number }) {
  return (
    <RowShell n={n} suspect={suspect}>
      {CLUE_ORDER.map((k) => (
        <span key={k} className="arcade-well h-12 animate-pulse rounded-lg md:h-13" />
      ))}
    </RowShell>
  );
}

const MARK_CLASS = {
  o: "arcade-text border-emerald-900 bg-gradient-to-b from-emerald-300 via-emerald-500 to-emerald-700 text-white",
  c: "border-amber-800 bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 text-amber-950",
  x: "border-red-950 bg-gradient-to-b from-red-800/70 to-red-950/90 text-red-100",
} as const;

const MARK_WORD = { o: "coincide", c: "cerca", x: "no coincide" } as const;

const DIRECTION_WORD: Record<"age" | "height" | "media", Record<"up" | "down", string>> = {
  age: { up: "es mayor", down: "es más joven" },
  height: { up: "es más alto", down: "es más bajo" },
  media: { up: "tiene más media", down: "tiene menos media" },
};

/**
 * Una pista: el dato del que has dicho, su color y, si no coincide, hacia dónde está el del día. Las de un intento nuevo
 * (`index`, su sitio en la fila) se voltean una detrás de otra con un muelle; las de una partida que se retoma, quietas.
 */
function Tile({ clueKey, clue, text, index }: { clueKey: ClueKey; clue: Clue; text: string; index: number | null }) {
  const Arrow = clue.dir === "up" ? ArrowUp : clue.dir === "down" ? ArrowDown : null;
  const direction = clue.dir && clueKey !== "conf" && clueKey !== "pos" ? `: el del día ${DIRECTION_WORD[clueKey][clue.dir]}` : "";
  return (
    <m.span
      role="img"
      aria-label={`${CLUE_LABEL[clueKey]} ${text}, ${MARK_WORD[clue.mark]}${direction}`}
      initial={index === null ? false : { rotateX: -95, scale: 0.8, opacity: 0 }}
      animate={{ rotateX: 0, scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 340, damping: 16, delay: (index ?? 0) * 0.13 }}
      className={cn(
        "flex h-12 items-center justify-center gap-0.5 rounded-lg border-2 px-0.5 font-display font-extrabold uppercase leading-none shadow-[inset_0_2px_0_rgb(255_255_255/0.35),0_3px_0_rgb(0_0_0/0.45)] md:h-13",
        text.length > 5 ? "text-base md:text-lg" : "text-xl md:text-2xl",
        MARK_CLASS[clue.mark]
      )}
    >
      <span className="truncate">{text}</span>
      {Arrow && <Arrow aria-hidden className="size-4 shrink-0 md:size-5" strokeWidth={3} />}
    </m.span>
  );
}

export function RadarLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-slate-400">
      <span className="flex items-center gap-1.5">
        <span className="size-3 rounded-sm bg-emerald-500" aria-hidden /> Coincide
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-3 rounded-sm bg-amber-400" aria-hidden /> Cerca: ±{NEAR.age} años, ±{NEAR.height} cm, ±{NEAR.media} de media o posición en parte
      </span>
      <span className="flex items-center gap-1.5">
        <ArrowUp aria-hidden className="size-3.5 text-slate-300" strokeWidth={3} />
        <ArrowDown aria-hidden className="size-3.5 text-slate-300" strokeWidth={3} /> Hacia dónde está el del día
      </span>
    </p>
  );
}
