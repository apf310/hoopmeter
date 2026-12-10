"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { m } from "framer-motion";
import { ChevronRight, RotateCcw, X } from "lucide-react";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import { clueText as radarClue, type PublicSuspect } from "@/lib/adivina";
import { seasonStart, type CareerSuspect } from "@/lib/carrera";
import { CHALLENGE_HOUR, formatCountdown, openRun, playedDays, resultsOfDay, streakOf } from "@/lib/games";
import { formatWeekday } from "@/lib/game-day";
import { recordResult, recordRun, useChallengeClock, useGamesProgress } from "@/lib/games-store";
import { formatSeconds } from "@/lib/mas-o-menos";
import { teamLogoUrl } from "@/lib/nba-cdn";
import {
  entryOfDay,
  formatPoints,
  GRID_CELLS,
  guessPoints,
  LIGAS,
  ligaIndexOf,
  MAS_QUESTIONS,
  MIN_SCORING_HITS,
  puntosOf,
  RETO_GAME_INFO,
  RETO_GUESSES,
  RETO_ID,
  retoShareText,
  SCALE_TEXT,
  signedPoints,
  type RetoGame,
} from "@/lib/reto";
import type { RetoPublic, RetoSummary, RetoView } from "@/lib/reto-game";
import { playerPath } from "@/lib/routes";
import { clueText as tiroClue } from "@/lib/tiro-ciego";
import { cn } from "@/lib/utils";
import { ArcadeHeader, CheckGem } from "./arcade/ArcadeHeader";
import { RewardModal } from "./arcade/RewardModal";
import { arcadeButton, arcadeKicker, arcadePanel } from "./arcade/ui";
import { useShake } from "./arcade/use-shake";
import { api, ApiError, attemptText, errorText, postMove } from "./game-api";
import { LeagueBar } from "./liga/LeagueBar";
import { BallIcon } from "./liga/LigaArt";
import { PlayerGuessInput, teamText } from "./PlayerGuessInput";
import { CareerTable, CarreraClues, CarreraGuesses } from "./reto/CarreraBoard";
import { CellBrief, GridBoard, GridHowTo, gridOptions, TopAnswers, type GridOption } from "./reto/CuadriculaBoard";
import { GameArt } from "./reto/GameArt";
import { MasGame } from "./reto/MasGame";
import { RadarGuesses, RadarLegend, RadarPanel } from "./reto/RadarBoard";
import { ClueGrid, MapPanel, TiroGuesses } from "./reto/TiroBoard";
import { ShareDayButton } from "./ShareDayButton";

const API = "/api/juegos/reto";

type Loaded = { puzzle: RetoPublic; run: string | null; view: RetoView | null };
type Played = { run: string; view: RetoView };
/** Lo que se está comprobando: un jugador (en el 3×3, en su casilla) o ver los equipos (Carrera). */
type Pending = { kind: "guess"; option: PublicSuspect | CareerSuspect | GridOption; cell: number | null } | { kind: "teams" };

const loadReto = (run: string | null) =>
  api<{ puzzle: RetoPublic; run?: string | null; view?: RetoView | null }>(run ? `${API}?run=${run}` : API, { cache: run ? "no-store" : "default" }).then(
    (data): Loaded => ({ puzzle: data.puzzle, run: data.run ?? null, view: data.view ?? null })
  );

/** El número de la jugada que toca (lo comprueba el servidor: una repetida devuelve lo que contó). */
function nextIndex(view: RetoView | null): number {
  if (!view) return 0;
  switch (view.game) {
    case "radar":
    case "tiro":
      return view.board.guesses.length;
    case "carrera":
      return view.board.step;
    case "3x3":
      return view.board.used;
    case "mas-o-menos":
      return view.board.answered;
  }
}

/** Intentos dichos en los de adivinar (las pistas y los intentos que ya había al abrir no se animan). */
const guessCount = (view: RetoView | null): number =>
  view && (view.game === "radar" || view.game === "tiro" || view.game === "carrera") ? view.board.guesses.length : 0;

/** En el 3×3, la casilla elegida si sigue libre; si no, la primera libre (ninguna al acabar). */
function freeCell(view: RetoView | null, current: number | null): number | null {
  if (view?.game !== "3x3") return view ? null : 0;
  if (view.finished) return null;
  if (current !== null && view.board.cells[current] == null) return current;
  const i = view.board.cells.findIndex((c) => c === null);
  return i < 0 ? null : i;
}

/**
 * El Reto del día (Tareas 8.13 y 8.17; rediseño arcade): cada día uno de los cinco juegos (radar, mapa de tiro,
 * ¿Más o menos?, Carrera oculta o 3×3), igual para todos y con la misma escala de puntos, que se ve desde el principio.
 * El juego, el jugador o el tablero, el número de jugada y los puntos los decide el servidor; aquí solo se pinta lo que
 * devuelve. Fallar hace vibrar lo que se juega; al acabar bien, confeti y la recompensa contando; al cerrarla (o al
 * fallar), lo que da y el balón moviéndose por la barra de tu liga. Nada depende de partidos: igual en los tres niveles.
 */
export function Reto() {
  const progress = useGamesProgress();
  const clock = useChallengeClock();
  const [data, setData] = useState<Loaded | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** 3×3: la casilla elegida. */
  const [selected, setSelected] = useState<number | null>(0);
  /** Se acaba de terminar aquí (no al volver a una partida acabada): entonces el balón se mueve. */
  const [justFinished, setJustFinished] = useState(false);
  /** La recompensa de acabar bien, abierta: el balón espera a que se cierre. */
  const [reward, setReward] = useState(false);
  /** Intentos que ya había al abrir la partida: esos no se animan, solo los nuevos. */
  const [baseline, setBaseline] = useState<number | null>(null);
  const { controls: shakeControls, shake } = useShake();
  const busy = useRef(false);
  const requested = useRef<string | null>(null);

  const day = clock?.day ?? null;
  const doneToday = progress && day ? (resultsOfDay(progress, day).find((r) => r.game === RETO_ID) ?? null) : null;
  const view = data?.view ?? null;
  const puzzle = data?.puzzle ?? null;
  const game: RetoGame | null = puzzle?.game ?? null;
  const said = useMemo(() => {
    if (!view) return new Set<number>();
    if (view.game === "3x3") return new Set(view.board.cells.flatMap((c) => (c ? [c.id] : [])));
    if (view.game === "mas-o-menos") return new Set<number>();
    return new Set(view.board.guesses.map((g) => g.id));
  }, [view]);
  const options3x3 = useMemo(() => (puzzle?.game === "3x3" ? gridOptions(puzzle.grid) : null), [puzzle]);
  const puntos = useMemo(() => (progress ? puntosOf(progress.results) : null), [progress]);
  const entry = puntos && (view?.day ?? day) ? entryOfDay(puntos, (view?.day ?? day)!) : null;

  /** Lo que dijo el servidor: si ha acabado, se apunta (solo cuenta el primero de cada día). */
  function show(next: Loaded, fresh = false) {
    setData(next);
    setFailure(null);
    setSelected((current) => freeCell(next.view, current));
    if (!fresh) setBaseline(guessCount(next.view));
    const summary = next.view?.summary;
    if (next.view && summary) {
      if (fresh) {
        setJustFinished(true);
        if (summary.solved) setReward(true);
      }
      recordResult({ day: next.view.day, game: RETO_ID, points: summary.points, rows: summary.rows, receipt: summary.receipt });
    }
  }

  function load(forDay: string) {
    requested.current = forDay;
    const run = progress ? openRun(progress, RETO_ID, forDay) : null;
    loadReto(run)
      .then((loaded) => requested.current === forDay && show(loaded))
      .catch((error) => requested.current === forDay && setFailure(errorText(error)));
  }

  // Al saber el día, el Reto; a las 7:00, si la página sigue abierta, el nuevo (nunca encima de uno jugado)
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

  /** Una jugada en los de adivinar y el 3×3: decir un jugador (en el 3×3, en la casilla elegida) o ver los equipos. */
  function play(move: Pending) {
    if (!data || busy.current || data.view?.finished) return;
    const cell = move.kind === "guess" ? move.cell : null;
    if (data.puzzle.game === "3x3" && cell === null) return;
    busy.current = true;
    setPending(move);
    setNotice(null);
    const { puzzle: current, run } = data;
    const body =
      move.kind === "teams"
        ? { action: "teams", run, day: current.day, index: nextIndex(data.view) }
        : { action: "guess", run, day: current.day, index: nextIndex(data.view), player: move.option.id, ...(cell !== null ? { cell } : {}) };
    postMove<Played>(API, body)
      .then((answer) => {
        if (run === null) recordRun(RETO_ID, { day: answer.view.day, run: answer.run });
        show({ puzzle: current, run: answer.run, view: answer.view }, !data.view?.finished);
        if (move.kind === "guess" && missed(answer.view, cell)) shake();
      })
      .catch((error) => {
        const code = error instanceof ApiError ? error.code : null;
        if (code === "new-day" && day) {
          setNotice("Ya hay Reto nuevo: este es el de hoy.");
          setData(null);
          load(day);
        } else if (code === "out-of-order" && run) {
          // Se siguió en otra pestaña: lo que diga el servidor
          loadReto(run).then((loaded) => show(loaded), () => setNotice(errorText(error)));
        } else {
          setNotice(errorText(error));
        }
      })
      .finally(() => {
        busy.current = false;
        setPending(null);
      });
  }

  /** ¿Más o menos? juega por su cuenta (reloj y preguntas) y pasa aquí cada respuesta del servidor. */
  function onMasPlayed(played: Played, fresh: boolean) {
    if (!data) return;
    if (data.run === null) recordRun(RETO_ID, { day: played.view.day, run: played.run });
    show({ puzzle: data.puzzle, run: played.run, view: played.view }, fresh);
  }

  const playedElsewhere = doneToday !== null && !view;
  const nextIn = clock ? clock.next - clock.now : null;
  const streak = progress && day ? streakOf(playedDays(progress), day).days : 0;
  const summary = view?.summary ?? null;
  const finished = view?.finished ?? false;
  const animateFrom = baseline ?? Number.POSITIVE_INFINITY;
  // Mientras la recompensa está abierta, la barra se queda en los puntos de antes; al cerrarla, el balón se mueve
  const barFrom = justFinished && entry && !reward ? entry.before : null;
  const barTo = reward && entry ? entry.before : (entry?.after ?? puntos?.points ?? null);
  const info = game ? RETO_GAME_INFO[game] : null;

  const failurePanel = failure && (
    <div className={cn(arcadePanel({ tone: "ruby" }), "px-4 py-5")}>
      <p className="text-sm text-red-200">{failure}</p>
      <button type="button" onClick={retry} className={cn(arcadeButton({ tone: "slate", size: "sm" }), "mt-3")}>
        <RotateCcw aria-hidden />
        Reintentar
      </button>
    </div>
  );

  return (
    <>
      <ArcadeHeader
        back={{ href: "/juegos", label: <>Juegos{day ? ` · ${formatWeekday(day, "long")}` : ""}</> }}
        kicker="El Reto de hoy · igual para todos"
        title={
          <span className="flex items-center gap-3">
            {game && <GameArt game={game} className="size-12 shrink-0 drop-shadow-[0_6px_10px_rgb(0_0_0/0.6)] md:size-16" />}
            <span className={cn("min-w-0", (info?.name.length ?? 0) > 12 && "text-4xl md:text-6xl")}>{info?.name ?? "El Reto"}</span>
          </span>
        }
        sub={info?.how ?? ""}
        aside={
          summary && view && day === view.day ? (
            <ShareDayButton text={(url) => retoShareText({ day: view.day, game: view.game, rows: summary.rows, solved: summary.solved, streakDays: streak, url })} />
          ) : undefined
        }
      />

      <StatusStrip view={view} game={game} done={playedElsewhere} known={data !== null} />

      {finished && summary && view ? (
        <Reveal view={view} summary={summary} puzzle={puzzle} from={barFrom} to={barTo} delta={entry?.delta ?? null} nextIn={nextIn} />
      ) : playedElsewhere ? (
        <DoneElsewhere points={puntos?.points ?? null} delta={entry?.delta ?? null} rows={doneToday?.rows ?? []} nextIn={nextIn} />
      ) : null}

      {!playedElsewhere &&
        (!puzzle ? (
          <div className="grid gap-3 px-3 pt-3 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-start md:px-6">
            {failurePanel || (
              <>
                <div aria-hidden className={cn(arcadePanel({ tone: "royal" }), "h-80 animate-pulse md:h-96")} />
                <div aria-hidden className={cn(arcadePanel({ tone: "slate" }), "h-40 animate-pulse")} />
              </>
            )}
          </div>
        ) : puzzle.game === "mas-o-menos" ? (
          failurePanel ? (
            <div className="px-3 pt-3 md:px-6">{failurePanel}</div>
          ) : (
            <MasGame key={puzzle.day} day={puzzle.day} run={data?.run ?? null} view={view?.game === "mas-o-menos" ? view : null} onPlayed={onMasPlayed} />
          )
        ) : puzzle.game === "3x3" ? (
          <div className="grid gap-3 px-3 pt-3 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-start md:px-6">
            <m.section aria-label="El tablero" className={cn(arcadePanel({ tone: "royal" }), "px-2 py-3 md:px-4 md:py-5")} animate={shakeControls}>
              <GridBoard
                puzzle={puzzle.grid}
                cells={view?.game === "3x3" ? view.board.cells : null}
                selected={finished || failure ? null : selected}
                pending={pending?.kind === "guess" && pending.cell !== null ? { cell: pending.cell, option: pending.option as GridOption } : null}
                locked={finished || failure !== null}
                onSelect={(cell) => {
                  setSelected(cell);
                  setNotice(null);
                }}
              />
            </m.section>
            <div className="grid min-w-0 gap-3">
              {failurePanel ||
                (!finished && (
                  <div className={cn(arcadePanel({ tone: "gold", clip: false }), "relative z-20")}>
                    <CellBrief puzzle={puzzle.grid} cell={selected} />
                    <PlayerGuessInput
                      options={options3x3}
                      said={said}
                      pending={pending !== null}
                      onPick={(option) => play({ kind: "guess", option, cell: selected })}
                      notice={notice}
                      label="Tu respuesta"
                      marks={false}
                      placeholder={selected === null ? "Toca una casilla" : "Un jugador de la historia"}
                      hint="Un intento por casilla: si fallas, la casilla se pierde."
                      nothing="Nadie con ese nombre en la historia de la NBA."
                    />
                  </div>
                ))}
              {finished && view?.game === "3x3" && view.board.top && <TopAnswers puzzle={puzzle.grid} top={view.board.top} />}
              <GridHowTo />
            </div>
          </div>
        ) : puzzle.game === "carrera" ? (
          <div className="grid gap-3 px-3 pt-3 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-start md:px-6">
            <section aria-labelledby="su-carrera" className={arcadePanel({ tone: "royal" })}>
              <CareerTable seasons={puzzle.carrera.seasons} current={puzzle.carrera.current} teams={view?.game === "carrera" ? view.board.teams : null} />
            </section>
            <m.div className="grid min-w-0 gap-3" animate={shakeControls}>
              <div className={arcadePanel({ tone: "slate" })}>
                <CarreraClues
                  clues={view?.game === "carrera" ? view.board.clues : []}
                  loading={false}
                  teams={view?.game === "carrera" ? view.board.teams : null}
                  animateFrom={animateFrom}
                  offer={
                    finished
                      ? null
                      : {
                          used: guessCount(view),
                          shown: view?.game === "carrera" && view.board.withTeams,
                          disabled: pending !== null,
                          loading: pending?.kind === "teams",
                          onConfirm: () => play({ kind: "teams" }),
                        }
                  }
                />
              </div>
              {failurePanel ||
                (!finished && (
                  <div className={cn(arcadePanel({ tone: "gold", clip: false }), "relative z-20")}>
                    <PlayerGuessInput
                      options={puzzle.carrera.suspects}
                      said={said}
                      pending={pending !== null}
                      onPick={(option) => play({ kind: "guess", option, cell: null })}
                      notice={notice}
                      placeholder="Un jugador o una leyenda"
                      hint="Cada fallo destapa una pista."
                      nothing="Nadie con dos temporadas o más con ese nombre."
                    />
                  </div>
                ))}
              {(guessCount(view) > 0 || pending?.kind === "guess") && (
                <CarreraGuesses
                  guesses={view?.game === "carrera" ? view.board.guesses : []}
                  pending={pending?.kind === "guess" ? (pending.option as CareerSuspect) : null}
                  animateFrom={animateFrom}
                />
              )}
            </m.div>
          </div>
        ) : (
          <div className="grid gap-3 px-3 pt-3 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-start md:px-6">
            <div className={arcadePanel({ tone: "royal" })}>
              {puzzle.game === "tiro" ? (
                <section aria-labelledby="su-mapa">
                  <MapPanel map={puzzle.tiro.map} />
                </section>
              ) : (
                <RadarPanel radar={puzzle.radar.radar} season={puzzle.radar.season} />
              )}
            </div>

            <m.div className="grid min-w-0 gap-3" animate={shakeControls}>
              {puzzle.game === "tiro" && (
                <div className={arcadePanel({ tone: "slate" })}>
                  <ClueGrid clues={view?.game === "tiro" ? view.board.clues : []} loading={false} animateFrom={animateFrom} />
                </div>
              )}
              {failurePanel ||
                (!finished && (
                  <div className={cn(arcadePanel({ tone: "gold", clip: false }), "relative z-20")}>
                    <PlayerGuessInput
                      options={puzzle.game === "radar" ? puzzle.radar.suspects : puzzle.tiro.suspects}
                      said={said}
                      pending={pending !== null}
                      onPick={(option) => play({ kind: "guess", option, cell: null })}
                      notice={notice}
                      placeholder="Escribe un jugador en activo"
                      hint={puzzle.game === "tiro" ? "Cada fallo destapa una pista." : "Cada intento destapa cinco pistas."}
                      nothing="Ningún jugador en activo con ese nombre."
                    />
                  </div>
                ))}
              {puzzle.game === "radar" ? (
                <>
                  {(guessCount(view) > 0 || pending?.kind === "guess") && (
                    <RadarGuesses
                      guesses={view?.game === "radar" ? view.board.guesses : []}
                      pending={pending?.kind === "guess" ? (pending.option as PublicSuspect) : null}
                      animateFrom={animateFrom}
                    />
                  )}
                  <RadarLegend />
                </>
              ) : (
                (guessCount(view) > 0 || pending?.kind === "guess") && (
                  <TiroGuesses
                    guesses={view?.game === "tiro" ? view.board.guesses : []}
                    pending={pending?.kind === "guess" ? (pending.option as PublicSuspect) : null}
                    animateFrom={animateFrom}
                  />
                )
              )}
            </m.div>
          </div>
        ))}

      {reward && summary?.solved && (
        <RewardModal
          points={summary.points}
          title={rewardTitle(summary)}
          art={<GameArt game={summary.game} className="size-36 drop-shadow-[0_14px_24px_rgb(0_0_0/0.7)] md:size-44" />}
          detail={summaryLine(summary)}
          color={RETO_GAME_INFO[summary.game].color}
          onClose={() => setReward(false)}
        />
      )}
    </>
  );
}

/** Fallo en la jugada que se acaba de hacer: el último intento o la casilla jugada. */
function missed(view: RetoView, cell: number | null): boolean {
  if (view.game === "3x3") return cell !== null && view.board.cells[cell]?.hit === false;
  if (view.game === "mas-o-menos") return false;
  return view.board.guesses.at(-1)?.hit === false;
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function rewardTitle(summary: RetoSummary): string {
  if (summary.game === "mas-o-menos") return `${summary.hits} de ${MAS_QUESTIONS}`;
  if (summary.game === "3x3") return summary.hits === GRID_CELLS ? "¡Tablero completo!" : `${summary.hits} de ${GRID_CELLS} casillas`;
  return `¡Acertado ${attemptText(summary.attempts)}!`;
}

/** Cómo ha ido, en una línea: "A la 2.ª: +18", "7 de 10 aciertos · 23,4 s pensando", "6 de 9 casillas · 1 joya". */
function summaryLine(summary: RetoSummary): string {
  if (summary.game === "mas-o-menos") return `${summary.hits} de ${MAS_QUESTIONS} aciertos · ${formatSeconds(summary.ms)} pensando`;
  if (summary.game === "3x3") {
    return `${summary.hits} de ${GRID_CELLS} casillas${summary.jewels > 0 ? ` · ${summary.jewels} ${summary.jewels === 1 ? "joya" : "joyas"}` : ""}`;
  }
  if (!summary.solved) return `Sin acertar en ${RETO_GUESSES}`;
  return `${capitalize(attemptText(summary.attempts))}: +${summary.points}${summary.withTeams ? " (la mitad, con sus equipos a la vista)" : ""}`;
}

// ---------------------------------------------------------------------------------------------------------
// Cómo va: intentos, preguntas o casillas, y lo que vale acertar ahora (la escala es pública)

function StatusStrip({ view, game, done, known }: { view: RetoView | null; game: RetoGame | null; done: boolean; known: boolean }) {
  const finished = view?.finished ?? done;
  return (
    <div className="px-3 md:px-6">
      <div className={cn(arcadePanel({ tone: "slate", shape: "tight" }), "flex min-h-14 items-center gap-3 px-3 py-2 md:px-4")}>
        {game === "mas-o-menos" || game === "3x3" ? (
          <Marks view={view} game={game} />
        ) : (
          <GuessBalls view={view} finished={finished} known={known && game !== null} />
        )}
        <p className="arcade-text min-w-0 flex-1 truncate text-right font-display text-sm font-extrabold uppercase tracking-[0.12em] text-slate-200 md:text-base">
          {!known || !game ? null : finished ? <span className="text-slate-300">Reto hecho</span> : <StatusText view={view} game={game} />}
        </p>
      </div>
    </div>
  );
}

function StatusText({ view, game }: { view: RetoView | null; game: RetoGame }) {
  if (game === "mas-o-menos") {
    const board = view?.game === "mas-o-menos" ? view.board : null;
    return (
      <>
        <span className="text-amber-300 tabular-nums">{board?.hits ?? 0}</span> {board?.hits === 1 ? "acierto" : "aciertos"}
        <span className="hidden text-slate-400 sm:inline"> · {MIN_SCORING_HITS} para puntuar</span>
      </>
    );
  }
  if (game === "3x3") {
    const cells = view?.game === "3x3" ? view.board.cells : [];
    const hits = cells.filter((c) => c?.hit).length;
    const left = GRID_CELLS - cells.filter(Boolean).length;
    return (
      <>
        Quedan <span className="text-amber-300 tabular-nums">{left}</span>
        <span className="hidden text-slate-400 sm:inline"> · {hits} {hits === 1 ? "acierto" : "aciertos"}</span>
      </>
    );
  }
  const used = guessCount(view);
  const withTeams = view?.game === "carrera" && view.board.withTeams;
  return (
    <>
      <span className="hidden sm:inline">Intento </span>
      <span className="text-amber-300 tabular-nums">{used + 1}</span>/{RETO_GUESSES}
      <span className="text-slate-400">
        {" "}
        · <span className="hidden sm:inline">vale </span>
        <span className="text-emerald-300">+{guessPoints(used + 1, true, withTeams)}</span>
      </span>
    </>
  );
}

/** Los 6 intentos como balones: el que toca bota; los fallados, en rojo. */
function GuessBalls({ view, finished, known }: { view: RetoView | null; finished: boolean; known: boolean }) {
  const guesses = view && view.game !== "3x3" && view.game !== "mas-o-menos" ? view.board.guesses : [];
  const used = guesses.length;
  return (
    <ol className="flex gap-1.5" aria-label={`${used} de ${RETO_GUESSES} intentos`}>
      {Array.from({ length: RETO_GUESSES }, (_, i) => {
        const guess = guesses[i];
        const current = !guess && i === used && !finished && known;
        return (
          <li key={i} className="grid size-7 place-items-center md:size-8">
            {guess ? (
              guess.hit ? (
                <CheckGem solved className="size-7 md:size-8 [&_svg]:size-4.5" />
              ) : (
                <m.span
                  initial={i >= used - 1 ? { scale: 1.5, opacity: 0 } : false}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 14 }}
                  className="grid size-7 place-items-center rounded-full border-2 border-red-950 bg-gradient-to-b from-red-400 to-red-700 shadow-[inset_0_2px_0_rgb(255_255_255/0.35),0_2px_0_rgb(0_0_0/0.5)] md:size-8"
                >
                  <X aria-hidden className="size-4 text-white drop-shadow-[0_1px_0_rgb(0_0_0/0.5)]" strokeWidth={4} />
                </m.span>
              )
            ) : current ? (
              <m.span animate={{ y: [0, -5, 0] }} transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}>
                <BallIcon className="size-7 drop-shadow-[0_3px_3px_rgb(0_0_0/0.6)] md:size-8" />
              </m.span>
            ) : (
              <span className="arcade-well size-6 rounded-full md:size-7" />
            )}
          </li>
        );
      })}
    </ol>
  );
}

/** ¿Más o menos? (10 preguntas) y 3×3 (9 casillas): una marca por jugada, verde acierto y roja fallo. */
function Marks({ view, game }: { view: RetoView | null; game: "mas-o-menos" | "3x3" }) {
  const total = game === "mas-o-menos" ? MAS_QUESTIONS : GRID_CELLS;
  const marks: (boolean | null)[] =
    view?.game === "mas-o-menos"
      ? Array.from({ length: total }, (_, i) => (view.board.marks[i] === undefined ? null : view.board.marks[i] === "o"))
      : view?.game === "3x3"
        ? view.board.cells.map((c) => (c ? c.hit : null))
        : Array.from({ length: total }, () => null);
  const played = marks.filter((x) => x !== null).length;
  return (
    <ol className="flex gap-1" aria-label={`${played} de ${total} ${game === "3x3" ? "casillas" : "preguntas"}`}>
      {marks.map((hit, i) => (
        <li
          key={i}
          className={cn(
            "size-3.5 rounded-full border md:size-4",
            hit === null ? "arcade-well border-transparent" : hit ? "border-emerald-900 bg-gradient-to-b from-emerald-300 to-emerald-600" : "border-red-950 bg-gradient-to-b from-red-400 to-red-700"
          )}
        />
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Al acabar: quién era (en los de adivinar), lo que da y el balón por la barra

type AnswerLine = { id: number; name: string; teamId: number | null; detail: string };

function answerLine(view: RetoView, puzzle: RetoPublic | null): AnswerLine | null {
  if (view.game === "radar") {
    const a = view.board.answer;
    if (!a) return null;
    const detail = [a.team, radarClue("conf", a), radarClue("pos", a), a.age !== null ? `${a.age} años` : null, radarClue("height", a)].filter((x) => x && x !== "–").join(" · ");
    return { id: a.id, name: a.name, teamId: a.teamId, detail };
  }
  if (view.game === "tiro") {
    const a = view.board.answer;
    if (!a) return null;
    const detail = [a.team, tiroClue("pos", a.profile), tiroClue("age", a.profile), tiroClue("salary", a.profile)].filter((x) => x && x !== "–").join(" · ");
    return { id: a.id, name: a.name, teamId: a.teamId, detail };
  }
  if (view.game === "carrera" && puzzle?.game === "carrera") {
    const a = view.board.answer;
    const seasons = puzzle.carrera.seasons;
    if (!a || seasons.length === 0) return null;
    // "1984-2003": del año en que empezó su primera temporada al año en que acabó la última; si sigue, "desde 2017"
    const from = seasonStart(seasons[0].season);
    const last = seasons.at(-1)!.season;
    const span = last === puzzle.carrera.current ? `desde ${from}` : `${from}-${(seasonStart(last) ?? 0) + 1}`;
    return { id: a.id, name: a.name, teamId: a.teamId, detail: [teamText(a), `${seasons.length} temporadas`, span].join(" · ") };
  }
  return null;
}

function Reveal({
  view,
  summary,
  puzzle,
  from,
  to,
  delta,
  nextIn,
}: {
  view: RetoView;
  summary: RetoSummary;
  puzzle: RetoPublic | null;
  from: number | null;
  to: number | null;
  delta: number | null;
  nextIn: number | null;
}) {
  const answer = answerLine(view, puzzle);
  const ligaBefore = from !== null ? LIGAS[ligaIndexOf(from)] : to !== null && delta !== null ? LIGAS[ligaIndexOf(to - delta)] : null;
  const value = delta ?? summary.points;
  const counted = summary.game === "mas-o-menos" || summary.game === "3x3";
  // Sin bajar: el candado (Profesional) o ya en 0
  const failText = !ligaBefore
    ? "Sin puntos"
    : delta !== 0
      ? `Fallar en ${ligaBefore.name} resta ${ligaBefore.fail}`
      : ligaBefore.lock
        ? `El candado de ${ligaBefore.name} te sujeta`
        : `Fallar en ${ligaBefore.name} resta ${ligaBefore.fail}, pero de 0 no se baja`;
  return (
    <section aria-label="Tu resultado" className="pt-3">
      {answer && (
        <div className="px-3 md:px-6">
          <m.div
            className={cn(arcadePanel({ tone: view.solved ? "emerald" : "ruby" }), "relative")}
            initial={{ scale: 0.92, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
          >
            {answer.teamId !== null && (
              <Image src={teamLogoUrl(answer.teamId)} alt="" width={220} height={220} unoptimized className="pointer-events-none absolute -right-10 -top-6 size-[220px] max-w-none opacity-15" />
            )}
            <div className="relative flex items-end gap-3 px-3 pt-3 md:gap-5 md:px-5 md:pt-4">
              <div className="relative h-28 w-38 shrink-0 md:h-36 md:w-49">
                <PlayerPhoto id={answer.id} alt={answer.name} fill sizes="200px" priority className="object-contain object-bottom drop-shadow-[0_8px_12px_rgb(0_0_0/0.6)]" />
              </div>
              <div className="min-w-0 pb-3">
                <p className={cn(arcadeKicker, "arcade-text", view.solved ? "text-emerald-300" : "text-red-300")}>
                  {view.solved ? `¡Acertado ${attemptText(summary.attempts)}!` : "Era…"}
                </p>
                <p className="arcade-title font-display text-4xl font-extrabold uppercase leading-[0.92] text-white md:text-5xl">{answer.name}</p>
                <p className="mt-1 font-display text-sm font-bold uppercase tracking-wide text-slate-200">{answer.detail}</p>
              </div>
            </div>
          </m.div>
        </div>
      )}

      {/* Lo que da */}
      <div className="px-3 pt-3 md:px-6">
        <div className={cn(arcadePanel({ tone: value > 0 ? "gold" : "slate", shape: "tight" }), "flex items-center gap-4 px-3 py-3 md:px-5")}>
          <GameArt game={summary.game} className="size-16 shrink-0 drop-shadow-[0_6px_10px_rgb(0_0_0/0.6)] animate-in fade-in zoom-in-75 duration-500 motion-reduce:animate-none" />
          <div className="min-w-0">
            <p className={cn(arcadeKicker, "text-amber-300")}>{counted ? summaryLine(summary) : value > 0 ? "Sumas" : value < 0 ? "Restas" : "Te quedas igual"}</p>
            <p className="font-display text-5xl font-extrabold uppercase leading-none tabular-nums">
              <span className={value > 0 ? "arcade-gold-text" : value === 0 ? "arcade-text text-slate-300" : "arcade-title text-red-400"}>
                {delta !== null ? signedPoints(delta) : `+${summary.points}`}
              </span>{" "}
              <span className="arcade-text text-lg font-bold text-slate-300">puntos</span>
            </p>
            <p className="text-sm text-slate-300">
              {summary.solved ? (counted ? SCALE_TEXT[summary.game] : summaryLine(summary)) : counted ? `Hacían falta ${MIN_SCORING_HITS}. ${failText}` : failText}
            </p>
          </div>
        </div>
      </div>

      <LeagueBar points={to} from={from} />

      <div className="flex flex-wrap items-center gap-3 px-3 pt-4 md:px-6">
        {answer && (
          <Link href={playerPath(answer.id, answer.name)} className={arcadeButton({ tone: "royal", size: "md" })}>
            Su ficha <ChevronRight aria-hidden strokeWidth={3} />
          </Link>
        )}
        <Link href="/juegos" className={arcadeButton({ tone: "gold", size: "md" })}>
          Volver a Juegos
        </Link>
        <p className="w-full px-1 text-sm text-slate-400">
          Reto nuevo a las {CHALLENGE_HOUR}:00{nextIn !== null && <> (en {formatCountdown(nextIn)})</>}. Al compartir van los intentos: nunca nombres.
        </p>
      </div>
    </section>
  );
}

/** Ya jugado hoy, pero la partida no está (otro dispositivo o se borró): lo guardado. */
function DoneElsewhere({ points, delta, rows, nextIn }: { points: number | null; delta: number | null; rows: readonly string[]; nextIn: number | null }) {
  const marks = rows.join("");
  return (
    <section aria-label="Tu resultado" className="pt-3">
      <div className="px-3 md:px-6">
        <div className={cn(arcadePanel({ tone: "emerald", shape: "tight" }), "flex items-center gap-3 px-3 py-3 md:px-5")}>
          <CheckGem solved={(delta ?? 0) > 0} />
          <div className="min-w-0 flex-1">
            <p className="arcade-text font-display text-2xl font-extrabold uppercase leading-tight text-white">
              Reto hecho hoy
              {delta !== null && <span className={cn("ml-2 tabular-nums", delta > 0 ? "text-emerald-300" : delta < 0 ? "text-red-300" : "text-slate-300")}>{signedPoints(delta)}</span>}
            </p>
            <div className="mt-1 grid w-fit gap-1" role="img" aria-label={`${[...marks].filter((x) => x !== "x").length} aciertos de ${marks.length}`}>
              {rows.map((row, i) => (
                <span key={i} className="flex gap-1">
                  {[...row].map((mark, j) => (
                    <span key={j} className={cn("size-4 rounded-full border border-black/40", mark === "o" ? "bg-emerald-400" : mark === "c" ? "bg-amber-400" : "bg-red-500/70")} />
                  ))}
                </span>
              ))}
            </div>
            <p className="mt-1 text-sm text-slate-300">
              Reto nuevo a las {CHALLENGE_HOUR}:00{nextIn !== null && <> (en {formatCountdown(nextIn)})</>}.
            </p>
          </div>
        </div>
      </div>
      <LeagueBar points={points} />
      {points !== null && <p className="sr-only">Tienes {formatPoints(points)} puntos.</p>}
    </section>
  );
}
