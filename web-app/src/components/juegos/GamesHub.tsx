"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Flame, Play, Plus, Users } from "lucide-react";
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
import { ArcadeChip, ArcadeHeader, ArcadeSectionTitle, CheckGem } from "./arcade/ArcadeHeader";
import { arcadeButton, arcadeKicker, arcadePanel } from "./arcade/ui";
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
      <ArcadeHeader
        kicker={
          <>
            {day ? `El Reto del ${formatWeekday(day, "long")}` : "El Reto de hoy"}
            {/* Siempre una línea (vacía hasta saber la hora del dispositivo): nada se mueve */}
            <span className="text-slate-300">{clock ? ` · nuevo en ${formatCountdown(clock.next - clock.now)}` : ""}</span>
          </>
        }
        title="Juegos"
        aside={
          streak && streak.days > 0 ? (
            <ArcadeChip title="Días seguidos haciendo el Reto" className="mb-1 border-orange-400/40">
              <Flame aria-hidden className="size-5 fill-orange-500 text-amber-300" />
              {streak.days}
              <span className="text-xs font-bold tracking-wide text-slate-300">{streak.days === 1 ? "día" : "días"}</span>
            </ArcadeChip>
          ) : undefined
        }
      />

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

      <div className="grid gap-2 px-3 pt-6 md:px-6">
        <PassportLine />
        <GamesAccountLine />
      </div>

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
 * Sin jugar: el Reto en el centro, como el botón de jugar de un videojuego. Lo que te juegas sin decir lo que vale hoy:
 * acertar da de 10 a 20 según quién sea (y cada pista quita uno); fallar, lo que marque tu liga.
 */
function RetoCard({ format, fail, resume }: { format: RetoFormat; fail: number; resume: boolean }) {
  return (
    <section aria-labelledby="reto-del-dia" className="px-3 pt-4 md:px-6">
      <Link
        href="/juegos/reto"
        className={cn(arcadePanel({ tone: "gold" }), "group block outline-none transition-[filter] hover:brightness-110 focus-visible:ring-4 focus-visible:ring-white/60")}
      >
        <div className="relative flex items-center gap-3 px-4 pt-4 md:gap-8 md:px-7 md:pt-6">
          <div className="relative z-10 min-w-0 flex-1">
            <p className={cn(arcadeKicker, "text-amber-300")}>El Reto · igual para todos</p>
            <h2 id="reto-del-dia" className="arcade-title mt-1.5 font-display text-6xl font-extrabold uppercase leading-[0.9] text-white md:text-8xl">
              ¿Quién es?
            </h2>
            <p className="mt-1.5 text-base text-slate-100">Hoy, {FORMAT_TEXT[format]}. 6 intentos.</p>
            <p className="mt-2.5 flex flex-wrap gap-1.5 font-display text-base font-extrabold uppercase tracking-wide">
              <span className="arcade-text rounded-lg border border-emerald-300/40 bg-emerald-500/20 px-2.5 py-1 text-emerald-200">Aciertas +10 a +20</span>
              <span className="arcade-text rounded-lg border border-red-300/40 bg-red-500/20 px-2.5 py-1 text-red-200">Fallas −{fail}</span>
            </p>
          </div>
          {/* El dibujo del día sobre rayos que giran despacio */}
          <div className="relative grid size-28 shrink-0 place-items-center md:size-44">
            <span
              aria-hidden
              className="absolute -inset-6 animate-[spin_24s_linear_infinite] rounded-full motion-reduce:animate-none"
              style={{
                background: "repeating-conic-gradient(from 0deg, rgb(252 211 77 / 0.22) 0deg 9deg, transparent 9deg 22deg)",
                maskImage: "radial-gradient(circle, #000 25%, transparent 68%)",
                WebkitMaskImage: "radial-gradient(circle, #000 25%, transparent 68%)",
              }}
            />
            <span aria-hidden className="absolute inset-2 rounded-full bg-[radial-gradient(circle,rgb(252_211_77/0.25)_0%,transparent_70%)]" />
            <FormatArt format={format} className="relative w-full drop-shadow-[0_8px_14px_rgb(0_0_0/0.6)] transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
          </div>
        </div>
        <div className="flex flex-col gap-2 px-4 pb-5 pt-4 md:flex-row md:items-center md:gap-5 md:px-7 md:pb-6">
          <span className={cn(arcadeButton({ tone: "gold", size: "lg", follow: true }), "w-full md:w-auto")}>
            <Play aria-hidden className="fill-current" />
            {resume ? "Seguir" : "Jugar"}
          </span>
          <span className="text-sm text-slate-300">Cuánto vale lo sabrás al acabar. Cada pista, un punto menos.</span>
        </div>
      </Link>
    </section>
  );
}

/** Jugado: casi nada. "Reto hecho", lo que dio y cuándo llega el siguiente. */
function RetoDone({ delta, solved, next }: { delta: number | null; solved: boolean; next: number | null }) {
  return (
    <div className="px-3 pt-4 md:px-6">
      <Link
        href="/juegos/reto"
        className={cn(
          arcadePanel({ tone: solved ? "emerald" : "slate", shape: "tight" }),
          "flex min-h-16 items-center gap-3 px-3 py-2.5 outline-none transition-[filter] hover:brightness-110 focus-visible:ring-4 focus-visible:ring-white/60 md:px-5"
        )}
      >
        <CheckGem solved={solved} />
        <span className="min-w-0 flex-1">
          <span className="arcade-text block font-display text-2xl font-extrabold uppercase leading-tight text-white">
            Reto hecho
            {delta !== null && <span className={cn("ml-2 tabular-nums", delta > 0 ? "text-emerald-300" : delta < 0 ? "text-red-300" : "text-slate-300")}>{signedPoints(delta)}</span>}
          </span>
          <span className="block truncate text-sm text-slate-300">
            Otro a las {CHALLENGE_HOUR}:00{next !== null ? ` · en ${formatCountdown(next)}` : ""}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-6 shrink-0 text-white/60" strokeWidth={3} />
      </Link>
    </div>
  );
}

function RetoSkeleton() {
  return (
    <div className="px-3 pt-4 md:px-6">
      <div aria-hidden className={cn(arcadePanel({ tone: "slate" }), "h-72 animate-pulse md:h-80")} />
    </div>
  );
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
    <section aria-labelledby="mis-ligas">
      <ArcadeSectionTitle id="mis-ligas">Tus ligas</ArcadeSectionTitle>
      {signedIn && list && list.length > 0 ? (
        <ul className="grid gap-2 px-3 md:grid-cols-2 md:px-6">
          {list.map((league) => (
            <LeagueRow key={league.code} league={league} />
          ))}
        </ul>
      ) : signedIn && list === null ? (
        <div aria-hidden className={cn(arcadePanel({ tone: "slate", shape: "tight" }), "mx-3 h-18 animate-pulse md:mx-6")} />
      ) : (
        <p className="px-4 pb-1 text-sm text-slate-300 md:px-6">2 retos más cada día y una clasificación, como un fantasy: con tus amigos o con gente de tu nivel.</p>
      )}
      <div className="grid gap-3 px-3 pt-4 md:grid-cols-2 md:px-6">
        {!hasOpen && (
          <div>
            <button type="button" onClick={openLeague} disabled={joining} className={cn(arcadeButton({ tone: "royal", size: "md" }), "w-full")}>
              <Users aria-hidden />
              {joining ? "Buscando liga…" : "Entrar en liga abierta"}
            </button>
            <p className="px-1 pt-2 text-xs text-slate-400">Te juntamos con {OPEN_LEAGUE_SIZE} de tu liga del Reto. Empieza de cero cada mes.</p>
          </div>
        )}
        <div className={cn(hasOpen && "md:col-span-2")}>
          <Link href="/juegos/ranking?ver=ligas" className={cn(arcadeButton({ tone: "slate", size: "md" }), "w-full")}>
            <Plus aria-hidden strokeWidth={3} />
            Liga con amigos
          </Link>
          <p className="px-1 pt-2 text-xs text-slate-400">Crea una o únete con su enlace.</p>
        </div>
      </div>
      {error && <p className="px-4 pt-2 text-sm text-red-300 md:px-6">{error}</p>}
    </section>
  );
}

const SHORT_NAME: Record<LeagueGame, string> = { "mas-o-menos": "¿Más o menos?", "3x3": "3×3", carrera: "Carrera", porra: "Porra", quinteto: "Quinteto" };

function LeagueRow({ league }: { league: MyLeague }) {
  const open = league.kind === "abierta";
  const pending = league.slots ? !league.done.rapido || !league.done.noche : false;
  const where = league.rank ? `${rankText(league.rank)} de ${league.members}` : `${league.members} ${league.members === 1 ? "persona" : "personas"}`;
  return (
    <li>
      <Link
        href={leaguePath(league.code)}
        className={cn(
          arcadePanel({ tone: open ? "royal" : "slate", shape: "tight" }),
          "flex min-h-18 items-center gap-3 px-3 py-2.5 outline-none transition-[filter] hover:brightness-115 focus-visible:ring-4 focus-visible:ring-white/60"
        )}
      >
        <span
          className={cn(
            "arcade-text relative flex size-12 shrink-0 items-center justify-center rounded-xl border-2 font-display text-lg font-extrabold uppercase text-white shadow-[inset_0_2px_0_rgb(255_255_255/0.3),0_3px_0_rgb(0_0_0/0.55)]",
            open ? "border-blue-950 bg-gradient-to-b from-blue-400 to-blue-700" : "border-slate-950 bg-gradient-to-b from-slate-500 to-slate-700"
          )}
        >
          {open ? <Users aria-hidden className="size-6" /> : league.name.slice(0, 2)}
          {pending && (
            <span
              aria-label="retos por hacer hoy"
              className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full border-2 border-slate-950 bg-gradient-to-b from-orange-300 to-orange-600 font-display text-xs font-extrabold text-white"
            >
              !
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="arcade-text block truncate font-display text-xl font-extrabold uppercase leading-tight text-white">{league.name}</span>
          <span className="block truncate text-sm text-slate-300">
            {where} · {open ? "este mes" : "temporada"}
          </span>
          {league.slots && (
            <span className="mt-1 flex flex-wrap gap-1.5 font-display text-xs font-extrabold uppercase tracking-wide">
              {([
                [league.slots.rapido, league.done.rapido],
                [league.slots.noche, league.done.noche],
              ] as const).map(([game, done]) => (
                <span
                  key={game}
                  className={cn("rounded-md border px-1.5 py-0.5", done ? "border-emerald-400/40 bg-emerald-500/15 text-emerald-300" : "border-orange-400/40 bg-orange-500/15 text-orange-200")}
                >
                  {done ? "✓ " : ""}
                  {SHORT_NAME[game]}
                </span>
              ))}
            </span>
          )}
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-white/60" strokeWidth={3} />
      </Link>
    </li>
  );
}
