"use client";

import Image from "next/image";
import Link from "next/link";
import { Fragment, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, Gem, X } from "lucide-react";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import {
  CELLS,
  cellIndex,
  cellQuestion,
  CUADRICULA_COLOR,
  HIT_POINTS,
  JEWEL_SHARE,
  FULL_BONUS,
  MAX_POINTS,
  shareText,
  SIZE,
  yearsText,
  type CellView,
  type Header,
  type PublicPuzzle,
  type RunView,
  type TopAnswer,
} from "@/lib/cuadricula";
import { CHALLENGE_HOUR, challengeTitle, formatCountdown, openRun, playedDays, resultsOfDay, streakOf, type ChallengeResult } from "@/lib/games";
import { recordResult, recordRun, useChallengeClock, useGamesProgress } from "@/lib/games-store";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { cn } from "@/lib/utils";
import { api, ApiError, errorText, postMove } from "./game-api";
import { PlayerGuessInput, type GuessOption } from "./PlayerGuessInput";
import { ShareDayButton } from "./ShareDayButton";
import { useGameBack } from "./liga/LeagueGate";

const API = "/api/juegos/3x3";
const GAME_ID = "3x3";

type Loaded = { puzzle: PublicPuzzle; run: string | null; view: RunView | null };

const loadPuzzle = (run: string | null) =>
  api<{ puzzle: PublicPuzzle; run?: string | null; view?: RunView | null }>(run ? `${API}?run=${run}` : API, { cache: run ? "no-store" : "default" }).then(
    (data): Loaded => ({ puzzle: data.puzzle, run: data.run ?? null, view: data.view ?? null })
  );

const postGuess = (body: { run: string | null; day: string; index: number; cell: number; player: number }) =>
  postMove<{ run: string; view: RunView }>(API, { action: "guess", ...body });

type Option = GuessOption & { years: string };

/** "LeBron James" → "James"; "Gary Payton II" → "Payton II". */
function surname(name: string): string {
  const words = name.split(" ");
  if (words.length < 2) return name;
  const last = words.at(-1)!;
  return /^(Jr\.?|Sr\.?|I{2,3}|IV)$/i.test(last) && words.length > 2 ? `${words.at(-2)} ${last}` : last;
}

/**
 * 3×3 (Tarea 8.10): un tablero de franquicias y logros igual para todos, con 9 intentos (uno por casilla). El servidor
 * corrige cada respuesta, congela su rareza y lleva los puntos: aquí solo se pinta lo que devuelve. La partida se guarda
 * por su número en el dispositivo para seguirla al volver. Nada depende de partidos: igual en los tres niveles.
 */
export function Cuadricula() {
  const back = useGameBack();
  const progress = useGamesProgress();
  const clock = useChallengeClock();
  const [data, setData] = useState<Loaded | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [pending, setPending] = useState<{ cell: number; option: Option } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const busy = useRef(false);
  const requested = useRef<string | null>(null);

  const day = clock?.day ?? null;
  const today = progress && day ? resultsOfDay(progress, day) : null;
  const doneToday = today?.find((r) => r.game === GAME_ID) ?? null;
  const view = data?.view ?? null;
  const used = useMemo(() => new Set(view?.cells.flatMap((c) => (c ? [c.id] : [])) ?? []), [view]);
  const options = useMemo<Option[] | null>(
    () => data?.puzzle.players.map(([id, name, from, to]) => ({ id, name, teamId: null, team: yearsText(from, to), years: yearsText(from, to) })) ?? null,
    [data]
  );

  /** La primera casilla libre (o ninguna si ya está todo jugado). */
  const firstFree = (v: RunView | null) => {
    const i = v ? v.cells.findIndex((c) => c === null) : 0;
    return v?.finished || i < 0 ? null : i;
  };

  /** Lo que dijo el servidor: si ha acabado, se apunta (solo cuenta el primero de cada día). */
  function show(next: Loaded) {
    setData(next);
    setFailure(null);
    setSelected((current) => (current !== null && next.view?.cells[current] == null && !next.view?.finished ? current : firstFree(next.view)));
    const summary = next.view?.summary;
    if (next.view && summary) recordResult({ day: next.view.day, game: GAME_ID, points: summary.points, rows: summary.rows, receipt: summary.receipt });
  }

  function load(forDay: string) {
    requested.current = forDay;
    const run = progress ? openRun(progress, GAME_ID, forDay) : null;
    loadPuzzle(run)
      .then((loaded) => requested.current === forDay && show(loaded))
      .catch((error) => requested.current === forDay && setFailure(errorText(error)));
  }

  // Al saber el día, el reto; a las 7:00, si la página sigue abierta, el nuevo (nunca encima de un tablero jugado)
  const onDay = useEffectEvent((forDay: string) => {
    if (requested.current !== forDay && !data?.view) load(forDay);
  });
  useEffect(() => {
    if (day && progress !== null) onDay(day);
  }, [day, progress]);

  function retry() {
    if (!day) return;
    setFailure(null);
    load(day);
  }

  function guess(option: Option) {
    if (!data || selected === null || busy.current || data.view?.finished) return;
    busy.current = true;
    const cell = selected;
    setPending({ cell, option });
    setNotice(null);
    const { puzzle, run } = data;
    postGuess({ run, day: puzzle.day, index: data.view?.used ?? 0, cell, player: option.id })
      .then((answer) => {
        if (run === null) recordRun(GAME_ID, { day: answer.view.day, run: answer.run });
        show({ puzzle, run: answer.run, view: answer.view });
      })
      .catch((error) => {
        const code = error instanceof ApiError ? error.code : null;
        if (code === "new-day" && day) {
          setNotice("Ya hay tablero nuevo: este es el de hoy.");
          setData(null);
          load(day);
        } else if (code === "out-of-order" && run) {
          // Se siguió en otra pestaña: lo que diga el servidor
          loadPuzzle(run).then(show, () => setNotice(errorText(error)));
        } else {
          setNotice(errorText(error));
        }
      })
      .finally(() => {
        busy.current = false;
        setPending(null);
      });
  }

  const shareDay = view?.finished ? view.day : doneToday ? day : null;
  const shareResults = progress && shareDay ? resultsOfDay(progress, shareDay) : [];
  const puzzle = data?.puzzle ?? null;
  const playing = !failure && !view?.finished && !(doneToday && !view);

  return (
    <>
      <header className="flex items-end justify-between gap-3 border-b border-slate-800 px-4 pb-3 pt-4 md:px-8 md:pb-5 md:pt-10">
        <div className="min-w-0">
          <Link
            href={back.href}
            className="inline-flex items-center gap-1 font-display text-xs font-semibold uppercase tracking-[0.2em] text-orange-400 hover:text-orange-300 sm:tracking-[0.3em]"
          >
            <ArrowLeft aria-hidden className="size-3.5" />
            {back.label} · {challengeTitle(day)}
          </Link>
          <h1 className="font-display text-4xl font-extrabold uppercase leading-none text-white md:text-6xl">
            3×3 <span className="align-middle text-base font-bold tracking-wide text-slate-300 md:text-xl">· Franquicias y logros</span>
          </h1>
        </div>
        {progress && shareDay && shareResults.length > 0 && (
          <ShareDayButton day={shareDay} results={shareResults} streakDays={streakOf(playedDays(progress), shareDay).days} />
        )}
      </header>

      <StatusStrip view={view} done={doneToday} known={data !== null} />

      <div className="grid md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:divide-x md:divide-slate-800">
        <section aria-label="El tablero" className="border-b border-slate-800 px-4 py-4 md:px-8 md:py-6">
          <Board
            puzzle={puzzle}
            view={view}
            selected={playing ? selected : null}
            pending={pending}
            onSelect={(cell) => {
              setSelected(cell);
              setNotice(null);
            }}
          />
        </section>

        <div className="min-w-0 border-b border-slate-800">
          {failure ? (
            <div className="px-4 py-6 md:px-8">
              <p className="text-sm text-red-300">{failure}</p>
              <button
                type="button"
                onClick={retry}
                className="mt-3 inline-flex h-11.5 items-center bg-slate-900 px-4 font-display text-lg font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-slate-700 outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-orange-400 md:h-11"
              >
                Reintentar
              </button>
            </div>
          ) : view?.finished && view.summary ? (
            <Result view={view} puzzle={puzzle!} nextIn={clock ? clock.next - clock.now : null} />
          ) : doneToday && !view ? (
            <DoneElsewhere result={doneToday} nextIn={clock ? clock.next - clock.now : null} />
          ) : (
            <>
              <CellBrief puzzle={puzzle} cell={selected} />
              <PlayerGuessInput
                options={options}
                said={used}
                pending={pending !== null}
                onPick={guess}
                notice={notice}
                label="Tu respuesta"
                marks={false}
                placeholder={selected === null ? "Toca una casilla" : "Cualquier jugador de la historia"}
                hint="Un intento por casilla: si fallas, la casilla se pierde."
                nothing="Nadie con ese nombre en la historia de la NBA."
              />
            </>
          )}
          <HowToPlay />
        </div>
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Cómo va

function StatusStrip({ view, done, known }: { view: RunView | null; done: ChallengeResult | null; known: boolean }) {
  const used = view?.used ?? 0;
  const hits = view?.cells.filter((c) => c?.hit).length ?? 0;
  return (
    <div className="flex min-h-11 items-center gap-3 border-b border-slate-800 px-4 py-2 md:px-8">
      <ol className="flex gap-1" aria-label={`${used} de ${CELLS} intentos`}>
        {/* Una por casilla: verde los aciertos, gris los fallos */}
        {Array.from({ length: CELLS }, (_, i) => {
          const cell = view?.cells[i] ?? null;
          return <li key={i} className={cn("h-2 w-3 md:w-5", cell ? (cell.hit ? "bg-emerald-500" : "bg-slate-500") : "bg-slate-800")} />;
        })}
      </ol>
      <p className="min-w-0 flex-1 truncate font-display text-sm font-bold uppercase tracking-[0.15em] text-slate-300">
        {!known ? null : view?.finished && view.summary ? (
          <span className="text-emerald-400">
            {view.summary.hits} de {CELLS} · +{view.summary.points}
          </span>
        ) : done ? (
          <span className="text-emerald-400">
            Hecho hoy · {done.points}/{MAX_POINTS}
          </span>
        ) : (
          <>
            Quedan <span className="text-white tabular-nums">{CELLS - used}</span>
            <span className="text-slate-600"> · </span>
            <span className="text-orange-400 tabular-nums">{hits * HIT_POINTS + (hits === CELLS ? FULL_BONUS : 0)}</span> puntos
          </>
        )}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Tablero

function HeaderMark({ header, side }: { header: Header; side: "top" | "left" }) {
  if (header.kind === "team") {
    return (
      <div className={cn("flex min-w-0 items-center justify-center gap-1", side === "top" ? "flex-col pb-1.5" : "flex-col pr-1.5")}>
        <Image src={teamLogoUrl(header.id)} alt="" width={40} height={40} unoptimized className="size-8 md:size-10" />
        <span className="max-w-full truncate font-display text-xs font-bold uppercase tracking-wide text-slate-200 md:text-sm">{header.name}</span>
      </div>
    );
  }
  return (
    <div className={cn("flex min-w-0 items-center", side === "top" ? "justify-center pb-1.5" : "pr-1.5")}>
      <span
        className="block w-full border-l-[3px] bg-pink-400/10 px-1.5 py-1 font-display text-[0.8rem] font-extrabold uppercase leading-[1.05] text-white md:px-2 md:text-base"
        style={{ borderColor: CUADRICULA_COLOR }}
      >
        {header.label}
      </span>
    </div>
  );
}

function Board({
  puzzle,
  view,
  selected,
  pending,
  onSelect,
}: {
  puzzle: PublicPuzzle | null;
  view: RunView | null;
  selected: number | null;
  pending: { cell: number; option: Option } | null;
  onSelect: (cell: number) => void;
}) {
  return (
    <div className="mx-auto grid max-w-[34rem] grid-cols-[4.75rem_repeat(3,minmax(0,1fr))] gap-1 md:grid-cols-[6.5rem_repeat(3,minmax(0,1fr))] md:gap-1.5">
      <div aria-hidden />
      {Array.from({ length: SIZE }, (_, c) =>
        puzzle ? <HeaderMark key={c} header={puzzle.cols[c]} side="top" /> : <span key={c} className="h-14 animate-pulse bg-slate-900/60 md:h-16" />
      )}
      {Array.from({ length: SIZE }, (_, r) => (
        <Fragment key={r}>
          {puzzle ? <HeaderMark header={puzzle.rows[r]} side="left" /> : <span className="animate-pulse bg-slate-900/60" />}
          {Array.from({ length: SIZE }, (_, c) => {
            const cell = cellIndex(r, c);
            return (
              <Cell
                key={c}
                cell={cell}
                question={puzzle ? cellQuestion(puzzle.rows[r], puzzle.cols[c]) : ""}
                view={view?.cells[cell] ?? null}
                pending={pending?.cell === cell ? pending.option : null}
                selected={selected === cell}
                disabled={!puzzle || !!view?.finished || !!view?.cells[cell] || selected === null}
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
  pending: Option | null;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}) {
  if (view) return <PlayedCell cell={view} question={question} />;
  if (pending) {
    return (
      <div className="flex aspect-square flex-col items-center justify-center gap-1 bg-slate-800 p-1 text-center ring-2 ring-inset ring-orange-500" aria-live="polite">
        <span className="size-8 animate-pulse bg-slate-700" />
        <span className="w-full truncate font-display text-xs font-bold uppercase text-slate-300">{surname(pending.name)}</span>
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled && !selected}
      aria-pressed={selected}
      aria-label={`Casilla ${cell + 1}: ${question}`}
      className={cn(
        "group flex aspect-square items-center justify-center bg-slate-900 outline-none ring-1 ring-inset ring-slate-800 transition-colors focus-visible:ring-2 focus-visible:ring-orange-400",
        selected ? "bg-orange-500/10 ring-2 ring-orange-500" : "hover:bg-slate-800/80"
      )}
    >
      <span className={cn("font-display text-3xl font-light leading-none", selected ? "text-orange-400" : "text-slate-700 group-hover:text-slate-500")}>+</span>
    </button>
  );
}

function PlayedCell({ cell, question }: { cell: CellView; question: string }) {
  return (
    <div
      role="img"
      aria-label={`${question}: ${cell.name}, ${cell.hit ? `acierto, lo pone el ${shareText(cell.share ?? 0)}${cell.jewel ? ", joya" : ""}` : "fallo"}`}
      className={cn(
        "relative flex aspect-square flex-col items-center justify-end overflow-hidden text-center animate-in fade-in zoom-in-95 duration-300 motion-reduce:animate-none",
        cell.hit ? "bg-emerald-500/15 ring-1 ring-inset ring-emerald-500/60" : "bg-red-500/10 ring-1 ring-inset ring-red-500/40"
      )}
    >
      {cell.hit ? (
        <>
          <div className="relative h-[58%] w-[85%]">
            <PlayerPhoto id={cell.id} alt="" fill sizes="120px" className="object-contain object-bottom" />
          </div>
          <span className="w-full truncate bg-slate-950/80 px-1 pt-0.5 font-display text-xs font-bold uppercase leading-tight text-white md:text-sm">{surname(cell.name)}</span>
          <span className={cn("flex w-full items-center justify-center gap-0.5 bg-slate-950/80 pb-0.5 text-[0.7rem] font-semibold tabular-nums md:text-xs", cell.jewel ? "text-pink-300" : "text-emerald-300")}>
            {cell.jewel && <Gem aria-hidden className="size-3" />}
            {shareText(cell.share ?? 0)}
          </span>
        </>
      ) : (
        <div className="flex size-full flex-col items-center justify-center gap-1 p-1">
          <X aria-hidden className="size-6 text-red-400" strokeWidth={3} />
          <span className="w-full truncate font-display text-xs font-bold uppercase text-red-200/80 line-through md:text-sm">{surname(cell.name)}</span>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// La casilla elegida

function CellBrief({ puzzle, cell }: { puzzle: PublicPuzzle | null; cell: number | null }) {
  if (!puzzle || cell === null) {
    return (
      <div className="min-h-24 px-4 pt-4 md:px-8 md:pt-6">
        <p className="font-display text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">Casilla</p>
        <p className="mt-1 text-base text-slate-400">{puzzle ? "Toca una casilla del tablero." : "Cargando el tablero…"}</p>
      </div>
    );
  }
  const row = puzzle.rows[Math.floor(cell / SIZE)];
  const col = puzzle.cols[cell % SIZE];
  const notes = [row, col].flatMap((h) => (h.kind === "team" ? (h.also ? [`${h.name}: también cuentan ${h.also}.`] : []) : [h.hint]));
  return (
    <div className="min-h-24 px-4 pt-4 md:px-8 md:pt-6">
      <p className="font-display text-xs font-semibold uppercase tracking-[0.25em]" style={{ color: CUADRICULA_COLOR }}>
        Casilla {cell + 1} · {puzzle.sizes[cell].toLocaleString("es-ES")} respuestas válidas
      </p>
      <p className="mt-0.5 font-display text-2xl font-extrabold uppercase leading-tight text-white md:text-3xl">{cellQuestion(row, col)}</p>
      {notes.map((n) => (
        <p key={n} className="mt-1 text-sm leading-snug text-slate-400">
          {n}
        </p>
      ))}
    </div>
  );
}

function HowToPlay() {
  return (
    <section aria-label="Cómo se juega" className="border-t border-slate-800 px-4 py-3 text-sm leading-relaxed text-slate-400 md:px-8">
      <p>
        En cada casilla, un jugador de cualquier época que cumpla su fila y su columna, en cualquier momento de su carrera (no hace falta que fuera con ese
        equipo). Cada jugador vale para una sola casilla.
      </p>
      <p className="mt-1.5 flex flex-wrap items-center gap-x-1">
        <span className="font-semibold text-slate-300">{HIT_POINTS} punto por acierto</span> y {FULL_BONUS} más si haces las {CELLS}. Una
        <span className="inline-flex items-center gap-0.5 font-semibold text-pink-300">
          <Gem aria-hidden className="size-3.5" /> joya
        </span>
        es un acierto que pone menos del {Math.round(JEWEL_SHARE * 100)} % de la gente: no da puntos, pero presume. El porcentaje es la rareza: lo que pone la
        gente en esa casilla.
      </p>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Al acabar

function Result({ view, puzzle, nextIn }: { view: RunView; puzzle: PublicPuzzle; nextIn: number | null }) {
  const back = useGameBack();
  const summary = view.summary!;
  return (
    <section aria-label="Tu resultado">
      <div className="bg-gradient-to-r from-pink-400/15 to-transparent px-4 pb-3 pt-4 md:px-8 md:pt-6">
        <p className="flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wide text-emerald-400">
          <Check aria-hidden className="size-4" strokeWidth={3} />
          {summary.hits === CELLS ? "¡Tablero completo!" : `${summary.hits} de ${CELLS} casillas`}
          {summary.jewels > 0 && (
            <span className="ml-1 inline-flex items-center gap-1 text-pink-300">
              · <Gem aria-hidden className="size-4" /> {summary.jewels} {summary.jewels === 1 ? "joya" : "joyas"}
            </span>
          )}
        </p>
        <p className="font-display uppercase text-white">
          <span className="text-5xl font-extrabold leading-none tabular-nums">{summary.points}</span>
          <span className="ml-1 text-lg font-semibold text-slate-400">/{MAX_POINTS} puntos</span>
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
          <Link
            href={back.href}
            className="inline-flex h-11.5 items-center bg-orange-500 px-4 font-display text-lg font-bold uppercase tracking-wide text-slate-950 outline-none transition-colors hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300 md:h-11"
          >
            {back.done}
          </Link>
          <p className="text-sm text-slate-400">
            Tablero nuevo a las {CHALLENGE_HOUR}:00{nextIn !== null && <> (en {formatCountdown(nextIn)})</>}. Comparte tu resultado: va sin nombres.
          </p>
        </div>
      </div>
      {view.top && <TopAnswers puzzle={puzzle} top={view.top} />}
    </section>
  );
}

/** Lo más puesto en cada casilla: para saber a quién no se le ha ocurrido a nadie. */
function TopAnswers({ puzzle, top }: { puzzle: PublicPuzzle; top: TopAnswer[][] }) {
  return (
    <details className="group border-t border-slate-800">
      <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-display text-base font-bold uppercase tracking-wide text-white outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8 [&::-webkit-details-marker]:hidden">
        Lo más puesto en cada casilla
        <span className="text-slate-400 transition-transform group-open:rotate-180" aria-hidden>
          ▾
        </span>
      </summary>
      <ol className="divide-y divide-slate-800/70 border-t border-slate-800">
        {top.map((answers, cell) => (
          <li key={cell} className="px-4 py-2 md:px-8">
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

/** Ya jugado hoy, pero la partida no está (otro dispositivo o se borró): el resultado guardado. */
function DoneElsewhere({ result, nextIn }: { result: ChallengeResult; nextIn: number | null }) {
  return (
    <>
      <section aria-label="Tu resultado" className="bg-gradient-to-r from-pink-400/12 to-transparent px-4 py-4 md:px-8 md:py-6">
        <p className="flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wide text-emerald-400">
          <Check aria-hidden className="size-4" /> Hecho hoy
        </p>
        <p className="font-display uppercase text-white">
          <span className="text-5xl font-extrabold leading-none tabular-nums">{result.points}</span>
          <span className="ml-1 text-lg font-semibold text-slate-400">/{MAX_POINTS} puntos</span>
        </p>
        <div className="mt-3 grid w-fit gap-1" role="img" aria-label="Tu tablero">
          {result.rows.map((row, i) => (
            <span key={i} className="flex gap-1">
              {[...row].map((m, j) => (
                <span key={j} className={cn("size-5", m === "o" ? "bg-emerald-500" : "bg-red-500/60")} />
              ))}
            </span>
          ))}
        </div>
        <p className="mt-3 text-sm text-slate-400">
          Tablero nuevo a las {CHALLENGE_HOUR}:00{nextIn !== null && <> (en {formatCountdown(nextIn)})</>}.
        </p>
      </section>
    </>
  );
}
