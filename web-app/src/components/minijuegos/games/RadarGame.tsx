"use client";

// El Radar dentro de la recreativa (Tarea 8B.2c; antes Tareas 8.3 y 8B.2): el radar de un jugador, sus intentos con las
// cinco pistas y, al acertarlo, el siguiente. Gastar los seis intentos con uno acaba la partida. Sin reloj: salir a mitad
// no pierde nada y la partida sigue al volver (en esta pestaña). Solo pinta lo que devuelve el servidor.
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { CLUE_LABEL, CLUE_ORDER, clueText, MAX_GUESSES, NEAR, type Clue, type ClueKey, type GuessRow, type PublicSuspect, type RadarView } from "@/lib/adivina";
import { cheerText, MINIJUEGOS_RUN_PREFIX, scoreToBeat, type Minigame, type TopPeriod } from "@/lib/minijuegos";
import { playSound } from "@/lib/minijuegos-sound";
import { useDeviceRecords } from "@/lib/minijuegos-store";
import { cn } from "@/lib/utils";
import { ArcadeScreen } from "../cabinet/ArcadeScreen";
import { useCabinet } from "../cabinet/cabinet-context";
import type { Control } from "../cabinet/ControlLegend";
import { GameIntro } from "../cabinet/GameIntro";
import { FreePlay, GameHud, HudPips } from "../cabinet/GameHud";
import { GameOver } from "../cabinet/GameOver";
import { PixelArrow } from "../cabinet/icons";
import { PixelText } from "../cabinet/PixelText";
import { CaughtBanner, EscapedCard } from "../cabinet/PlayerReveal";
import { useArcadeKeys } from "../cabinet/use-arcade-keys";
import { PlayerSearch, TeamMark } from "../PlayerSearch";
import { RadarHuella } from "../RadarHuella";
import { useMinigameRun, usePlayerList } from "../use-run";
import { useTopBoard } from "../use-top-board";

/** "¡PREPARADO!" antes del primer jugador. */
const READY_MS = 800;
/** Al gastar el último intento: la fila en rojo y la sacudida antes de GAME OVER. */
const LOSS_MS = 1600;

const PLAYING: readonly Control[] = [
  { keys: ["A-Z"], label: "Escribe" },
  { keys: ["up", "down"], label: "Elegir" },
  { keys: ["ENTER"], label: "Decir" },
];
const WAITING: readonly Control[] = [{ keys: ["ENTER"], label: "Empezar" }];

const RULES = [
  { big: String(MAX_GUESSES), text: "Intentos por jugador" },
  { big: String(CLUE_ORDER.length), text: "Pistas por intento" },
  { big: "+1", text: "Por jugador acertado" },
] as const;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function RadarGame({ game }: { game: Minigame }) {
  const cabinet = useCabinet();
  const run = useMinigameRun<RadarView>(game, { autoStart: false, resultOf: (v) => ({ score: v.score }), movesOf: (v) => v.moves });
  const { view } = run;
  const { list } = usePlayerList<PublicSuspect>(game, view?.day ?? null);
  const [pending, setPending] = useState<PublicSuspect | null>(null);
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
    } else {
      playSound(next.finished ? "miss" : "tick");
    }
    if (next.finished) {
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
      aside={playing && view ? <HudPips label="Intentos" left={view.left} total={MAX_GUESSES} /> : <FreePlay />}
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

  if (!playing || !view) {
    return (
      <ArcadeScreen stage="PLAYING" hud={hud} controls={WAITING}>
        <GameIntro
          game="radar"
          text={
            <>
              El radar de un jugador de esta temporada, sin nombre. <span className="text-cab-yellow">¿Quién es?</span> Cada intento te dice si aciertas conferencia, posición,
              edad, altura y media.
            </>
          }
          rules={RULES}
          extra="Acierta y sale otro · gasta los 6 intentos y se acaba"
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
    <ArcadeScreen stage="PLAYING" hud={hud} controls={PLAYING} jolt={holding}>
      <section
        aria-label="Partida"
        className="grid flex-1 content-start gap-3 flat:grid-cols-[minmax(0,0.85fr)_minmax(0,1fr)] flat:gap-x-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:content-center lg:gap-x-10"
      >
        <div className="relative flex min-w-0 flex-col gap-1.5 flat:sticky flat:top-0 flat:self-start lg:sticky lg:top-0 lg:self-start">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="cab-glow font-press text-[11px] leading-none text-cab-yellow lg:text-[15px]">
              <PixelText>Su radar</PixelText>
            </h2>
            <p className="font-crt text-[17px] leading-none text-cab-mute lg:text-[20px]">Temporada {view.season}</p>
          </div>
          <div className="mx-auto aspect-[440/312] w-full max-w-[36svh] flat:max-w-[78svh] lg:max-w-[600px]">
            {view.radar ? <RadarHuella key={first} radar={view.radar} /> : <div aria-hidden className="size-full bg-cab-line/40" />}
          </div>
          <p className="hidden text-center font-crt text-[19px] leading-none text-cab-mute lg:block">40 en el centro · 99 en el borde · discontinua: la mitad de la liga</p>
          {caught !== null && <Burst key={caught} streak={caught} />}
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:gap-4">
          {!view.finished && view.previous && view.guesses.length === 0 && !pending && <CaughtBanner player={view.previous} />}
          {view.finished ? (
            <p role="status" className="cab-blink border-2 border-cab-red bg-black/60 px-3 py-3 text-center font-press text-[12px] leading-none text-cab-red lg:text-[15px]">
              <PixelText>¡Sin intentos!</PixelText>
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
              hint={`${MAX_GUESSES} intentos con cada jugador.`}
              nothing="Nadie con ese nombre entre los que pueden salir."
            />
          )}
          {(view.guesses.length > 0 || pending) && <Guesses guesses={view.guesses} pending={pending} first={first} seen={run.seen} />}
          <Legend />
        </div>
      </section>
    </ArcadeScreen>
  );
}

function hasSavedRun(id: string): boolean {
  try {
    return sessionStorage.getItem(`${MINIJUEGOS_RUN_PREFIX}${id}`) !== null;
  } catch {
    return false;
  }
}

/** "+1" (y "¡RACHA!") en verde encima del radar nuevo. */
function Burst({ streak }: { streak: number }) {
  const cheer = cheerText(streak);
  return (
    <span aria-hidden className="cab-float pointer-events-none absolute inset-x-0 top-[30%] z-10 flex flex-col items-center gap-2.5 font-press leading-none">
      <span className="cab-outline text-[40px] text-cab-green lg:text-[64px]">+1</span>
      {cheer && (
        <span className="cab-outline text-[14px] text-cab-yellow lg:text-[22px]">
          <PixelText>{cheer}</PixelText>
        </span>
      )}
    </span>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Los intentos con el jugador en curso (el último arriba, junto al buscador)

function Guesses({ guesses, pending, first, seen }: { guesses: GuessRow[]; pending: PublicSuspect | null; first: number; seen: number }) {
  const rows = guesses.map((g, i) => ({ g, n: i + 1, fresh: first + i >= seen })).reverse();
  return (
    <section aria-label="Tus intentos con este jugador" className="border-2 border-cab-line bg-black/40">
      <div className="grid grid-cols-5 gap-1.5 px-2.5 pt-2 lg:px-3">
        {CLUE_ORDER.map((k) => (
          <span key={k} className="text-center font-press text-[8px] leading-none text-cab-mute lg:text-[9px]">
            {CLUE_LABEL[k].toUpperCase()}
          </span>
        ))}
      </div>
      <ol>
        {pending && (
          <Row n={guesses.length + 1} suspect={pending}>
            {CLUE_ORDER.map((k) => (
              <span key={k} className="cab-blink-slow h-10 border-2 border-black bg-cab-line lg:h-11" />
            ))}
          </Row>
        )}
        {rows.map(({ g, n, fresh }) => (
          <Row key={g.id} n={n} suspect={g} hit={g.hit}>
            {CLUE_ORDER.map((k, i) => (
              <Tile key={k} clueKey={k} clue={g.clues[k]} text={clueText(k, g)} delay={fresh ? i : null} />
            ))}
          </Row>
        ))}
      </ol>
    </section>
  );
}

function Row({ n, suspect, hit, children }: { n: number; suspect: PublicSuspect; hit?: boolean; children: ReactNode }) {
  return (
    <li className="border-b-2 border-black/60 px-2.5 py-2 last:border-b-0 lg:px-3">
      <p className="mb-1.5 flex min-w-0 items-center gap-2">
        <span
          className={cn(
            "grid size-6 shrink-0 place-items-center border-2 border-black font-press text-[9px] leading-none",
            hit ? "bg-cab-green text-black" : hit === false ? "bg-cab-line text-cab-ink" : "bg-black text-cab-mute"
          )}
        >
          {n}
        </span>
        <TeamMark teamId={suspect.teamId} size={24} look="cab" />
        <span className={cn("min-w-0 truncate font-crt text-[21px] leading-none lg:text-[23px]", hit === false ? "text-cab-mute" : "text-cab-ink")}>{suspect.name}</span>
        <span className="shrink-0 font-press text-[9px] leading-none text-cab-mute">{suspect.team}</span>
      </p>
      <div className="grid grid-cols-5 gap-1.5">{children}</div>
    </li>
  );
}

const MARK_CLASS = {
  o: "border-black bg-cab-green text-black",
  c: "border-black bg-cab-yellow text-black",
  x: "border-[#5b1d24] bg-[#2a1014] text-[#ff9a9a]",
} as const;

const MARK_WORD = { o: "coincide", c: "cerca", x: "no coincide" } as const;

const DIRECTION_WORD: Record<"age" | "height" | "media", Record<"up" | "down", string>> = {
  age: { up: "es mayor", down: "es más joven" },
  height: { up: "es más alto", down: "es más bajo" },
  media: { up: "tiene más media", down: "tiene menos media" },
};

/** Una pista: el dato del que has dicho, su color y, si no coincide, hacia dónde está el de verdad. */
function Tile({ clueKey, clue, text, delay }: { clueKey: ClueKey; clue: Clue; text: string; delay: number | null }) {
  const direction = clue.dir && clueKey !== "conf" && clueKey !== "pos" ? `: el de verdad ${DIRECTION_WORD[clueKey][clue.dir]}` : "";
  return (
    <span
      role="img"
      aria-label={`${CLUE_LABEL[clueKey]} ${text}, ${MARK_WORD[clue.mark]}${direction}`}
      style={delay === null ? undefined : { animationDelay: `${delay * 90}ms`, animationFillMode: "backwards" }}
      className={cn(
        "relative flex h-10 items-center justify-center border-2 px-0.5 font-crt leading-none whitespace-nowrap lg:h-11",
        text.length > 5 ? "text-[16px] lg:text-[19px]" : "text-[22px] lg:text-[25px]",
        MARK_CLASS[clue.mark],
        delay !== null && "animate-in zoom-in-50 duration-200"
      )}
    >
      {text}
      {clue.dir && <PixelArrow to={clue.dir} className="absolute right-[3px] top-[3px] size-[6px] lg:size-[7px]" />}
    </span>
  );
}

function Legend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 font-crt text-[16px] leading-tight text-cab-mute lg:text-[18px]">
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="size-3 border border-black bg-cab-green" /> Coincide
      </span>
      <span className="flex items-center gap-1.5">
        <span aria-hidden className="size-3 border border-black bg-cab-yellow" /> Cerca
        <span className="hidden lg:inline">
          : ±{NEAR.age} años, ±{NEAR.height} cm, ±{NEAR.media} de media o posición en parte
        </span>
      </span>
      <span className="flex items-center gap-1.5">
        <PixelArrow to="up" className="size-[7px]" />
        <PixelArrow to="down" className="size-[7px]" /> Hacia dónde está
      </span>
    </p>
  );
}
