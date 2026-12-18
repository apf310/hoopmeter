"use client";

// El 3×3 del portal (Tarea 8B.2; antes Tarea 8.10): un tablero al azar en cada partida, un jugador de la historia por
// casilla que cumpla su fila y su columna, un intento por casilla. Cuentan las casillas acertadas y, a igualdad, la menor
// rareza (lo que pone la gente en esa pareja de criterios). El servidor corrige y congela la rareza: aquí solo se pinta.
import Image from "next/image";
import { Fragment, useMemo, useState } from "react";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import {
  cellIndex,
  cellQuestion,
  CELLS,
  CUADRICULA_COLOR,
  JEWEL_SHARE,
  shareText,
  SIZE,
  yearsText,
  type CellView,
  type GridView,
  type Header,
  type PlayerTuple,
  type TopAnswer,
} from "@/lib/cuadricula";
import type { Minigame } from "@/lib/minijuegos";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { cn } from "@/lib/utils";
import { GameFrame, RunOver } from "../GameFrame";
import { PlayerSearch, type GuessOption } from "../PlayerSearch";
import { pxPanel, PX_FOCUS } from "../ui";
import { useMinigameRun, usePlayerList } from "../use-run";
import { BoardTitle } from "./shared";

const PERCENT = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "LeBron James" → "James"; "Gary Payton II" → "Payton II". */
function surname(name: string): string {
  const words = name.split(" ");
  if (words.length < 2) return name;
  const last = words.at(-1)!;
  return /^(Jr\.?|Sr\.?|I{2,3}|IV)$/i.test(last) && words.length > 2 ? `${words.at(-2)} ${last}` : last;
}

export function GridGame({ game }: { game: Minigame }) {
  const run = useMinigameRun<GridView>(game, {
    autoStart: true,
    resultOf: (v) => (v.rarity === null ? { score: v.score } : { score: v.score, tie: v.rarity }),
    movesOf: (v) => v.used,
  });
  const { view } = run;
  const { list } = usePlayerList<PlayerTuple>(game, view?.day ?? null);
  const options = useMemo(() => list?.map(([id, name, from, to]): GuessOption => ({ id, name, teamId: null, team: yearsText(from, to) })) ?? null, [list]);
  const [selected, setSelected] = useState<number | null>(null);
  const [pending, setPending] = useState<{ cell: number; option: GuessOption } | null>(null);
  const said = useMemo(() => new Set(view?.cells.flatMap((c) => (c ? [c.id] : [])) ?? []), [view]);
  const finished = view?.finished ?? false;
  // La casilla elegida, si sigue libre
  const cell = selected !== null && view && !view.cells[selected] ? selected : null;

  const guess = async (option: GuessOption) => {
    if (!view || finished || cell === null) return;
    setPending({ cell, option });
    const next = await run.move({ action: "guess", index: view.used, player: option.id, cell });
    setPending(null);
    if (next) setSelected(null);
  };

  return (
    <GameFrame
      game={game}
      hud={[
        { label: "Casillas", value: view ? `${view.score}/${CELLS}` : " ", tone: "orange" },
        { label: "Rareza", value: view?.rarity != null ? `${PERCENT.format(view.rarity)} %` : "—" },
      ]}
      over={
        view?.finished ? (
          <RunOver
            game={game}
            result={view.rarity === null ? { score: view.score } : { score: view.score, tie: view.rarity }}
            record={run.record}
            top={run.top}
            starting={run.phase === "loading"}
            onAgain={() => {
              setSelected(null);
              void run.start();
            }}
          >
            <p className="text-sm text-px-mute">
              {view.rarity === null ? "Sin aciertos." : `Rareza media de tus aciertos: ${PERCENT.format(view.rarity)} % (menos es mejor).`}
              {view.jewels > 0 && ` ${view.jewels === 1 ? "Una joya" : `${view.jewels} joyas`}: aciertos que pone menos del ${Math.round(JEWEL_SHARE * 100)} % de la gente.`}
            </p>
          </RunOver>
        ) : null
      }
      failure={run.phase === "failed" ? run.error : null}
      onRetry={run.start}
      saves={run.saves}
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-start">
        <section aria-label="Tablero" className={pxPanel("p-3 md:p-4")}>
          <Board view={view} selected={cell} pending={pending} locked={finished || run.pending || pending !== null} onSelect={setSelected} />
          <p className="mt-3 text-xs leading-snug text-px-mute">
            Vale cualquier jugador de la historia que cumpla la fila y la columna en algún momento de su carrera (no hace falta que fuera con ese equipo). Cada jugador, una
            sola casilla; cada casilla, un intento.
          </p>
        </section>
        <div className="flex min-w-0 flex-col gap-3">
          {!finished && (
            <div className={pxPanel("p-3 md:p-4")}>
              <CellBrief view={view} cell={cell} />
              <div className="mt-3">
                <PlayerSearch
                  options={options}
                  said={said}
                  pending={pending !== null || run.pending}
                  disabled={!view || cell === null}
                  onPick={guess}
                  notice={run.notice}
                  label="¿Quién cumple las dos?"
                  placeholder={cell === null ? "Elige antes una casilla" : "Escribe un nombre…"}
                  hint="Jugadores de toda la historia: escribe el apellido."
                  nothing="Nadie con ese nombre en la historia de la NBA."
                  marks={false}
                />
              </div>
            </div>
          )}
          {view?.finished && view.top && <TopAnswers view={view} top={view.top} />}
        </div>
      </div>
    </GameFrame>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Tablero

function HeaderMark({ header, side }: { header: Header; side: "top" | "left" }) {
  if (header.kind === "team") {
    return (
      <div className={cn("flex min-w-0 flex-col items-center justify-center gap-1", side === "top" ? "pb-1.5" : "pr-1.5")}>
        <Image src={teamLogoUrl(header.id)} alt="" width={40} height={40} unoptimized className="size-8 md:size-10" />
        <span className="max-w-full truncate font-score text-[11px] font-bold text-px-ink">{header.abbr}</span>
      </div>
    );
  }
  return (
    <div className={cn("flex min-w-0 items-center", side === "top" ? "justify-center pb-1.5" : "pr-1.5")}>
      <span className="block w-full border-2 bg-px-bg px-1.5 py-1 text-[12px] font-bold uppercase leading-[1.1] md:text-[13px]" style={{ borderColor: CUADRICULA_COLOR }}>
        {header.label}
      </span>
    </div>
  );
}

function Board({
  view,
  selected,
  pending,
  locked,
  onSelect,
}: {
  view: GridView | null;
  selected: number | null;
  pending: { cell: number; option: GuessOption } | null;
  locked: boolean;
  onSelect: (cell: number) => void;
}) {
  return (
    <div className="mx-auto grid max-w-[34rem] grid-cols-[4.75rem_repeat(3,minmax(0,1fr))] gap-1.5 md:grid-cols-[6.25rem_repeat(3,minmax(0,1fr))] md:gap-2">
      <div aria-hidden />
      {Array.from({ length: SIZE }, (_, c) => (view ? <HeaderMark key={c} header={view.cols[c]} side="top" /> : <span key={c} className="h-14 animate-pulse bg-px-row md:h-16" />))}
      {Array.from({ length: SIZE }, (_, r) => (
        <Fragment key={r}>
          {view ? <HeaderMark header={view.rows[r]} side="left" /> : <span className="animate-pulse bg-px-row" />}
          {Array.from({ length: SIZE }, (_, c) => {
            const cell = cellIndex(r, c);
            return (
              <Cell
                key={c}
                cell={cell}
                question={view ? cellQuestion(view.rows[r], view.cols[c]) : ""}
                played={view?.cells[cell] ?? null}
                pending={pending?.cell === cell ? pending.option : null}
                selected={selected === cell}
                disabled={!view || locked || !!view.cells[cell]}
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
  played,
  pending,
  selected,
  disabled,
  onSelect,
}: {
  cell: number;
  question: string;
  played: CellView | null;
  pending: GuessOption | null;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  if (played) return <PlayedCell cell={played} question={question} />;
  if (pending) {
    return (
      <div className="flex aspect-square flex-col items-center justify-center gap-1 border-2 border-px-gold bg-px-bg p-1 text-center" aria-live="polite">
        <span className="size-8 animate-pulse bg-px-row" />
        <span className="w-full truncate font-score text-[11px] font-bold">{surname(pending.name)}</span>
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
        "group grid aspect-square place-items-center border-2 disabled:cursor-default",
        PX_FOCUS,
        selected ? "border-px-gold bg-[#2a2108] shadow-[3px_3px_0_#000]" : "border-px-line bg-px-bg enabled:hover:border-[#3b4a63]"
      )}
    >
      <span className={cn("font-pixel text-2xl leading-none", selected ? "text-px-gold" : "text-px-line group-enabled:group-hover:text-px-mute")}>+</span>
    </button>
  );
}

function PlayedCell({ cell, question }: { cell: CellView; question: string }) {
  return (
    <div
      role="img"
      aria-label={`${question}: ${cell.name}, ${cell.hit ? `acierto, lo pone el ${shareText(cell.share ?? 0)}${cell.jewel ? ", joya" : ""}` : "fallo"}`}
      className={cn(
        "relative flex aspect-square animate-in flex-col items-center justify-end overflow-hidden border-2 text-center shadow-[3px_3px_0_#000] zoom-in-90 duration-200 motion-reduce:animate-none",
        cell.hit ? "border-emerald-500 bg-emerald-950/60" : "border-red-500/80 bg-[#2a1014]"
      )}
    >
      {cell.hit ? (
        <>
          <div className="relative h-[58%] w-[85%]">
            <PlayerPhoto id={cell.id} alt="" fill sizes="120px" className="object-contain object-bottom" />
          </div>
          <span className="w-full truncate bg-black/80 px-1 pt-0.5 text-[11px] font-bold uppercase leading-tight md:text-[13px]">{surname(cell.name)}</span>
          <span className={cn("w-full bg-black/80 pb-0.5 font-score text-[10px] font-bold tabular-nums md:text-[11px]", cell.jewel ? "text-pink-300" : "text-emerald-400")}>
            {cell.jewel && "◆ "}
            {shareText(cell.share ?? 0)}
          </span>
        </>
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-1 p-1">
          <span aria-hidden className="font-pixel text-xl text-red-400">×</span>
          <span className="w-full truncate text-[11px] font-bold uppercase text-red-100/80 line-through md:text-[13px]">{surname(cell.name)}</span>
        </div>
      )}
    </div>
  );
}

function CellBrief({ view, cell }: { view: GridView | null; cell: number | null }) {
  if (!view || cell === null) {
    return (
      <div className="min-h-20">
        <BoardTitle>Casilla</BoardTitle>
        <p className="mt-1.5 text-[15px] text-px-mute">{view ? "Toca una casilla del tablero." : "Preparando el tablero…"}</p>
      </div>
    );
  }
  const row = view.rows[Math.floor(cell / SIZE)];
  const col = view.cols[cell % SIZE];
  const notes = [row, col].flatMap((h) => (h.kind === "team" ? (h.also ? [`${h.name}: también cuentan ${h.also}.`] : []) : [h.hint]));
  return (
    <div className="min-h-20">
      <BoardTitle detail={`${view.sizes[cell].toLocaleString("es-ES")} respuestas válidas`}>Casilla {cell + 1}</BoardTitle>
      <p className="mt-1 text-lg font-bold uppercase leading-tight md:text-xl">{cellQuestion(row, col)}</p>
      {notes.map((n) => (
        <p key={n} className="mt-1 text-[13px] leading-snug text-px-mute">
          {n}
        </p>
      ))}
    </div>
  );
}

/** Al acabar: lo más puesto en cada casilla (para saber a quién no se le ha ocurrido a nadie). */
function TopAnswers({ view, top }: { view: GridView; top: TopAnswer[][] }) {
  return (
    <section aria-labelledby="lo-mas-puesto" className={pxPanel()}>
      <div className="px-3 pb-2 pt-3 md:px-4">
        <BoardTitle id="lo-mas-puesto">Lo más puesto en cada casilla</BoardTitle>
      </div>
      <ol className="border-t-2 border-px-line">
        {top.map((answers, cell) => (
          <li key={cell} className="border-b-2 border-px-bg px-3 py-2 last:border-b-0 md:px-4">
            <p className="text-xs text-px-mute">{cellQuestion(view.rows[Math.floor(cell / SIZE)], view.cols[cell % SIZE])}</p>
            <p className="text-sm">
              {answers.length === 0 ? (
                <span className="text-px-mute">Aún nadie</span>
              ) : (
                answers.map((a, i) => (
                  <span key={a.id}>
                    {i > 0 && <span className="text-px-line"> · </span>}
                    {a.name}&nbsp;<span className="whitespace-nowrap font-score text-xs text-px-mute">{shareText(a.share)}</span>
                  </span>
                ))
              )}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}
