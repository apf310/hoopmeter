"use client";

// ¿Más o menos? dentro de la recreativa (Tarea 8B.2c; antes Tareas 8.2 y 8B.2): duelos contrarreloj hasta el primer fallo.
// Las preguntas las da el servidor de una en una (la cifra del segundo jugador solo llega al responder; el reloj que cuenta
// es el suyo). Al salir a mitad (ESC, MENÚ o atrás), la pregunta que estaba en pantalla cuenta como fallo y la racha queda
// apuntada (lo decide el servidor). Aquí solo se pinta lo que devuelve, con el marcador y los mandos de `ArcadeScreen`.
import Image from "next/image";
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import { ANSWER_MS, CATEGORIES, CATEGORY_ORDER, formatValue, questionText, REVEAL_MS, type AskedQuestion, type Category, type Choice, type HiddenSide, type Reveal, type StreakView } from "@/lib/mas-o-menos";
import { cheerText, scoreToBeat, type Minigame, type TopPeriod } from "@/lib/minijuegos";
import { playSound } from "@/lib/minijuegos-sound";
import { useDeviceRecords } from "@/lib/minijuegos-store";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { splitName } from "@/lib/player-card";
import { cn } from "@/lib/utils";
import { ArcadeScreen } from "../cabinet/ArcadeScreen";
import { useCabinet } from "../cabinet/cabinet-context";
import type { Control } from "../cabinet/ControlLegend";
import { FreePlay, GameHud, HudTimer } from "../cabinet/GameHud";
import { GameOver } from "../cabinet/GameOver";
import { PixelArrow } from "../cabinet/icons";
import { PixelText } from "../cabinet/PixelText";
import { useArcadeKeys } from "../cabinet/use-arcade-keys";
import { CartArt } from "../CartArt";
import { useMinigameRun } from "../use-run";
import { useTopBoard } from "../use-top-board";

const SECONDS = ANSWER_MS / 1000;
/** Los últimos segundos: en rojo, parpadeando y con un pitido. */
const URGENT = 5;
/** "¡PREPARADO!" antes de pedir la primera pregunta (su reloj empieza al llegar). */
const READY_MS = 800;
/**
 * Hasta cuánto se amplía la foto respecto al ancho de la carta (175 % = se ve el 57 % central): la cabeza nunca se corta
 * (ocupa el 30-70 % de las fotos de la NBA) y en el móvil la cara sale grande; solo se pierden los extremos de los hombros.
 */
const PHOTO_ZOOM = "w-[175%]";
/** Mismo tamaño en la carta y en la precarga: así la foto que se precarga es la misma que se pinta (la de 520 px en el escritorio). */
const PHOTO_SIZES = "(min-width: 1024px) 30vw, 88vw";

const PLAYING: readonly Control[] = [
  { keys: ["up"], label: "Más" },
  { keys: ["down"], label: "Menos" },
];
const WAITING: readonly Control[] = [{ keys: ["ENTER"], label: "Empezar" }];

type Duel = {
  question: AskedQuestion;
  /** undefined = sin contestar; null = se acabó el tiempo. */
  pending: Choice | null | undefined;
  reveal: Reveal | null;
  /** La racha después de contestar (para el "+1" y el "¡RACHA!"). */
  streak: number;
  /** Cuándo apareció en pantalla (reloj del dispositivo: el que cuenta es el del servidor). */
  shownAt: number;
  /** Las fotos de la siguiente, para que estén ya descargadas. */
  upcoming: AskedQuestion | null;
};

type Logged = { question: AskedQuestion; reveal: Reveal };

const newDuel = (question: AskedQuestion): Duel => ({ question, pending: undefined, reveal: null, streak: 0, shownAt: Date.now(), upcoming: null });
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function MasGame({ game }: { game: Minigame }) {
  const cabinet = useCabinet();
  const run = useMinigameRun<StreakView>(game, { autoStart: false, resultOf: (v) => ({ score: v.hits }), movesOf: (v) => v.answered });
  const { view } = run;
  const [duel, setDuel] = useState<Duel | null>(null);
  const [left, setLeft] = useState(SECONDS);
  const [warming, setWarming] = useState(false);
  const [log, setLog] = useState<Logged[]>([]);
  const [period, setPeriod] = useState<TopPeriod>("semana");
  const records = useDeviceRecords();
  const top = useTopBoard(game.id, period, { refresh: run.saves });
  const timers = useRef<number[]>([]);
  // Pregunta ya contestada: el reloj y un doble toque no la mandan dos veces
  const answered = useRef<number | null>(null);
  // Cambia al salir: lo que llegue después del servidor ya no se enseña
  const visit = useRef(0);

  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  const show = (question: AskedQuestion) => {
    setLeft(SECONDS);
    setDuel(newDuel(question));
  };

  /** INSERT COIN: "¡PREPARADO!" y la primera pregunta. */
  async function begin() {
    if (warming || run.phase === "loading") return;
    const mine = ++visit.current;
    clearTimers();
    answered.current = null;
    setLog([]);
    setDuel(null);
    setWarming(true);
    await wait(READY_MS);
    if (visit.current !== mine) return;
    const first = await run.start();
    if (visit.current !== mine) return;
    setWarming(false);
    if (first?.question && !first.finished) show(first.question);
  }

  /** Seguir una partida que se quedó entre dos preguntas (al recargar justo después de acertar). */
  function resume() {
    answered.current = null;
    if (view?.question && !view.finished) show(view.question);
  }

  const press = () => (view && !view.finished ? resume() : void begin());

  async function answer(choice: Choice | null) {
    if (!duel || duel.pending !== undefined) return;
    const q = duel.question;
    if (answered.current === q.index) return;
    answered.current = q.index;
    const mine = visit.current;
    setDuel({ ...duel, pending: choice });

    const next = await run.move({ action: "answer", index: q.index, choice });
    if (visit.current !== mine) return;
    if (!next) {
      // Se sigue con CONTINUAR: el servidor dice dónde estaba (y si la pregunta contó)
      setDuel(null);
      return;
    }
    const reveal = next.last;
    if (reveal) {
      setLog((current) => [...current.filter((l) => l.question.index !== q.index), { question: q, reveal }]);
      playSound(reveal.hit ? (cheerText(next.hits) ? "streak" : "hit") : "miss");
    }
    setDuel((d) => (d && d.question.index === q.index ? { ...d, reveal, streak: next.hits, upcoming: next.question } : d));
    timers.current.push(
      window.setTimeout(() => {
        if (visit.current !== mine) return;
        if (next.finished || !next.question) setDuel(null);
        else show(next.question);
      }, REVEAL_MS)
    );
  }

  // Reloj de la pregunta: al llegar a cero, cuenta como fallo. Solo se pinta al cambiar de segundo
  const onTimeUp = useEffectEvent(() => void answer(null));
  const onSecond = useEffectEvent((second: number) => {
    setLeft(second);
    if (second > 0 && second <= URGENT) playSound("tick");
  });
  const ticking = duel && duel.pending === undefined ? duel : null;
  useEffect(() => {
    if (!ticking) return;
    let last = SECONDS;
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - ticking.shownAt;
      const second = Math.max(0, Math.ceil((ANSWER_MS - elapsed) / 1000));
      if (second !== last) {
        last = second;
        onSecond(second);
      }
      if (elapsed >= ANSWER_MS) onTimeUp();
    }, 100);
    return () => window.clearInterval(timer);
  }, [ticking]);

  // Al llegar con PRESS START, la partida empieza sola (en un instante: el modo estricto monta dos veces)
  const onShow = useEffectEvent(() => {
    if (cabinet.takeLaunch(game.id)) void begin();
  });
  useEffect(() => {
    const timer = window.setTimeout(() => onShow(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  // Al salir (la página se queda oculta o se va): fuera la pregunta y, si se estaba jugando, la racha se apunta
  const onLeave = useEffectEvent(() => {
    visit.current++;
    clearTimers();
    if (duel) run.leave(duel.pending === undefined ? 0 : REVEAL_MS + 300);
    setDuel(null);
    setWarming(false);
  });
  useEffect(() => () => onLeave(), []);

  const over = !!view?.finished && !duel && !warming;

  useArcadeKeys((key) => {
    if (over) return false;
    if (duel) {
      if (key === "up" || key === "1") void answer("mas");
      else if (key === "down" || key === "2") void answer("menos");
      else return false;
      return true;
    }
    if (key !== "enter") return false;
    press();
    return true;
  });

  const score = view?.hits ?? 0;
  const hud = (
    <GameHud
      game={game}
      score={duel?.reveal ? duel.streak : score}
      best={scoreToBeat(top.board, records?.[game.id])}
      aside={duel ? <HudTimer left={left} urgent={left <= URGENT} /> : <FreePlay />}
    />
  );

  if (over && view) {
    return (
      <ArcadeScreen stage="GAME_OVER" hud={hud}>
        <GameOver
          key={run.run}
          game={game}
          result={{ score: view.hits }}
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
          <Review log={log} />
        </GameOver>
      </ArcadeScreen>
    );
  }

  return (
    <ArcadeScreen stage="PLAYING" hud={hud} controls={duel ? PLAYING : WAITING} jolt={duel?.reveal?.hit === false}>
      {duel ? (
        <DuelScreen duel={duel} left={left} notice={run.notice} onAnswer={answer} />
      ) : (
        <Ready
          warming={warming || run.phase === "loading"}
          resume={!!view && !view.finished}
          failure={run.phase === "failed" ? run.error : null}
          notice={run.notice}
          onStart={press}
        />
      )}
    </ArcadeScreen>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Antes de jugar: la demo, las reglas y PRESS START (o "¡PREPARADO!" si se viene del menú)

const RULES = [
  { big: String(SECONDS), text: "Segundos cada una" },
  { big: "1", text: "Fallo y se acaba" },
  { big: "+1", text: "Por acierto seguido" },
] as const;

// En una pantalla ancha (el escritorio o el móvil tumbado) no cabe en columna: la demo a un lado y el resto al otro,
// con PRESS START siempre a la vista. En columna, el contenedor del texto no existe (`contents`)
const BESIDE =
  "flat:grid flat:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] flat:content-center flat:items-center flat:gap-x-6 lg:grid lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)] lg:content-center lg:items-center lg:gap-x-12";
const BESIDE_TEXT = "flat:flex flat:flex-col flat:items-center flat:gap-3 lg:flex lg:flex-col lg:items-center lg:gap-5 lg:low:gap-4";

function Ready({ warming, resume, failure, notice, onStart }: { warming: boolean; resume: boolean; failure: string | null; notice: string | null; onStart: () => void }) {
  return (
    <section aria-label="Cómo se juega" className={cn("flex flex-1 flex-col items-center justify-center gap-5 text-center", BESIDE)}>
      <div className="cab-demo w-full max-w-[300px] flat:justify-self-center lg:max-w-[420px] lg:justify-self-end lg:low:max-w-[330px]">
        <CartArt game="mas-o-menos" className="aspect-[8/5] bg-black" />
        <span aria-hidden className="cab-roll" />
      </div>
      <div className={cn("contents", BESIDE_TEXT)}>
        <p className="max-w-2xl font-crt text-[21px] leading-[1.1] text-cab-ink flat:text-[18px] lg:text-[26px]">
          Te damos la cifra de un jugador. <span className="text-cab-yellow">¿La del otro es más o menos?</span> Salarios, media Hoopmeter y promedios de puntos, rebotes y
          asistencias: cada vez, más difíciles.
        </p>
        <ul className="grid w-full max-w-2xl grid-cols-3 gap-2 lg:gap-4">
          {RULES.map((rule) => (
            <li key={rule.text} className="flex flex-col items-center gap-2 border-2 border-cab-line bg-black/40 px-1.5 py-2.5 flat:py-1.5 lg:py-3.5">
              <span className="cab-glow font-press text-[20px] leading-none text-cab-cyan lg:text-[28px]">{rule.big}</span>
              <span className="font-crt text-[17px] leading-none text-cab-ink lg:text-[20px]">{rule.text}</span>
            </li>
          ))}
        </ul>
        <p className="hidden font-crt text-[18px] leading-none text-cab-mute lg:block">{CATEGORY_ORDER.map((c) => CATEGORIES[c].short).join(" · ")}</p>

        <div className="flex min-h-16 w-full max-w-md flex-col items-center justify-center gap-3">
          {warming ? (
            <p role="status" className="cab-blink cab-glow font-press text-[18px] leading-none text-cab-yellow lg:text-[26px]">
              ¡PREPARADO!
            </p>
          ) : (
            <button type="button" onClick={onStart} className="cab-start flex h-14 w-full items-center justify-center gap-3 font-press text-[16px] leading-none outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cab-cyan lg:h-16 lg:text-[22px]">
              <PixelArrow to="right" className="cab-blink size-[10px] lg:size-[14px]" />
              <span className="cab-start-text">{failure ? "REINTENTAR" : resume ? "CONTINUAR" : "PRESS START"}</span>
              <PixelArrow to="left" className="cab-blink size-[10px] lg:size-[14px]" />
            </button>
          )}
        </div>
        {(failure || notice || resume) && (
          <p role={failure ? "alert" : undefined} className={cn("max-w-md font-crt text-[19px] leading-tight", failure ? "text-cab-red" : notice ? "text-cab-yellow" : "text-cab-mute")}>
            {failure ?? notice ?? "Tu partida sigue con la pregunta siguiente."}
          </p>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// La pregunta

function DuelScreen({ duel, left, notice, onAnswer }: { duel: Duel; left: number; notice: string | null; onAnswer: (c: Choice) => void }) {
  const q = duel.question;
  const { reveal } = duel;
  const tone = reveal ? (reveal.hit ? "hit" : "miss") : null;
  const urgent = left <= URGENT;
  const category = CATEGORIES[q.category];
  const timeUp = reveal && (reveal.choice === null || reveal.late);

  return (
    <section aria-label="Pregunta" className="cab-duel flex flex-1 flex-col gap-3 lg:gap-4 lg:low:gap-3">
      {/* Qué se compara, en grande */}
      <div data-area="head" className="flex items-baseline justify-between gap-3">
        <h2 className="cab-glow truncate font-press text-[15px] leading-none text-cab-yellow lg:text-[24px] lg:low:text-[20px]">
          <PixelText>{category.title}</PixelText>
        </h2>
        <p className="shrink-0 font-crt text-[17px] leading-none text-cab-mute lg:text-[20px]">{category.detail(q.season)}</p>
      </div>
      {/* Reloj en bloques: uno por segundo */}
      <div
        data-area="clock"
        role="progressbar"
        aria-label="Tiempo"
        aria-valuemin={0}
        aria-valuemax={SECONDS}
        aria-valuenow={left}
        className="grid gap-[3px]"
        style={{ gridTemplateColumns: `repeat(${SECONDS}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: SECONDS }, (_, i) => (
          <span key={i} className={cn("h-2.5 border border-black lg:h-3", i < left ? (urgent ? "bg-cab-red" : "bg-cab-yellow") : "bg-cab-line")} />
        ))}
      </div>

      <div data-area="cards" className="relative grid min-h-[190px] flex-1 grid-cols-2 gap-2.5 lg:max-h-[540px] lg:gap-5">
        <PlayerCard side={q.a} value={<Value category={q.category} value={q.a.value} />} />
        <PlayerCard side={q.b} right tone={tone} value={reveal ? <Value category={q.category} value={reveal.value} count /> : <span className="cab-blink text-cab-cyan">???</span>} />
        <span aria-hidden className="absolute left-1/2 top-[40%] z-[5] -translate-x-1/2 border-2 border-black bg-cab-orange px-1.5 pb-1.5 pt-2 font-press text-[11px] leading-none text-black shadow-[3px_3px_0_#000] lg:px-2.5 lg:pb-2 lg:pt-2.5 lg:text-[16px]">
          VS
        </span>
        <span key={`corte-${q.index}`} aria-hidden className="cab-cut" />
        {reveal && <Burst key={q.index} reveal={reveal} streak={duel.streak} />}
      </div>

      <p data-area="ask" aria-live="polite" className="min-h-[2lh] text-center lg:min-h-[1lh] font-crt text-[20px] leading-[1.05] text-cab-ink lg:text-[28px]">
        {reveal ? (
          <span className={reveal.hit ? "text-cab-green" : "text-cab-red"}>
            {reveal.hit ? "¡Acierto!" : `${timeUp ? "¡Se acabó el tiempo!" : "¡Fallo!"} Era ${reveal.correct === "mas" ? "MÁS" : "MENOS"}.`}
          </span>
        ) : (
          questionText(q.category, q.a, q.b)
        )}
      </p>

      <div data-area="buttons" className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-3 lg:mx-auto lg:w-full lg:max-w-3xl lg:gap-6">
          <AnswerButton choice="mas" duel={duel} onAnswer={onAnswer} />
          <AnswerButton choice="menos" duel={duel} onAnswer={onAnswer} />
        </div>
        {notice && <p className="text-center font-crt text-[18px] leading-tight text-cab-yellow">{notice}</p>}
      </div>

      {/* Fotos de la siguiente pregunta, ya descargándose mientras se enseña la cifra */}
      {duel.upcoming && (
        <div aria-hidden className="hidden">
          {[duel.upcoming.a.id, duel.upcoming.b.id].map((id) => (
            <div key={id} className="relative size-10">
              <PlayerPhoto id={id} fill sizes={PHOTO_SIZES} priority />
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** "+1" (y "¡RACHA!") en verde al acertar; al fallar, la sacudida ya la da la pantalla. */
function Burst({ reveal, streak }: { reveal: Reveal; streak: number }) {
  const cheer = reveal.hit ? cheerText(streak) : null;
  return (
    <span aria-hidden className="cab-float pointer-events-none absolute inset-x-0 top-[24%] z-10 flex flex-col items-center gap-2.5 font-press leading-none">
      {reveal.hit ? (
        <>
          <span className="cab-outline text-[40px] text-cab-green lg:text-[64px]">+1</span>
          {cheer && (
            <span className="cab-outline text-[14px] text-cab-yellow lg:text-[22px]">
              <PixelText>{cheer}</PixelText>
            </span>
          )}
        </>
      ) : (
        <span className="cab-outline text-[22px] text-cab-red lg:text-[36px]">{reveal.choice === null || reveal.late ? "TIME UP" : "MISS"}</span>
      )}
    </span>
  );
}

/** Un jugador como un cromo retro: su color de equipo, la foto, el apellido y la cifra en un marcador. */
function PlayerCard({ side, value, right = false, tone = null }: { side: HiddenSide; value: ReactNode; right?: boolean; tone?: "hit" | "miss" | null }) {
  const { first, last } = splitName(side.name);
  return (
    <article
      aria-label={side.name}
      data-tone={tone ?? undefined}
      className="cab-card relative min-w-0 overflow-hidden"
      style={{ "--team": side.team.color, "--accent": side.team.accent, "--tilt": right ? "245deg" : "115deg" } as CSSProperties}
    >
      <Image
        src={teamLogoUrl(side.teamId)}
        alt=""
        width={240}
        height={240}
        unoptimized
        loading="eager"
        className={cn("pointer-events-none absolute top-8 size-[200px] max-w-none opacity-15 lg:size-[300px]", right ? "-left-14" : "-right-14")}
      />
      <div className="absolute inset-0 flex flex-col">
        <p className={cn("relative z-[1] flex items-center gap-2 px-2.5 pt-2.5 font-crt text-[17px] leading-none text-white lg:px-4 lg:pt-3.5 lg:text-[22px]", right && "flex-row-reverse")}>
          <span className="bg-black px-1.5 pb-0.5 pt-1 font-press text-[9px] text-[color:var(--accent)] lg:text-[11px]">{side.team.abbr}</span>
          <span className="truncate [text-shadow:2px_2px_0_#000]">{first}</span>
        </p>
        {/* La foto, entera y lo más grande que quepa: ni la cabeza ni la barbilla se cortan nunca (contain) */}
        <div className="relative min-h-0 flex-1 [mask-image:linear-gradient(to_bottom,black_70%,transparent)]">
          <div className={cn("absolute inset-y-0 left-1/2 -translate-x-1/2", PHOTO_ZOOM)}>
            <PlayerPhoto key={side.id} id={side.id} alt={side.name} fill sizes={PHOTO_SIZES} priority className="object-contain object-bottom" />
          </div>
        </div>
        {/* En el móvil, el apellido encima de la cifra; en el escritorio (cartas anchas), en una fila y la cifra hacia el centro */}
        <div
          className={cn(
            "relative -mt-6 flex flex-col gap-1.5 px-2.5 pb-2.5 lg:-mt-12 lg:flex-row lg:flex-wrap lg:items-end lg:justify-between lg:gap-x-4 lg:gap-y-2 lg:px-4 lg:pb-4",
            right && "items-end text-right lg:flex-row-reverse"
          )}
        >
          <p className={cn("min-w-0 max-w-full font-crt uppercase leading-[0.85] text-white [overflow-wrap:anywhere] [text-shadow:2px_2px_0_#000,0_0_10px_#000]", surnameClass(last))}>{last}</p>
          <p className="cab-display flex h-10 shrink-0 items-center px-2 font-press text-[17px] leading-none text-white lg:h-16 lg:px-3.5 lg:text-[32px] lg:low:h-14 lg:low:text-[28px]">{value}</p>
        </div>
      </div>
      {tone && (
        <span
          aria-hidden
          className={cn(
            "absolute top-9 z-[2] grid size-9 place-items-center border-2 border-black font-press text-[16px] text-black shadow-[2px_2px_0_#000] lg:top-12 lg:size-12 lg:text-[22px]",
            right ? "right-2.5 lg:right-4" : "left-2.5 lg:left-4",
            tone === "hit" ? "bg-cab-green" : "bg-cab-red"
          )}
        >
          {tone === "hit" ? "✓" : "✗"}
        </span>
      )}
    </article>
  );
}

/** Apellido lo más grande posible sin salirse de la carta. */
function surnameClass(last: string): string {
  if (last.length <= 8) return "text-[34px] lg:text-[60px] lg:low:text-[50px]";
  if (last.length <= 11) return "text-[28px] lg:text-[50px] lg:low:text-[42px]";
  return "text-[23px] lg:text-[40px] lg:low:text-[34px]";
}

/** Cifra con la unidad pequeña ("18,4 M$"); al destaparse, sube desde cero. */
function Value({ category, value, count = false }: { category: Category; value: number; count?: boolean }) {
  const shown = useCountUp(value, count);
  const [number, unit] = formatValue(category, shown).split(" ");
  return (
    <>
      {number}
      {unit && <span className="ml-1.5 font-crt text-[18px] lg:text-[30px]">{unit}</span>}
    </>
  );
}

const COUNT_MS = 550;

/** Sube desde cero hasta la cifra (con decimales: los promedios). */
function useCountUp(target: number, animate: boolean): number {
  const [value, setValue] = useState(animate ? 0 : target);
  useEffect(() => {
    if (!animate) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const frame = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(frame);
    }
    const start = performance.now();
    let frame = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / COUNT_MS);
      setValue(target * (1 - (1 - k) ** 3));
      if (k < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, animate]);
  return animate ? value : target;
}

/** MÁS y MENOS: pulsadores de recreativa que se hunden; al destaparse, verde el acierto y rojo el fallo. */
function AnswerButton({ choice, duel, onAnswer }: { choice: Choice; duel: Duel; onAnswer: (c: Choice) => void }) {
  const { reveal, pending } = duel;
  const chosen = pending === choice;
  const state = reveal ? (chosen ? (reveal.hit ? "hit" : "miss") : reveal.correct === choice ? "right" : "idle") : chosen ? "down" : "idle";
  const mas = choice === "mas";
  return (
    <button
      type="button"
      // aria-disabled y no disabled: un botón desactivado con el foco se traga las teclas en Chrome
      aria-disabled={pending !== undefined}
      onClick={() => onAnswer(choice)}
      aria-keyshortcuts={mas ? "ArrowUp 1" : "ArrowDown 2"}
      data-state={state}
      data-waiting={pending !== undefined ? "" : undefined}
      style={{ "--btn": mas ? "var(--color-cab-yellow)" : "var(--color-cab-cyan)" } as CSSProperties}
      className="cab-btn relative flex h-16 items-center flat:h-13 justify-center gap-3 text-[20px] outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white lg:h-[76px] lg:text-[28px] lg:low:h-16"
    >
      <span aria-hidden className="absolute left-2.5 top-2 hidden font-press text-[9px] opacity-60 pointer-fine:block">{mas ? "↑ 1" : "↓ 2"}</span>
      <PixelArrow to={mas ? "up" : "down"} className="size-[14px] lg:size-[21px]" />
      <PixelText>{mas ? "Más" : "Menos"}</PixelText>
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Al acabar

/** Repaso: cada pregunta con las dos cifras (ya no hay nada que esconder). Solo las que se han jugado aquí. */
function Review({ log }: { log: Logged[] }) {
  if (log.length === 0) return null;
  return (
    <details className="group w-full max-w-xl border-2 border-cab-line bg-black/40">
      <summary className="flex cursor-pointer list-none items-center gap-3 px-3 py-3 font-press text-[10px] leading-none text-cab-cyan outline-none focus-visible:outline-2 focus-visible:outline-cab-yellow lg:text-[11px] [&::-webkit-details-marker]:hidden">
        <PixelText>{log.length === 1 ? "Repasa la pregunta" : `Repasa las ${log.length} preguntas`}</PixelText>
        <PixelArrow to="down" className="ml-auto size-[7px] group-open:rotate-180" />
      </summary>
      <ol className="border-t-2 border-cab-line">
        {log.map(({ question: q, reveal }) => (
          <li key={q.index} className="flex items-center gap-3 border-b-2 border-black/60 px-3 py-2 last:border-b-0">
            <span
              aria-label={reveal.hit ? "Acierto" : "Fallo"}
              className={cn("grid size-7 shrink-0 place-items-center border-2 border-black font-press text-[9px] text-black", reveal.hit ? "bg-cab-green" : "bg-cab-red")}
            >
              {q.index + 1}
            </span>
            <div className="min-w-0 flex-1 font-crt text-[18px] leading-[1.05] text-cab-ink">
              <p className="text-cab-mute">{CATEGORIES[q.category].short}</p>
              <p>
                {q.a.name} <span className="text-cab-yellow">{formatValue(q.category, q.a.value)}</span>
                <span className="text-cab-mute"> · </span>
                {q.b.name} <span className="text-cab-yellow">{formatValue(q.category, reveal.value)}</span>
              </p>
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}
