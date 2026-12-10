"use client";

// El tablero del Reto los días de 3×3 (Tarea 8.17, sacado del 3×3 de la Tarea 8.10): franquicias y logros igual para
// todos, un intento por casilla. El servidor corrige cada respuesta y congela su rareza: aquí solo se pinta lo que
// devuelve. Las joyas (<5 % de la gente) se enseñan, pero no puntúan.
import Image from "next/image";
import { Fragment } from "react";
import { m } from "framer-motion";
import { ChevronDown, Gem, X } from "lucide-react";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import { cellIndex, cellQuestion, CUADRICULA_COLOR, JEWEL_SHARE, shareText, SIZE, yearsText, type CellView, type Header, type PublicPuzzle, type TopAnswer } from "@/lib/cuadricula";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { SCALE_TEXT } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { arcadeKicker, arcadePanel } from "../arcade/ui";
import type { GuessOption } from "../PlayerGuessInput";

export type GridOption = GuessOption & { years: string };

/** Todos los jugadores de la historia que se pueden poner, con sus años (en el buscador, en vez del equipo). */
export const gridOptions = (puzzle: PublicPuzzle): GridOption[] =>
  puzzle.players.map(([id, name, from, to]) => ({ id, name, teamId: null, team: yearsText(from, to), years: yearsText(from, to) }));

/** "LeBron James" → "James"; "Gary Payton II" → "Payton II". */
export function surname(name: string): string {
  const words = name.split(" ");
  if (words.length < 2) return name;
  const last = words.at(-1)!;
  return /^(Jr\.?|Sr\.?|I{2,3}|IV)$/i.test(last) && words.length > 2 ? `${words.at(-2)} ${last}` : last;
}

// ---------------------------------------------------------------------------------------------------------
// Tablero

function HeaderMark({ header, side }: { header: Header; side: "top" | "left" }) {
  if (header.kind === "team") {
    return (
      <div className={cn("flex min-w-0 flex-col items-center justify-center gap-1", side === "top" ? "pb-1.5" : "pr-1.5")}>
        <Image src={teamLogoUrl(header.id)} alt="" width={40} height={40} unoptimized className="size-8 drop-shadow-[0_3px_3px_rgb(0_0_0/0.6)] md:size-10" />
        <span className="max-w-full truncate font-display text-xs font-bold uppercase tracking-wide text-slate-200 md:text-sm">{header.name}</span>
      </div>
    );
  }
  return (
    <div className={cn("flex min-w-0 items-center", side === "top" ? "justify-center pb-1.5" : "pr-1.5")}>
      <span
        className="block w-full rounded-lg border-2 px-1.5 py-1 font-display text-[0.8rem] font-extrabold uppercase leading-[1.05] text-white md:px-2 md:text-base"
        style={{ borderColor: `${CUADRICULA_COLOR}99`, background: `linear-gradient(180deg, ${CUADRICULA_COLOR}33 0%, ${CUADRICULA_COLOR}0f 100%)` }}
      >
        {header.label}
      </span>
    </div>
  );
}

export function GridBoard({
  puzzle,
  cells,
  selected,
  pending,
  locked,
  onSelect,
}: {
  puzzle: PublicPuzzle | null;
  cells: readonly (CellView | null)[] | null;
  selected: number | null;
  pending: { cell: number; option: GridOption } | null;
  /** Acabado, ya jugado en otro sitio o con un error: nada se puede tocar. */
  locked: boolean;
  onSelect: (cell: number) => void;
}) {
  return (
    <div className="mx-auto grid max-w-[34rem] grid-cols-[4.75rem_repeat(3,minmax(0,1fr))] gap-1.5 md:grid-cols-[6.5rem_repeat(3,minmax(0,1fr))] md:gap-2">
      <div aria-hidden />
      {Array.from({ length: SIZE }, (_, c) =>
        puzzle ? <HeaderMark key={c} header={puzzle.cols[c]} side="top" /> : <span key={c} className="arcade-well h-14 animate-pulse rounded-lg md:h-16" />
      )}
      {Array.from({ length: SIZE }, (_, r) => (
        <Fragment key={r}>
          {puzzle ? <HeaderMark header={puzzle.rows[r]} side="left" /> : <span className="arcade-well animate-pulse rounded-lg" />}
          {Array.from({ length: SIZE }, (_, c) => {
            const cell = cellIndex(r, c);
            return (
              <Cell
                key={c}
                cell={cell}
                question={puzzle ? cellQuestion(puzzle.rows[r], puzzle.cols[c]) : ""}
                view={cells?.[cell] ?? null}
                pending={pending?.cell === cell ? pending.option : null}
                selected={selected === cell}
                disabled={!puzzle || locked || !!cells?.[cell]}
                onSelect={() => onSelect(cell)}
              />
            );
          })}
        </Fragment>
      ))}
    </div>
  );
}

function Cell({
  cell,
  question,
  view,
  pending,
  selected,
  disabled,
  onSelect,
}: {
  cell: number;
  question: string;
  view: CellView | null;
  pending: GridOption | null;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  if (view) return <PlayedCell cell={view} question={question} />;
  if (pending) {
    return (
      <div className="arcade-well flex aspect-square flex-col items-center justify-center gap-1 rounded-xl p-1 text-center ring-2 ring-amber-300" aria-live="polite">
        <span className="size-8 animate-pulse rounded-full bg-slate-700" />
        <span className="w-full truncate font-display text-xs font-bold uppercase text-slate-200">{surname(pending.name)}</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      aria-pressed={selected}
      aria-label={`Casilla ${cell + 1}: ${question}`}
      className={cn(
        "group flex aspect-square items-center justify-center rounded-xl border-2 outline-none transition-[transform,background-color] focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white/80 disabled:cursor-default",
        selected
          ? "scale-[1.04] border-amber-300 bg-gradient-to-b from-amber-300/35 to-amber-500/15 shadow-[0_0_0_3px_rgb(252_211_77/0.25),0_4px_0_rgb(0_0_0/0.45)]"
          : "arcade-well border-transparent enabled:hover:border-white/20"
      )}
    >
      <span className={cn("font-display text-3xl font-light leading-none", selected ? "text-amber-200" : "text-slate-600 group-enabled:group-hover:text-slate-400")}>+</span>
    </button>
  );
}

function PlayedCell({ cell, question }: { cell: CellView; question: string }) {
  return (
    <m.div
      role="img"
      aria-label={`${question}: ${cell.name}, ${cell.hit ? `acierto, lo pone el ${shareText(cell.share ?? 0)}${cell.jewel ? ", joya" : ""}` : "fallo"}`}
      initial={{ rotateY: -90, scale: 0.9 }}
      animate={{ rotateY: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 18 }}
      className={cn(
        "relative flex aspect-square flex-col items-center justify-end overflow-hidden rounded-xl border-2 text-center shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_3px_0_rgb(0_0_0/0.45)]",
        cell.hit ? "border-emerald-400/80 bg-gradient-to-b from-emerald-400/35 to-emerald-700/25" : "border-red-500/60 bg-gradient-to-b from-red-500/25 to-red-900/20"
      )}
    >
      {cell.hit ? (
        <>
          <div className="relative h-[58%] w-[85%]">
            <PlayerPhoto id={cell.id} alt="" fill sizes="120px" className="object-contain object-bottom drop-shadow-[0_4px_6px_rgb(0_0_0/0.5)]" />
          </div>
          <span className="w-full truncate bg-slate-950/80 px-1 pt-0.5 font-display text-xs font-bold uppercase leading-tight text-white md:text-sm">{surname(cell.name)}</span>
          <span className={cn("flex w-full items-center justify-center gap-0.5 bg-slate-950/80 pb-0.5 text-[0.7rem] font-semibold tabular-nums md:text-xs", cell.jewel ? "text-pink-300" : "text-emerald-300")}>
            {cell.jewel && <Gem aria-hidden className="size-3" />}
            {shareText(cell.share ?? 0)}
          </span>
        </>
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-1 p-1">
          <X aria-hidden className="size-6 text-red-300" strokeWidth={3} />
          <span className="w-full truncate font-display text-xs font-bold uppercase text-red-100/80 line-through md:text-sm">{surname(cell.name)}</span>
        </div>
      )}
    </m.div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// La casilla elegida

export function CellBrief({ puzzle, cell }: { puzzle: PublicPuzzle | null; cell: number | null }) {
  if (!puzzle || cell === null) {
    return (
      <div className="min-h-24 px-3 pt-3 md:px-4">
        <p className={cn(arcadeKicker, "text-slate-300")}>Casilla</p>
        <p className="mt-1 text-base text-slate-300">{puzzle ? "Toca una casilla del tablero." : "Cargando el tablero…"}</p>
      </div>
    );
  }
  const row = puzzle.rows[Math.floor(cell / SIZE)];
  const col = puzzle.cols[cell % SIZE];
  const notes = [row, col].flatMap((h) => (h.kind === "team" ? (h.also ? [`${h.name}: también cuentan ${h.also}.`] : []) : [h.hint]));
  return (
    <div className="min-h-24 px-3 pt-3 md:px-4">
      <p className={arcadeKicker} style={{ color: CUADRICULA_COLOR }}>
        Casilla {cell + 1} · {puzzle.sizes[cell].toLocaleString("es-ES")} respuestas válidas
      </p>
      <p className="arcade-text mt-0.5 font-display text-2xl font-extrabold uppercase leading-tight text-white md:text-3xl">{cellQuestion(row, col)}</p>
      {notes.map((n) => (
        <p key={n} className="mt-1 text-sm leading-snug text-slate-300">
          {n}
        </p>
      ))}
    </div>
  );
}

/** Cómo se juega y cómo puntúa (la escala del Reto); las joyas, sin puntos. */
export function GridHowTo() {
  return (
    <section aria-label="Cómo se juega" className={cn(arcadePanel({ tone: "slate", shape: "tight" }), "px-3 py-3 text-sm leading-relaxed text-slate-300 md:px-4")}>
      <p>
        En cada casilla, un jugador de cualquier época que cumpla su fila y su columna, en cualquier momento de su carrera (no hace falta que fuera con ese
        equipo). Cada jugador vale para una sola casilla y cada casilla, un intento.
      </p>
      <p className="mt-1.5">
        <span className="font-semibold text-white">{SCALE_TEXT["3x3"]}.</span> Una{" "}
        <span className="inline-flex items-center gap-0.5 font-semibold text-pink-300">
          <Gem aria-hidden className="size-3.5" /> joya
        </span>{" "}
        es un acierto que pone menos del {Math.round(JEWEL_SHARE * 100)} % de la gente: no da puntos, pero presume.
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Al acabar

/** Lo más puesto en cada casilla: para saber a quién no se le ha ocurrido a nadie. */
export function TopAnswers({ puzzle, top }: { puzzle: PublicPuzzle; top: TopAnswer[][] }) {
  return (
    <details className={cn(arcadePanel({ tone: "slate", shape: "tight" }), "group")}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-3 font-display text-base font-extrabold uppercase tracking-wide text-white outline-none focus-visible:outline-2 focus-visible:outline-white/80 md:px-4 [&::-webkit-details-marker]:hidden">
        Lo más puesto en cada casilla
        <ChevronDown aria-hidden className="size-5 text-slate-300 transition-transform group-open:rotate-180" />
      </summary>
      <ol className="border-t border-white/10">
        {top.map((answers, cell) => (
          <li key={cell} className="border-b border-white/5 px-3 py-2 last:border-0 md:px-4">
            <p className="text-xs text-slate-400">{cellQuestion(puzzle.rows[Math.floor(cell / SIZE)], puzzle.cols[cell % SIZE])}</p>
            <p className="text-sm text-slate-200">
              {answers.map((a, i) => (
                <span key={a.id}>
                  {i > 0 && <span className="text-slate-600"> · </span>}
                  {a.name}&nbsp;<span className="whitespace-nowrap tabular-nums text-slate-400">{shareText(a.share)}</span>
                </span>
              ))}
            </p>
          </li>
        ))}
      </ol>
    </details>
  );
}
