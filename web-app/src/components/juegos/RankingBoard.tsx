"use client";

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, Clock3, Flame, Gem, Medal, RotateCcw, ShieldCheck, Target, UserRound } from "lucide-react";
import { UserAvatar } from "@/components/account/UserAvatar";
import { useAccount, type AccountState } from "@/lib/account-store";
import { CHALLENGE_HOUR } from "@/lib/games";
import { useChallengeClock, useGamesProgress } from "@/lib/games-store";
import { MIN_ACCOUNT_DAYS, PIECES } from "@/lib/prizes";
import {
  boardSections,
  crowdText,
  failText,
  gapText,
  PODIUM_SIZE,
  rankText,
  seasonClosesText,
  seasonRange,
  seasonTitle,
  type Board,
  type BoardRow,
} from "@/lib/ranking";
import { cachedBoard, loadBoard, RankingError } from "@/lib/ranking-client";
import { formatPoints, LIGAS, puntosOf, SCALE_TEXT } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { LigaArt } from "./liga/LigaArt";
import { PrizeGlyph } from "./PrizeGlyph";
import { arcadeButton, arcadeKicker, arcadePanel } from "./arcade/ui";

const LIGA_NAME = new Map(LIGAS.map((l) => [l.id, l.name]));
const ROWS_SKELETON = 6;

/** Con sesión en este dispositivo (aunque aún no haya llegado la cuenta): la tabla lleva tu fila. */
export const hasSession = (account: AccountState) => account.status !== "unknown" && account.status !== "signed-out";

/**
 * El ranking general (Tareas 8.6, 8.13 y 8.18), al momento si ya se vio y pedido de nuevo detrás. Sin sesión, con tus
 * puntos del Reto de este dispositivo para "irías el 37.º". Nada depende de partidos: igual en los tres niveles.
 */
export function useBoard() {
  const account = useAccount();
  const clock = useChallengeClock();
  const progress = useGamesProgress();
  const known = account.status !== "unknown" && progress !== null;
  const signedIn = hasSession(account);
  const local = !signedIn && known ? puntosOf(progress.results).points : null;
  const points = local && local > 0 ? local : null;
  const key = `${signedIn}|${points}|${known}`;
  const [loaded, setLoaded] = useState<{ key: string; board: Board | null; failure: string | null }>({ key: "", board: null, failure: null });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!known) return;
    let cancelled = false;
    loadBoard({ signedIn, points }).then(
      (board) => !cancelled && setLoaded({ key, board, failure: null }),
      (error) => !cancelled && setLoaded({ key, board: null, failure: error instanceof RankingError ? error.message : "No se ha podido conectar." })
    );
    return () => {
      cancelled = true;
    };
  }, [key, known, signedIn, points, attempt]);

  const current = loaded.key === key ? loaded : null;
  const board = current?.board ?? (known ? cachedBoard(signedIn, points) : null);
  return {
    board,
    failure: board ? null : (current?.failure ?? null),
    retry: () => setAttempt((n) => n + 1),
    account,
    localPoints: local,
    day: clock?.day ?? null,
    /** Lo de hoy jugado en este dispositivo sin sesión (no puntúa). */
    unrankedToday: progress && clock ? progress.results.some((r) => r.day === clock.day && !r.ranked) : false,
  };
}

export type BoardState = ReturnType<typeof useBoard>;

// ---------------------------------------------------------------------------------------------------------
// El podio: los 3 primeros, con la Espiral de la temporada en juego

/** Oro, plata y bronce: número, pedestal y altura (el 1.º en el centro y más alto). */
const STEPS: Record<number, { text: string; block: string; height: string; order: string; art: string; ring: string }> = {
  1: {
    text: "text-amber-300",
    block: "border-amber-950 from-amber-300 via-amber-500 to-amber-700",
    height: "h-24 md:h-28",
    order: "order-2",
    art: "size-20 md:size-28",
    ring: "ring-amber-300",
  },
  2: {
    text: "text-slate-200",
    block: "border-slate-950 from-slate-200 via-slate-400 to-slate-600",
    height: "h-16 md:h-20",
    order: "order-1",
    art: "size-16 md:size-22",
    ring: "ring-slate-300",
  },
  3: {
    text: "text-orange-300",
    block: "border-orange-950 from-orange-300 via-orange-500 to-orange-800",
    height: "h-11 md:h-14",
    order: "order-3",
    art: "size-16 md:size-22",
    ring: "ring-orange-400",
  },
};

/**
 * La imagen de una fila (Tarea 8.22): la tuya, la de tu cuenta en este momento (la tabla puede venir de hace un rato);
 * la de los demás, la que trae la tabla.
 */
const avatarOf = (row: BoardRow, mine: string | null | undefined) => (row.me && mine !== undefined ? mine : row.avatar);

function Podium({ board, onAlias, day, mine }: { board: Board | null; onAlias: (alias: string) => void; day: string | null; mine: string | null | undefined }) {
  const range = board ?? (day ? seasonRange(day) : null);
  const podium = board ? boardSections(board.rows).podium : [];
  return (
    <section aria-labelledby="ranking-podio" className="px-3 pt-4 md:px-6">
      <div className={cn(arcadePanel({ tone: "gold" }), "pt-3")}>
        <div className="flex items-center gap-3 px-4 md:px-6">
          <PrizeGlyph piece="espiral" className="size-10 shrink-0 text-amber-300" />
          <div className="min-w-0 flex-1">
            <p className={cn(arcadeKicker, "truncate text-amber-300/90")}>{range ? `En juego · ${seasonTitle(range.season)}` : "En juego"}</p>
            <h2 id="ranking-podio" className="arcade-text truncate font-display text-xl font-extrabold uppercase leading-tight text-white md:text-2xl">
              Espiral para el podio
            </h2>
          </div>
          <p className="hidden shrink-0 text-right text-xs leading-snug text-slate-300 sm:block md:text-sm">
            <span className="block font-semibold text-white">{board ? crowdText(board.total) : " "}</span>
            {range ? seasonClosesText(range) : ""}
          </p>
        </div>
        <p className="min-h-[1lh] truncate px-4 pt-0.5 text-xs text-slate-300 sm:hidden">
          {[board ? crowdText(board.total) : "", range ? seasonClosesText(range) : ""].filter(Boolean).join(" · ")}
        </p>

        <ol className="mt-3 grid grid-cols-3 items-end gap-2 px-3 md:gap-4 md:px-8">
          {Array.from({ length: PODIUM_SIZE }, (_, i) => i + 1).map((rank) => (
            <PodiumStep key={rank} rank={rank} row={podium.find((r) => r.rank === rank) ?? null} loading={!board} onAlias={onAlias} mine={mine} />
          ))}
        </ol>
      </div>
      {board && board.rows.length === 0 && (
        <p className="px-2 pt-3 text-center text-sm text-slate-300">Aún no ha jugado nadie el Reto esta temporada: el primero se pone líder.</p>
      )}
    </section>
  );
}

function PodiumStep({
  rank,
  row,
  loading,
  onAlias,
  mine,
}: {
  rank: number;
  row: BoardRow | null;
  loading: boolean;
  onAlias: (alias: string) => void;
  mine: string | null | undefined;
}) {
  const step = STEPS[rank];
  return (
    <li className={cn("flex min-w-0 flex-col items-center", step.order)}>
      <span className="sr-only">{rankText(rank)}: </span>
      {row ? (
        <button
          type="button"
          onClick={() => onAlias(row.alias)}
          className="group flex w-full min-w-0 flex-col items-center rounded-xl px-1 pb-2 outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          {/* Su imagen (Tarea 8.22) con su liga en la esquina */}
          <span className="relative mb-1 transition-transform duration-200 group-hover:-translate-y-0.5 motion-reduce:transition-none" title={LIGA_NAME.get(row.liga)}>
            <UserAvatar avatar={avatarOf(row, mine)} alias={row.alias} className={cn(step.art, step.ring, "ring-3 shadow-[0_8px_14px_rgb(0_0_0/0.6)]")} />
            <LigaArt id={row.liga} size={48} className="absolute -bottom-2 -right-3 size-9 drop-shadow-[0_3px_4px_rgb(0_0_0/0.8)] md:size-11" />
            <span className="sr-only">{LIGA_NAME.get(row.liga)}, </span>
          </span>
          <span className="mt-1 flex max-w-full items-center gap-1">
            <span className={cn("truncate text-sm font-semibold md:text-base", row.me ? "text-orange-200" : "text-white")}>@{row.alias}</span>
            {row.seal && (
              <span title={`Tiene ${PIECES[row.seal].name}`} className="shrink-0" style={{ color: PIECES[row.seal].color }}>
                <PrizeGlyph piece={row.seal} className="size-4" />
                <span className="sr-only">, tiene {PIECES[row.seal].name}</span>
              </span>
            )}
          </span>
          <span className="arcade-text font-display text-2xl font-extrabold leading-none tabular-nums text-white md:text-3xl">{formatPoints(row.points)}</span>
          {row.me && <span className="mt-1 rounded-md bg-orange-500 px-1.5 font-display text-xs font-extrabold uppercase tracking-wider text-slate-950">Tú</span>}
        </button>
      ) : (
        <div aria-hidden={loading || undefined} className="flex w-full flex-col items-center px-1 pb-2">
          <span className={cn(step.art, "grid place-items-center rounded-full border-2 border-dashed border-white/15", loading && "animate-pulse border-solid bg-slate-900/60")}>
            {!loading && <span className="font-display text-2xl font-extrabold text-white/20">?</span>}
          </span>
          <span className="mt-1 text-sm font-semibold text-slate-500">{loading ? " " : "Libre"}</span>
          <span className="font-display text-2xl font-extrabold leading-none text-slate-600 md:text-3xl">{loading ? " " : "—"}</span>
        </div>
      )}
      {/* El pedestal: pegado al borde de abajo del panel */}
      <div
        className={cn(
          "flex w-full items-start justify-center rounded-t-lg border-2 border-b-0 bg-gradient-to-b pt-1 shadow-[inset_0_2px_0_rgb(255_255_255/0.45),inset_0_-10px_18px_-10px_rgb(0_0_0/0.6)]",
          step.block,
          step.height
        )}
      >
        <span aria-hidden className="arcade-title font-display text-4xl font-extrabold leading-none text-white md:text-5xl">
          {rank}
        </span>
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Los mejores y tu alrededor

/** Tu fila, opaca: se queda a la vista (arriba o abajo de la pantalla) mientras la tabla está en pantalla. */
const MINE_STYLE: CSSProperties = { background: "linear-gradient(rgb(249 115 22 / 0.17), rgb(249 115 22 / 0.17)), #0a1229" };

function Row({ row, onAlias, mine }: { row: BoardRow; onAlias: (alias: string) => void; mine: string | null | undefined }) {
  return (
    <li
      aria-current={row.me ? "true" : undefined}
      style={row.me ? MINE_STYLE : undefined}
      className={cn(
        "relative grid h-12 grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center border-b border-white/5 pr-4 md:grid-cols-[4.5rem_minmax(0,1fr)_auto] md:pr-8",
        row.me &&
          "sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] top-[calc(3.5rem+env(safe-area-inset-top))] z-10 shadow-[0_-10px_18px_-10px_rgb(0_0_0/0.9),0_10px_18px_-10px_rgb(0_0_0/0.9)] md:bottom-0 md:top-0"
      )}
    >
      {row.me && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-orange-500" />}
      <span className={cn("pl-4 font-display text-xl font-extrabold tabular-nums md:pl-8", row.me ? "text-white" : "text-slate-400")}>{row.rank.toLocaleString("es-ES")}</span>
      <button
        type="button"
        onClick={() => onAlias(row.alias)}
        className="flex min-w-0 items-center gap-2 self-stretch text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400"
      >
        {/* Su imagen (Tarea 8.22) con su liga en la esquina */}
        <span title={LIGA_NAME.get(row.liga)} className="relative shrink-0">
          <UserAvatar avatar={avatarOf(row, mine)} alias={row.alias} className="size-8 ring-1 ring-white/15" />
          <LigaArt id={row.liga} size={24} className="absolute -bottom-1 -right-1.5 size-4.5 drop-shadow-[0_1px_2px_rgb(0_0_0/0.9)]" />
          <span className="sr-only">{LIGA_NAME.get(row.liga)}, </span>
        </span>
        <span className={cn("truncate font-semibold", row.me ? "text-white" : "text-slate-100")}>@{row.alias}</span>
        {/* Su mejor pieza (Tarea 8.7) */}
        {row.seal && (
          <span title={`Tiene ${PIECES[row.seal].name}`} className="shrink-0" style={{ color: PIECES[row.seal].color }}>
            <PrizeGlyph piece={row.seal} className="size-4.5" />
            <span className="sr-only">, tiene {PIECES[row.seal].name}</span>
          </span>
        )}
        {row.me && <span className="shrink-0 font-display text-xs font-bold uppercase tracking-wider text-orange-300">Tú</span>}
      </button>
      <span className="font-display text-xl font-extrabold tabular-nums text-white">{formatPoints(row.points)}</span>
    </li>
  );
}

function Table({ board, onAlias, mine }: { board: Board | null; onAlias: (alias: string) => void; mine: string | null | undefined }) {
  const lines = board ? boardSections(board.rows).lines : null;
  if (lines && lines.length === 0) return null;
  return (
    // `overflow-clip` y no `hidden`: con `hidden` el panel sería el que se desplaza y tu fila no se quedaría a la vista
    <div className={cn(arcadePanel({ tone: "royal", clip: false }), "mx-3 mt-3 overflow-clip md:mx-6")}>
      <div aria-hidden className="grid grid-cols-[3.25rem_minmax(0,1fr)_auto] border-b border-white/10 pr-4 font-display text-xs font-semibold uppercase tracking-[0.2em] text-slate-400 md:grid-cols-[4.5rem_minmax(0,1fr)_auto] md:pr-8">
        <span className="py-2 pl-4 md:pl-8">#</span>
        <span className="py-2">Alias</span>
        <span className="py-2">Puntos</span>
      </div>
      <ol aria-label="Clasificación">
        {lines
          ? lines.map((line) =>
              "gap" in line ? (
                <li key={`gap-${line.gap}`} aria-hidden className="h-8 border-b border-white/5 text-center font-display text-lg leading-8 tracking-[0.4em] text-slate-600">
                  ···
                </li>
              ) : (
                <Row key={line.rank} row={line} onAlias={onAlias} mine={mine} />
              )
            )
          : Array.from({ length: ROWS_SKELETON }, (_, i) => (
              <li key={i} aria-hidden className="flex h-12 items-center gap-3 border-b border-white/5 px-4 md:px-8">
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

const standingPanel = cn(arcadePanel({ tone: "slate" }), "mx-3 mt-3 px-4 py-3 md:mx-6 md:px-5");

function MyStanding({ state, signInPath }: { state: BoardState; signInPath: string }) {
  const { board, account, localPoints, unrankedToday } = state;
  if (!board) return <div aria-hidden className={cn(standingPanel, "h-[4.75rem] animate-pulse")} />;

  if (board.me) {
    const { rank, points } = board.me;
    const above = board.rows.find((r) => r.rank === rank - 1);
    return (
      <section aria-label="Tu puesto" className={cn(standingPanel, "flex items-center gap-3")}>
        <UserRound aria-hidden className="size-6 shrink-0 text-orange-400" />
        <div className="min-w-0 flex-1">
          <p className="font-display uppercase">
            <span className="text-3xl font-extrabold tabular-nums text-white">{rankText(rank)}</span>{" "}
            <span className="text-sm font-semibold text-slate-400">
              de {board.total.toLocaleString("es-ES")} · {formatPoints(points)} puntos
            </span>
          </p>
          <p className="text-sm text-slate-300">{above ? gapText(points, above) : rank === 1 ? "Vas el primero. ¡Que no te alcancen!" : ""}</p>
        </div>
      </section>
    );
  }

  if (account.status === "signed-out" || account.status === "unknown") {
    return (
      <section aria-label="Tu puesto" className={standingPanel}>
        <p className="text-slate-200">
          {board.as && localPoints ? (
            <>
              Con tus <strong className="font-semibold text-white">{formatPoints(localPoints)} puntos</strong> del Reto irías el{" "}
              <strong className="font-display text-xl font-extrabold text-white">{rankText(board.as)}</strong>.
            </>
          ) : (
            <>Compite con todo Hoopmeter: tus puntos del Reto te dan un puesto en el ranking general.</>
          )}
        </p>
        <Link href={`/cuenta?volver=${encodeURIComponent(signInPath)}`} className={cn(arcadeButton({ tone: "gold", size: "md" }), "mt-3")}>
          Entrar para competir
        </Link>
        <p className="mt-2 text-xs text-slate-400">Para salir en el ranking hace falta cuenta (gratis, con Google). Cuenta lo que juegues con ella abierta.</p>
      </section>
    );
  }

  if (account.status === "needs-alias") {
    return (
      <section aria-label="Tu puesto" className={standingPanel}>
        <p className="text-slate-200">Elige tu alias para salir en el ranking: es lo único tuyo que verá la gente.</p>
        <Link href={`/cuenta?volver=${encodeURIComponent(signInPath)}`} className="mt-2 inline-block font-display text-base font-bold uppercase tracking-wide text-orange-400 hover:text-orange-300">
          Elegir alias ›
        </Link>
      </section>
    );
  }

  return (
    <section aria-label="Tu puesto" className={cn(standingPanel, "text-sm text-slate-300")}>
      <p>
        Aún no estás en el ranking de esta temporada.{" "}
        {unrankedToday
          ? "Lo de hoy lo jugaste sin la sesión abierta y no cuenta: solo puntúan las partidas empezadas con tu cuenta."
          : "Juega el Reto con la sesión abierta y entras al momento."}
      </p>
      <Link href="/juegos/reto" className="mt-2 inline-block font-display text-base font-bold uppercase tracking-wide text-orange-400 hover:text-orange-300">
        Ir al Reto ›
      </Link>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------

/** El podio, tu sitio y la tabla (los mejores y tu alrededor, con tu fila siempre a la vista). */
export function BoardView({ state, onAlias, signInPath }: { state: BoardState; onAlias: (alias: string) => void; signInPath: string }) {
  const { board, failure, retry, day, account } = state;
  const mine = account.status === "ready" ? account.account.avatar : undefined;
  if (failure) {
    return (
      <div className={cn(arcadePanel({ tone: "slate" }), "mx-3 mt-4 px-4 py-6 md:mx-6 md:px-5")}>
        <p className="text-sm text-red-300">{failure}</p>
        <button type="button" onClick={retry} className={cn(arcadeButton({ tone: "slate", size: "md" }), "mt-3")}>
          <RotateCcw aria-hidden className="size-4" />
          Volver a intentarlo
        </button>
      </div>
    );
  }
  return (
    <>
      <Podium board={board} onAlias={onAlias} day={day} mine={mine} />
      <MyStanding state={state} signInPath={signInPath} />
      <Table board={board} onAlias={onAlias} mine={mine} />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Cómo funciona

export function RankingRules() {
  return (
    <details className="group mt-6 border-y border-slate-800">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8 [&::-webkit-details-marker]:hidden">
        <span className="font-display text-xl font-bold uppercase tracking-wide text-white md:text-2xl">Cómo funciona el ranking</span>
        <ChevronDown aria-hidden className="size-5 text-slate-400 transition-transform group-open:rotate-180" />
      </summary>
      <div className="grid divide-y divide-slate-800 border-t border-slate-800 md:grid-cols-2 md:divide-y-0 lg:grid-cols-3">
        <Rule icon={Medal} title="Los puntos del Reto">
          Ordena a todo Hoopmeter por los puntos del Reto de esta temporada, los mismos que te dan la liga. Cada día toca uno de los cinco
          juegos, igual para todos.
        </Rule>
        <Rule icon={Target} title="Lo que da cada juego">
          ¿Quién es? (radar, mapa de tiro y Carrera oculta): {SCALE_TEXT.radar}; en Carrera, con sus equipos a la vista, la mitad.
          ¿Más o menos?: {lower(SCALE_TEXT["mas-o-menos"])}. 3×3: {lower(SCALE_TEXT["3x3"])}.
        </Rule>
        <Rule icon={Flame} title="Fallar y temporada nueva">
          Fallar resta según tu liga: {failText()}. Profesional tiene candado. Cada 1 de octubre empieza otra temporada: todos bajan dos
          ligas y el ranking vuelve a empezar. Todo cambia a las {CHALLENGE_HOUR}:00.
        </Rule>
        <Rule icon={Clock3} title="Empates">A igualdad de puntos, va delante quien llegó antes a ellos.</Rule>
        <Rule icon={ShieldCheck} title="Juego limpio">
          Solo cuentan las partidas empezadas con tu cuenta abierta, y con ella el Reto se juega una vez al día: si se corta, sigues donde
          ibas. El juego, el jugador y los puntos los decide el servidor, igual para todos.
        </Rule>
        <Rule icon={Gem} title="Premios">
          El podio de la temporada se lleva la Espiral: una pieza en 3D única, con el alias grabado, 48 h después del cierre (para cuentas con{" "}
          {MIN_ACCOUNT_DAYS} días o más). Y cada liga nueva a la que llegas, su Cancha.
        </Rule>
      </div>
    </details>
  );
}

/** "Con 5 aciertos…" → "con 5 aciertos…" (en medio de una frase). */
const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1);

function Rule({ icon: Icon, title, children }: { icon: typeof Medal; title: string; children: ReactNode }) {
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
