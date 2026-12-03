"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ChevronRight, Flame, Plus, Users } from "lucide-react";
import { GamesAccountLine } from "@/components/account/AccountLinks";
import { PassportLine } from "@/components/pasaporte/PassportLine";
import { NewPrizeBanner } from "@/components/prizes/PrizeLines";
import { useSpoilerLevel } from "@/context/SpoilerContext";
import { useAccount } from "@/lib/account-store";
import { CHALLENGE_HOUR, formatCountdown, openRun, playedDays, resultsOfDay, streakOf } from "@/lib/games";
import { formatWeekday } from "@/lib/game-day";
import { useChallengeClock, useGamesProgress } from "@/lib/games-store";
import { OPEN_LEAGUE_SIZE, type LeagueGame } from "@/lib/liga-retos";
import { leaguePath, rankText, type MyLeague } from "@/lib/ranking";
import { cachedLeagues, joinOpenLeague, loadMyLeagues, RankingError } from "@/lib/ranking-client";
import { entryOfDay, FORMAT_TEXT, formatOfDay, LIGAS, ligaOf, puntosOf, RETO_ID, signedPoints, type RetoFormat } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { LeagueBar } from "./liga/LeagueBar";
import { LeagueRoad } from "./liga/LeagueRoad";
import { hasSession } from "./RankingBoard";

/**
 * Juegos (Tarea 8.13): tu liga (diorama, puntos y la barra con el balón; al tocarla, el camino de las 8 ligas), el Reto
 * del día y tus ligas privadas (Tarea 8.14: cada una con sus 2 retos de hoy). Nada más: los demás retos viven dentro de
 * las ligas. Sin jugar, el
 * Reto ocupa el centro; jugado, se queda en una línea. El HTML es el mismo para todos: lo tuyo se pinta al leer el
 * dispositivo, en huecos del mismo tamaño. Nada depende de partidos: igual en los tres niveles de spoilers.
 */
export function GamesHub() {
  const clock = useChallengeClock();
  const progress = useGamesProgress();
  const [road, setRoad] = useState(false);
  const day = clock?.day ?? null;

  const known = progress !== null && day !== null;
  const puntos = progress ? puntosOf(progress.results) : null;
  const today = known ? (resultsOfDay(progress, day).find((r) => r.game === RETO_ID) ?? null) : null;
  const entry = puntos && day ? entryOfDay(puntos, day) : null;
  const inProgress = known && !today ? openRun(progress, RETO_ID, day) !== null : false;
  const streak = known ? streakOf(playedDays(progress), day) : null;

  return (
    <>
      <header className="flex items-end justify-between gap-3 border-b border-slate-800 px-4 pb-3 pt-4 md:px-8 md:pb-5 md:pt-10">
        <div className="min-w-0">
          <p className="truncate font-display text-xs font-semibold uppercase tracking-[0.2em] text-orange-400 sm:tracking-[0.3em]">
            {day ? `El Reto del ${formatWeekday(day, "long")}` : "El Reto de hoy"}
            {/* Siempre una línea (vacía hasta saber la hora del dispositivo): nada se mueve */}
            <span className="text-slate-400">{clock ? ` · nuevo en ${formatCountdown(clock.next - clock.now)}` : ""}</span>
          </p>
          <h1 className="font-display text-4xl font-extrabold uppercase leading-none text-white md:text-6xl">Juegos</h1>
        </div>
        {streak && streak.days > 0 && (
          <p className="flex shrink-0 items-center gap-1 font-display text-lg font-extrabold uppercase text-white tabular-nums" title="Días seguidos haciendo el Reto">
            <Flame aria-hidden className="size-5 text-orange-400" />
            {streak.days}
            <span className="text-xs font-semibold tracking-wide text-slate-400">{streak.days === 1 ? "día" : "días"}</span>
          </p>
        )}
      </header>

      <NewPrizeBanner />
      <LeagueBar points={puntos?.points ?? null} onOpen={() => setRoad(true)} />

      {!known ? (
        <RetoSkeleton />
      ) : today ? (
        <RetoDone delta={entry?.delta ?? null} solved={today.points > 0} next={clock ? clock.next - clock.now : null} />
      ) : (
        <RetoCard format={formatOfDay(day)} fail={LIGAS[ligaOf(puntos?.points ?? 0).index].fail} resume={inProgress} />
      )}

      <PrivateLeagues />

      <PassportLine />
      <GamesAccountLine />

      {road && <LeagueRoad points={puntos?.points ?? null} onClose={() => setRoad(false)} />}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// El Reto

/** El dibujo del formato del día (un radar o un mapa de tiro): nunca dice lo que vale. */
function FormatArt({ format, className }: { format: RetoFormat; className?: string }) {
  if (format === "radar") {
    const pt = (r: number, k: number) => {
      const a = -Math.PI / 2 + (k * Math.PI) / 3;
      return `${(50 + r * Math.cos(a)).toFixed(1)},${(50 + r * Math.sin(a)).toFixed(1)}`;
    };
    const ring = (r: number) => [0, 1, 2, 3, 4, 5].map((k) => pt(r, k)).join(" ");
    const vals = [0.9, 0.68, 0.84, 0.58, 0.88, 0.72];
    return (
      <svg viewBox="0 0 100 100" aria-hidden className={className}>
        <polygon points={ring(46)} fill="#0d1629" stroke="#334155" strokeWidth="1.5" />
        <polygon points={ring(31)} fill="none" stroke="#1e293b" strokeWidth="1.2" />
        <polygon points={ring(16)} fill="none" stroke="#1e293b" strokeWidth="1.2" />
        {[0, 1, 2, 3, 4, 5].map((k) => (
          <line key={k} x1="50" y1="50" x2={pt(46, k).split(",")[0]} y2={pt(46, k).split(",")[1]} stroke="#1e293b" strokeWidth="1.2" />
        ))}
        <polygon points={vals.map((v, k) => pt(46 * v, k)).join(" ")} fill="rgb(249 115 22 / 0.42)" stroke="#fb923c" strokeWidth="2.5" strokeLinejoin="round" />
        {vals.map((v, k) => {
          const [x, y] = pt(46 * v, k).split(",");
          return <circle key={k} cx={x} cy={y} r="3" fill="#fdba74" />;
        })}
      </svg>
    );
  }
  const dots: [number, number, boolean][] = [
    [50, 22, true], [40, 30, false], [61, 28, true], [30, 44, true], [70, 42, false], [50, 48, true], [18, 30, false], [82, 30, true],
    [22, 62, true], [78, 64, false], [50, 72, true], [38, 58, false], [62, 58, true], [12, 18, true], [88, 16, false],
  ];
  return (
    <svg viewBox="0 0 100 82" aria-hidden className={className}>
      <rect x="2" y="2" width="96" height="78" rx="3" fill="#0d1629" stroke="#334155" strokeWidth="1.5" />
      <path d="M9 2V18A41 41 0 0 0 91 18V2" fill="none" stroke="#334155" strokeWidth="1.5" />
      <circle cx="50" cy="13" r="3.5" fill="none" stroke="#f97316" strokeWidth="1.8" />
      {dots.map(([x, y, made], i) => (
        <circle key={i} cx={x} cy={y} r="3.2" fill={made ? "#34d399" : "#f87171"} opacity="0.9" />
      ))}
    </svg>
  );
}

/**
 * Sin jugar: el Reto en el centro. Lo que te juegas sin decir lo que vale hoy: acertar da de 10 a 20 según quién sea (y
 * cada pista quita uno); fallar, lo que marque tu liga.
 */
function RetoCard({ format, fail, resume }: { format: RetoFormat; fail: number; resume: boolean }) {
  return (
    <section aria-labelledby="reto-del-dia" className="relative overflow-hidden border-b border-slate-800 bg-gradient-to-br from-orange-500/15 via-transparent to-transparent">
      <Link href="/juegos/reto" className="group flex items-center gap-4 px-4 py-5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:gap-8 md:px-8 md:py-7">
        <div className="min-w-0 flex-1">
          <p className="font-display text-xs font-bold uppercase tracking-[0.25em] text-orange-400">El Reto · igual para todos</p>
          <h2 id="reto-del-dia" className="font-display text-5xl font-extrabold uppercase leading-[0.9] text-white md:text-7xl">
            ¿Quién es?
          </h2>
          <p className="mt-1 text-base text-slate-200">Hoy, {FORMAT_TEXT[format]}. 6 intentos.</p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 font-display text-base font-bold uppercase tracking-wide">
            <span className="text-emerald-400">Aciertas: +10 a +20</span>
            <span className="text-red-400">Fallas: −{fail}</span>
          </p>
          <p className="text-sm text-slate-400">Cuánto vale lo sabrás al acabar. Cada pista, un punto menos.</p>
          <span className="mt-4 inline-flex h-12 items-center gap-1 bg-orange-500 px-6 font-display text-xl font-extrabold uppercase tracking-wide text-slate-950 transition-colors group-hover:bg-orange-400">
            {resume ? "Seguir" : "Jugar"}
            <ChevronRight aria-hidden className="size-5" />
          </span>
        </div>
        <FormatArt format={format} className="w-28 shrink-0 transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none md:w-44" />
      </Link>
    </section>
  );
}

/** Jugado: casi nada. "Reto hecho", lo que dio y cuándo llega el siguiente. */
function RetoDone({ delta, solved, next }: { delta: number | null; solved: boolean; next: number | null }) {
  return (
    <Link
      href="/juegos/reto"
      className="flex min-h-14 items-center gap-3 border-b border-slate-800 px-4 py-2.5 outline-none transition-colors hover:bg-slate-900/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8"
    >
      <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", solved ? "bg-emerald-500 text-slate-950" : "bg-slate-800 text-slate-300")}>
        <Check aria-hidden className="size-5" strokeWidth={3} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-extrabold uppercase leading-tight text-white">
          Reto hecho
          {delta !== null && <span className={cn("ml-2 tabular-nums", delta > 0 ? "text-emerald-400" : delta < 0 ? "text-red-400" : "text-slate-400")}>{signedPoints(delta)}</span>}
        </span>
        <span className="block truncate text-sm text-slate-400">
          Otro a las {CHALLENGE_HOUR}:00{next !== null ? ` · en ${formatCountdown(next)}` : ""}
        </span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-500" />
    </Link>
  );
}

function RetoSkeleton() {
  return <div aria-hidden className="h-60 animate-pulse border-b border-slate-800 bg-slate-900/40 md:h-72" />;
}

// ---------------------------------------------------------------------------------------------------------
// Tus ligas privadas (Tarea 8.14): cada una con tu puesto y sus 2 retos de hoy; la abierta de este mes, primero

function PrivateLeagues() {
  const router = useRouter();
  const account = useAccount();
  const level = useSpoilerLevel();
  const signedIn = hasSession(account);
  const [list, setList] = useState<MyLeague[] | null>(() => (signedIn ? cachedLeagues(level) : null));
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    loadMyLeagues(level).then(
      (leagues) => !cancelled && setList(leagues),
      () => !cancelled && setList((prev) => prev ?? [])
    );
    return () => {
      cancelled = true;
    };
  }, [signedIn, level]);

  const hasOpen = list?.some((l) => l.kind === "abierta") ?? false;

  function openLeague() {
    if (!signedIn) return router.push(`/cuenta?volver=${encodeURIComponent("/juegos")}`);
    setJoining(true);
    setError(null);
    joinOpenLeague().then(
      ({ code }) => router.push(leaguePath(code)),
      (failure) => {
        setJoining(false);
        setError(failure instanceof RankingError ? failure.message : "No se ha podido conectar.");
      }
    );
  }

  return (
    <section aria-labelledby="mis-ligas" className="border-b border-slate-800">
      <h2 id="mis-ligas" className="px-4 pb-1 pt-4 font-display text-xs font-bold uppercase tracking-[0.25em] text-slate-400 md:px-8">
        Tus ligas
      </h2>
      {signedIn && list && list.length > 0 ? (
        <ul>
          {list.map((league) => (
            <LeagueRow key={league.code} league={league} />
          ))}
        </ul>
      ) : signedIn && list === null ? (
        <div aria-hidden className="mx-4 my-2 h-14 animate-pulse bg-slate-900/60 md:mx-8" />
      ) : (
        <p className="px-4 pb-1 text-sm text-slate-300 md:px-8">2 retos más cada día y una clasificación, como un fantasy: con tus amigos o con gente de tu nivel.</p>
      )}
      {!hasOpen && (
        <button
          type="button"
          onClick={openLeague}
          disabled={joining}
          className="mx-4 mt-3 flex h-12 w-[calc(100%-2rem)] items-center justify-center gap-2 bg-orange-500 font-display text-lg font-extrabold uppercase tracking-wide text-slate-950 outline-none transition-colors hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300 disabled:opacity-60 md:mx-8 md:w-auto md:px-6"
        >
          <Users aria-hidden className="size-5" />
          {joining ? "Buscando liga…" : "Entrar en una liga abierta"}
        </button>
      )}
      {error && <p className="px-4 pt-2 text-sm text-red-300 md:px-8">{error}</p>}
      {!hasOpen && <p className="px-4 pt-1.5 text-xs text-slate-500 md:px-8">Te juntamos con {OPEN_LEAGUE_SIZE} de tu liga del Reto. Empieza de cero cada mes.</p>}
      <Link
        href="/juegos/ranking?ver=ligas"
        className="flex min-h-12 items-center gap-2 px-4 py-2.5 font-display text-base font-bold uppercase tracking-wide text-orange-400 outline-none transition-colors hover:text-orange-300 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8"
      >
        <Plus aria-hidden className="size-4.5" />
        Crear o unirme a una liga con amigos
      </Link>
    </section>
  );
}

const SHORT_NAME: Record<LeagueGame, string> = { "mas-o-menos": "¿Más o menos?", "3x3": "3×3", carrera: "Carrera", porra: "Porra", quinteto: "Quinteto" };

function LeagueRow({ league }: { league: MyLeague }) {
  const open = league.kind === "abierta";
  const pending = league.slots ? !league.done.rapido || !league.done.noche : false;
  const where = league.rank ? `${rankText(league.rank)} de ${league.members}` : `${league.members} ${league.members === 1 ? "persona" : "personas"}`;
  return (
    <li className="border-t border-slate-800 first:border-t-0">
      <Link
        href={leaguePath(league.code)}
        className="flex min-h-16 items-center gap-3 px-4 py-2.5 outline-none transition-colors hover:bg-slate-900/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8"
      >
        <span
          className={cn(
            "relative flex size-10 shrink-0 items-center justify-center font-display text-base font-extrabold uppercase ring-1 ring-inset",
            open ? "bg-orange-500/15 text-orange-300 ring-orange-500/40" : "bg-slate-900 text-slate-300 ring-slate-800"
          )}
        >
          {open ? <Users aria-hidden className="size-5" /> : league.name.slice(0, 2)}
          {pending && <span aria-label="retos por hacer hoy" className="absolute -right-1 -top-1 size-2.5 rounded-full bg-orange-500 ring-2 ring-slate-950" />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold text-white">{league.name}</span>
          <span className="block truncate text-sm text-slate-400">
            {where} · {open ? "este mes" : "temporada"}
          </span>
          {league.slots && (
            <span className="mt-0.5 flex flex-wrap gap-x-3 font-display text-xs font-bold uppercase tracking-wide">
              {([
                [league.slots.rapido, league.done.rapido],
                [league.slots.noche, league.done.noche],
              ] as const).map(([game, done]) => (
                <span key={game} className={done ? "text-emerald-400" : "text-orange-300"}>
                  {done ? "✓ " : ""}
                  {SHORT_NAME[game]}
                </span>
              ))}
            </span>
          )}
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-500" />
      </Link>
    </li>
  );
}
