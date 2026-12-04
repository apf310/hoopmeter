"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { m } from "framer-motion";
import { ChevronRight, RotateCcw, X } from "lucide-react";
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
import { ArcadeHeader, CheckGem } from "./arcade/ArcadeHeader";
import { RewardModal } from "./arcade/RewardModal";
import { arcadeButton, arcadeKicker, arcadePanel } from "./arcade/ui";
import { useShake } from "./arcade/use-shake";
import { api, ApiError, attemptText, errorText, postMove } from "./game-api";
import { LeagueBar } from "./liga/LeagueBar";
import { BallIcon } from "./liga/LigaArt";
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
 * El Reto del día (Tarea 8.13; rediseño arcade): ¿quién es?, por su radar o por su mapa de tiro según el día de la
 * semana, en 6 intentos. El jugador, lo que vale y los puntos los decide el servidor; aquí solo se pinta lo que devuelve.
 * **Lo que vale no se ve hasta acabar**: ni aquí ni en ningún otro sitio. Cada intento nuevo destapa sus pistas en
 * cascada; fallar hace vibrar el buscador. Al acertar, confeti y la recompensa contando; al cerrarla (o al fallar el
 * último), el tiro que era, los puntos y el balón moviéndose por la barra de tu liga (con el anuncio si subes o bajas).
 * Nada depende de partidos: igual en los tres niveles de spoilers.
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
  /** La recompensa de acertar, abierta: el balón espera a que se cierre. */
  const [reward, setReward] = useState(false);
  /** Intentos que ya había al abrir la partida: esos no se animan, solo los nuevos. */
  const [baseline, setBaseline] = useState<number | null>(null);
  const { controls: shakeControls, shake } = useShake();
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
    if (!fresh) setBaseline(next.view?.board.guesses.length ?? 0);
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
        if (answer.view.board.guesses.at(-1)?.hit === false) shake();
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
  const animateFrom = baseline ?? Number.POSITIVE_INFINITY;
  // Mientras la recompensa está abierta, la barra se queda en los puntos de antes; al cerrarla, el balón se mueve
  const barFrom = justFinished && entry && !reward ? entry.before : null;
  const barTo = reward && entry ? entry.before : (entry?.after ?? puntos?.points ?? null);

  return (
    <>
      <ArcadeHeader
        back={{ href: "/juegos", label: <>Juegos{day ? ` · ${formatWeekday(day, "long")}` : ""}</> }}
        title="¿Quién es?"
        sub={format ? `El Reto de hoy, ${FORMAT_TEXT[format]}` : ""}
        aside={
          summary && day === view?.day ? (
            <ShareDayButton text={(url) => retoShareText({ day: view.day, marks: summary.rows[0] ?? "", solved: summary.solved, streakDays: streak, url })} />
          ) : undefined
        }
      />

      <StatusStrip view={view} done={playedElsewhere} known={data !== null} />

      {view?.finished && summary ? (
        <Reveal view={view} summary={summary} from={barFrom} to={barTo} delta={entry?.delta ?? null} nextIn={nextIn} />
      ) : playedElsewhere ? (
        <DoneElsewhere points={puntos?.points ?? null} delta={entry?.delta ?? null} marks={doneToday?.rows[0] ?? ""} nextIn={nextIn} />
      ) : null}

      {!playedElsewhere && (
        <div className="grid gap-3 px-3 pt-3 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-start md:px-6">
          <div className={arcadePanel({ tone: "royal" })}>
            {format === "tiro" ? (
              <section aria-labelledby="su-mapa">
                <MapPanel map={puzzle?.format === "tiro" ? puzzle.tiro.map : null} />
              </section>
            ) : (
              <RadarPanel radar={puzzle?.format === "radar" ? puzzle.radar.radar : null} season={puzzle?.format === "radar" ? puzzle.radar.season : null} />
            )}
          </div>

          <m.div className="grid min-w-0 gap-3" animate={shakeControls}>
            {format === "tiro" && (
              <div className={arcadePanel({ tone: "slate" })}>
                <ClueGrid clues={view?.format === "tiro" ? view.board.clues : []} loading={data === null && !failure} animateFrom={animateFrom} />
              </div>
            )}
            {failure ? (
              <div className={cn(arcadePanel({ tone: "ruby" }), "px-4 py-5")}>
                <p className="text-sm text-red-200">{failure}</p>
                <button type="button" onClick={retry} className={cn(arcadeButton({ tone: "slate", size: "sm" }), "mt-3")}>
                  <RotateCcw aria-hidden />
                  Reintentar
                </button>
              </div>
            ) : (
              !view?.finished && (
                <div className={cn(arcadePanel({ tone: "gold", clip: false }), "relative z-20")}>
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
                {(view?.board.guesses.length || pending) && (
                  <RadarGuesses guesses={view?.format === "radar" ? view.board.guesses : []} pending={pending} animateFrom={animateFrom} />
                )}
                <RadarLegend />
              </>
            ) : (
              (view?.board.guesses.length || pending) && (
                <TiroGuesses guesses={view?.format === "tiro" ? view.board.guesses : []} pending={pending} animateFrom={animateFrom} />
              )
            )}
          </m.div>
        </div>
      )}

      {reward && summary?.solved && (
        <RewardModal
          points={summary.points}
          title={SHOTS[summary.shot].name}
          art={<ShotIcon shot={summary.shot} className="h-32 w-43 drop-shadow-[0_14px_24px_rgb(0_0_0/0.7)] md:h-40 md:w-53" />}
          detail={rewardDetail(summary)}
          onClose={() => setReward(false)}
        />
      )}
    </>
  );
}

/** "¡Acertado a la 2.ª! Tiro libre +10 · 1 pista −1". */
function rewardDetail(summary: RetoSummary): string {
  const shot = SHOTS[summary.shot];
  const pistas = summary.attempts - 1;
  return `¡Acertado ${attemptText(summary.attempts)}! ${shot.name} +${shot.points}${pistas > 0 ? ` · ${pistas} ${pistas === 1 ? "pista" : "pistas"} −${pistas}` : " · sin pistas"}`;
}

// ---------------------------------------------------------------------------------------------------------
// Cómo va: los intentos como balones y que cada pista cuesta un punto. Nunca lo que vale.

function StatusStrip({ view, done, known }: { view: RetoView | null; done: boolean; known: boolean }) {
  const guesses = view?.board.guesses ?? [];
  const used = guesses.length;
  const finished = view?.finished ?? done;
  return (
    <div className="px-3 md:px-6">
      <div className={cn(arcadePanel({ tone: "slate", shape: "tight" }), "flex min-h-14 items-center gap-3 px-3 py-2 md:px-4")}>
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
        <p className="arcade-text min-w-0 flex-1 truncate text-right font-display text-sm font-extrabold uppercase tracking-[0.12em] text-slate-200 md:text-base">
          {!known ? null : finished ? (
            <span className="text-slate-300">Reto hecho</span>
          ) : (
            <>
              Intento <span className="text-amber-300 tabular-nums">{used + 1}</span>/{RETO_GUESSES}
              <span className="hidden text-slate-400 sm:inline"> · cada pista −1</span>
            </>
          )}
        </p>
      </div>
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
  const value = delta ?? summary.points;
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
            <Image src={teamLogoUrl(answer.teamId)} alt="" width={220} height={220} unoptimized className="pointer-events-none absolute -right-10 -top-6 size-[220px] max-w-none opacity-15" />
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

      {/* Lo que valía: ahora sí */}
      <div className="px-3 pt-3 md:px-6">
        <div className={cn(arcadePanel({ tone: value > 0 ? "gold" : "slate", shape: "tight" }), "flex items-center gap-4 px-3 py-3 md:px-5")}>
          <ShotIcon shot={summary.shot} className="h-14 w-19 shrink-0 drop-shadow-[0_6px_10px_rgb(0_0_0/0.6)] animate-in fade-in zoom-in-75 duration-500 motion-reduce:animate-none" />
          <div className="min-w-0">
            <p className={cn(arcadeKicker, "text-amber-300")}>
              Era un {shot.name.toLowerCase()} · media {summary.media}
            </p>
            <p className="font-display text-5xl font-extrabold uppercase leading-none tabular-nums">
              <span className={value > 0 ? "arcade-gold-text" : value === 0 ? "arcade-text text-slate-300" : "arcade-title text-red-400"}>
                {delta !== null ? signedPoints(delta) : `+${summary.points}`}
              </span>{" "}
              <span className="arcade-text text-lg font-bold text-slate-300">puntos</span>
            </p>
            <p className="text-sm text-slate-300">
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
          Reto nuevo a las {CHALLENGE_HOUR}:00{nextIn !== null && <> (en {formatCountdown(nextIn)})</>}. Al compartir van los intentos: nunca el nombre ni lo que valía.
        </p>
      </div>
    </section>
  );
}

/** Ya jugado hoy, pero la partida no está (otro dispositivo o se borró): lo guardado. */
function DoneElsewhere({ points, delta, marks, nextIn }: { points: number | null; delta: number | null; marks: string; nextIn: number | null }) {
  return (
    <section aria-label="Tu resultado" className="pt-3">
      <div className="px-3 md:px-6">
        <div className={cn(arcadePanel({ tone: "emerald", shape: "tight" }), "flex items-center gap-3 px-3 py-3 md:px-5")}>
          <CheckGem solved={marks.includes("o")} />
          <div className="min-w-0 flex-1">
            <p className="arcade-text font-display text-2xl font-extrabold uppercase leading-tight text-white">
              Reto hecho hoy
              {delta !== null && <span className={cn("ml-2 tabular-nums", delta > 0 ? "text-emerald-300" : delta < 0 ? "text-red-300" : "text-slate-300")}>{signedPoints(delta)}</span>}
            </p>
            <div className="mt-1 flex gap-1" role="img" aria-label={`${marks.length} intentos`}>
              {[...marks].map((mark, i) => (
                <span key={i} className={cn("size-4 rounded-full border border-black/40", mark === "o" ? "bg-emerald-400" : "bg-red-500/70")} />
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
