"use client";

import { useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronRight, Flame, Medal, Play, Stamp, Trophy, UserRound } from "lucide-react";
import { UserAvatar } from "@/components/account/UserAvatar";
import { loadPrizeStage, PieceInspector } from "@/components/prizes/PieceInspector";
import { useAccount } from "@/lib/account-store";
import { gameDayOf } from "@/lib/game-day";
import { CHALLENGE_HOUR, formatCountdown, openRun, playedDays, resultsOfDay, streakOf } from "@/lib/games";
import { useChallengeClock, useGamesProgress } from "@/lib/games-store";
import { ligaViews } from "@/lib/ligas-3d";
import { seasonOfDay, seenIn } from "@/lib/pasaporte";
import { usePassport } from "@/lib/pasaporte-store";
import { markSeen, useMyPrizes } from "@/lib/prizes-client";
import { pieceRank, type Piece } from "@/lib/prizes";
import { rankText } from "@/lib/ranking";
import { entryOfDay, formatPoints, isRetoGame, ligaOf, puntosOf, RETO_GAME_INFO, RETO_ID, signedPoints, type RetoGame } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { ArcadeHeader, CheckGem } from "./arcade/ArcadeHeader";
import { arcadeButton, arcadeKicker, type ArcadeTone } from "./arcade/ui";
import { LeagueStage } from "./liga3d/LeagueStage";
import { BallIcon } from "./liga/LigaArt";
import { GameArt } from "./reto/GameArt";
import { hasSession, useBoard } from "./RankingBoard";

/**
 * Juegos (Tareas 8.13, 8.17, 8.18 y 8.20), sin paneles: arriba, "Juegos" con la racha y la cuenta como iconos; tu liga
 * flotando (su isla 3D girando, el nombre, los puntos y la barra; lleva a las ligas en 3D de la 8.19); el Reto en el
 * centro (sin jugar, solo el juego que toca hoy, su dibujo, "Jugar" y la cuenta atrás; jugado, lo que dio) y, abajo,
 * tres botones-icono: Ranking (tu puesto), Pasaporte (tus partidos) y Premios (punto rojo si hay uno nuevo: al tocarlo,
 * la entrega). El HTML es el mismo para todos: lo tuyo (y el juego de hoy) se pinta después, en huecos del mismo tamaño.
 * Nada depende de partidos: igual en los tres niveles de spoilers.
 *
 * Cabe en una pantalla (Tarea 8.21): ocupa el alto útil (`--arcade-h`), el Reto se queda con lo que sobra y los tamaños
 * se encogen con el alto (`dvh` y la variante `short:`); sin el pie legal, que sigue en el resto de páginas.
 */
export function GamesHub() {
  const clock = useChallengeClock();
  const progress = useGamesProgress();
  const day = clock?.day ?? null;

  const known = progress !== null && day !== null;
  const puntos = progress ? puntosOf(progress.results) : null;
  const today = known ? (resultsOfDay(progress, day).find((r) => r.game === RETO_ID) ?? null) : null;
  const entry = puntos && day ? entryOfDay(puntos, day) : null;
  const inProgress = known && !today ? openRun(progress, RETO_ID, day) !== null : false;
  const streak = known ? streakOf(playedDays(progress), day) : null;
  const todayGame = useTodayGame(today ? null : day);
  const next = clock ? clock.next - clock.now : null;

  useHideSiteFooter();

  return (
    // Ocupa el alto útil entero: el margen negativo se come el relleno de abajo de `ArcadeScreen`, más alto de lo que hace falta aquí
    <div className="-mb-8 flex min-h-(--arcade-h) flex-col pb-3 md:-mb-12 md:pb-4">
      <ArcadeHeader
        title="Juegos"
        className="items-center pb-1.5 pt-3 md:items-end md:pb-2 md:pt-6 short:md:pb-0 short:md:pt-2"
        aside={
          <div className="flex items-center gap-2">
            {streak && streak.days > 0 && (
              <span
                role="img"
                aria-label={`Racha: ${streak.days} ${streak.days === 1 ? "día" : "días"} seguidos haciendo el Reto`}
                className="inline-flex h-11.5 items-center gap-1 rounded-full border-2 border-orange-400/45 bg-slate-950/75 pl-2.5 pr-3.5 font-display text-2xl font-black tabular-nums text-white"
              >
                <Flame aria-hidden className="size-5.5 fill-orange-500 text-amber-300" />
                {streak.days}
              </span>
            )}
            <AccountChip />
          </div>
        }
      />

      <LeagueHero points={puntos?.points ?? null} />

      {!known || (!today && todayGame === undefined) ? (
        <RetoSkeleton />
      ) : today ? (
        <RetoDone delta={entry?.delta ?? null} solved={today.points > 0} next={next} />
      ) : (
        <RetoHero game={todayGame ?? null} resume={inProgress} next={next} />
      )}

      <Dock now={clock?.now ?? null} />
    </div>
  );
}

/**
 * Sin el pie legal mientras se ve la portada (con el atributo en `<html>`: al salir, o al quedar escondida en su
 * `<Activity>`, se quita). Antes de hidratar el pie está, pero debajo de la pantalla.
 */
function useHideSiteFooter() {
  useLayoutEffect(() => {
    document.documentElement.setAttribute("data-no-footer", "");
    return () => document.documentElement.removeAttribute("data-no-footer");
  }, []);
}

// ---------------------------------------------------------------------------------------------------------
// Cabecera: la cuenta como icono (con cuenta, tu imagen: Tarea 8.22)

function AccountChip() {
  const account = useAccount();
  const label =
    account.status === "ready"
      ? `Tu cuenta: @${account.account.alias}`
      : account.status === "needs-alias"
        ? "Tu cuenta: falta elegir tu alias"
        : "Tu cuenta: entra para guardar tus puntos y tu racha";
  return (
    <Link
      href="/cuenta?volver=/juegos"
      aria-label={label}
      title={label}
      className={cn(
        "relative grid size-11.5 place-items-center rounded-full border-2 bg-slate-950/75 outline-none transition-colors hover:border-white/40 focus-visible:ring-3 focus-visible:ring-white",
        account.status === "ready" ? "border-orange-400/70" : "border-slate-600"
      )}
    >
      {account.status === "ready" ? (
        <UserAvatar avatar={account.account.avatar} alias={account.account.alias} className="size-full" />
      ) : (
        <UserRound aria-hidden className="size-5.5 text-slate-200" strokeWidth={2.4} />
      )}
      {account.status === "needs-alias" && <span aria-hidden className="absolute -right-0.5 -top-0.5 size-3.5 rounded-full border-2 border-slate-950 bg-orange-500" />}
    </Link>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Tu liga flotando

/** Tu liga (Tarea 8.20): su isla girando despacio (el diorama plano sin WebGL), el nombre, los puntos y la barra. */
function LeagueHero({ points }: { points: number | null }) {
  const s = points === null ? null : ligaOf(points);
  const states = useMemo(() => ligaViews(points).map((v) => v.state), [points]);
  return (
    <Link
      href="/juegos/ligas"
      aria-label={s ? `Tu liga: ${s.liga.name}, ${formatPoints(points!)} puntos. Ver las ligas` : "Ver las ligas"}
      className="group mx-1 flex items-center gap-1 rounded-3xl pr-3 outline-none focus-visible:ring-3 focus-visible:ring-white md:mx-auto md:max-w-2xl"
    >
      <span className="relative block size-[clamp(5.5rem,16dvh,10rem)] shrink-0 md:size-[clamp(7rem,20dvh,12rem)] short:md:size-[clamp(5rem,16dvh,8rem)]">
        {/* El brillo de su color debajo de la isla */}
        <span
          aria-hidden
          className="absolute inset-x-6 bottom-3 h-8 rounded-[50%] blur-sm"
          style={{ background: `radial-gradient(closest-side, color-mix(in srgb, ${s?.liga.color ?? "#64748b"} 45%, transparent), transparent)` }}
        />
        {s && <LeagueStage index={s.index} states={states} single interactive={false} className="size-full" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn(arcadeKicker, "block text-slate-300")}>Tu liga</span>
        <span
          className="arcade-title block min-h-[1lh] truncate font-display text-4xl font-extrabold uppercase leading-none short:text-3xl md:text-5xl short:md:text-4xl"
          style={s ? { color: s.liga.color, textShadow: `0 0 20px color-mix(in srgb, ${s.liga.color} 50%, transparent)` } : undefined}
        >
          {s?.liga.name ?? ""}
        </span>
        <span className="mt-0.5 block min-h-[1lh] font-display text-2xl font-extrabold uppercase leading-tight tabular-nums text-white short:text-xl">
          {points === null ? "" : formatPoints(points)} <span className="text-base text-slate-300">puntos</span>
        </span>
        <span className="arcade-well relative mt-2 block h-3.5 rounded-full border-2 border-[#040815] short:mt-1.5">
          {s && (
            <>
              <span
                className="block h-full rounded-full"
                style={{ width: `${s.progress * 100}%`, background: `linear-gradient(90deg, #f59e0b, ${s.liga.color})`, boxShadow: `0 0 8px ${s.liga.color}` }}
              />
              <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left: `${s.progress * 100}%` }}>
                <BallIcon className="block size-6 drop-shadow-[0_3px_3px_rgb(0_0_0/0.6)]" />
              </span>
            </>
          )}
        </span>
        <span className="mt-2 flex min-h-[1lh] items-center justify-between gap-2 text-sm text-slate-300 short:mt-1.5">
          <span className="truncate">{s ? (s.next ? `${formatPoints(s.toNext)} para ${s.next.name}` : "Lo más alto") : ""}</span>
          <span className="flex shrink-0 items-center font-semibold text-orange-300 transition-colors group-hover:text-white">
            Ligas
            <ChevronRight aria-hidden className="size-4" strokeWidth={3} />
          </span>
        </span>
      </span>
    </Link>
  );
}

// ---------------------------------------------------------------------------------------------------------
// El Reto

/**
 * El juego de hoy (lo elige el servidor a las 7:00 y es igual para todos): undefined mientras llega, null si no se ha
 * podido saber (el botón lleva al Reto igualmente). La respuesta la guarda la CDN hasta el cambio de día.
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

/** El Reto se queda con el alto que sobra, igual en sus tres estados (sin saber, sin jugar y jugado): nada se mueve al pintarlo. */
const RETO_BOX = "flex flex-1 flex-col items-center justify-center px-4 py-2 text-center";

/** El dibujo del juego (o el balón) sobre rayos que giran despacio. */
function RetoArt({ children }: { children: ReactNode }) {
  return (
    <span className="relative grid h-[clamp(5.5rem,15dvh,9rem)] w-48 place-items-center md:h-[clamp(6rem,17dvh,11rem)] md:w-60 short:md:h-[clamp(5rem,14dvh,8rem)]">
      <span
        aria-hidden
        className="absolute left-1/2 top-1/2 size-64 -translate-x-1/2 -translate-y-1/2 animate-[spin_26s_linear_infinite] rounded-full motion-reduce:animate-none short:size-52 md:size-80 short:md:size-64"
        style={{
          background: "repeating-conic-gradient(from 0deg, rgb(252 211 77 / 0.2) 0deg 9deg, transparent 9deg 22deg)",
          maskImage: "radial-gradient(circle, #000 22%, transparent 66%)",
          WebkitMaskImage: "radial-gradient(circle, #000 22%, transparent 66%)",
        }}
      />
      <span aria-hidden className="absolute inset-4 rounded-full bg-[radial-gradient(circle,rgb(252_211_77/0.28)_0%,transparent_70%)]" />
      {children}
    </span>
  );
}

const Countdown = ({ next }: { next: number | null }) => (
  <p className="mt-3 min-h-[1lh] text-sm text-slate-300 short:mt-2">{next !== null ? `Nuevo reto en ${formatCountdown(next)}` : ""}</p>
);

/** Sin jugar: el Reto en el centro, como la pantalla de inicio de un videojuego. Solo el juego de hoy, su dibujo y "Jugar". */
function RetoHero({ game, resume, next }: { game: RetoGame | null; resume: boolean; next: number | null }) {
  const name = game ? RETO_GAME_INFO[game].name : "El Reto";
  return (
    <section aria-labelledby="reto-del-dia" className={RETO_BOX}>
      <span className={cn(arcadeKicker, "inline-flex h-7.5 items-center rounded-full border-[1.5px] border-amber-300/55 bg-amber-900/55 px-3.5 text-amber-300")}>Hoy toca</span>
      <RetoArt>
        {game ? (
          <GameArt game={game} className="relative w-[clamp(5rem,13dvh,8rem)] drop-shadow-[0_10px_16px_rgb(0_0_0/0.65)] md:w-[clamp(6rem,15dvh,10rem)] short:md:w-[clamp(4.5rem,12dvh,7rem)]" />
        ) : (
          <BallIcon className="relative size-[clamp(4.5rem,11dvh,6rem)] drop-shadow-[0_10px_16px_rgb(0_0_0/0.65)]" />
        )}
      </RetoArt>
      <h2
        id="reto-del-dia"
        className={cn(
          "arcade-title font-display font-black uppercase leading-[0.95] text-white [text-shadow:0_4px_0_rgb(0_0_0/0.5),0_0_30px_rgb(252_211_77/0.3)]",
          name.length > 12 ? "text-5xl short:text-4xl md:text-6xl short:md:text-5xl" : "text-6xl short:text-5xl md:text-7xl short:md:text-6xl"
        )}
      >
        {name}
      </h2>
      <Link href="/juegos/reto" className={cn(arcadeButton({ tone: "gold", size: "lg" }), "mt-4 w-64 overflow-hidden short:mt-3 short:h-13 short:text-2xl")}>
        <span aria-hidden className="arcade-sheen absolute inset-y-0 left-0 w-2/5 bg-gradient-to-r from-transparent via-white/55 to-transparent" />
        <Play aria-hidden className="fill-current" />
        {resume ? "Seguir" : "Jugar"}
      </Link>
      <Countdown next={next} />
    </section>
  );
}

/** Jugado: "Reto hecho", lo que dio y cuándo llega el siguiente. */
function RetoDone({ delta, solved, next }: { delta: number | null; solved: boolean; next: number | null }) {
  return (
    <section aria-labelledby="reto-del-dia" className={RETO_BOX}>
      <span className={cn(arcadeKicker, "inline-flex h-7.5 items-center rounded-full border-[1.5px] border-slate-500/55 bg-slate-800/60 px-3.5 text-slate-200")}>Hoy</span>
      <RetoArt>
        <CheckGem solved={solved} className="relative size-[clamp(4.5rem,11dvh,6rem)] [&_svg]:size-[58%]" />
      </RetoArt>
      <h2 id="reto-del-dia" className="arcade-title font-display text-6xl font-black uppercase leading-[0.95] text-white short:text-5xl md:text-7xl short:md:text-6xl">
        Reto hecho
      </h2>
      <p className="mt-1 min-h-[1lh] font-display text-3xl font-extrabold tabular-nums">
        {delta !== null && (
          <span className={delta > 0 ? "text-emerald-300" : delta < 0 ? "text-red-300" : "text-slate-300"}>
            {signedPoints(delta)} {Math.abs(delta) === 1 ? "punto" : "puntos"}
          </span>
        )}
      </p>
      <Link href="/juegos/reto" className={cn(arcadeButton({ tone: "royal", size: "md" }), "mt-2 w-56")}>
        Ver el Reto
      </Link>
      <p className="mt-3 min-h-[1lh] text-sm text-slate-300 short:mt-2">
        Otro a las {CHALLENGE_HOUR}:00{next !== null ? ` · en ${formatCountdown(next)}` : ""}
      </p>
    </section>
  );
}

function RetoSkeleton() {
  return (
    <div aria-hidden className={RETO_BOX}>
      <span className="h-7.5 w-28 animate-pulse rounded-full bg-slate-800/70" />
      <span className="mt-3 size-[clamp(5rem,13dvh,7rem)] animate-pulse rounded-full bg-slate-800/50" />
      <span className="mt-4 h-12 w-52 animate-pulse rounded-lg bg-slate-800/60 short:h-10" />
      <span className="mt-4 h-15 w-64 animate-pulse rounded-xl bg-slate-800/60 short:h-13" />
      <span className="mt-3 h-[1lh] text-sm" />
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Los botones-icono: Ranking, Pasaporte y Premios

function Dock({ now }: { now: number | null }) {
  const { board, account } = useBoard();
  const passport = usePassport();
  const prizes = useMyPrizes();
  const [open, setOpen] = useState<Piece | null>(null);

  const rank = board?.me?.rank ?? (!hasSession(account) ? (board?.as ?? null) : null);
  const seen = passport && now !== null ? seenIn(passport, seasonOfDay(gameDayOf(new Date(now)))).length : null;
  const fresh = (prizes?.pieces ?? []).filter((p) => p.seen === false).sort((a, b) => pieceRank(a) - pieceRank(b));

  return (
    <nav aria-label="Más de Juegos" className="relative mt-1 flex justify-center gap-7 px-4 pb-1 md:gap-12">
      <span aria-hidden className="pointer-events-none absolute inset-x-10 top-12 h-12 rounded-[50%] bg-[radial-gradient(closest-side,rgb(56_189_248/0.16),transparent)]" />
      <DockButton
        href="/juegos/ranking"
        label="Ranking"
        tone="gold"
        icon={<Trophy aria-hidden />}
        badge={rank !== null ? `#${rank.toLocaleString("es-ES")}` : null}
        badgeLabel={rank !== null ? (board?.me ? `vas el ${rankText(rank)}` : `irías el ${rankText(rank)}`) : null}
      />
      <DockButton
        href="/juegos/pasaporte"
        label="Pasaporte"
        tone="royal"
        icon={<Stamp aria-hidden />}
        badge={seen ? seen.toLocaleString("es-ES") : null}
        badgeLabel={seen ? `${seen} ${seen === 1 ? "partido visto" : "partidos vistos"} esta temporada` : null}
      />
      {fresh.length > 0 ? (
        <DockButton
          onClick={() => setOpen(fresh[0])}
          onPointerEnter={() => void loadPrizeStage()}
          label="Premios"
          tone="violet"
          icon={<Medal aria-hidden />}
          dot
          badgeLabel={fresh.length === 1 ? "tienes un premio nuevo: tócalo para recogerlo" : `tienes ${fresh.length} premios nuevos: tócalo para recoger el primero`}
        />
      ) : (
        <DockButton href="/cuenta?volver=/juegos#premios" label="Premios" tone="violet" icon={<Medal aria-hidden />} />
      )}
      <PieceInspector piece={open} open={open !== null} reveal onRevealed={() => open && void markSeen([open.id])} onOpenChange={(o) => !o && setOpen(null)} />
    </nav>
  );
}

/** Un botón-icono 3D (pieza `arcade`): baldosa con el icono, una etiqueta arriba a la derecha (o un punto rojo) y el nombre debajo. */
function DockButton({
  href,
  onClick,
  onPointerEnter,
  label,
  tone,
  icon,
  badge = null,
  badgeLabel = null,
  dot = false,
}: {
  href?: string;
  onClick?: () => void;
  onPointerEnter?: () => void;
  label: string;
  tone: ArcadeTone;
  icon: ReactNode;
  badge?: string | null;
  badgeLabel?: string | null;
  dot?: boolean;
}) {
  const aria = badgeLabel ? `${label}, ${badgeLabel}` : label;
  const content = (
    <>
      <span className={cn(arcadeButton({ tone, size: "icon", follow: true }), "relative size-19 rounded-3xl border-3 [&_svg]:size-9 short:size-15 short:rounded-2xl short:[&_svg]:size-7 md:size-20 short:md:size-16")}>
        <span aria-hidden className="absolute inset-x-2 top-1.5 h-5 rounded-t-2xl rounded-b-[2rem] bg-gradient-to-b from-white/45 to-transparent" />
        {icon}
        {badge && (
          <span className="arcade-text absolute -right-4 -top-2.5 rounded-lg border-2 border-white/70 bg-slate-950 px-1.5 py-0.5 font-display text-base font-black leading-none tabular-nums text-white">
            {badge}
          </span>
        )}
        {dot && <span className="absolute -right-1.5 -top-1.5 size-5 rounded-full border-3 border-slate-950 bg-red-500 motion-safe:animate-pulse" />}
      </span>
      <span className="font-display text-sm font-extrabold uppercase tracking-[0.14em] text-slate-200">{label}</span>
    </>
  );
  const className = "group flex flex-col items-center gap-2.5 rounded-2xl short:gap-1.5 outline-none focus-visible:ring-3 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-slate-950";
  return href ? (
    <Link href={href} aria-label={aria} className={className}>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} onPointerEnter={onPointerEnter} aria-label={aria} className={className}>
      {content}
    </button>
  );
}
