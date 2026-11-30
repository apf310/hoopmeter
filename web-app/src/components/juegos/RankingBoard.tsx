"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ChevronDown, ChevronRight, Clock3, Flame, Medal, RotateCcw, ShieldCheck, Users } from "lucide-react";
import { useAccount, type AccountState } from "@/lib/account-store";
import { CHALLENGE_HOUR, DIVISIONS, DAILY_MAX_POINTS } from "@/lib/games";
import { useChallengeClock, useGamesProgress } from "@/lib/games-store";
import {
  BEST_DAYS_PER_WEEK,
  boardLines,
  closesText,
  gapText,
  LEAGUE_PRIZE_MIN,
  movementOf,
  periodPoints,
  periodRange,
  PERIODS,
  periodTitle,
  prizeOf,
  rankText,
  type Board,
  type BoardRow,
  type PeriodId,
  type PeriodRange,
} from "@/lib/ranking";
import { cachedBoard, loadBoard, RankingError } from "@/lib/ranking-client";
import { cn } from "@/lib/utils";
import { DivisionEmblem } from "./DivisionEmblem";
import { PrizeGlyph } from "./PrizeGlyph";

const RANK_OF = new Map(DIVISIONS.map((d, i) => [d.id, i + 1]));
const ROWS_SKELETON = 8;

/** Con sesión en este dispositivo (aunque aún no haya llegado la cuenta): la tabla lleva tu fila. */
export const hasSession = (account: AccountState) => account.status !== "unknown" && account.status !== "signed-out";

/**
 * La tabla de un periodo (del general o de una liga), al momento si ya se vio y pedida de nuevo detrás. Sin sesión, con
 * los puntos de este dispositivo para "irías el 37.º".
 */
export function useBoard(period: PeriodId, league: string | null) {
  const account = useAccount();
  const clock = useChallengeClock();
  const progress = useGamesProgress();
  const known = account.status !== "unknown" && clock !== null && progress !== null;
  const signedIn = hasSession(account);
  const local = !signedIn && known ? periodPoints(progress.results, periodRange(period, clock.day)) : null;
  const points = local && local > 0 ? local : null;
  const key = `${period}|${league}|${signedIn}|${points}|${known}`;
  const [loaded, setLoaded] = useState<{ key: string; board: Board | null; failure: string | null; code: string | null }>({ key: "", board: null, failure: null, code: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!known || (league && !signedIn)) return;
    let cancelled = false;
    loadBoard({ period, league, signedIn, points }).then(
      (board) => !cancelled && setLoaded({ key, board, failure: null, code: null }),
      (error) =>
        !cancelled &&
        setLoaded({
          key,
          board: null,
          failure: error instanceof RankingError ? error.message : "No se ha podido conectar.",
          code: error instanceof RankingError ? error.code : null,
        })
    );
    return () => {
      cancelled = true;
    };
  }, [key, known, period, league, signedIn, points, attempt]);

  const current = loaded.key === key ? loaded : null;
  const board = current?.board ?? (known ? cachedBoard(period, league, signedIn, points) : null);
  return {
    board,
    failure: board ? null : (current?.failure ?? null),
    code: current?.code ?? null,
    retry: () => setAttempt((n) => n + 1),
    account,
    localPoints: local,
    day: clock?.day ?? null,
    now: clock?.now ?? null,
    /** Lo de hoy jugado en este dispositivo sin sesión (no puntúa). */
    unrankedToday: progress && clock ? progress.results.some((r) => r.day === clock.day && !r.ranked) : false,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Periodos

export function PeriodTabs({ period, onChange }: { period: PeriodId; onChange: (period: PeriodId) => void }) {
  return (
    <div role="tablist" aria-label="Periodo" className="grid grid-cols-4 border-b border-slate-800">
      {PERIODS.map((p) => {
        const active = p.id === period;
        return (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(p.id)}
            className={cn(
              "relative h-11.5 font-display text-base font-bold uppercase tracking-wide outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:h-12 md:text-lg",
              active ? "text-white" : "text-slate-400 hover:text-white"
            )}
          >
            {p.label}
            <span aria-hidden className={cn("absolute inset-x-3 bottom-0 h-[3px] bg-orange-500 transition-opacity", active ? "opacity-100" : "opacity-0")} />
          </button>
        );
      })}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Premio en juego

function PrizeStrip({ board, range, now, league }: { board: Board | null; range: PeriodRange | null; now: number | null; league: boolean }) {
  const prize = board ? prizeOf(board.period, board.league) : null;
  const title = range ? periodTitle(range) : "";
  const people = board ? `${board.total.toLocaleString("es-ES")} ${board.total === 1 ? "persona" : "personas"}` : "";
  return (
    <section aria-label="En juego" className={cn("flex min-h-18 items-center gap-3 border-b border-slate-800 px-4 py-3 md:px-8", prize && "bg-gradient-to-r from-amber-400/12 to-transparent")}>
      {prize ? <PrizeGlyph piece={prize.piece} className="size-11 text-amber-300" /> : <Users aria-hidden className="size-9 shrink-0 text-slate-500" />}
      <div className="min-w-0 flex-1">
        <p className="truncate font-display text-xs font-semibold uppercase tracking-[0.25em] text-amber-300/90">
          {prize ? `En juego · ${title}` : title}
        </p>
        <p className="truncate font-display text-xl font-extrabold uppercase leading-tight text-white md:text-2xl">
          {board ? (prize ? prize.text : "Por el honor") : <span className="text-transparent">·</span>}
        </p>
      </div>
      <div className="shrink-0 text-right text-xs leading-snug text-slate-400 md:text-sm">
        <p className="font-semibold text-slate-200">{board ? (league ? people : `${people} compiten`) : ""}</p>
        <p>{range && now !== null ? closesText(range, now) : ""}</p>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// La tabla

const PODIUM = ["text-amber-300", "text-slate-200", "text-orange-300"];
const PODIUM_BAR = ["bg-amber-300", "bg-slate-300", "bg-orange-400"];

function Row({ row, onAlias }: { row: BoardRow; onAlias: (alias: string) => void }) {
  const podium = row.rank <= 3 ? row.rank - 1 : -1;
  return (
    <li className={cn("relative grid h-12 grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center border-b border-slate-800/70 pr-4 md:grid-cols-[4.5rem_minmax(0,1fr)_auto] md:pr-8", row.me && "bg-orange-500/12")}>
      {(row.me || podium >= 0) && <span aria-hidden className={cn("absolute inset-y-0 left-0 w-[3px]", row.me ? "bg-orange-500" : PODIUM_BAR[podium])} />}
      <span className={cn("pl-4 font-display text-xl font-extrabold tabular-nums md:pl-8", podium >= 0 ? PODIUM[podium] : row.me ? "text-white" : "text-slate-400")}>{row.rank.toLocaleString("es-ES")}</span>
      <button
        type="button"
        onClick={() => onAlias(row.alias)}
        className="flex min-w-0 items-center gap-2 self-stretch text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400"
      >
        <DivisionEmblem id={row.division} rank={RANK_OF.get(row.division) ?? 1} className="w-5" />
        <span className={cn("truncate font-semibold", row.me ? "text-white" : "text-slate-100")}>@{row.alias}</span>
        {row.me && <span className="shrink-0 font-display text-xs font-bold uppercase tracking-wider text-orange-300">Tú</span>}
      </button>
      <span className="font-display text-xl font-extrabold tabular-nums text-white">{row.points.toLocaleString("es-ES")}</span>
    </li>
  );
}

function Table({ board, onAlias }: { board: Board | null; onAlias: (alias: string) => void }) {
  if (board && board.rows.length === 0) {
    return (
      <p className="border-b border-slate-800 px-4 py-8 text-center text-slate-300 md:px-8">
        {board.period === "hoy" ? "Aún no ha puntuado nadie hoy: el primero se pone líder." : "Aún no ha puntuado nadie en este periodo."}
      </p>
    );
  }
  return (
    <div>
      <div aria-hidden className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] border-b border-slate-800 pr-4 font-display text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 md:grid-cols-[4.5rem_minmax(0,1fr)_auto] md:pr-8">
        <span className="py-2 pl-4 md:pl-8">#</span>
        <span className="py-2">Alias</span>
        <span className="py-2">Puntos</span>
      </div>
      <ol aria-label="Clasificación">
        {board
          ? boardLines(board.rows).map((line) =>
              "gap" in line ? (
                <li key={`gap-${line.gap}`} aria-hidden className="h-8 border-b border-slate-800/70 text-center font-display text-lg leading-8 tracking-[0.4em] text-slate-600">
                  ···
                </li>
              ) : (
                <Row key={line.rank} row={line} onAlias={onAlias} />
              )
            )
          : Array.from({ length: ROWS_SKELETON }, (_, i) => (
              <li key={i} aria-hidden className="flex h-12 items-center gap-3 border-b border-slate-800/70 px-4 md:px-8">
                <span className="h-4 w-6 animate-pulse bg-slate-900" />
                <span className="h-4 flex-1 animate-pulse bg-slate-900/70" />
                <span className="h-4 w-10 animate-pulse bg-slate-900" />
              </li>
            ))}
      </ol>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Tu sitio

function MyStanding({
  board,
  account,
  localPoints,
  unrankedToday,
  signInPath,
}: {
  board: Board;
  account: AccountState;
  localPoints: number | null;
  unrankedToday: boolean;
  signInPath: string;
}) {
  const periodName = board.period === "hoy" ? "hoy" : board.period === "semana" ? "esta semana" : board.period === "mes" ? "este mes" : "esta temporada";

  if (board.me) {
    const { rank, points, prior } = board.me;
    const movement = movementOf(prior, rank);
    const above = board.rows.find((r) => r.rank === rank - 1);
    return (
      <section aria-label="Tu puesto" className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-slate-800 px-4 py-3 md:px-8">
        <p className="font-display uppercase">
          <span className="text-3xl font-extrabold text-white tabular-nums">{rankText(rank)}</span>{" "}
          <span className="text-sm font-semibold text-slate-400">de {board.total.toLocaleString("es-ES")} · {points.toLocaleString("es-ES")} puntos</span>
        </p>
        {board.period !== "hoy" && movement.kind !== "same" && (
          <p className={cn("font-display text-base font-bold uppercase tracking-wide", movement.kind === "down" ? "text-red-400" : "text-emerald-400")}>
            {movement.kind === "up" ? `▲ ${movement.places} desde ayer` : movement.kind === "down" ? `▼ ${movement.places} desde ayer` : "Nuevo hoy"}
          </p>
        )}
        <p className="w-full text-sm text-slate-300">{above ? gapText(points, above) : rank === 1 ? "Vas el primero. ¡Que no te alcancen!" : ""}</p>
      </section>
    );
  }

  if (account.status === "signed-out" || account.status === "unknown") {
    const as = board.as;
    return (
      <section aria-label="Tu puesto" className="border-b border-slate-800 px-4 py-4 md:px-8">
        <p className="text-slate-200">
          {as && localPoints ? (
            <>
              Con tus <strong className="font-semibold text-white">{localPoints.toLocaleString("es-ES")} puntos</strong> de {periodName} irías el{" "}
              <strong className="font-display text-xl font-extrabold text-white">{rankText(as)}</strong>.
            </>
          ) : (
            <>Compite con todo Hoopmeter y con tus amigos: tus puntos cuentan en el ranking general y en todas tus ligas.</>
          )}
        </p>
        <Link
          href={`/cuenta?volver=${encodeURIComponent(signInPath)}`}
          className="mt-3 inline-flex h-11.5 items-center bg-orange-500 px-5 font-display text-lg font-extrabold uppercase tracking-wide text-slate-950 outline-none transition-colors hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300 md:h-11"
        >
          Entrar para competir
        </Link>
        <p className="mt-2 text-xs text-slate-500">Para salir en el ranking hace falta cuenta (gratis, con Google). Cuenta lo que juegues con ella abierta.</p>
      </section>
    );
  }

  if (account.status === "needs-alias") {
    return (
      <section aria-label="Tu puesto" className="border-b border-slate-800 px-4 py-4 md:px-8">
        <p className="text-slate-200">Elige tu alias para salir en el ranking: es lo único tuyo que verá la gente.</p>
        <Link href={`/cuenta?volver=${encodeURIComponent(signInPath)}`} className="mt-2 inline-block font-display text-base font-bold uppercase tracking-wide text-orange-400 hover:text-orange-300">
          Elegir alias ›
        </Link>
      </section>
    );
  }

  return (
    <section aria-label="Tu puesto" className="border-b border-slate-800 px-4 py-4 text-sm text-slate-300 md:px-8">
      <p>
        Aún no puntúas {periodName}.{" "}
        {unrankedToday
          ? "Lo de hoy lo jugaste sin la sesión abierta y no cuenta: solo puntúan las partidas empezadas con tu cuenta."
          : "Juega los retos con la sesión abierta y entras al momento."}
      </p>
      <Link href="/juegos" className="mt-2 inline-block font-display text-base font-bold uppercase tracking-wide text-orange-400 hover:text-orange-300">
        Ir a los retos ›
      </Link>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------

/** Premio en juego, la tabla y tu sitio. */
export function BoardView({
  period,
  state,
  onAlias,
  signInPath,
}: {
  period: PeriodId;
  state: ReturnType<typeof useBoard>;
  onAlias: (alias: string) => void;
  signInPath: string;
}) {
  const { board, failure, retry, account, localPoints, unrankedToday, day, now } = state;
  const range = board ? { period: board.period, from: board.from, to: board.to, last: board.last, best5: board.period === "temporada" } : day ? periodRange(period, day) : null;
  return (
    <>
      <PrizeStrip board={board} range={range} now={now} league={board?.league != null} />
      {failure ? (
        <div className="border-b border-slate-800 px-4 py-6 md:px-8">
          <p className="text-sm text-red-300">{failure}</p>
          <button
            type="button"
            onClick={retry}
            className="mt-3 inline-flex h-11.5 items-center gap-2 bg-slate-900 px-4 font-display text-lg font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-slate-700 outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-orange-400 md:h-11"
          >
            <RotateCcw aria-hidden className="size-4" />
            Volver a intentarlo
          </button>
        </div>
      ) : (
        <>
          <Table board={board} onAlias={onAlias} />
          {board && <MyStanding board={board} account={account} localPoints={localPoints} unrankedToday={unrankedToday} signInPath={signInPath} />}
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Cómo funciona

export function RankingRules() {
  return (
    <details className="group border-b border-slate-800">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8 [&::-webkit-details-marker]:hidden">
        <span className="font-display text-xl font-bold uppercase tracking-wide text-white md:text-2xl">Cómo funciona el ranking</span>
        <ChevronDown aria-hidden className="size-5 text-slate-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid divide-y divide-slate-800 border-t border-slate-800 md:grid-cols-2 md:divide-y-0 lg:grid-cols-4 lg:divide-x">
        <Rule icon={Medal} title="Los mismos puntos">
          Juegas una vez y cuenta en todas partes: en el general y en todas tus ligas. Hasta {DAILY_MAX_POINTS} al día: 60 de ¿Más o
          menos? y 20 de cada uno de los otros dos.
        </Rule>
        <Rule icon={Flame} title="Siempre se puede ganar">
          Hoy, la semana y el mes empiezan de cero. La temporada suma tus {BEST_DAYS_PER_WEEK} mejores días de cada semana: faltar un día no te
          hunde. Todo cambia a las {CHALLENGE_HOUR}:00. En las ligas de {LEAGUE_PRIZE_MIN} o más, el campeón de la semana también se lleva su
          pieza.
        </Rule>
        <Rule icon={Clock3} title="Empates">
          Gana quien tardó menos en ¿Más o menos? (el reloj es el del servidor). Si aún empatan, quien llegó antes.
        </Rule>
        <Rule icon={ShieldCheck} title="Juego limpio">
          Solo cuentan las partidas empezadas con tu cuenta abierta, y con ella cada reto se juega una vez al día: si se corta, sigues
          donde ibas.
        </Rule>
      </div>
    </details>
  );
}

function Rule({ icon: Icon, title, children }: { icon: typeof Medal; title: string; children: React.ReactNode }) {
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

// ---------------------------------------------------------------------------------------------------------
// En /juegos

/** "Ranking general · Noviembre · 128.º de 2.140 · ▲ 14 desde ayer" (prototipo del 25-nov). Mismo alto en cualquier estado. */
export function RankingLine() {
  const state = useBoard(DEFAULT_LINE_PERIOD, null);
  const { board, day } = state;
  const range = day ? periodRange(DEFAULT_LINE_PERIOD, day) : null;
  const prize = prizeOf(DEFAULT_LINE_PERIOD, null);
  let main: string | null = null;
  let detail: string | null = null;
  if (board) {
    const leader = board.rows.find((r) => r.rank === 1);
    if (board.me) {
      const movement = movementOf(board.me.prior, board.me.rank);
      const above = board.rows.find((r) => r.rank === board.me!.rank - 1);
      main = `${rankText(board.me.rank)} de ${board.total.toLocaleString("es-ES")}`;
      detail =
        movement.kind === "up"
          ? `Has subido ${movement.places} ${movement.places === 1 ? "puesto" : "puestos"} desde ayer`
          : above
            ? gapText(board.me.points, above)
            : "Vas el primero";
    } else if (board.as && state.localPoints) {
      main = `Irías el ${rankText(board.as)}`;
      detail = "Entra con tu cuenta para competir";
    } else {
      main = leader ? `Líder: @${leader.alias}` : "Aún no hay nadie";
      detail = prize ? `En juego: ${prize.text}` : null;
    }
  } else if (state.failure) {
    main = "Mira quién va primero";
  }
  return (
    <Link
      href="/juegos/ranking"
      className="flex min-h-18 items-center gap-3 border-b border-slate-800 bg-gradient-to-r from-amber-400/10 to-transparent px-4 py-3 outline-none transition-colors hover:bg-slate-900/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8"
    >
      {prize && <PrizeGlyph piece={prize.piece} className="size-10 text-amber-300" />}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-display text-xs font-semibold uppercase tracking-[0.25em] text-amber-300/90">
          Ranking general{range ? ` · ${periodTitle(range)}` : ""}
        </span>
        <span className={cn("block truncate font-display text-2xl font-extrabold uppercase leading-tight", main ? "text-white" : "text-transparent")}>
          {main ?? "·"}
        </span>
        <span className="block min-h-[1lh] truncate text-sm text-slate-300">{detail ?? ""}</span>
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-500" />
    </Link>
  );
}

const DEFAULT_LINE_PERIOD: PeriodId = "mes";
