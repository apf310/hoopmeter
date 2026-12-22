"use client";

// Carrera oculta dentro de la recreativa (23-dic; antes Tareas 8.4 y 8B.2): la carrera de un jugador temporada a
// temporada, sin nombre ni equipos; una pista más con cada fallo y, si hace falta, su primer y su último equipo a cambio
// de un intento. Gastar los seis con uno acaba la partida; acertarlo trae otro. Sin reloj: salir a mitad no pierde nada y
// la partida sigue al volver (en esta pestaña). Solo pinta lo que devuelve el servidor.
import Image from "next/image";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { careerTimeline, CLUE_LABEL, CLUE_ORDER, MAX_MOVES, type CareerSuspect, type CareerTeam, type CarreraView, type PublicSeason, type RevealedClue, type SeasonTeamsView } from "@/lib/carrera";
import { cheerText, scoreToBeat, type Minigame, type TopPeriod } from "@/lib/minijuegos";
import { playSound } from "@/lib/minijuegos-sound";
import { useDeviceRecords } from "@/lib/minijuegos-store";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { cn } from "@/lib/utils";
import { ArcadeScreen } from "../cabinet/ArcadeScreen";
import { useCabinet } from "../cabinet/cabinet-context";
import type { Control } from "../cabinet/ControlLegend";
import { FreePlay, GameHud, HudPips } from "../cabinet/GameHud";
import { GameIntro } from "../cabinet/GameIntro";
import { GameOver } from "../cabinet/GameOver";
import { PixelText } from "../cabinet/PixelText";
import { CaughtBanner, EscapedCard, GuessLog, StreakBurst } from "../cabinet/PlayerReveal";
import { useArcadeKeys } from "../cabinet/use-arcade-keys";
import { PlayerSearch } from "../PlayerSearch";
import { hasSavedRun, useMinigameRun, usePlayerList } from "../use-run";
import { useTopBoard } from "../use-top-board";
import { ordinal } from "./shared";

/** "¡PREPARADO!" antes del primer jugador. */
const READY_MS = 800;
/** Al gastar el último intento: la fila en rojo y la sacudida antes de GAME OVER. */
const LOSS_MS = 1600;
/** Lo que dura el "toca otra vez" de ver sus equipos. */
const ARM_MS = 4_000;

const PLAYING: readonly Control[] = [
  { keys: ["A-Z"], label: "Escribe" },
  { keys: ["up", "down"], label: "Elegir" },
  { keys: ["ENTER"], label: "Decir" },
];
const WAITING: readonly Control[] = [{ keys: ["ENTER"], label: "Empezar" }];

const RULES = [
  { big: String(MAX_MOVES), text: "Intentos por jugador" },
  { big: String(CLUE_ORDER.length), text: "Pistas, una por fallo" },
  { big: "+1", text: "Por jugador acertado" },
] as const;

const ONE_DECIMAL = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const decimal = (n: number | null) => (n === null ? "–" : ONE_DECIMAL.format(n));

/** La temporada en que más puntos hizo (la primera si empata). */
const peakOf = (seasons: readonly PublicSeason[]) => seasons.reduce((best, s, i) => ((s.pts ?? -1) > (seasons[best]?.pts ?? -1) ? i : best), 0);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function CarreraGame({ game }: { game: Minigame }) {
  const cabinet = useCabinet();
  const run = useMinigameRun<CarreraView>(game, { autoStart: false, resultOf: (v) => ({ score: v.score }), movesOf: (v) => v.moves });
  const { view } = run;
  const { list } = usePlayerList<CareerSuspect>(game, view?.day ?? null);
  const [pending, setPending] = useState<CareerSuspect | null>(null);
  const [revealing, setRevealing] = useState(false);
  const [warming, setWarming] = useState(false);
  // Acaba de escaparse: la última fila y la sacudida antes de GAME OVER
  const [holding, setHolding] = useState(false);
  // El último acierto, para el "+1" (y el "¡RACHA!")
  const [caught, setCaught] = useState<number | null>(null);
  const [period, setPeriod] = useState<TopPeriod>("semana");
  const records = useDeviceRecords();
  const top = useTopBoard(game.id, period, { refresh: run.saves });
  const said = useMemo(() => new Set(view?.guesses.map((g) => g.id) ?? []), [view]);
  const timers = useRef<number[]>([]);
  // Cambia al salir: lo que llegue después del servidor ya no se enseña
  const visit = useRef(0);
  // Se ha llegado con PRESS START y la partida aún no ha empezado (espera a saber si había una a medias)
  const launching = useRef(false);

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  /** INSERT COIN: "¡PREPARADO!" y el primer jugador. */
  async function begin() {
    if (warming || run.phase === "loading") return;
    const mine = ++visit.current;
    clearTimers();
    setHolding(false);
    setCaught(null);
    setWarming(true);
    await wait(READY_MS);
    if (visit.current !== mine) return;
    await run.start();
    if (visit.current !== mine) return;
    setWarming(false);
  }

  async function guess(suspect: CareerSuspect) {
    if (!view || view.finished || pending || revealing) return;
    const mine = visit.current;
    const before = view.score;
    setPending(suspect);
    const next = await run.move({ action: "guess", index: view.moves, player: suspect.id });
    setPending(null);
    if (!next || visit.current !== mine) return;
    if (next.score > before) {
      playSound(cheerText(next.score) ? "streak" : "hit");
      setCaught(next.score);
    } else {
      playSound(next.finished ? "miss" : "tick");
    }
    // Sin carrera que enseñar (no quedan jugadores), directo a GAME OVER
    if (next.finished && next.seasons) {
      setHolding(true);
      timers.current.push(window.setTimeout(() => visit.current === mine && setHolding(false), LOSS_MS));
    }
  }

  async function showTeams() {
    if (!view || view.finished || view.withTeams || pending || revealing) return;
    const mine = visit.current;
    setRevealing(true);
    const next = await run.move({ action: "teams", index: view.moves });
    setRevealing(false);
    if (next && visit.current === mine) playSound("tick");
  }

  // Al llegar con PRESS START: si en esta pestaña había una partida a medias, sigue; si no, empieza otra
  const onLaunch = useEffectEvent(() => {
    if (!launching.current) return;
    if (run.phase === "loading" || (run.phase === "idle" && hasSavedRun(game.id))) return;
    launching.current = false;
    if (view && !view.finished) return;
    void begin();
  });
  useEffect(() => {
    const timer = window.setTimeout(() => onLaunch(), 0);
    return () => window.clearTimeout(timer);
  }, [run.phase]);
  // En un instante: el modo estricto monta dos veces
  const onShow = useEffectEvent(() => {
    if (!cabinet.takeLaunch(game.id)) return;
    launching.current = true;
    onLaunch();
  });
  useEffect(() => {
    const timer = window.setTimeout(() => onShow(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Al salir (la página se queda oculta o se va): la partida queda como estaba
  const onLeave = useEffectEvent(() => {
    visit.current++;
    clearTimers();
    launching.current = false;
    setHolding(false);
    setWarming(false);
    setPending(null);
    setRevealing(false);
  });
  useEffect(() => () => onLeave(), []);

  const playing = !!view && (!view.finished || holding) && !warming;
  const over = !!view?.finished && !holding && !warming;

  useArcadeKeys((key) => {
    if (playing || over || key !== "enter") return false;
    void begin();
    return true;
  });

  const hud = (
    <GameHud
      game={game}
      score={view?.score ?? 0}
      best={scoreToBeat(top.board, records?.[game.id])}
      aside={playing && view ? <HudPips label="Intentos" left={view.left} total={MAX_MOVES} /> : <FreePlay />}
    />
  );

  if (over && view) {
    return (
      <ArcadeScreen stage="GAME_OVER" hud={hud}>
        <GameOver
          key={run.run}
          game={game}
          result={{ score: view.score }}
          record={run.record}
          top={run.top}
          starting={run.phase === "loading" || warming}
          onAgain={() => void begin()}
          board={top}
          period={period}
          onPeriod={(next) => {
            playSound("filter");
            setPeriod(next);
          }}
        >
          {view.answer && <EscapedCard player={view.answer} />}
        </GameOver>
      </ArcadeScreen>
    );
  }

  if (!playing || !view || !view.seasons) {
    return (
      <ArcadeScreen stage="PLAYING" hud={hud} controls={WAITING}>
        <GameIntro
          game="carrera-oculta"
          text={
            <>
              La carrera de un jugador, temporada a temporada, sin nombre ni equipos. <span className="text-cab-yellow">¿Quién es?</span> Cada fallo destapa una pista.
            </>
          }
          rules={RULES}
          extra="Su primer y su último equipo, a cambio de un intento · acierta y sale otro"
          warming={warming || run.phase === "loading"}
          resume={false}
          resumeNote=""
          failure={run.phase === "failed" ? run.error : null}
          notice={run.notice}
          onStart={() => void begin()}
        />
      </ArcadeScreen>
    );
  }

  const first = view.moves - view.guesses.length;
  // Cambia con cada jugador: las pistas y el botón de los equipos empiezan de cero
  const playerKey = first - (view.withTeams ? 1 : 0);
  const busy = pending !== null || revealing || run.pending;
  return (
    <ArcadeScreen stage="PLAYING" hud={hud} controls={PLAYING} jolt={holding}>
      <section
        aria-label="Partida"
        className="grid flex-1 content-start gap-3 flat:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] flat:gap-x-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-x-10"
      >
        <div className="relative flex min-w-0 flex-col gap-1.5 flat:sticky flat:top-0 flat:self-start lg:sticky lg:top-0 lg:self-start">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="cab-glow font-press text-[11px] leading-none text-cab-yellow lg:text-[15px]">
              <PixelText>Su carrera</PixelText>
            </h2>
            <p className="font-crt text-[17px] leading-none text-cab-mute lg:text-[20px]">{view.seasons.length} temporadas</p>
          </div>
          <CareerTable key={playerKey} seasons={view.seasons} current={view.current} teams={view.teams} />
          {caught !== null && <StreakBurst key={caught} streak={caught} />}
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
          {!view.finished && view.previous && view.guesses.length === 0 && !view.withTeams && !pending && <CaughtBanner player={view.previous} />}
          {view.finished ? (
            <p role="status" className="cab-blink border-2 border-cab-red bg-black/60 px-3 py-3 text-center font-press text-[12px] leading-none text-cab-red lg:text-[15px]">
              <PixelText>¡Sin intentos!</PixelText>
            </p>
          ) : (
            <PlayerSearch
              look="cab"
              options={list}
              said={said}
              pending={busy}
              onPick={(suspect) => void guess(suspect)}
              onEscape={cabinet.exit}
              notice={run.notice}
              placeholder="Escribe un nombre…"
              hint="Activos y retirados."
              nothing="Nadie con ese nombre: prueba con el apellido."
            />
          )}
          <GuessLog guesses={view.guesses} pending={pending} first={first} seen={run.seen} />
          <Clues
            key={playerKey}
            clues={view.clues}
            teams={view.withTeams ? view.teams : null}
            offer={!view.finished && !view.withTeams ? { left: view.left, loading: revealing, disabled: busy || view.left <= 1, onConfirm: () => void showTeams() } : null}
          />
        </div>
      </section>
    </ArcadeScreen>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Su carrera

/** Temporada a temporada: edad, equipo (escudo, o "?" mientras no se ve), partidos, puntos, rebotes y asistencias. */
function CareerTable({ seasons, current, teams }: { seasons: PublicSeason[]; current: string; teams: SeasonTeamsView | null }) {
  const timeline = useMemo(() => careerTimeline(seasons), [seasons]);
  const peak = peakOf(seasons);
  const th = "sticky top-0 z-[1] bg-[#0d111b] px-1 py-1.5 text-right font-press text-[8px] font-normal leading-none text-cab-mute first:pl-2.5 last:pr-2.5 lg:py-2 lg:text-[10px] lg:first:pl-3 lg:last:pr-3";
  const td = "px-1 py-[3px] text-right first:pl-2.5 last:pr-2.5 lg:py-1 lg:first:pl-3 lg:last:pr-3";
  return (
    // En el móvil, de pie, la tabla no puede comerse la pantalla: se desplaza dentro con la cabecera fija
    <div className="max-h-[30svh] overflow-y-auto border-2 border-cab-line bg-black/50 [scrollbar-color:var(--color-cab-line)_transparent] [scrollbar-width:thin] flat:max-h-[calc(100svh-150px)] lg:max-h-none">
      <table className="w-full font-crt text-[19px] leading-none tabular-nums text-cab-ink lg:text-[22px]">
        <thead>
          <tr>
            <th scope="col" className={cn(th, "text-left")}>
              TEMP.
            </th>
            <th scope="col" className={th}>
              EDAD
            </th>
            <th scope="col" className={cn(th, "text-center")}>
              EQ.
            </th>
            <th scope="col" className={th}>
              PJ
            </th>
            <th scope="col" className={th}>
              PTS
            </th>
            <th scope="col" className={th}>
              REB
            </th>
            <th scope="col" className={th}>
              AST
            </th>
          </tr>
        </thead>
        <tbody>
          {timeline.map((entry) => {
            if (entry.kind === "gap") {
              return (
                <tr key={`gap-${entry.from}`} className="border-t-2 border-black/60 bg-cab-line/25">
                  <td colSpan={7} className="px-2.5 py-1 text-left text-cab-mute lg:px-3">
                    {entry.from === entry.to ? entry.from : `${entry.from} a ${entry.to}`} · No jugó
                  </td>
                </tr>
              );
            }
            const s = seasons[entry.index];
            const ongoing = entry.index === seasons.length - 1 && s.season === current;
            return (
              <tr key={s.season} className="border-t-2 border-black/60">
                <th scope="row" className={cn(td, "text-left font-normal text-cab-mute")}>
                  {s.season}
                  {ongoing && <span className="ml-1.5 font-press text-[7px] text-cab-orange lg:text-[8px]">EN CURSO</span>}
                </th>
                <td className={td}>{s.age ?? "–"}</td>
                <td className={cn(td, "text-center")}>
                  <SeasonTeams teams={teams?.[entry.index] ?? null} />
                </td>
                <td className={td}>{s.gp ?? "–"}</td>
                <td className={cn(td, entry.index === peak ? "cab-glow text-cab-yellow" : "text-white")}>{decimal(s.pts)}</td>
                <td className={td}>{decimal(s.reb)}</td>
                <td className={td}>{decimal(s.ast)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Los escudos de la temporada (dos con traspaso) o, mientras no se ven, un "?". */
function SeasonTeams({ teams }: { teams: CareerTeam[] | null }) {
  if (!teams) {
    return (
      <span aria-label="Equipo oculto" className="inline-grid size-5 place-items-center border-2 border-cab-line bg-black align-middle font-press text-[8px] text-cab-mute lg:size-6 lg:text-[9px]">
        ?
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center gap-0.5 align-middle">
      {teams.map((t) => (
        <Image
          key={t.id}
          src={teamLogoUrl(t.id)}
          alt={t.abbr}
          title={t.abbr}
          width={24}
          height={24}
          unoptimized
          className="size-5 shrink-0 animate-in zoom-in-75 duration-200 motion-reduce:animate-none lg:size-6"
        />
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Pistas y equipos

type TeamsOffer = { left: number; loading: boolean; disabled: boolean; onConfirm: () => void };

/** Las cinco pistas (una más con cada fallo) y, debajo, su primer y su último equipo a cambio de un intento. */
function Clues({ clues, teams, offer }: { clues: RevealedClue[]; teams: SeasonTeamsView | null; offer: TeamsOffer | null }) {
  const byKey = new Map(clues.map((c) => [c.key, c.text]));
  return (
    <section aria-label="Pistas" className="flex flex-col gap-2">
      <ol className="grid grid-cols-2 gap-1.5 lg:gap-2">
        {CLUE_ORDER.map((key, i) => {
          const text = byKey.get(key) ?? null;
          return (
            <li
              key={key}
              aria-label={CLUE_LABEL[key]}
              className={cn(
                "flex min-h-8 flex-col justify-center gap-1 border-2 px-2 py-1.5 lg:min-h-15 lg:px-2.5 lg:py-2",
                key === "initials" && "col-span-2",
                text !== null ? "animate-in zoom-in-95 border-cab-yellow bg-black/60 duration-200 motion-reduce:animate-none" : "border-dashed border-cab-line"
              )}
            >
              <span className={cn("font-press text-[8px] leading-none lg:text-[9px]", text !== null ? "text-cab-yellow" : "text-cab-mute")}>
                <PixelText>{CLUE_LABEL[key]}</PixelText>
              </span>
              {text !== null ? (
                <span className="font-crt text-[20px] leading-none text-white lg:text-[23px]">{text}</span>
              ) : (
                // En el móvil, solo el nombre de la pista: el orden ya lo dice
                <span className="hidden font-crt text-[17px] leading-none text-cab-mute flat:block lg:block lg:text-[19px]">Al {ordinal(i + 1)} fallo</span>
              )}
            </li>
          );
        })}
      </ol>
      {teams ? <TeamEnds teams={teams} /> : offer && <TeamsButton offer={offer} />}
    </section>
  );
}

/** Ya vistos: con quién empezó y con quién acabó (o sigue), cada uno con su temporada. */
function TeamEnds({ teams }: { teams: SeasonTeamsView }) {
  const shown = teams.flatMap((list) => list ?? []);
  const start = shown.at(0);
  const end = shown.at(-1);
  return (
    <div className="grid grid-cols-2 gap-1.5 border-2 border-cab-cyan bg-black/60 p-2 lg:gap-2 lg:p-2.5">
      {!start || !end ? (
        <p className="col-span-2 font-crt text-[19px] leading-none text-cab-mute">Sin datos de sus equipos.</p>
      ) : (
        <>
          <TeamEnd label="1.er equipo" team={start} />
          <TeamEnd label="Último equipo" team={end} />
        </>
      )}
    </div>
  );
}

function TeamEnd({ label, team }: { label: string; team: CareerTeam }) {
  return (
    <p className="flex min-w-0 items-center gap-2 animate-in zoom-in-95 duration-200 motion-reduce:animate-none">
      <Image src={teamLogoUrl(team.id)} alt="" width={36} height={36} unoptimized className="size-8 shrink-0 lg:size-9" />
      <span className="flex min-w-0 flex-col gap-1">
        <span className="font-press text-[8px] leading-none text-cab-cyan lg:text-[9px]">
          <PixelText>{label}</PixelText>
        </span>
        <span className="font-crt text-[22px] leading-none text-white lg:text-[24px]">{team.abbr}</span>
      </span>
    </p>
  );
}

/** Ver su primer y su último equipo: un toque lo prepara y otro lo confirma (gasta un intento). */
function TeamsButton({ offer }: { offer: TeamsOffer }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), ARM_MS);
    return () => clearTimeout(timer);
  }, [armed]);
  const last = offer.left <= 1;
  return (
    <button
      type="button"
      data-action="teams"
      disabled={offer.disabled}
      onClick={() => {
        if (!armed) {
          playSound("move");
          return setArmed(true);
        }
        setArmed(false);
        offer.onConfirm();
      }}
      className={cn(
        "cab-key flex min-h-11.5 flex-col items-start justify-center gap-1.5 px-3 py-2 text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cab-yellow disabled:opacity-50 lg:min-h-14",
        armed && "border-cab-yellow"
      )}
    >
      <span className={cn("font-press text-[10px] leading-none lg:text-[11px]", armed ? "cab-blink text-cab-yellow" : "text-cab-cyan")}>
        <PixelText>{offer.loading ? "Destapando..." : armed ? "Toca otra vez para verlos" : "Ver 1.er y último equipo"}</PixelText>
      </span>
      <span className="font-crt text-[18px] leading-none text-cab-ink lg:text-[20px]">
        {last ? "Te queda un intento: guárdalo para decir un jugador." : "Te cuesta un intento."}
      </span>
    </button>
  );
}
