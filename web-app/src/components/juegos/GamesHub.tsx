"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronRight, Flame, Play, Trophy } from "lucide-react";
import { GamesAccountLine } from "@/components/account/AccountLinks";
import { PassportLine } from "@/components/pasaporte/PassportLine";
import { NewPrizeBanner } from "@/components/prizes/PrizeLines";
import { CHALLENGE_HOUR, formatCountdown, openRun, playedDays, resultsOfDay, streakOf } from "@/lib/games";
import { formatWeekday } from "@/lib/game-day";
import { useChallengeClock, useGamesProgress } from "@/lib/games-store";
import { rankText } from "@/lib/ranking";
import { entryOfDay, formatPoints, isRetoGame, puntosOf, RETO_GAME_INFO, RETO_ID, signedPoints, type RetoGame } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { ArcadeChip, ArcadeHeader, CheckGem } from "./arcade/ArcadeHeader";
import { arcadeButton, arcadeKicker, arcadePanel } from "./arcade/ui";
import { LeagueBar } from "./liga/LeagueBar";
import { LeagueRoad } from "./liga/LeagueRoad";
import { BallIcon } from "./liga/LigaArt";
import { GameArt } from "./reto/GameArt";
import { hasSession, useBoard } from "./RankingBoard";

/**
 * Juegos (Tareas 8.13, 8.17 y 8.18): tu liga (diorama, puntos y la barra con el balón; al tocarla, el camino de las 8
 * ligas), el Reto del día y el ranking general con tu puesto (Tarea 8.18: en lugar de las ligas privadas). Sin jugar, el
 * Reto ocupa el centro con solo el juego que toca hoy (su nombre y su dibujo) y "Jugar"; jugado, se queda en una línea.
 * El HTML es el mismo para todos: lo tuyo (y el juego de hoy) se pinta después, en huecos del mismo tamaño. Nada depende
 * de partidos: igual en los tres niveles de spoilers.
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
  const todayGame = useTodayGame(today ? null : day);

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

      {!known || (!today && todayGame === undefined) ? (
        <RetoSkeleton />
      ) : today ? (
        <RetoDone delta={entry?.delta ?? null} solved={today.points > 0} next={clock ? clock.next - clock.now : null} />
      ) : (
        <RetoCard game={todayGame ?? null} resume={inProgress} />
      )}

      <RankingLine />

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

/**
 * El juego de hoy (lo elige el servidor a las 7:00 y es igual para todos): undefined mientras llega, null si no se ha
 * podido saber (la tarjeta lleva al Reto igualmente). La respuesta la guarda la CDN hasta el cambio de día.
 */
function useTodayGame(day: string | null): RetoGame | null | undefined {
  const [today, setToday] = useState<{ day: string; game: RetoGame | null } | null>(null);
  useEffect(() => {
    if (!day) return;
    let cancelled = false;
    fetch("/api/juegos/reto?juego")
      .then((response) => (response.ok ? (response.json() as Promise<{ day?: string; game?: unknown }>) : null))
      .then((data) => !cancelled && setToday({ day, game: data && data.day === day && isRetoGame(data.game) ? data.game : null }))
      .catch(() => !cancelled && setToday({ day, game: null }));
    return () => {
      cancelled = true;
    };
  }, [day]);
  return today && today.day === day ? today.game : undefined;
}

/** Sin jugar: el Reto en el centro, como el botón de jugar de un videojuego. Solo el juego de hoy, su dibujo y "Jugar". */
function RetoCard({ game, resume }: { game: RetoGame | null; resume: boolean }) {
  const name = game ? RETO_GAME_INFO[game].name : "El Reto";
  return (
    <section aria-labelledby="reto-del-dia" className="px-3 pt-4 md:px-6">
      <Link
        href="/juegos/reto"
        className={cn(arcadePanel({ tone: "gold" }), "group block outline-none transition-[filter] hover:brightness-110 focus-visible:ring-4 focus-visible:ring-white/60")}
      >
        <div className="relative flex items-center gap-3 px-4 pt-4 md:gap-8 md:px-7 md:pt-6">
          <div className="relative z-10 min-w-0 flex-1">
            <p className={cn(arcadeKicker, "text-amber-300")}>Hoy toca</p>
            <h2
              id="reto-del-dia"
              className={cn("arcade-title mt-1.5 font-display font-extrabold uppercase leading-[0.9] text-white", name.length > 12 ? "text-5xl md:text-7xl" : "text-6xl md:text-8xl")}
            >
              {name}
            </h2>
          </div>
          {/* El dibujo del juego sobre rayos que giran despacio */}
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
            {game ? (
              <GameArt game={game} className="relative w-full drop-shadow-[0_8px_14px_rgb(0_0_0/0.6)] transition-transform duration-500 group-hover:scale-105 motion-reduce:transition-none" />
            ) : (
              <BallIcon className="relative size-20 drop-shadow-[0_8px_14px_rgb(0_0_0/0.6)] md:size-28" />
            )}
          </div>
        </div>
        <div className="px-4 pb-5 pt-4 md:px-7 md:pb-6">
          <span className={cn(arcadeButton({ tone: "gold", size: "lg", follow: true }), "w-full md:w-auto")}>
            <Play aria-hidden className="fill-current" />
            {resume ? "Seguir" : "Jugar"}
          </span>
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
      <div aria-hidden className={cn(arcadePanel({ tone: "slate" }), "h-60 animate-pulse md:h-72")} />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// El ranking general (Tarea 8.18, en lugar de "Tus ligas"): tu puesto, o en qué puesto irías sin cuenta

function RankingLine() {
  const { board, account } = useBoard();
  const signedIn = hasSession(account);
  const text = !board
    ? null
    : board.me
      ? `Vas ${rankText(board.me.rank)} de ${board.total.toLocaleString("es-ES")} · ${formatPoints(board.me.points)} puntos`
      : !signedIn && board.as
        ? `Con tus puntos irías el ${rankText(board.as)} · entra para competir`
        : signedIn
          ? "Juega el Reto con tu cuenta y entras"
          : "Todo Hoopmeter por puntos del Reto";
  return (
    <div className="px-3 pt-4 md:px-6">
      <Link
        href="/juegos/ranking"
        className={cn(
          arcadePanel({ tone: "royal", shape: "tight" }),
          "flex min-h-16 items-center gap-3 px-3 py-2.5 outline-none transition-[filter] hover:brightness-115 focus-visible:ring-4 focus-visible:ring-white/60 md:px-5"
        )}
      >
        <span className="arcade-text flex size-11 shrink-0 items-center justify-center rounded-xl border-2 border-amber-950 bg-gradient-to-b from-amber-300 to-amber-600 shadow-[inset_0_2px_0_rgb(255_255_255/0.4),0_3px_0_rgb(0_0_0/0.55)]">
          <Trophy aria-hidden className="size-6 text-white drop-shadow-[0_2px_0_rgb(2_6_23/0.6)]" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="arcade-text block font-display text-xl font-extrabold uppercase leading-tight text-white">Ranking general</span>
          {text ? <span className="block truncate text-sm text-slate-300">{text}</span> : <span aria-hidden className="mt-1 block h-4 w-40 animate-pulse bg-slate-900/70" />}
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-white/60" strokeWidth={3} />
      </Link>
    </div>
  );
}
