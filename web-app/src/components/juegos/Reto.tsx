"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronRight } from "lucide-react";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import { clueText as radarClue, type PublicSuspect } from "@/lib/adivina";
import { CHALLENGE_HOUR, formatCountdown, openRun, playedDays, resultsOfDay, streakOf } from "@/lib/games";
import { formatWeekday } from "@/lib/game-day";
import { recordResult, recordRun, useChallengeClock, useGamesProgress } from "@/lib/games-store";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { entryOfDay, FORMAT_TEXT, formatOfDay, formatPoints, LIGAS, ligaIndexOf, puntosOf, RETO_GUESSES, RETO_ID, retoShareText, SHOTS, signedPoints } from "@/lib/reto";
import type { RetoPublic, RetoSummary, RetoView } from "@/lib/reto-game";
import { playerPath } from "@/lib/routes";
import { clueText as tiroClue } from "@/lib/tiro-ciego";
import { cn } from "@/lib/utils";
import { api, ApiError, attemptText, errorText, postMove } from "./game-api";
import { LeagueBar } from "./liga/LeagueBar";
import { ShotIcon } from "./liga/ShotIcon";
import { PlayerGuessInput } from "./PlayerGuessInput";
import { RadarGuesses, RadarLegend, RadarPanel } from "./reto/RadarBoard";
import { ClueGrid, MapPanel, TiroGuesses } from "./reto/TiroBoard";
import { ShareDayButton } from "./ShareDayButton";

const API = "/api/juegos/reto";

type Loaded = { puzzle: RetoPublic; run: string | null; view: RetoView | null };

const loadReto = (run: string | null) =>
  api<{ puzzle: RetoPublic; run?: string | null; view?: RetoView | null }>(run ? `${API}?run=${run}` : API, { cache: run ? "no-store" : "default" }).then(
    (data): Loaded => ({ puzzle: data.puzzle, run: data.run ?? null, view: data.view ?? null })
  );

const postGuess = (body: { run: string | null; day: string; index: number; player: number }) => postMove<{ run: string; view: RetoView }>(API, { action: "guess", ...body });

/**
 * El Reto del día (Tarea 8.13): ¿quién es?, por su radar o por su mapa de tiro según el día de la semana, en 6 intentos.
 * El jugador, lo que vale y los puntos los decide el servidor; aquí solo se pinta lo que devuelve. **Lo que vale no se ve
 * hasta acabar**: ni aquí ni en ningún otro sitio. Al acabar, el tiro que era, los puntos y el balón moviéndose por la
 * barra de tu liga (con el anuncio si subes o bajas). Nada depende de partidos: igual en los tres niveles de spoilers.
 */
export function Reto() {
  const progress = useGamesProgress();
  const clock = useChallengeClock();
  const [data, setData] = useState<Loaded | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState<PublicSuspect | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  /** Se acaba de terminar aquí (no al volver a una partida acabada): entonces el balón se mueve. */
  const [justFinished, setJustFinished] = useState(false);
  const busy = useRef(false);
  const requested = useRef<string | null>(null);

  const day = clock?.day ?? null;
  const doneToday = progress && day ? (resultsOfDay(progress, day).find((r) => r.game === RETO_ID) ?? null) : null;
  const view = data?.view ?? null;
  const said = useMemo(() => new Set(view?.board.guesses.map((g) => g.id) ?? []), [view]);
  const puntos = useMemo(() => (progress ? puntosOf(progress.results) : null), [progress]);
  const entry = puntos && (view?.day ?? day) ? entryOfDay(puntos, (view?.day ?? day)!) : null;

  /** Lo que dijo el servidor: si ha acabado, se apunta (solo cuenta el primero de cada día). */
  function show(next: Loaded, fresh = false) {
    setData(next);
    setFailure(null);
    const summary = next.view?.summary;
    if (next.view && summary) {
      if (fresh) setJustFinished(true);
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

  function guess(suspect: PublicSuspect) {
    if (!data || busy.current || data.view?.finished) return;
    busy.current = true;
    setPending(suspect);
    setNotice(null);
    const { puzzle, run } = data;
    postGuess({ run, day: puzzle.day, index: data.view?.board.guesses.length ?? 0, player: suspect.id })
      .then((answer) => {
        if (run === null) recordRun(RETO_ID, { day: answer.view.day, run: answer.run });
        show({ puzzle, run: answer.run, view: answer.view }, !data.view?.finished);
      })
      .catch((error) => {
        const code = error instanceof ApiError ? error.code : null;
        if (code === "new-day" && day) {
          setNotice("Ya hay Reto nuevo: este es el de hoy.");
          setData(null);
          load(day);
        } else if (code === "out-of-order" && run) {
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

  const puzzle = data?.puzzle ?? null;
  const format = puzzle?.format ?? (day ? formatOfDay(day) : null);
  const playedElsewhere = doneToday !== null && !view;
  const nextIn = clock ? clock.next - clock.now : null;
  const streak = progress && day ? streakOf(playedDays(progress), day).days : 0;
  const summary = view?.summary ?? null;

  return (
    <>
      <header className="flex items-end justify-between gap-3 border-b border-slate-800 px-4 pb-3 pt-4 md:px-8 md:pb-5 md:pt-10">
        <div className="min-w-0">
          <Link
            href="/juegos"
            className="inline-flex items-center gap-1 font-display text-xs font-semibold uppercase tracking-[0.2em] text-orange-400 hover:text-orange-300 sm:tracking-[0.3em]"
          >
            <ArrowLeft aria-hidden className="size-3.5" />
            Juegos{day ? ` · ${formatWeekday(day, "long")}` : ""}
          </Link>
          <h1 className="font-display text-4xl font-extrabold uppercase leading-none text-white md:text-6xl">¿Quién es?</h1>
          <p className="mt-1 min-h-[1lh] text-sm text-slate-300">{format ? `El Reto de hoy, ${FORMAT_TEXT[format]}` : ""}</p>
        </div>
        {summary && day === view?.day && (
          <ShareDayButton text={(url) => retoShareText({ day: view.day, marks: summary.rows[0] ?? "", solved: summary.solved, streakDays: streak, url })} />
        )}
      </header>

      <StatusStrip view={view} done={playedElsewhere} known={data !== null} />

      {view?.finished && summary ? (
        <Reveal view={view} summary={summary} from={justFinished && entry ? entry.before : null} to={entry?.after ?? puntos?.points ?? null} delta={entry?.delta ?? null} nextIn={nextIn} />
      ) : playedElsewhere ? (
        <DoneElsewhere points={puntos?.points ?? null} delta={entry?.delta ?? null} marks={doneToday?.rows[0] ?? ""} nextIn={nextIn} />
      ) : null}

      {!playedElsewhere && (
        <div className="md:grid md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
          <div className="border-b border-slate-800 md:border-r">
            {format === "tiro" ? (
              <section aria-labelledby="su-mapa">
                <MapPanel map={puzzle?.format === "tiro" ? puzzle.tiro.map : null} />
              </section>
            ) : (
              <RadarPanel radar={puzzle?.format === "radar" ? puzzle.radar.radar : null} season={puzzle?.format === "radar" ? puzzle.radar.season : null} />
            )}
          </div>

          <div className="min-w-0 border-b border-slate-800">
            {format === "tiro" && <ClueGrid clues={view?.format === "tiro" ? view.board.clues : []} loading={data === null && !failure} />}
            {failure ? (
              <div className="border-t border-slate-800 px-4 py-6 md:px-8">
                <p className="text-sm text-red-300">{failure}</p>
                <button
                  type="button"
                  onClick={retry}
                  className="mt-3 inline-flex h-11.5 items-center bg-slate-900 px-4 font-display text-lg font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-slate-700 outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-orange-400 md:h-11"
                >
                  Reintentar
                </button>
              </div>
            ) : (
              !view?.finished && (
                <div className={cn(format === "tiro" && "border-t border-slate-800")}>
                  <PlayerGuessInput
                    options={puzzle ? (puzzle.format === "radar" ? puzzle.radar.suspects : puzzle.tiro.suspects) : null}
                    said={said}
                    pending={pending !== null}
                    onPick={guess}
                    notice={notice}
                    placeholder="Escribe un jugador en activo"
                    hint={format === "tiro" ? "Cada fallo destapa una pista." : "Cada intento destapa cinco pistas."}
                    nothing="Ningún jugador en activo con ese nombre."
                  />
                </div>
              )
            )}
            {view?.format === "radar" || (format === "radar" && pending) ? (
              <>
                {(view?.board.guesses.length || pending) && <RadarGuesses guesses={view?.format === "radar" ? view.board.guesses : []} pending={pending} />}
                <RadarLegend />
              </>
            ) : (
              (view?.board.guesses.length || pending) && <TiroGuesses guesses={view?.format === "tiro" ? view.board.guesses : []} pending={pending} />
            )}
          </div>
        </div>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Cómo va: los intentos y que cada pista cuesta un punto. Nunca lo que vale.

function StatusStrip({ view, done, known }: { view: RetoView | null; done: boolean; known: boolean }) {
  const guesses = view?.board.guesses ?? [];
  const used = guesses.length;
  const finished = view?.finished ?? done;
  return (
    <div className="flex min-h-11 items-center gap-3 border-b border-slate-800 px-4 py-2 md:px-8">
      <ol className="flex gap-1" aria-label={`${used} de ${RETO_GUESSES} intentos`}>
        {Array.from({ length: RETO_GUESSES }, (_, i) => {
          const guess = guesses[i];
          return (
            <li
              key={i}
              className={cn("h-2 w-5 md:w-7", guess ? (guess.hit ? "bg-emerald-500" : "bg-slate-500") : i === used && !finished ? "bg-orange-500/70" : "bg-slate-800")}
            />
          );
        })}
      </ol>
      <p className="min-w-0 flex-1 truncate font-display text-sm font-bold uppercase tracking-[0.15em] text-slate-300">
        {!known ? null : finished ? (
          <span className="text-slate-400">Reto hecho</span>
        ) : (
          <>
            Intento <span className="text-white tabular-nums">{used + 1}</span>/{RETO_GUESSES}
            <span className="text-slate-600"> · </span>
            <span className="text-slate-400">cada pista, −1</span>
          </>
        )}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Al acabar: quién era, lo que valía y el balón por la barra

function answerLine(view: RetoView): { id: number; name: string; teamId: number; detail: string } | null {
  if (view.format === "radar") {
    const a = view.board.answer;
    if (!a) return null;
    const detail = [a.team, radarClue("conf", a), radarClue("pos", a), a.age !== null ? `${a.age} años` : null, radarClue("height", a)].filter((x) => x && x !== "–").join(" · ");
    return { id: a.id, name: a.name, teamId: a.teamId, detail };
  }
  const a = view.board.answer;
  if (!a) return null;
  const detail = [a.team, tiroClue("pos", a.profile), tiroClue("age", a.profile), tiroClue("salary", a.profile)].filter((x) => x && x !== "–").join(" · ");
  return { id: a.id, name: a.name, teamId: a.teamId, detail };
}

function Reveal({ view, summary, from, to, delta, nextIn }: { view: RetoView; summary: RetoSummary; from: number | null; to: number | null; delta: number | null; nextIn: number | null }) {
  const answer = answerLine(view);
  const shot = SHOTS[summary.shot];
  const pistas = summary.attempts - 1;
  const ligaBefore = from !== null ? LIGAS[ligaIndexOf(from)] : to !== null && delta !== null ? LIGAS[ligaIndexOf(to - delta)] : null;
  return (
    <section aria-label="Tu resultado" className="border-b border-slate-800">
      {answer && (
        <div className="relative overflow-hidden">
          <Image src={teamLogoUrl(answer.teamId)} alt="" width={220} height={220} unoptimized className="pointer-events-none absolute -right-10 -top-6 size-[220px] max-w-none opacity-10" />
          <div className={cn("relative flex items-end gap-3 px-4 pt-4 md:gap-5 md:px-8 md:pt-6", view.solved ? "bg-gradient-to-r from-emerald-500/15 to-transparent" : "bg-gradient-to-r from-red-500/12 to-transparent")}>
            <div className="relative h-28 w-38 shrink-0 md:h-36 md:w-49">
              <PlayerPhoto id={answer.id} alt={answer.name} fill sizes="200px" priority className="object-contain object-bottom" />
            </div>
            <div className="min-w-0 pb-3">
              <p className={cn("flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wide", view.solved ? "text-emerald-400" : "text-red-300")}>
                {view.solved ? (
                  <>
                    <Check aria-hidden className="size-4" strokeWidth={3} /> ¡Acertado {attemptText(summary.attempts)}!
                  </>
                ) : (
                  "Era…"
                )}
              </p>
              <p className="font-display text-3xl font-extrabold uppercase leading-[0.95] text-white md:text-5xl">{answer.name}</p>
              <p className="mt-1 font-display text-sm font-semibold uppercase tracking-wide text-slate-300">{answer.detail}</p>
            </div>
          </div>
        </div>
      )}

      {/* Lo que valía: ahora sí */}
      <div className="flex items-center gap-4 border-t border-slate-800 px-4 py-3 md:px-8">
        <ShotIcon shot={summary.shot} className="h-14 w-19 shrink-0 animate-in fade-in zoom-in-75 duration-500 motion-reduce:animate-none" />
        <div className="min-w-0">
          <p className="font-display text-xs font-bold uppercase tracking-[0.25em] text-orange-400">
            Era un {shot.name.toLowerCase()} · media {summary.media}
          </p>
          <p className={cn("font-display text-4xl font-extrabold uppercase leading-none tabular-nums", (delta ?? summary.points) > 0 ? "text-emerald-400" : delta === 0 ? "text-slate-300" : "text-red-400")}>
            {delta !== null ? signedPoints(delta) : `+${summary.points}`} <span className="text-lg font-semibold text-slate-400">puntos</span>
          </p>
          <p className="text-sm text-slate-400">
            {view.solved
              ? `${shot.name} +${shot.points}${pistas > 0 ? ` · ${pistas} ${pistas === 1 ? "pista" : "pistas"} −${pistas}` : " · sin pistas"}`
              : ligaBefore
                ? delta === 0
                  ? `El candado de ${ligaBefore.name} te sujeta`
                  : `Fallar en ${ligaBefore.name} resta ${ligaBefore.fail}`
                : "Sin acertar"}
          </p>
        </div>
      </div>

      <LeagueBar points={to} from={from} className="border-b-0 border-t" />

      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-slate-800 px-4 py-3 md:px-8">
        {answer && (
          <Link
            href={playerPath(answer.id, answer.name)}
            className="inline-flex h-11.5 items-center gap-1 bg-slate-900 pl-4 pr-3 font-display text-lg font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-slate-700 outline-none transition-colors hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-orange-400 md:h-11"
          >
            Su ficha <ChevronRight aria-hidden className="size-5" />
          </Link>
        )}
        <Link
          href="/juegos"
          className="inline-flex h-11.5 items-center bg-orange-500 px-4 font-display text-lg font-bold uppercase tracking-wide text-slate-950 outline-none transition-colors hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300 md:h-11"
        >
          Volver a Juegos
        </Link>
        <p className="w-full text-sm text-slate-400">
          Reto nuevo a las {CHALLENGE_HOUR}:00{nextIn !== null && <> (en {formatCountdown(nextIn)})</>}. Al compartir van los intentos: nunca el nombre ni lo que valía.
        </p>
      </div>
    </section>
  );
}

/** Ya jugado hoy, pero la partida no está (otro dispositivo o se borró): lo guardado. */
function DoneElsewhere({ points, delta, marks, nextIn }: { points: number | null; delta: number | null; marks: string; nextIn: number | null }) {
  return (
    <section aria-label="Tu resultado" className="border-b border-slate-800">
      <div className="px-4 py-4 md:px-8">
        <p className="flex items-center gap-1.5 font-display text-sm font-bold uppercase tracking-wide text-emerald-400">
          <Check aria-hidden className="size-4" /> Reto hecho hoy
          {delta !== null && <span className={cn("ml-1 tabular-nums", delta > 0 ? "text-emerald-400" : delta < 0 ? "text-red-400" : "text-slate-300")}>{signedPoints(delta)}</span>}
        </p>
        <div className="mt-2 flex gap-1" role="img" aria-label={`${marks.length} intentos`}>
          {[...marks].map((m, i) => (
            <span key={i} className={cn("size-4", m === "o" ? "bg-emerald-500" : "bg-red-500/60")} />
          ))}
        </div>
        <p className="mt-2 text-sm text-slate-400">
          Reto nuevo a las {CHALLENGE_HOUR}:00{nextIn !== null && <> (en {formatCountdown(nextIn)})</>}.
        </p>
      </div>
      <LeagueBar points={points} className="border-b-0 border-t" />
      {points !== null && <p className="sr-only">Tienes {formatPoints(points)} puntos.</p>}
    </section>
  );
}
