"use client";

// El Reto los días de ¿Más o menos? (Tarea 8.17, sacado del ¿Más o menos? de la Tarea 8.2): 10 duelos contrarreloj que
// da el servidor de uno en uno (la cifra del segundo jugador solo llega al responder; el reloj que cuenta es el suyo).
// Al volver a una partida empezada, la pregunta que estaba en pantalla cuenta como fallo (lo decide el servidor). Sin
// modo infinito. Lo que da la partida (la escala del Reto) lo pinta el marco común (`Reto.tsx`).
import Image from "next/image";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown, ChevronUp, ListChecks, Play, ShieldCheck, Timer, X } from "lucide-react";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import { ANSWER_MS, CATEGORIES, CATEGORY_ORDER, formatValue, questionText, REVEAL_MS, type AskedQuestion, type Category, type Choice, type HiddenSide } from "@/lib/mas-o-menos";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { splitName } from "@/lib/player-card";
import { MAS_QUESTIONS, SCALE_TEXT } from "@/lib/reto";
import type { MasReveal, RetoView } from "@/lib/reto-game";
import { cn } from "@/lib/utils";
import { arcadeButton, arcadePanel } from "../arcade/ui";
import { api, errorText, postMove } from "../game-api";

const API = "/api/juegos/reto";
const URGENT_MS = 5_000;
/**
 * Hasta cuánto se amplía la foto respecto al ancho del panel (175 % = se ve el 57 % central): la cabeza nunca se corta
 * (ocupa el 30-70 % de las fotos de la NBA) y en el móvil la cara sale grande; solo se pierden los extremos de los hombros.
 */
const PHOTO_ZOOM = "w-[175%]";
/** Mismo tamaño en el panel y en la precarga: así la foto que se precarga es la misma que se pinta. */
const PHOTO_SIZES = "(min-width: 768px) 45vw, 88vw";

type MasView = Extract<RetoView, { game: "mas-o-menos" }>;
type Played = { run: string; view: RetoView };

type Duel = {
  question: AskedQuestion;
  /** Aciertos antes de esta pregunta. */
  hits: number;
  /** undefined = sin contestar; null = se acabó el tiempo. */
  pending: Choice | null | undefined;
  reveal: MasReveal | null;
  /** Cuándo apareció en pantalla (reloj del dispositivo: el que cuenta es el del servidor). */
  shownAt: number;
  /** Las fotos de la siguiente, para que estén ya descargadas. */
  upcoming: AskedQuestion | null;
};

type Logged = { question: AskedQuestion; reveal: MasReveal };

const newDuel = (question: AskedQuestion, hits: number): Duel => ({ question, hits, pending: undefined, reveal: null, shownAt: Date.now(), upcoming: null });

/**
 * `run`/`view`: la partida que ya hubiera (de este dispositivo o de la cuenta). `onPlayed` le pasa al marco cada respuesta
 * del servidor (`fresh` = acaba de terminar aquí); la última, después de enseñar la cifra.
 */
export function MasGame({
  day,
  run,
  view,
  onPlayed,
}: {
  day: string | null;
  run: string | null;
  view: MasView | null;
  onPlayed: (played: Played, fresh: boolean) => void;
}) {
  const [duel, setDuel] = useState<Duel | null>(null);
  const [starting, setStarting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [now, setNow] = useState(0);
  const [log, setLog] = useState<Logged[]>([]);
  const runId = useRef<string | null>(run);
  const timers = useRef<number[]>([]);
  // Pregunta ya contestada: el reloj y un doble toque no la mandan dos veces
  const answered = useRef<number | null>(null);

  useEffect(() => {
    runId.current = run ?? runId.current;
  }, [run]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  /** Empezar (o seguir: la pregunta que estaba en pantalla cuenta como fallo). Con sesión, la partida es de la cuenta. */
  function start() {
    if (!day || starting) return;
    setStarting(true);
    setFailure(null);
    api<Played>(API, { method: "POST", cache: "no-store", body: JSON.stringify({ action: "start", run: runId.current, day }), session: true })
      .then((played) => {
        runId.current = played.run;
        onPlayed(played, false);
        if (played.view.game !== "mas-o-menos") return;
        const { question, hits } = played.view.board;
        answered.current = null;
        if (question && !played.view.finished) setDuel(newDuel(question, hits));
      })
      .catch((error) => setFailure(errorText(error)))
      .finally(() => setStarting(false));
  }

  function answer(choice: Choice | null) {
    const id = runId.current;
    if (!duel || duel.pending !== undefined || !id) return;
    const index = duel.question.index;
    if (answered.current === index) return;
    answered.current = index;
    setDuel({ ...duel, pending: choice });

    postMove<Played>(API, { action: "answer", run: id, index, choice })
      .then((played) => {
        if (played.view.game !== "mas-o-menos") return;
        const board = played.view.board;
        const reveal = board.last;
        if (reveal) setLog((current) => [...current.filter((l) => l.question.index !== index), { question: duel.question, reveal }]);
        setDuel((d) => (d && d.question.index === index ? { ...d, reveal, upcoming: board.question } : d));
        if (!played.view.finished) onPlayed(played, false);
        timers.current.push(
          window.setTimeout(() => {
            if (played.view.finished) {
              setDuel(null);
              onPlayed(played, true);
            } else if (board.question) {
              setDuel(newDuel(board.question, board.hits));
            }
          }, REVEAL_MS)
        );
      })
      .catch((error) => {
        // Se sigue con "Seguir": el servidor dice dónde estaba (y si la pregunta contó)
        setDuel(null);
        setFailure(errorText(error));
      });
  }

  // Reloj de la pregunta: al llegar a cero, cuenta como fallo
  const onTimeUp = useEffectEvent(() => answer(null));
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
      answer(event.key === "ArrowUp" ? "mas" : "menos");
    }
  });
  const listening = duel !== null;
  useEffect(() => {
    if (!listening) return;
    const handler = (event: KeyboardEvent) => onKey(event);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [listening]);

  if (duel) {
    // Al responder, el reloj se queda donde estaba (deja de contar)
    const remaining = Math.min(ANSWER_MS, Math.max(0, ANSWER_MS - Math.max(0, now - duel.shownAt)));
    return <DuelScreen duel={duel} remaining={remaining} onAnswer={answer} />;
  }
  if (view?.finished) return <Review log={log} />;
  return <Intro resume={run !== null && view !== null} known={day !== null} starting={starting} failure={failure} onStart={start} />;
}

// ---------------------------------------------------------------------------------------------------------
// Antes de jugar

function Intro({ resume, known, starting, failure, onStart }: { resume: boolean; known: boolean; starting: boolean; failure: string | null; onStart: () => void }) {
  return (
    <div className="grid gap-3 px-3 pt-3 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-start md:px-6">
      <section aria-label="Cómo se juega" className={arcadePanel({ tone: "royal" })}>
        <p className="px-3 pb-3 pt-3 text-base leading-relaxed text-slate-200 md:px-5 md:pt-4 md:text-lg">
          Te damos la cifra de un jugador. <strong className="font-semibold text-white">¿La del otro es más o menos?</strong> Salarios de esta temporada,
          media Hoopmeter y promedios de puntos, rebotes y asistencias.
        </p>
        <dl className="grid grid-cols-2 gap-2 px-3 pb-3 md:px-5 md:pb-4">
          <Fact big={String(MAS_QUESTIONS)} unit="preguntas" />
          <Fact big={String(ANSWER_MS / 1000)} unit="segundos cada una" />
        </dl>
        <p className="border-t border-white/10 px-3 py-2.5 font-display text-xs font-semibold uppercase tracking-wider text-slate-400 md:px-5">
          {CATEGORY_ORDER.map((c) => CATEGORIES[c].short).join(" · ")}
          <span className="hidden md:inline"> · Atajos de teclado: ↑ más, ↓ menos</span>
        </p>
      </section>

      <section aria-label="Jugar" className={cn(arcadePanel({ tone: "gold" }), "px-3 py-4 md:px-5")}>
        <p className="text-base font-semibold leading-snug text-amber-200">{SCALE_TEXT["mas-o-menos"]}.</p>
        <button
          type="button"
          onClick={onStart}
          disabled={!known || starting}
          className={cn(arcadeButton({ tone: "gold", size: "lg" }), "mt-3 w-full")}
        >
          {resume ? <Play aria-hidden fill="currentColor" /> : <Timer aria-hidden />}
          {starting ? "Preparando…" : resume ? "Seguir" : "Empezar"}
        </button>
        <p className="mt-3 flex items-start gap-1.5 text-sm text-slate-300">
          <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0 text-sky-300" />
          {resume
            ? "La pregunta que tenías en pantalla cuenta como fallo: así nadie puede salir a buscar la cifra."
            : "Preguntas solo para ti, con la misma dificultad para todos y comprobadas en el servidor. El reloj empieza al tocar."}
        </p>
        {failure && <p className="mt-2 text-sm text-red-300">{failure}</p>}
      </section>
    </div>
  );
}

function Fact({ big, unit }: { big: string; unit: string }) {
  return (
    <div className="arcade-well rounded-xl px-3 py-2">
      <dt className="sr-only">{unit}</dt>
      <dd className="arcade-text font-display text-3xl font-extrabold leading-none text-white tabular-nums md:text-4xl">{big}</dd>
      <dd className="font-display text-xs font-semibold uppercase tracking-wide text-slate-300 md:text-sm">{unit}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// La pregunta

function DuelScreen({ duel, remaining, onAnswer }: { duel: Duel; remaining: number; onAnswer: (c: Choice) => void }) {
  const q = duel.question;
  const { reveal } = duel;
  const tone = reveal ? (reveal.hit ? "hit" : "miss") : null;
  const urgent = remaining <= URGENT_MS;
  const category = CATEGORIES[q.category];

  return (
    <section aria-label="Pregunta" className="px-3 pt-3 md:px-6">
      <div className={arcadePanel({ tone: "royal" })}>
        {/* Qué se compara, en grande, y el reloj */}
        <div className="flex items-center gap-3 px-3 py-2 md:px-5 md:py-3">
          <div className="min-w-0 flex-1">
            <p className="arcade-title truncate font-display text-3xl font-extrabold uppercase leading-none text-amber-300 md:text-5xl">{category.title}</p>
            <p className="mt-1 font-display text-xs font-semibold uppercase tracking-[0.2em] text-slate-300 md:text-sm">{category.detail(q.season)}</p>
          </div>
          <p className={cn("arcade-text flex shrink-0 items-center gap-1 font-display text-3xl font-extrabold leading-none tabular-nums", urgent ? "text-red-400" : "text-white")} aria-hidden>
            <Timer className="size-6" />
            {Math.ceil(remaining / 1000)}
          </p>
        </div>
        <div className="arcade-well mx-3 mb-2 h-2 overflow-hidden rounded-full md:mx-5" role="progressbar" aria-label="Tiempo" aria-valuemin={0} aria-valuemax={ANSWER_MS / 1000} aria-valuenow={Math.ceil(remaining / 1000)}>
          <div className={cn("h-full rounded-full transition-[width] duration-100 ease-linear", urgent ? "bg-red-500" : "bg-amber-400")} style={{ width: `${(remaining / ANSWER_MS) * 100}%` }} />
        </div>

        <div className="grid h-64 grid-cols-2 md:h-96">
          <PlayerPanel side={q.a} align="left" value={<Value category={q.category} value={q.a.value} />} />
          <PlayerPanel
            side={q.b}
            align="right"
            tone={tone}
            value={reveal ? <Value category={q.category} value={reveal.value} count /> : <span className="text-amber-300">?</span>}
          />
        </div>

        <div className="px-3 pb-3 pt-3 md:px-5">
          <p className="text-center text-base font-semibold leading-snug text-white md:text-lg">{questionText(q.category, q.a, q.b)}</p>
          <div className="mx-auto mt-3 grid max-w-2xl grid-cols-2 gap-2 md:gap-3">
            <AnswerButton choice="mas" duel={duel} onAnswer={onAnswer} />
            <AnswerButton choice="menos" duel={duel} onAnswer={onAnswer} />
          </div>
          <p aria-live="polite" className={cn("arcade-text mt-2 min-h-[1lh] text-center font-display text-lg font-extrabold uppercase tracking-wide", reveal?.hit ? "text-emerald-300" : "text-red-300")}>
            {reveal && (reveal.hit ? "¡Acierto!" : reveal.choice === null || reveal.late ? "Se acabó el tiempo" : "Fallo")}
          </p>
        </div>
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
    <div className="relative min-w-0 overflow-hidden" style={{ background: `linear-gradient(${right ? 245 : 115}deg, ${color} 0%, ${color}b3 40%, #020617 95%)` }}>
      <div className="absolute inset-0 bg-slate-950/45" aria-hidden />
      <div className="absolute inset-x-0 top-0 h-1" style={{ background: side.team.accent }} aria-hidden />
      <Image
        src={teamLogoUrl(side.teamId)}
        alt=""
        width={240}
        height={240}
        unoptimized
        loading="eager"
        className={cn("pointer-events-none absolute top-6 size-[240px] max-w-none opacity-15 md:size-[320px]", right ? "-left-16" : "-right-16")}
      />
      <div className="relative flex h-full flex-col">
        {/* La foto, entera y lo más grande que quepa: ni la cabeza ni la barbilla se cortan nunca (contain) */}
        <div className="relative mt-2 min-h-0 flex-1 [mask-image:linear-gradient(to_bottom,black_64%,transparent)]">
          <div className={cn("absolute inset-y-0 left-1/2 -translate-x-1/2", PHOTO_ZOOM)}>
            <PlayerPhoto key={side.id} id={side.id} alt={side.name} fill sizes={PHOTO_SIZES} priority className="object-contain object-bottom drop-shadow-[0_10px_30px_rgba(0,0,0,0.6)]" />
          </div>
        </div>
        {/* Sube sobre el final difuminado de la foto (los hombros): más sitio para la cara */}
        <div className={cn("relative -mt-5 px-3 pb-3 [text-shadow:0_2px_10px_rgba(2,6,23,0.9)] md:-mt-8 md:px-6 md:pb-4", right && "text-right")}>
          <p className="font-display text-sm font-bold uppercase tracking-[0.15em] text-white/90 md:text-base">{first ? `${first} · ${side.team.abbr}` : side.team.abbr}</p>
          <p className={cn("line-clamp-2 font-display font-extrabold uppercase leading-[0.9] text-white [overflow-wrap:anywhere]", surnameClass(last))}>{last}</p>
          <p className="pt-1.5 font-display text-5xl font-extrabold leading-none text-white tabular-nums md:text-6xl">{value}</p>
        </div>
      </div>
      {tone && (
        <>
          <div aria-hidden className={cn("pointer-events-none absolute inset-0 ring-4 ring-inset", tone === "hit" ? "ring-emerald-400" : "ring-red-500")} />
          <span
            aria-hidden
            className={cn(
              "absolute top-3 flex size-9 items-center justify-center rounded-full border-2 md:size-11",
              right ? "left-3" : "right-3",
              tone === "hit" ? "border-emerald-900 bg-gradient-to-b from-emerald-300 to-emerald-600 text-white" : "border-red-950 bg-gradient-to-b from-red-400 to-red-700 text-white"
            )}
          >
            {tone === "hit" ? <Check className="size-6" strokeWidth={3} /> : <X className="size-6" strokeWidth={3} />}
          </span>
        </>
      )}
    </div>
  );
}

/** Apellido lo más grande posible sin salirse del panel (Barlow Condensed: ~0,48 em por letra en mayúsculas). */
function surnameClass(last: string): string {
  if (last.length <= 9) return "text-4xl lg:text-6xl";
  if (last.length <= 12) return "text-3xl lg:text-5xl";
  return "text-2xl lg:text-4xl";
}

/** Cifra con la unidad pequeña ("18,4 M$"); al destaparse, sube desde cero. */
function Value({ category, value, count = false }: { category: Category; value: number; count?: boolean }) {
  const shown = useCountUp(value, count);
  const [number, unit] = formatValue(category, shown).split(" ");
  return (
    <>
      {number}
      {unit && <span className="ml-1 text-2xl md:text-3xl">{unit}</span>}
    </>
  );
}

const COUNT_MS = 550;

/** Como la de `arcade/use-count-up`, pero con decimales (los promedios). */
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

/** El botón de cada respuesta: azul sin elegir, dorado mientras se comprueba, verde si acierta y rojo si falla. */
const ANSWER_TONE = { idle: "royal", pending: "gold", hit: "emerald", miss: "ruby", right: "emerald" } as const;

function AnswerButton({ choice, duel, onAnswer }: { choice: Choice; duel: Duel; onAnswer: (c: Choice) => void }) {
  const { reveal, pending } = duel;
  const chosen = pending === choice;
  const state = reveal ? (chosen ? (reveal.hit ? "hit" : "miss") : reveal.correct === choice ? "right" : "idle") : chosen ? "pending" : "idle";
  const Icon = choice === "mas" ? ChevronUp : ChevronDown;
  return (
    <button
      type="button"
      onClick={() => onAnswer(choice)}
      disabled={pending !== undefined}
      aria-keyshortcuts={choice === "mas" ? "ArrowUp" : "ArrowDown"}
      className={cn(
        arcadeButton({ tone: ANSWER_TONE[state], size: "lg", dim: false }),
        "md:h-18 md:text-4xl",
        state === "idle" && pending !== undefined && "opacity-40",
        state === "pending" && "animate-pulse",
        state === "right" && "opacity-75"
      )}
    >
      <Icon aria-hidden strokeWidth={3} />
      {choice === "mas" ? "Más" : "Menos"}
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Al acabar

/** Repaso: cada pregunta con las dos cifras (ya no hay nada que esconder). Solo las que se han jugado aquí. */
function Review({ log }: { log: Logged[] }) {
  if (log.length === 0) return null;
  return (
    <div className="px-3 pt-3 md:px-6">
      <details className={cn(arcadePanel({ tone: "slate", shape: "tight" }), "group")}>
        <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-3 font-display text-lg font-extrabold uppercase tracking-wide text-white outline-none focus-visible:outline-2 focus-visible:outline-white/80 md:px-4 [&::-webkit-details-marker]:hidden">
          <ListChecks aria-hidden className="size-5 text-amber-300" />
          Repasa {log.length === 1 ? "la pregunta" : `las ${log.length} preguntas`}
          <ChevronDown aria-hidden className="ml-auto size-5 text-slate-300 transition-transform group-open:rotate-180" />
        </summary>
        <ol className="border-t border-white/10">
          {log.map(({ question: q, reveal }) => (
            <li key={q.index} className="flex items-center gap-3 border-b border-white/5 px-3 py-2 last:border-0 md:px-4">
              <span
                aria-label={reveal.hit ? "Acierto" : "Fallo"}
                className={cn(
                  "arcade-text flex size-7 shrink-0 items-center justify-center rounded-md border font-display text-sm font-extrabold tabular-nums text-white",
                  reveal.hit ? "border-emerald-900 bg-gradient-to-b from-emerald-300 to-emerald-600" : "border-red-950 bg-gradient-to-b from-red-400 to-red-700"
                )}
              >
                {q.index + 1}
              </span>
              <div className="min-w-0 flex-1 text-sm leading-snug">
                <p className="font-display text-xs font-semibold uppercase tracking-wider text-slate-400">{CATEGORIES[q.category].short}</p>
                <p className="text-slate-300">
                  {q.a.name} <strong className="text-white">{formatValue(q.category, q.a.value)}</strong>
                  <span className="text-slate-600"> · </span>
                  {q.b.name} <strong className="text-white">{formatValue(q.category, reveal.value)}</strong>
                </p>
              </div>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}
