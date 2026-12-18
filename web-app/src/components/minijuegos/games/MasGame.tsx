"use client";

// ¿Más o menos? del portal (Tarea 8B.2; antes Tarea 8.2): duelos contrarreloj hasta el primer fallo. Las preguntas las da
// el servidor de una en una (la cifra del segundo jugador solo llega al responder; el reloj que cuenta es el suyo). Al
// volver a una partida cortada, la pregunta que estaba en pantalla cuenta como fallo (lo decide el servidor).
import Image from "next/image";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import { ANSWER_MS, CATEGORIES, CATEGORY_ORDER, formatValue, questionText, REVEAL_MS, type AskedQuestion, type Category, type Choice, type HiddenSide, type Reveal, type StreakView } from "@/lib/mas-o-menos";
import type { Minigame } from "@/lib/minijuegos";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { splitName } from "@/lib/player-card";
import { cn } from "@/lib/utils";
import { GameFrame, RunOver } from "../GameFrame";
import { pxButton, pxPanel } from "../ui";
import { useMinigameRun } from "../use-run";
import { BoardTitle } from "./shared";

const URGENT_MS = 5_000;
const SECONDS = ANSWER_MS / 1000;
/**
 * Hasta cuánto se amplía la foto respecto al ancho del panel (175 % = se ve el 57 % central): la cabeza nunca se corta
 * (ocupa el 30-70 % de las fotos de la NBA) y en el móvil la cara sale grande; solo se pierden los extremos de los hombros.
 */
const PHOTO_ZOOM = "w-[175%]";
/** Mismo tamaño en el panel y en la precarga: así la foto que se precarga es la misma que se pinta. */
const PHOTO_SIZES = "(min-width: 768px) 32vw, 88vw";

type Duel = {
  question: AskedQuestion;
  /** undefined = sin contestar; null = se acabó el tiempo. */
  pending: Choice | null | undefined;
  reveal: Reveal | null;
  /** Cuándo apareció en pantalla (reloj del dispositivo: el que cuenta es el del servidor). */
  shownAt: number;
  /** Las fotos de la siguiente, para que estén ya descargadas. */
  upcoming: AskedQuestion | null;
};

type Logged = { question: AskedQuestion; reveal: Reveal };

const newDuel = (question: AskedQuestion): Duel => ({ question, pending: undefined, reveal: null, shownAt: Date.now(), upcoming: null });

export function MasGame({ game }: { game: Minigame }) {
  const run = useMinigameRun<StreakView>(game, { autoStart: false, resultOf: (v) => ({ score: v.hits }), movesOf: (v) => v.answered });
  const { view } = run;
  const [duel, setDuel] = useState<Duel | null>(null);
  const [now, setNow] = useState(0);
  const [log, setLog] = useState<Logged[]>([]);
  const timers = useRef<number[]>([]);
  // Pregunta ya contestada: el reloj y un doble toque no la mandan dos veces
  const answered = useRef<number | null>(null);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  async function start() {
    setLog([]);
    answered.current = null;
    const first = await run.start();
    if (first?.question && !first.finished) setDuel(newDuel(first.question));
  }

  /** Seguir una partida que se quedó entre dos preguntas (al recargar justo después de acertar). */
  function resume() {
    answered.current = null;
    if (view?.question && !view.finished) setDuel(newDuel(view.question));
  }

  async function answer(choice: Choice | null) {
    if (!duel || duel.pending !== undefined) return;
    const q = duel.question;
    if (answered.current === q.index) return;
    answered.current = q.index;
    setDuel({ ...duel, pending: choice });

    const next = await run.move({ action: "answer", index: q.index, choice });
    if (!next) {
      // Se sigue con "Seguir": el servidor dice dónde estaba (y si la pregunta contó)
      setDuel(null);
      return;
    }
    const reveal = next.last;
    if (reveal) setLog((current) => [...current.filter((l) => l.question.index !== q.index), { question: q, reveal }]);
    setDuel((d) => (d && d.question.index === q.index ? { ...d, reveal, upcoming: next.question } : d));
    timers.current.push(window.setTimeout(() => setDuel(next.finished || !next.question ? null : newDuel(next.question)), REVEAL_MS));
  }

  // Reloj de la pregunta: al llegar a cero, cuenta como fallo
  const onTimeUp = useEffectEvent(() => void answer(null));
  const ticking = duel && duel.pending === undefined ? duel : null;
  useEffect(() => {
    if (!ticking) return;
    const timer = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t - ticking.shownAt >= ANSWER_MS) onTimeUp();
    }, 100);
    return () => clearInterval(timer);
  }, [ticking]);

  // Flechas del teclado: ↑ más, ↓ menos
  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === "ArrowUp" || event.key === "ArrowDown") {
      event.preventDefault();
      void answer(event.key === "ArrowUp" ? "mas" : "menos");
    }
  });
  const listening = duel !== null;
  useEffect(() => {
    if (!listening) return;
    const handler = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [listening]);

  const over = view?.finished && !duel;
  return (
    <GameFrame
      game={game}
      hud={[
        { label: "Racha", value: view?.hits ?? 0, tone: "orange" },
        { label: "Preguntas", value: view?.answered ?? 0 },
      ]}
      over={
        over && view ? (
          <RunOver game={game} result={{ score: view.hits }} record={run.record} top={run.top} starting={run.phase === "loading"} onAgain={start}>
            <Review log={log} />
          </RunOver>
        ) : null
      }
      failure={run.phase === "failed" ? run.error : null}
      onRetry={start}
      saves={run.saves}
    >
      {duel ? (
        <DuelScreen duel={duel} remaining={Math.min(ANSWER_MS, Math.max(0, ANSWER_MS - Math.max(0, now - duel.shownAt)))} notice={run.notice} onAnswer={answer} />
      ) : over ? null : (
        <Intro resume={!!view && !view.finished} starting={run.phase === "loading"} notice={run.notice} onStart={view && !view.finished ? resume : start} />
      )}
    </GameFrame>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Antes de jugar

function Intro({ resume, starting, notice, onStart }: { resume: boolean; starting: boolean; notice: string | null; onStart: () => void }) {
  return (
    <section aria-label="Cómo se juega" className={pxPanel("grid gap-4 p-4 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-center md:p-6")}>
      <div className="flex flex-col gap-3">
        <p className="text-[15px] leading-relaxed md:text-base">
          Te damos la cifra de un jugador. <strong className="font-bold text-px-gold">¿La del otro es más o menos?</strong> Salarios de esta temporada, media Hoopmeter y promedios
          de puntos, rebotes y asistencias. Acierta seguidas hasta el primer fallo: cada vez, más difíciles.
        </p>
        <p className="font-score text-xs text-px-mute">
          {CATEGORY_ORDER.map((c) => CATEGORIES[c].short).join(" · ")}
          <span className="hidden md:inline"> · Teclado: ↑ más, ↓ menos</span>
        </p>
      </div>
      <div className="flex flex-col gap-3">
        <dl className="grid grid-cols-2 gap-2">
          <Fact big={String(SECONDS)} unit="segundos cada una" />
          <Fact big="1" unit="fallo y se acaba" />
        </dl>
        <button type="button" onClick={onStart} disabled={starting} className={pxButton({ tone: "orange" }, "h-12 w-full font-pixel text-[16px] font-bold disabled:opacity-60")}>
          {starting ? "PREPARANDO…" : resume ? "SEGUIR" : "JUGAR"}
        </button>
        <p className="text-[13px] leading-snug text-px-mute">
          {resume ? "Tu partida sigue con la pregunta siguiente." : "El reloj empieza al tocar. Las preguntas las comprueba el servidor: si sales a mitad de una, cuenta como fallo."}
        </p>
        {notice && <p className="text-[13px] text-px-gold">{notice}</p>}
      </div>
    </section>
  );
}

function Fact({ big, unit }: { big: string; unit: string }) {
  return (
    <div className="border-2 border-px-line bg-px-bg px-3 py-2">
      <dt className="sr-only">{unit}</dt>
      <dd className="font-pixel text-[28px] font-bold leading-none">{big}</dd>
      <dd className="mt-1 text-xs text-px-mute">{unit}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// La pregunta

function DuelScreen({ duel, remaining, notice, onAnswer }: { duel: Duel; remaining: number; notice: string | null; onAnswer: (c: Choice) => void }) {
  const q = duel.question;
  const { reveal } = duel;
  const tone = reveal ? (reveal.hit ? "hit" : "miss") : null;
  const urgent = remaining <= URGENT_MS;
  const category = CATEGORIES[q.category];
  const left = Math.ceil(remaining / 1000);

  return (
    <section aria-label="Pregunta" className={pxPanel("overflow-hidden")}>
      {/* Qué se compara, en grande, y el reloj */}
      <div className="flex items-center gap-3 px-3 pb-2 pt-3 md:px-5">
        <div className="min-w-0 flex-1">
          <p className="truncate font-pixel text-[22px] font-bold uppercase leading-none text-px-gold md:text-[30px]">{category.title}</p>
          <p className="mt-1 font-score text-[11px] text-px-mute md:text-xs">{category.detail(q.season)}</p>
        </div>
        <p className={cn("shrink-0 font-pixel text-[28px] font-bold leading-none tabular-nums md:text-[34px]", urgent ? "text-red-400" : "text-px-ink")} aria-hidden>
          {left}
        </p>
      </div>
      {/* Reloj en bloques: uno por segundo */}
      <div className="mx-3 mb-3 grid gap-[3px] md:mx-5" style={{ gridTemplateColumns: `repeat(${SECONDS}, minmax(0, 1fr))` }} role="progressbar" aria-label="Tiempo" aria-valuemin={0} aria-valuemax={SECONDS} aria-valuenow={left}>
        {Array.from({ length: SECONDS }, (_, i) => (
          <span key={i} className={cn("h-2.5 border border-black", i < left ? (urgent ? "bg-red-500" : "bg-px-gold") : "bg-px-row")} />
        ))}
      </div>

      <div className="grid h-64 grid-cols-2 border-y-2 border-px-line md:h-80">
        <PlayerPanel side={q.a} align="left" value={<Value category={q.category} value={q.a.value} />} />
        <PlayerPanel side={q.b} align="right" tone={tone} value={reveal ? <Value category={q.category} value={reveal.value} count /> : <span className="text-px-gold">?</span>} />
      </div>

      <div className="px-3 pb-3 pt-3 md:px-5">
        <p className="text-center text-[15px] font-semibold leading-snug md:text-lg">{questionText(q.category, q.a, q.b)}</p>
        <div className="mx-auto mt-3 grid max-w-2xl grid-cols-2 gap-2.5 md:gap-3">
          <AnswerButton choice="mas" duel={duel} onAnswer={onAnswer} />
          <AnswerButton choice="menos" duel={duel} onAnswer={onAnswer} />
        </div>
        <p aria-live="polite" className={cn("mt-2.5 min-h-[1lh] text-center font-pixel text-[15px] font-bold", reveal?.hit ? "text-emerald-400" : "text-red-400")}>
          {reveal ? (reveal.hit ? "¡ACIERTO!" : reveal.choice === null || reveal.late ? "SE ACABÓ EL TIEMPO" : "FALLO") : notice}
        </p>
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

function PlayerPanel({ side, align, value, tone = null }: { side: HiddenSide; align: "left" | "right"; value: ReactNode; tone?: "hit" | "miss" | null }) {
  const right = align === "right";
  const { first, last } = splitName(side.name);
  const color = side.team.color;
  return (
    <div className={cn("relative min-w-0 overflow-hidden", right && "border-l-2 border-px-line")} style={{ background: `linear-gradient(${right ? 245 : 115}deg, ${color} 0%, ${color}b3 40%, #080b11 95%)` }}>
      <div className="absolute inset-0 bg-black/40" aria-hidden />
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: side.team.accent }} aria-hidden />
      <Image
        src={teamLogoUrl(side.teamId)}
        alt=""
        width={240}
        height={240}
        unoptimized
        loading="eager"
        className={cn("pointer-events-none absolute top-6 size-[240px] max-w-none opacity-15 md:size-[300px]", right ? "-left-16" : "-right-16")}
      />
      <div className="relative flex h-full flex-col">
        {/* La foto, entera y lo más grande que quepa: ni la cabeza ni la barbilla se cortan nunca (contain) */}
        <div className="relative mt-2 min-h-0 flex-1 [mask-image:linear-gradient(to_bottom,black_64%,transparent)]">
          <div className={cn("absolute inset-y-0 left-1/2 -translate-x-1/2", PHOTO_ZOOM)}>
            <PlayerPhoto key={side.id} id={side.id} alt={side.name} fill sizes={PHOTO_SIZES} priority className="object-contain object-bottom" />
          </div>
        </div>
        <div className={cn("relative -mt-5 px-3 pb-3 [text-shadow:2px_2px_0_#000] md:-mt-8 md:px-5 md:pb-4", right && "text-right")}>
          <p className="font-score text-[11px] font-bold text-white/90 md:text-xs">{first ? `${first} · ${side.team.abbr}` : side.team.abbr}</p>
          <p className={cn("line-clamp-2 font-bold uppercase leading-[0.95] text-white [overflow-wrap:anywhere]", surnameClass(last))}>{last}</p>
          <p className="pt-1.5 font-pixel text-[34px] font-bold leading-none tabular-nums text-white md:text-[44px]">{value}</p>
        </div>
      </div>
      {tone && (
        <>
          <div aria-hidden className={cn("pointer-events-none absolute inset-0 border-4", tone === "hit" ? "border-emerald-400" : "border-red-500")} />
          <span
            aria-hidden
            className={cn(
              "absolute top-3 grid size-9 place-items-center border-2 border-black font-pixel text-lg font-bold text-px-bg shadow-[2px_2px_0_#000]",
              right ? "left-3" : "right-3",
              tone === "hit" ? "bg-emerald-400" : "bg-red-500"
            )}
          >
            {tone === "hit" ? "✓" : "×"}
          </span>
        </>
      )}
    </div>
  );
}

/** Apellido lo más grande posible sin salirse del panel. */
function surnameClass(last: string): string {
  if (last.length <= 9) return "text-[26px] lg:text-[40px]";
  if (last.length <= 12) return "text-[22px] lg:text-[32px]";
  return "text-lg lg:text-[26px]";
}

/** Cifra con la unidad pequeña ("18,4 M$"); al destaparse, sube desde cero. */
function Value({ category, value, count = false }: { category: Category; value: number; count?: boolean }) {
  const shown = useCountUp(value, count);
  const [number, unit] = formatValue(category, shown).split(" ");
  return (
    <>
      {number}
      {unit && <span className="ml-1 font-arcade text-lg md:text-2xl">{unit}</span>}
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

function AnswerButton({ choice, duel, onAnswer }: { choice: Choice; duel: Duel; onAnswer: (c: Choice) => void }) {
  const { reveal, pending } = duel;
  const chosen = pending === choice;
  const state = reveal ? (chosen ? (reveal.hit ? "hit" : "miss") : reveal.correct === choice ? "right" : "idle") : chosen ? "pending" : "idle";
  return (
    <button
      type="button"
      onClick={() => onAnswer(choice)}
      disabled={pending !== undefined}
      aria-keyshortcuts={choice === "mas" ? "ArrowUp" : "ArrowDown"}
      className={cn(
        pxButton({ active: state === "pending" }, "h-14 font-pixel text-[20px] font-bold md:h-16 md:text-[24px]"),
        state === "hit" && "border-black bg-emerald-400 text-px-bg",
        state === "right" && "border-emerald-400 text-emerald-300",
        state === "miss" && "border-black bg-red-500 text-px-bg",
        state === "idle" && pending !== undefined && "opacity-40",
        state === "pending" && "animate-pulse"
      )}
    >
      <span aria-hidden>{choice === "mas" ? "▲" : "▼"}</span>
      {choice === "mas" ? "MÁS" : "MENOS"}
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Al acabar

/** Repaso: cada pregunta con las dos cifras (ya no hay nada que esconder). Solo las que se han jugado aquí. */
function Review({ log }: { log: Logged[] }) {
  if (log.length === 0) return null;
  return (
    <details className="group border-2 border-px-line bg-px-bg">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 outline-none focus-visible:outline-2 focus-visible:outline-px-gold [&::-webkit-details-marker]:hidden">
        <BoardTitle>{log.length === 1 ? "Repasa la pregunta" : `Repasa las ${log.length} preguntas`}</BoardTitle>
        <span aria-hidden className="ml-auto font-pixel text-[12px] text-px-mute transition-transform group-open:rotate-180">
          ▼
        </span>
      </summary>
      <ol className="border-t-2 border-px-line">
        {log.map(({ question: q, reveal }) => (
          <li key={q.index} className="flex items-center gap-3 border-b-2 border-px-panel px-3 py-2 last:border-b-0">
            <span
              aria-label={reveal.hit ? "Acierto" : "Fallo"}
              className={cn("grid size-6 shrink-0 place-items-center border-2 border-black font-score text-xs font-bold tabular-nums text-px-bg", reveal.hit ? "bg-emerald-400" : "bg-red-500")}
            >
              {q.index + 1}
            </span>
            <div className="min-w-0 flex-1 text-[13px] leading-snug">
              <p className="font-pixel text-[10px] uppercase text-px-mute">{CATEGORIES[q.category].short}</p>
              <p>
                {q.a.name} <strong className="font-score">{formatValue(q.category, q.a.value)}</strong>
                <span className="text-px-line"> · </span>
                {q.b.name} <strong className="font-score">{formatValue(q.category, reveal.value)}</strong>
              </p>
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}
