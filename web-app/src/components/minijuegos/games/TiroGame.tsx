"use client";

// Tiro Ciego dentro de la recreativa (23-dic; antes Tareas 8.11 y 8B.2): el mapa de tiro de un jugador de esta temporada
// (sin la última jornada empezada: igual en los tres niveles), la conferencia de salida y una pista más con cada fallo, y
// 5 vidas para toda la partida (una por pista). Acertarlo suma 1 y trae otro. Sin reloj: salir a mitad no pierde nada y
// la partida sigue al volver (en esta pestaña). Solo pinta lo que devuelve el servidor.
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { PublicSuspect } from "@/lib/adivina";
import { formatDayMonth } from "@/lib/game-day";
import { cheerText, scoreToBeat, type Minigame, type TopPeriod } from "@/lib/minijuegos";
import { playSound } from "@/lib/minijuegos-sound";
import { useDeviceRecords } from "@/lib/minijuegos-store";
import { CLUE_LABEL, CLUE_ORDER, FREE_CLUES, hexCorners, LIVES, salaryText, type RevealedClue, type ShotMap, type TiroView } from "@/lib/tiro-ciego";
import { cn } from "@/lib/utils";
import { ArcadeScreen } from "../cabinet/ArcadeScreen";
import { useCabinet } from "../cabinet/cabinet-context";
import type { Control } from "../cabinet/ControlLegend";
import { FreePlay, GameHud, HudLives } from "../cabinet/GameHud";
import { GameIntro } from "../cabinet/GameIntro";
import { GameOver } from "../cabinet/GameOver";
import { PixelText } from "../cabinet/PixelText";
import { CaughtBanner, EscapedCard, GuessLog, StreakBurst } from "../cabinet/PlayerReveal";
import { useArcadeKeys } from "../cabinet/use-arcade-keys";
import { PlayerSearch } from "../PlayerSearch";
import { ShotHexMap, toneColor } from "../ShotHexMap";
import { hasSavedRun, useMinigameRun, usePlayerList } from "../use-run";
import { useTopBoard } from "../use-top-board";
import { ordinal } from "./shared";

/** "¡PREPARADO!" antes del primer jugador. */
const READY_MS = 800;
/** Al perder la última vida: la fila en rojo y la sacudida antes de GAME OVER. */
const LOSS_MS = 1600;
/** La sacudida de perder una vida (la de `.cab-jolt`). */
const HURT_MS = 420;

const PLAYING: readonly Control[] = [
  { keys: ["A-Z"], label: "Escribe" },
  { keys: ["up", "down"], label: "Elegir" },
  { keys: ["ENTER"], label: "Decir" },
];
const WAITING: readonly Control[] = [{ keys: ["ENTER"], label: "Empezar" }];

const RULES = [
  { big: String(LIVES), text: "Vidas para toda la partida" },
  { big: String(CLUE_ORDER.length), text: "Pistas, la 1.ª gratis" },
  { big: "+1", text: "Por jugador acertado" },
] as const;

const PCT = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const pct = (made: number, attempts: number) => (attempts > 0 ? `${PCT.format((made / attempts) * 100)} %` : "–");

/** "2026-27 hasta el 30 nov" o "2025-26 completa" (en el móvil, de pie, sin la temporada si es hasta un día). */
function MapPeriod({ map }: { map: ShotMap }) {
  if (!map.through) return <>{map.season} completa</>;
  return (
    <>
      <span className="hidden flat:inline lg:inline">{map.season} </span>hasta el {formatDayMonth(map.through, "short")}
    </>
  );
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function TiroGame({ game }: { game: Minigame }) {
  const cabinet = useCabinet();
  const run = useMinigameRun<TiroView>(game, { autoStart: false, resultOf: (v) => ({ score: v.score }), movesOf: (v) => v.moves });
  const { view } = run;
  const { list } = usePlayerList<PublicSuspect>(game, view?.day ?? null);
  const [pending, setPending] = useState<PublicSuspect | null>(null);
  const [warming, setWarming] = useState(false);
  // Acaba de escaparse con la última vida: la última fila y la sacudida antes de GAME OVER
  const [holding, setHolding] = useState(false);
  // Acaba de perder una vida (y le quedan): la sacudida
  const [hurt, setHurt] = useState(false);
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
    setHurt(false);
    setCaught(null);
    setWarming(true);
    await wait(READY_MS);
    if (visit.current !== mine) return;
    await run.start();
    if (visit.current !== mine) return;
    setWarming(false);
  }

  async function guess(suspect: PublicSuspect) {
    if (!view || view.finished || pending) return;
    const mine = visit.current;
    const before = view.score;
    setPending(suspect);
    const next = await run.move({ action: "guess", index: view.moves, player: suspect.id });
    setPending(null);
    if (!next || visit.current !== mine) return;
    if (next.score > before) {
      playSound(cheerText(next.score) ? "streak" : "hit");
      setCaught(next.score);
    } else if (next.lives < view.lives) {
      // Cada fallo cuesta una vida: siempre la sacudida
      playSound("miss");
      if (!next.finished) {
        setHurt(true);
        timers.current.push(window.setTimeout(() => visit.current === mine && setHurt(false), HURT_MS));
      }
    }
    // Sin mapa que enseñar (no quedan jugadores), directo a GAME OVER
    if (next.finished && next.map) {
      setHolding(true);
      timers.current.push(window.setTimeout(() => visit.current === mine && setHolding(false), LOSS_MS));
    }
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
    setHurt(false);
    setWarming(false);
    setPending(null);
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
      aside={playing && view ? <HudLives left={view.lives} total={LIVES} /> : <FreePlay />}
    />
  );

  if (over && view) {
    const answer = view.answer;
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
          {answer && <EscapedCard player={answer} note={`Salario: ${salaryText(answer.profile.salary, answer.profile.salaryApprox)}`} />}
        </GameOver>
      </ArcadeScreen>
    );
  }

  if (!playing || !view || !view.map) {
    return (
      <ArcadeScreen stage="PLAYING" hud={hud} controls={WAITING}>
        <GameIntro
          game="tiro-ciego"
          text={
            <>
              El mapa de tiro de un jugador de esta temporada, sin nombre. <span className="text-cab-yellow">¿Quién es?</span> Cada fallo te quita una vida y destapa otra
              pista.
            </>
          }
          rules={RULES}
          extra="Más grande, más tiros · el color, frente a la media de la liga · acierta y sale otro"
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
  return (
    <ArcadeScreen stage="PLAYING" hud={hud} controls={PLAYING} jolt={holding || hurt}>
      <section
        aria-label="Partida"
        className="grid flex-1 content-start gap-3 flat:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] flat:gap-x-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:content-center lg:gap-x-10"
      >
        <div className="relative flex min-w-0 flex-col gap-1.5 flat:sticky flat:top-0 flat:self-start lg:sticky lg:top-0 lg:self-start">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="cab-glow shrink-0 font-press text-[11px] leading-none text-cab-yellow lg:text-[15px]">
              <PixelText>Su mapa de tiro</PixelText>
            </h2>
            <p className="min-w-0 truncate font-crt text-[17px] leading-none text-cab-mute lg:text-[20px]"><MapPeriod map={view.map} /></p>
          </div>
          <ShotMapPanel key={first} map={view.map} />
          {caught !== null && <StreakBurst key={caught} streak={caught} />}
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
          {!view.finished && view.previous && view.guesses.length === 0 && !pending && <CaughtBanner player={view.previous} />}
          {view.finished ? (
            <p role="status" className="cab-blink border-2 border-cab-red bg-black/60 px-3 py-3 text-center font-press text-[12px] leading-none text-cab-red lg:text-[15px]">
              <PixelText>¡Sin vidas!</PixelText>
            </p>
          ) : (
            <PlayerSearch
              look="cab"
              options={list}
              said={said}
              pending={pending !== null || run.pending}
              onPick={(suspect) => void guess(suspect)}
              onEscape={cabinet.exit}
              notice={run.notice}
              placeholder="Escribe un nombre…"
              hint="Cada fallo: −1 vida y otra pista."
              nothing="Nadie con ese nombre entre los que pueden salir."
            />
          )}
          <GuessLog guesses={view.guesses} pending={pending} first={first} seen={run.seen} />
          <Clues key={first} clues={view.clues} />
        </div>
      </section>
    </ArcadeScreen>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Su mapa de tiro

/** Ancho del mapa: de pie, que quepa la partida entera; tumbado y en escritorio, según la altura de la pantalla. */
const MAP_WIDTH = "max-w-[31svh] flat:max-w-[52svh] lg:max-w-[min(600px,56svh)]";

/** El mapa en hexágonos, sus tres cifras (tumbado, al lado) y la leyenda (en el móvil, solo frío y caliente). */
function ShotMapPanel({ map }: { map: ShotMap }) {
  return (
    <div className="flex flex-col gap-1.5 flat:grid flat:grid-cols-[minmax(0,1fr)_auto] flat:items-start flat:gap-2 lg:gap-2">
      <div className={cn("mx-auto aspect-[500/404.5] w-full border-2 border-cab-line bg-black", MAP_WIDTH)}>
        <ShotHexMap bins={map.bins} attempts={map.attempts} />
      </div>
      <dl className="mx-auto grid w-full grid-cols-3 gap-1.5 flat:w-28 flat:grid-cols-1 lg:max-w-[min(600px,56svh)] lg:gap-2">
        <Stat label="Tiros" value={String(map.attempts)} note={`${map.games} partidos`} />
        <Stat label="Acierto" value={pct(map.made, map.attempts)} note={`${map.made} dentro`} />
        <Stat label="Triples" value={pct(map.madeThrees, map.threes)} note={`${map.madeThrees} de ${map.threes}`} />
      </dl>
      <MapLegend />
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex flex-col gap-1 border-2 border-cab-line bg-black/50 px-2 py-1 lg:px-2.5 lg:py-2">
      <dt className="font-press text-[8px] leading-none text-cab-mute lg:text-[9px]">
        <PixelText>{label}</PixelText>
      </dt>
      <dd className="font-crt text-[20px] leading-none tabular-nums text-white lg:text-[26px]">{value}</dd>
      <dd className="hidden font-crt text-[18px] leading-none text-cab-mute lg:block">{note}</dd>
    </div>
  );
}

function MapLegend() {
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-crt text-[16px] leading-none text-cab-mute flat:hidden lg:text-[18px]">
      <span className="hidden items-center gap-1.5 lg:flex">
        <svg viewBox="-40 -14 80 28" className="h-4 w-11" aria-hidden>
          {[0.35, 0.65, 1].map((s, i) => (
            <polygon key={i} points={hexCorners(-26 + i * 24, 0, 12 * s)} fill="#94a3b8" />
          ))}
        </svg>
        Más grande, más tiros
      </span>
      <span className="flex items-center gap-1.5">
        Frío
        <span aria-hidden className="h-2.5 w-16 border border-black lg:w-20" style={{ background: `linear-gradient(90deg, ${toneColor(-1)}, ${toneColor(0)}, ${toneColor(0.5)}, ${toneColor(1)})` }} />
        Caliente
        <span className="hidden lg:inline">· frente a la liga</span>
      </span>
    </p>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Pistas

/** Las cinco pistas: la conferencia de salida y una más con cada fallo con este jugador (todas al perder). */
function Clues({ clues }: { clues: RevealedClue[] }) {
  const byKey = new Map(clues.map((c) => [c.key, c.text]));
  return (
    <ol aria-label="Pistas" className="grid grid-cols-2 gap-1.5 lg:gap-2">
      {CLUE_ORDER.map((key, i) => {
        const text = byKey.get(key) ?? null;
        return (
          <li
            key={key}
            aria-label={CLUE_LABEL[key]}
            className={cn(
              "flex min-h-8 flex-col justify-center gap-1 border-2 px-2 py-1.5 lg:min-h-15 lg:px-2.5 lg:py-2",
              key === "team" && "col-span-2",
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
              <span className="hidden font-crt text-[17px] leading-none text-cab-mute flat:block lg:block lg:text-[19px]">Al {ordinal(i - FREE_CLUES + 1)} fallo</span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
