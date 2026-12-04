"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronDown, Clock3, EyeOff, Lock, Percent, RotateCcw, ShieldCheck, Ticket, X } from "lucide-react";
import { useSpoilerLevel } from "@/context/SpoilerContext";
import { useAccount } from "@/lib/account-store";
import { formatGameTime, formatShortDay, madridDayIfDifferent, type TeamLite } from "@/lib/game-day";
import { formatCountdown } from "@/lib/games";
import { useChallengeClock } from "@/lib/games-store";
import { teamLogoUrl } from "@/lib/nba-cdn";
import {
  BAND_POINTS,
  BANDS,
  closesText,
  isClosed,
  nextClose,
  nightSummary,
  pickPoints,
  shares,
  WINNER_POINTS,
  type Band,
  type PorraCounts,
  type PorraDay,
  type PorraGame,
  type PorraPick,
} from "@/lib/porra";
import { cn } from "@/lib/utils";
import { api, ApiError, errorText } from "./game-api";
import { useGameBack } from "./liga/LeagueGate";
import { arcadeButton } from "./arcade/ui";

const API = "/api/juegos/porra";

type View = { current: PorraDay; last: PorraDay | null; now: number };
type Override = { mine: PorraPick | null; counts: PorraCounts | null; closed?: boolean };

/** Colores de cada franja: los de la nota (verde 8+, ámbar 5-7,9, rojo <5). */
const BAND_TONE: Record<Band, string> = { alta: "text-emerald-300", media: "text-amber-300", baja: "text-red-300" };
const BAND_BAR: Record<Band, string> = { alta: "bg-emerald-500/20", media: "bg-amber-500/20", baja: "bg-red-500/20" };

/**
 * La Porra (Tarea 8.8): ganador y franja de nota de cada partido de la jornada, antes de su salto inicial. Se juega con
 * cuenta; el cierre lo decide el servidor con su hora. Los porcentajes de la comunidad de un partido se ven al elegir en él
 * (o al cerrarse). Aciertos y puntos, solo si el nivel puede verlos: en el Nivel 3 o, en los Niveles 1 y 2, de las
 * jornadas anteriores a la última empezada ("antes de la jornada"). Lo de otro nivel nunca se pinta.
 */
export function Porra({ teams }: { teams: TeamLite[] }) {
  const back = useGameBack();
  const level = useSpoilerLevel();
  const account = useAccount();
  const clock = useChallengeClock();
  const known = account.status !== "unknown";
  const signedIn = known && account.status !== "signed-out";
  const canPlay = account.status === "ready";
  const key = `${level}|${signedIn}`;
  const [loaded, setLoaded] = useState<{ key: string; view: View | null; failure: string | null; offset: number }>({ key: "", view: null, failure: null, offset: 0 });
  const [overrides, setOverrides] = useState<Record<string, Override>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const queues = useRef(new Map<string, Promise<unknown>>());

  useEffect(() => {
    if (!known) return;
    let cancelled = false;
    api<{ porra: View }>(`${API}?nivel=${level}`, { session: signedIn, cache: signedIn ? "no-store" : "default" }).then(
      ({ porra }) => {
        if (cancelled) return;
        setOverrides({});
        setLoaded({ key, view: porra, failure: null, offset: porra.now - Date.now() });
      },
      (error) => !cancelled && setLoaded({ key, view: null, failure: errorText(error), offset: 0 })
    );
    return () => {
      cancelled = true;
    };
  }, [key, known, level, signedIn, attempt]);

  const current = loaded.key === key ? loaded : null;
  const view = current?.view ?? null;
  // La hora del servidor (la del dispositivo puede ir adelantada o atrasada)
  const now = clock ? clock.now + (current?.offset ?? 0) : null;
  const games = view ? view.current.games.map((g) => withOverride(g, overrides[g.id])) : null;

  function choose(game: PorraGame, next: PorraPick | null) {
    if (!canPlay || now === null || isClosed(game, now)) return;
    const before = game.mine;
    setNotice(null);
    setOverrides((o) => ({ ...o, [game.id]: { mine: next, counts: o[game.id]?.counts ?? game.counts } }));
    // En orden: cada partido espera a que se guarde su elección anterior
    const previous = queues.current.get(game.id) ?? Promise.resolve();
    const send = previous
      .catch(() => undefined)
      .then(() =>
        api<{ mine: PorraPick | null; counts: PorraCounts | null }>(API, {
          method: "POST",
          cache: "no-store",
          session: true,
          body: JSON.stringify({ game: game.id, winner: next?.winner ?? null, band: next?.band ?? null }),
        })
      )
      .then(
        (saved) => setOverrides((o) => (o[game.id]?.mine === next ? { ...o, [game.id]: { mine: saved.mine, counts: saved.counts } } : o)),
        (error) => {
          const closed = error instanceof ApiError && error.code === "closed";
          setOverrides((o) => ({ ...o, [game.id]: { mine: before, counts: game.counts, closed } }));
          setNotice(errorText(error));
        }
      );
    queues.current.set(game.id, send);
  }

  const teamById = new Map(teams.map((t) => [t.id, t]));
  const summary = games ? nightSummary(games) : null;
  const closeAt = games && now !== null ? nextClose(games, now) : null;

  return (
    <>
      <header className="px-4 pb-3 pt-4 md:px-6 md:pb-5 md:pt-8">
        <Link
          href={back.href}
          className="mb-2 inline-flex h-8 max-w-full items-center gap-1 rounded-full border border-white/10 bg-slate-900/80 pl-2 pr-3 font-display text-xs font-extrabold uppercase tracking-[0.15em] text-slate-200 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] outline-none transition-colors hover:border-orange-400/60 hover:text-white focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          <ArrowLeft aria-hidden className="size-3.5 shrink-0 text-orange-400" strokeWidth={3} />
          {back.label} · {view ? `Jornada del ${formatShortDay(view.current.day)}` : "Cada noche"}
        </Link>
        <h1 className="arcade-title font-display text-5xl font-extrabold uppercase leading-[0.92] text-white md:text-7xl">La Porra</h1>
      </header>

      {/* Estado de la noche: siempre una franja del mismo alto */}
      <section aria-label="Tu porra de esta noche" className="arcade-panel arcade-panel-emerald mx-3 mt-3 rounded-2xl md:mx-6 flex min-h-16 flex-wrap items-center gap-x-5 gap-y-1 px-4 py-3 md:px-5">
        {games && summary ? (
          <>
            <p className="font-display uppercase">
              {view?.current.outcomes && summary.settled > 0 ? (
                <>
                  <span className="text-3xl font-extrabold text-white tabular-nums">{summary.points}</span>{" "}
                  <span className="text-sm font-semibold text-slate-400">puntos esta noche</span>
                </>
              ) : (
                <>
                  <span className="text-3xl font-extrabold text-white tabular-nums">{summary.picked}</span>
                  <span className="text-sm font-semibold text-slate-400"> de {games.length} elegidos</span>
                </>
              )}
            </p>
            <p className="flex items-center gap-1.5 text-sm text-slate-300">
              <Clock3 aria-hidden className="size-4 text-emerald-300" />
              {games.length === 0
                ? "Sin partidos en los próximos días"
                : closeAt !== null && now !== null
                  ? `Próximo cierre en ${formatCountdown(closeAt - now)}`
                  : "Todos cerrados: ya no se puede cambiar"}
            </p>
            {view && view.current.players > 0 && (
              <p className="text-sm text-slate-400">
                {view.current.players.toLocaleString("es-ES")} {view.current.players === 1 ? "porra" : "porras"}
              </p>
            )}
          </>
        ) : current?.failure ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-red-300">{current.failure}</p>
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className={cn(arcadeButton({ tone: "slate", size: "sm" }))}
            >
              <RotateCcw aria-hidden className="size-4" />
              Volver a intentarlo
            </button>
          </div>
        ) : (
          <span aria-hidden className="h-8 w-40 animate-pulse bg-slate-900" />
        )}
      </section>

      <AccountGate status={account.status} />
      {view && !view.current.outcomes && summary && summary.picked > 0 && <HiddenNote day={view.current.day} />}
      {notice && (
        <p role="status" className="arcade-panel arcade-panel-ruby mx-3 mt-3 rounded-2xl md:mx-6 px-4 py-2 text-sm text-red-200 md:px-5">
          {notice}
        </p>
      )}

      <section aria-label="Partidos de la jornada">
        {games
          ? games.map((game) => (
              <GameRow key={game.id} game={game} day={view!.current.day} teams={teamById} now={now} canPlay={canPlay} onChoose={(pick) => choose(game, pick)} />
            ))
          : Array.from({ length: 4 }, (_, i) => (
              <div key={i} aria-hidden className="arcade-panel arcade-panel-slate mx-3 mt-3 rounded-2xl md:mx-6 h-44 px-4 py-4 md:px-5">
                <span className="block h-full animate-pulse bg-slate-900/60" />
              </div>
            ))}
      </section>

      {view?.last && <LastNight day={view.last} teams={teamById} />}

      <Rules />
    </>
  );
}

function withOverride(game: PorraGame, override: Override | undefined): PorraGame {
  if (!override) return game;
  return { ...game, mine: override.mine, counts: override.counts ?? game.counts, closed: game.closed || override.closed === true };
}

// ---------------------------------------------------------------------------------------------------------
// Sin cuenta

function AccountGate({ status }: { status: ReturnType<typeof useAccount>["status"] }) {
  if (status === "ready" || status === "unknown" || status === "loading") return null;
  const back = encodeURIComponent("/juegos/porra");
  if (status === "needs-alias") {
    return (
      <div className="arcade-panel arcade-panel-slate mx-3 mt-3 rounded-2xl md:mx-6 px-4 py-3 md:px-5">
        <p className="text-sm text-slate-200">Elige tu alias para jugar la Porra: es lo único tuyo que verá la gente.</p>
        <Link href={`/cuenta?volver=${back}`} className="mt-1 inline-block font-display text-base font-bold uppercase tracking-wide text-orange-400 hover:text-orange-300">
          Elegir alias ›
        </Link>
      </div>
    );
  }
  if (status === "unavailable") {
    return <p className="arcade-panel arcade-panel-slate mx-3 mt-3 rounded-2xl md:mx-6 px-4 py-3 text-sm text-slate-300 md:px-5">Tu cuenta no responde ahora mismo: vuelve en un rato para elegir.</p>;
  }
  return (
    <div className="arcade-panel arcade-panel-slate mx-3 mt-3 rounded-2xl md:mx-6 px-4 py-4 md:px-5">
      <p className="text-slate-200">
        La Porra se juega con cuenta: tus elecciones se guardan hasta el salto inicial y los aciertos suman en el ranking y en tus ligas.
      </p>
      <Link
        href={`/cuenta?volver=${back}`}
        className={cn(arcadeButton({ tone: "gold", size: "md" }), "mt-3")}
      >
        Entrar para jugar
      </Link>
    </div>
  );
}

/** En los Niveles 1 y 2, la jornada en juego nunca enseña aciertos. */
function HiddenNote({ day }: { day: string }) {
  return (
    <p className="flex items-start gap-2 px-4 py-2 text-xs text-slate-400 md:px-6">
      <EyeOff aria-hidden className="mt-px size-3.5 shrink-0" />
      <span>Tus aciertos de la jornada del {formatShortDay(day)}, cuando empiece la siguiente · mantén pulsado Resultados para verlos ya</span>
    </p>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Un partido

function GameRow({
  game,
  day,
  teams,
  now,
  canPlay,
  onChoose,
}: {
  game: PorraGame;
  day: string;
  teams: Map<number, TeamLite>;
  now: number | null;
  canPlay: boolean;
  onChoose: (pick: PorraPick | null) => void;
}) {
  const closed = now !== null && isClosed(game, now);
  const enabled = canPlay && now !== null && !closed;
  const mine = game.mine;
  const pct = game.counts && game.counts.n > 0 ? shares(game.counts) : null;
  const result = pickPoints(mine, game.outcome);
  const otherDay = madridDayIfDifferent(game.utc, day);
  const away = teams.get(game.away);
  const home = teams.get(game.home);

  const pick = (winner: number | null, band: Band | null) => {
    const next = winner === null && band === null ? null : { winner, band };
    onChoose(next);
  };
  const toggleWinner = (id: number) => pick(mine?.winner === id ? null : id, mine?.band ?? null);
  const toggleBand = (band: Band) => pick(mine?.winner ?? null, mine?.band === band ? null : band);

  return (
    <article aria-label={`${away?.name ?? "Visitante"} en ${home?.name ?? "local"}`} className={cn("arcade-panel arcade-panel-slate mx-3 mt-3 rounded-2xl md:mx-6 px-4 py-3 md:px-5 md:py-4", closed && !mine && "opacity-60")}>
      <div className="flex items-center justify-between gap-3">
        <p className="font-display text-sm font-bold uppercase tracking-wide text-slate-300">
          {otherDay ? `${otherDay} · ` : ""}
          {formatGameTime(game.utc)}
          <span className={cn("ml-2 font-semibold normal-case tracking-normal", closed ? "text-slate-500" : "text-emerald-300")}>
            {closed && <Lock aria-hidden className="mb-0.5 mr-1 inline size-3.5" />}
            {now === null ? "" : closesText(game, now)}
          </span>
        </p>
        {game.outcome && mine && (
          <p className={cn("font-display text-lg font-extrabold tabular-nums", result.points > 0 ? "text-emerald-400" : "text-slate-500")}>+{result.points}</p>
        )}
      </div>

      {/* Ganador: visitante y local */}
      <div className="mt-2 grid grid-cols-2 gap-2" role="group" aria-label="Ganador">
        {[game.away, game.home].map((id) => {
          const team = teams.get(id);
          const selected = mine?.winner === id;
          const share = pct ? (id === game.home ? pct.home : pct.away) : null;
          const won = game.outcome ? game.outcome.winner === id : null;
          return (
            <button
              key={id}
              type="button"
              disabled={!enabled}
              aria-pressed={selected}
              onClick={() => toggleWinner(id)}
              className={cn(
                "relative flex h-14 items-center gap-2 overflow-hidden bg-slate-900 px-3 text-left ring-1 ring-inset outline-none transition-colors focus-visible:ring-2 focus-visible:ring-orange-400 disabled:cursor-default",
                selected ? (won === false ? "ring-red-500/70" : won ? "ring-emerald-400" : "ring-orange-500") : "ring-slate-800",
                enabled && !selected && "hover:bg-slate-800"
              )}
            >
              {share !== null && <span aria-hidden className={cn("absolute inset-y-0 left-0", selected ? "bg-orange-500/20" : "bg-slate-700/30")} style={{ width: `${share}%` }} />}
              <Image src={teamLogoUrl(id)} alt="" width={32} height={32} unoptimized className="relative size-8 shrink-0" />
              <span className="relative min-w-0 flex-1">
                <span className="block truncate font-display text-xl font-extrabold uppercase leading-none text-white">{team?.abbreviation ?? ""}</span>
                <span className="block truncate text-xs text-slate-400">{id === game.home ? "En casa" : "Fuera"}</span>
              </span>
              {share !== null && <span className="relative font-display text-base font-bold tabular-nums text-slate-200">{share}%</span>}
              {won && <Check aria-label="ganó" className="relative size-5 shrink-0 text-emerald-400" strokeWidth={3} />}
              {selected && won === false && <X aria-label="fallo" className="relative size-5 shrink-0 text-red-400" strokeWidth={3} />}
            </button>
          );
        })}
      </div>

      {/* Franja de la nota */}
      <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Nota del partido">
        {BANDS.map((band) => {
          const selected = mine?.band === band.id;
          const share = pct ? pct.bands[band.id] : null;
          const hit = game.outcome?.band ? game.outcome.band === band.id : null;
          return (
            <button
              key={band.id}
              type="button"
              disabled={!enabled}
              aria-pressed={selected}
              aria-label={`Nota ${band.name}`}
              onClick={() => toggleBand(band.id)}
              className={cn(
                "relative flex h-11.5 items-center justify-center gap-1.5 overflow-hidden bg-slate-900 px-2 ring-1 ring-inset outline-none transition-colors focus-visible:ring-2 focus-visible:ring-orange-400 disabled:cursor-default md:h-11",
                selected ? (hit === false ? "ring-red-500/70" : hit ? "ring-emerald-400" : "ring-orange-500") : "ring-slate-800",
                enabled && !selected && "hover:bg-slate-800"
              )}
            >
              {share !== null && <span aria-hidden className={cn("absolute inset-y-0 left-0", BAND_BAR[band.id])} style={{ width: `${share}%` }} />}
              <span className={cn("relative font-display text-lg font-extrabold", BAND_TONE[band.id])}>{band.label}</span>
              {share !== null && <span className="relative font-display text-sm font-bold tabular-nums text-slate-300">{share}%</span>}
              {hit && <Check aria-label="acertada" className="relative size-4 text-emerald-400" strokeWidth={3} />}
            </button>
          );
        })}
      </div>
    </article>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Tu porra de anoche

function LastNight({ day, teams }: { day: PorraDay; teams: Map<number, TeamLite> }) {
  const picked = day.games.filter((g) => g.mine);
  if (picked.length === 0) return null;
  const summary = nightSummary(day.games);
  return (
    <section aria-labelledby="porra-anterior" className="border-b border-slate-800">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pb-2 pt-5 md:px-8">
        <h2 id="porra-anterior" className="font-display text-2xl font-extrabold uppercase text-white">
          Tu porra del {formatShortDay(day.day)}
        </h2>
        {day.outcomes && (
          <p className="font-display text-base font-bold uppercase tracking-wide text-emerald-400">
            {summary.points} puntos · {summary.winners} {summary.winners === 1 ? "ganador" : "ganadores"} y {summary.bands} {summary.bands === 1 ? "nota" : "notas"}
          </p>
        )}
      </div>
      {day.outcomes ? (
        <ul>
          {picked.map((game) => {
            const result = pickPoints(game.mine, game.outcome);
            const winner = game.mine?.winner ? teams.get(game.mine.winner) : null;
            const band = BANDS.find((b) => b.id === game.mine?.band);
            return (
              <li key={game.id} className="flex items-center gap-3 border-t border-white/5 px-4 py-2 text-sm md:px-8">
                <span className="w-24 shrink-0 truncate font-display font-bold uppercase text-slate-300">
                  {teams.get(game.away)?.abbreviation} @ {teams.get(game.home)?.abbreviation}
                </span>
                <span className="flex min-w-0 flex-1 flex-wrap gap-x-3 text-slate-300">
                  {winner && <Mark ok={result.winner}>{winner.abbreviation}</Mark>}
                  {band && <Mark ok={result.band}>Nota {band.label}</Mark>}
                </span>
                <span className={cn("font-display text-base font-extrabold tabular-nums", result.points > 0 ? "text-emerald-400" : "text-slate-500")}>+{result.points}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="flex items-start gap-2 px-4 pb-4 text-sm text-slate-400 md:px-8">
          <EyeOff aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            Elegiste en {picked.length} {picked.length === 1 ? "partido" : "partidos"}. Tus aciertos, cuando empiece la jornada siguiente o con Resultados
            (mantén pulsado).
          </span>
        </p>
      )}
    </section>
  );
}

function Mark({ ok, children }: { ok: boolean | null; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1", ok ? "text-emerald-300" : ok === false ? "text-red-300 line-through decoration-red-400/60" : "text-slate-400")}>
      {ok ? <Check aria-label="acierto" className="size-3.5" strokeWidth={3} /> : ok === false ? <X aria-label="fallo" className="size-3.5" strokeWidth={3} /> : null}
      {children}
    </span>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Cómo se juega

function Rules() {
  return (
    <details className="group border-b border-slate-800">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8 [&::-webkit-details-marker]:hidden">
        <span className="font-display text-xl font-bold uppercase tracking-wide text-white md:text-2xl">Cómo se juega</span>
        <ChevronDown aria-hidden className="size-5 text-slate-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid divide-y divide-slate-800 border-t border-slate-800 md:grid-cols-2 md:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <Rule icon={Ticket} title="Ganador y nota">
          En cada partido de la noche, quién gana y en qué franja quedará su nota: 8 o más, de 5 a 7,9 o menos de 5. {WINNER_POINTS} puntos por cada
          ganador y {BAND_POINTS} por cada nota. Suman en el ranking y en tus ligas.
        </Rule>
        <Rule icon={Lock} title="Hasta el salto inicial">
          Puedes cambiar cada partido hasta su hora de inicio. Manda el reloj del servidor, no el de tu móvil.
        </Rule>
        <Rule icon={Percent} title="Lo que dice la gente">
          En cuanto eliges en un partido, ves qué eligió el resto. Así nadie se limita a copiar a la mayoría.
        </Rule>
        <Rule icon={ShieldCheck} title="Sin spoilers">
          Tus aciertos llegan con Resultados o cuando empieza la jornada siguiente. Los premios del ranking se entregan 48 h después
          para no destripar nada a nadie.
        </Rule>
      </div>
    </details>
  );
}

function Rule({ icon: Icon, title, children }: { icon: typeof Ticket; title: string; children: React.ReactNode }) {
  return (
    <div className="px-4 py-4 md:px-8 md:py-5">
      <h3 className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-white">
        <Icon aria-hidden className="size-4.5 text-orange-400" />
        {title}
      </h3>
      <p className="mt-1 text-sm leading-relaxed text-slate-300">{children}</p>
    </div>
  );
}
