"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, ChevronRight, Copy, LogOut, RotateCcw, Share2, Users } from "lucide-react";
import { useAccount } from "@/lib/account-store";
import { isNativeApp, shareTextNatively } from "@/lib/native";
import { isRapido, LEAGUE_GAMES, leagueGamePath, leaguePeriods, OPEN_LEAGUE_SIZE, type LeagueGame } from "@/lib/liga-retos";
import { boardLines, formatLeagueCode, leaguePath, parseLeagueCode, periodTitle, rankText, type Board, type BoardRow, type PeriodId } from "@/lib/ranking";
import { forgetInvite, joinLeague, leaveLeague, loadLeagueInfo, pendingInvite, RankingError, rememberInvite } from "@/lib/ranking-client";
import { LIGAS } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { LigaArt } from "./liga/LigaArt";
import { hasSession, PorraNote, useBoard } from "./RankingBoard";
import { ProfileSheet } from "./ProfileSheet";
import { PrizeGlyph } from "./PrizeGlyph";
import { PIECES } from "@/lib/prizes";

// El código va detrás de "#" (`leaguePath`): el navegador nunca lo manda al servidor
const subscribeHash = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
const readHash = () => window.location.hash;

/** El código de la liga: el del enlace o, al volver de entrar con Google, el que se guardó en esta pestaña. */
function useLeagueCode(): { code: string | null; known: boolean } {
  const hash = useSyncExternalStore(subscribeHash, readHash, () => null);
  if (hash === null) return { code: null, known: false };
  return { code: parseLeagueCode(hash) ?? (hash ? null : (pendingInvite() ?? null)), known: true };
}

/**
 * Una liga privada (Tarea 8.6): `/juegos/liga#CODIGO`. Quien abre el enlace sin estar dentro ve su nombre y cuántos son,
 * y entra con un toque (con cuenta); dentro, la misma tabla que el general con sus periodos, invitar y salir. El código
 * nunca se lista en ninguna parte: solo lo tiene quien recibe el enlace.
 */
export function LeagueScreen() {
  const { code, known } = useLeagueCode();
  const account = useAccount();

  // Si se llegó desde la invitación guardada, el enlace vuelve a la dirección
  useEffect(() => {
    if (code && !window.location.hash) window.history.replaceState(null, "", leaguePath(code));
  }, [code]);

  if (!known || account.status === "unknown") return <LeagueHeader name={null} kicker="Liga privada" />;
  if (!code) {
    return (
      <>
        <LeagueHeader name="Liga privada" kicker="Juegos" />
        <Message>
          Este enlace no es de ninguna liga. Pide que te lo vuelvan a mandar o escribe el código en{" "}
          <Link href="/juegos/ranking?ver=ligas" className="text-orange-400 hover:underline">
            Mis ligas
          </Link>
          .
        </Message>
      </>
    );
  }
  if (!hasSession(account) || account.status === "needs-alias") return <Invitation code={code} needsAlias={account.status === "needs-alias"} />;
  return <MemberView code={code} />;
}

function LeagueHeader({ name, kicker, children }: { name: string | null; kicker: string; children?: React.ReactNode }) {
  return (
    <header className="flex items-end justify-between gap-3 border-b border-slate-800 px-4 pb-3 pt-4 md:px-8 md:pb-5 md:pt-10">
      <div className="min-w-0">
        <Link
          href="/juegos"
          className="inline-flex items-center gap-1 font-display text-xs font-semibold uppercase tracking-[0.2em] text-orange-400 hover:text-orange-300 sm:tracking-[0.3em]"
        >
          <ArrowLeft aria-hidden className="size-3.5" />
          {kicker}
        </Link>
        <h1 className="truncate font-display text-4xl font-extrabold uppercase leading-none text-white md:text-6xl">
          {name ?? <span className="inline-block h-[1em] w-48 animate-pulse bg-slate-900 align-middle" />}
        </h1>
      </div>
      {children}
    </header>
  );
}

function Message({ children }: { children: React.ReactNode }) {
  return <p className="border-b border-slate-800 px-4 py-6 text-slate-300 md:px-8">{children}</p>;
}

// ---------------------------------------------------------------------------------------------------------
// Sin estar dentro

function useLeagueInfo(code: string) {
  const [info, setInfo] = useState<{ code: string; name: string; members: number } | { code: string; failure: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    loadLeagueInfo(code).then(
      (league) => !cancelled && setInfo({ code, ...league }),
      (error) => !cancelled && setInfo({ code, failure: error instanceof RankingError ? error.message : "No se ha podido conectar." })
    );
    return () => {
      cancelled = true;
    };
  }, [code]);
  return info?.code === code ? info : null;
}

const people = (n: number) => `${n.toLocaleString("es-ES")} ${n === 1 ? "persona" : "personas"}`;

/** Sin cuenta (o sin alias): qué liga es y cómo entrar. La invitación se guarda en esta pestaña para volver aquí. */
function Invitation({ code, needsAlias }: { code: string; needsAlias: boolean }) {
  const info = useLeagueInfo(code);
  if (info && "failure" in info) {
    return (
      <>
        <LeagueHeader name="Liga privada" kicker="Juegos" />
        <Message>{info.failure}</Message>
      </>
    );
  }
  return (
    <>
      <LeagueHeader name={info?.name ?? null} kicker={info ? `Liga privada · ${people(info.members)}` : "Liga privada"} />
      <section className="border-b border-slate-800 px-4 py-6 md:px-8">
        <p className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-white">
          <Users aria-hidden className="size-5 text-orange-400" />
          Te han invitado
        </p>
        <p className="mt-1 max-w-xl text-slate-300">
          Retos diarios de baloncesto: los mismos puntos cuentan en el ranking general y en la liga. Para entrar hace falta cuenta (gratis,
          con Google).
        </p>
        <Link
          href={`/cuenta?volver=${encodeURIComponent("/juegos/liga")}`}
          onClick={() => rememberInvite(code)}
          className="mt-4 inline-flex h-11.5 items-center bg-orange-500 px-5 font-display text-lg font-extrabold uppercase tracking-wide text-slate-950 outline-none transition-colors hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300 md:h-11"
        >
          {needsAlias ? "Elegir alias y entrar" : "Entrar para unirme"}
        </Link>
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Dentro (o a punto de entrar)

const MONTH = new Intl.DateTimeFormat("es-ES", { month: "long", timeZone: "UTC" });
const monthName = (month: string | null) => (month ? MONTH.format(new Date(`${month}-15T12:00:00Z`)) : "este mes");

/**
 * Dentro de una liga (Tarea 8.14): sus 2 retos de hoy (cada uno lleva a su página con el código detrás de "#") y la
 * clasificación de la temporada (en las abiertas, del mes) o de la semana, con la liga del Reto de cada uno y quién ha
 * hecho los retos de hoy. Hasta que juegas el rápido, lo de hoy de los demás no suma en lo que ves.
 */
function MemberView({ code }: { code: string }) {
  const router = useRouter();
  const [chosen, setChosen] = useState<PeriodId | null>(null);
  const [kind, setKind] = useState<"amigos" | "abierta">("amigos");
  const periods = leaguePeriods(kind);
  const period = chosen ?? periods[0];
  const [profile, setProfile] = useState<string | null>(null);
  const state = useBoard(period, code);
  const league = state.board?.league ?? null;

  // Las abiertas empiezan cada mes: su tabla principal es la del mes (se sabe al llegar la primera tabla)
  if (league && league.kind !== kind) setKind(league.kind);

  useEffect(() => {
    if (league) forgetInvite();
  }, [league]);

  if (state.code === "not-member") return <JoinView code={code} onJoined={state.retry} />;
  if (state.code === "not-found") {
    return (
      <>
        <LeagueHeader name="Liga" kicker="Juegos" />
        <Message>Esta liga ya no existe: se borra cuando se queda sin nadie.</Message>
      </>
    );
  }

  const open = league?.kind === "abierta";
  const kicker = !league
    ? "Liga privada"
    : open
      ? `Liga abierta · ${monthName(league.month)} · ${league.members} de ${OPEN_LEAGUE_SIZE}`
      : `Liga privada · ${people(league.members)}`;
  return (
    <>
      <LeagueHeader name={league?.name ?? null} kicker={kicker}>
        {league && !open && <InviteButton code={code} name={league.name} />}
      </LeagueHeader>
      {league && !open && league.members < 2 && <InvitePrompt code={code} name={league.name} />}
      <TodaySlots board={state.board} code={code} />
      <section aria-label="Clasificación de la liga">
        <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-4 pb-2 pt-4 md:px-8">
          <h2 className="font-display text-xs font-bold uppercase tracking-[0.25em] text-slate-400">Clasificación</h2>
          <div role="tablist" aria-label="Periodo" className="inline-flex gap-0.5 bg-slate-900 p-0.5">
            {periods.map((p) => (
              <button
                key={p}
                type="button"
                role="tab"
                aria-selected={p === period}
                onClick={() => setChosen(p)}
                className={cn(
                  "h-8 px-3 font-display text-sm font-bold uppercase tracking-wide outline-none transition-colors focus-visible:ring-2 focus-visible:ring-orange-400",
                  p === period ? "bg-slate-700 text-white" : "text-slate-400 hover:text-white"
                )}
              >
                {p === "temporada" ? "Temporada" : p === "mes" ? "Mes" : "Semana"}
              </button>
            ))}
          </div>
        </div>
        <PorraNote board={state.board} />
        {state.failure ? (
          <div className="border-b border-slate-800 px-4 py-6 md:px-8">
            <p className="text-sm text-red-300">{state.failure}</p>
            <button
              type="button"
              onClick={state.retry}
              className="mt-3 inline-flex h-11.5 items-center gap-2 bg-slate-900 px-4 font-display text-lg font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-slate-700 outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-orange-400 md:h-11"
            >
              <RotateCcw aria-hidden className="size-4" />
              Volver a intentarlo
            </button>
          </div>
        ) : (
          <LeagueTable board={state.board} onAlias={setProfile} />
        )}
        {state.board && (
          <p className="border-b border-slate-800 px-4 py-2.5 text-xs text-slate-400 md:px-8">
            {periodTitle({ period: state.board.period, from: state.board.from, to: state.board.to, last: state.board.last, best5: false })}
            {" · "}
            {state.board.hidden ? "✓ = retos hechos hoy. Sus puntos de hoy los ves cuando juegues tu rápido." : "✓ = retos hechos hoy."} Cuenta lo jugado desde el día en que entraste.
          </p>
        )}
      </section>
      {league && <LeaveLeague code={code} onLeft={() => router.push("/juegos")} />}
      <LeagueRules open={open} />
      {profile && <ProfileSheet alias={profile} onClose={() => setProfile(null)} />}
    </>
  );
}

const SLOT_LABEL: Record<"rapido" | "noche", string> = { rapido: "Rápido", noche: "De noche" };

/** Los 2 retos de hoy de la liga, con lo que ya has hecho. */
function TodaySlots({ board, code }: { board: Board | null; code: string }) {
  const slots = board?.slots ?? null;
  const mine = board?.mine ?? null;
  const items: { slot: "rapido" | "noche"; game: LeagueGame; done: boolean; points: number | null }[] = slots
    ? [
        { slot: "rapido", game: slots.rapido, done: mine?.rapido ?? false, points: mine?.rapidoPoints ?? null },
        { slot: isRapido(slots.noche) ? "rapido" : "noche", game: slots.noche, done: mine?.noche ?? false, points: isRapido(slots.noche) ? (mine?.nochePoints ?? null) : null },
      ]
    : [];
  return (
    <section aria-labelledby="retos-de-hoy" className="border-b border-slate-800">
      <h2 id="retos-de-hoy" className="flex items-baseline justify-between px-4 pb-1 pt-4 font-display text-xs font-bold uppercase tracking-[0.25em] text-slate-400 md:px-8">
        Hoy en la liga
        <span className="font-sans text-[0.7rem] font-normal normal-case tracking-normal text-slate-500">cambian a las 7:00</span>
      </h2>
      {slots ? (
        <ul>
          {items.map(({ slot, game, done, points }) => {
            const info = LEAGUE_GAMES[game];
            const night = !isRapido(game);
            return (
              <li key={`${slot}-${game}`} className="border-t border-slate-800 first:border-t-0">
                <Link
                  href={leagueGamePath(game, code)}
                  className="flex min-h-18 items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-slate-900/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-[0.7rem] font-bold uppercase tracking-[0.2em] text-orange-400">{SLOT_LABEL[slot]} · hasta 10 puntos</span>
                    <span className="block font-display text-2xl font-extrabold uppercase leading-tight text-white">{info.name}</span>
                    <span className="block truncate text-sm text-slate-400">{info.short}</span>
                  </span>
                  {done ? (
                    <span className="flex shrink-0 items-center gap-1.5 font-display text-lg font-extrabold uppercase text-emerald-400">
                      <Check aria-hidden className="size-5" strokeWidth={3} />
                      {points !== null ? `+${points}` : night ? (game === "porra" ? "Elegida" : "Fichado") : "Hecho"}
                    </span>
                  ) : (
                    <span className="inline-flex h-10 shrink-0 items-center gap-1 bg-orange-500 px-4 font-display text-lg font-extrabold uppercase tracking-wide text-slate-950">
                      {night ? (game === "porra" ? "Elegir" : "Fichar") : "Jugar"}
                      <ChevronRight aria-hidden className="size-4.5" />
                    </span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <div aria-hidden className="space-y-px">
          {[0, 1].map((i) => (
            <div key={i} className="mx-4 my-2 h-14 animate-pulse bg-slate-900/60 md:mx-8" />
          ))}
        </div>
      )}
    </section>
  );
}

const PODIUM = ["text-amber-300", "text-slate-200", "text-orange-300"];
const LIGA_NAME = new Map(LIGAS.map((l) => [l.id, l.name]));

/** La clasificación: puesto, la liga del Reto de cada uno, alias, retos hechos hoy y puntos. */
function LeagueTable({ board, onAlias }: { board: Board | null; onAlias: (alias: string) => void }) {
  if (!board) {
    return (
      <ol aria-hidden>
        {Array.from({ length: 6 }, (_, i) => (
          <li key={i} className="flex h-12 items-center gap-3 border-b border-slate-800/70 px-4 md:px-8">
            <span className="h-4 w-6 animate-pulse bg-slate-900" />
            <span className="h-4 flex-1 animate-pulse bg-slate-900/70" />
            <span className="h-4 w-10 animate-pulse bg-slate-900" />
          </li>
        ))}
      </ol>
    );
  }
  return (
    <ol aria-label="Clasificación">
      {boardLines(board.rows).map((line) =>
        "gap" in line ? (
          <li key={`gap-${line.gap}`} aria-hidden className="h-8 border-b border-slate-800/70 text-center font-display text-lg leading-8 tracking-[0.4em] text-slate-600">
            ···
          </li>
        ) : (
          <TableRow key={line.rank} row={line} onAlias={onAlias} />
        )
      )}
    </ol>
  );
}

function TableRow({ row, onAlias }: { row: BoardRow; onAlias: (alias: string) => void }) {
  const podium = row.rank <= 3 && row.points > 0 ? row.rank - 1 : -1;
  const today = row.today ?? 0;
  return (
    <li className={cn("relative grid h-12 grid-cols-[3rem_minmax(0,1fr)_auto_3.5rem] items-center border-b border-slate-800/70 pr-4 md:grid-cols-[4rem_minmax(0,1fr)_auto_4rem] md:pr-8", row.me && "bg-orange-500/12")}>
      {row.me && <span aria-hidden className="absolute inset-y-0 left-0 w-[3px] bg-orange-500" />}
      <span className={cn("pl-4 font-display text-xl font-extrabold tabular-nums md:pl-8", podium >= 0 ? PODIUM[podium] : row.me ? "text-white" : "text-slate-400")}>{rankText(row.rank).replace(".º", "")}</span>
      <button type="button" onClick={() => onAlias(row.alias)} className="flex min-w-0 items-center gap-2 self-stretch text-left outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400">
        <span title={LIGA_NAME.get(row.liga)} className="shrink-0">
          <LigaArt id={row.liga} size={28} className="size-7" />
          <span className="sr-only">{LIGA_NAME.get(row.liga)}, </span>
        </span>
        <span className={cn("truncate font-semibold", row.me ? "text-white" : "text-slate-100")}>@{row.alias}</span>
        {row.seal && (
          <span title={`Tiene ${PIECES[row.seal].name}`} className="shrink-0" style={{ color: PIECES[row.seal].color }}>
            <PrizeGlyph piece={row.seal} className="size-4.5" />
          </span>
        )}
        {row.me && <span className="shrink-0 font-display text-xs font-bold uppercase tracking-wider text-orange-300">Tú</span>}
      </button>
      <span className="flex w-10 justify-end gap-0.5 font-display text-sm font-bold text-emerald-400" aria-label={`${today} de 2 retos de hoy hechos`}>
        {today > 0 ? "✓".repeat(today) : <span className="text-slate-700">–</span>}
      </span>
      <span className="text-right font-display text-xl font-extrabold tabular-nums text-white">{row.points.toLocaleString("es-ES")}</span>
    </li>
  );
}

/** Cómo funciona una liga, en corto. */
function LeagueRules({ open }: { open: boolean }) {
  return (
    <section className="border-b border-slate-800 px-4 py-4 text-sm leading-relaxed text-slate-300 md:px-8">
      <h2 className="font-display text-lg font-bold uppercase tracking-wide text-white">Cómo va la liga</h2>
      <p className="mt-1">
        Cada día, 2 retos: uno rápido (¿Más o menos?, 3×3 o Carrera oculta) y uno de noche (la Porra o el Quinteto; sin NBA, otro
        rápido). Cada uno da de 0 a 10 puntos. El rápido es el mismo para toda la liga y casi nunca el mismo que en tus otras ligas;
        si coincide, juegas una vez y cuenta en las dos. El de noche es el mismo en todas: lo eliges una vez.
      </p>
      <p className="mt-1">
        {open
          ? `Las abiertas son de ${OPEN_LEAGUE_SIZE} de tu nivel y empiezan de cero cada mes: el 1 eliges entrar en la del mes nuevo.`
          : "La clasificación es la de la temporada (desde el 1 de octubre) y la de cada semana."}{" "}
        Sin el nivel Resultados, la Porra y el Quinteto suman hasta antes de la última jornada empezada.
      </p>
    </section>
  );
}

function JoinView({ code, onJoined }: { code: string; onJoined: () => void }) {
  const info = useLeagueInfo(code);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function join() {
    setBusy(true);
    setError(null);
    joinLeague(code).then(
      () => {
        forgetInvite();
        onJoined();
      },
      (e) => {
        setBusy(false);
        setError(e instanceof RankingError ? e.message : "No se ha podido entrar.");
      }
    );
  }

  const failure = info && "failure" in info ? info.failure : null;
  const details = info && !("failure" in info) ? info : null;
  return (
    <>
      <LeagueHeader name={failure ? "Liga privada" : (details?.name ?? null)} kicker={details ? `Liga privada · ${people(details.members)}` : "Liga privada"} />
      {failure ? (
        <Message>{failure}</Message>
      ) : (
        <section className="border-b border-slate-800 px-4 py-6 md:px-8">
          <p className="max-w-xl text-slate-300">Te han invitado a esta liga: 2 retos al día, de hasta 10 puntos cada uno, y una clasificación con quienes estén dentro.</p>
          <button
            type="button"
            onClick={join}
            disabled={busy || !details}
            className="mt-4 inline-flex h-11.5 items-center bg-orange-500 px-5 font-display text-lg font-extrabold uppercase tracking-wide text-slate-950 outline-none transition-colors hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300 disabled:opacity-60 md:h-11"
          >
            {busy ? "Entrando…" : "Unirme a la liga"}
          </button>
          <p role="status" className="mt-2 min-h-[1lh] text-sm text-red-300">
            {error ?? ""}
          </p>
        </section>
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Invitar y salir

const inviteText = (name: string, url: string) => `Únete a mi liga «${name}» en Hoopmeter: retos diarios de baloncesto. ${url}`;
const inviteUrl = (code: string) => `${window.location.origin}${leaguePath(code)}`;

/** Compartir el enlace: menú de compartir en el móvil y en la app; en el escritorio, copiarlo. */
function useInvite(code: string, name: string) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");
  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), 2500);
    return () => clearTimeout(timer);
  }, [status]);

  async function share() {
    const url = inviteUrl(code);
    const text = inviteText(name, url);
    try {
      if (isNativeApp()) return await shareTextNatively(text);
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) return await navigator.share({ text });
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) setStatus("error");
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(inviteUrl(code));
      setStatus("copied");
    } catch {
      setStatus("error");
    }
  }

  return { status, share, copy };
}

function InviteButton({ code, name }: { code: string; name: string }) {
  const { status, share } = useInvite(code, name);
  return (
    <span className="flex shrink-0 items-center gap-2">
      <span role="status" className={cn("text-xs", status === "error" ? "text-red-300" : "text-emerald-300")}>
        {status === "copied" ? "Enlace copiado" : status === "error" ? "No se pudo copiar" : ""}
      </span>
      <button
        type="button"
        onClick={share}
        aria-label="Invitar a la liga"
        title="Invitar a la liga"
        className="inline-flex size-11.5 items-center justify-center border border-white/25 bg-slate-950/60 text-white outline-none transition-colors hover:border-orange-500 hover:bg-orange-500 hover:text-slate-950 focus-visible:ring-2 focus-visible:ring-orange-400 md:size-10"
      >
        {status === "copied" ? <Check className="size-5 text-emerald-400" /> : <Share2 className="size-5" />}
      </button>
    </span>
  );
}

/** Recién creada (o sin nadie más): invitar es lo primero. */
function InvitePrompt({ code, name }: { code: string; name: string }) {
  const { status, share, copy } = useInvite(code, name);
  const [native] = useState(() => typeof window !== "undefined" && isNativeApp());
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(inviteText(name, `https://hoopmeter.com${leaguePath(code)}`))}`;
  return (
    <section aria-label="Invitar" className="border-b border-slate-800 bg-gradient-to-r from-orange-500/15 to-transparent px-4 py-4 md:px-8">
      <p className="font-display text-lg font-bold uppercase tracking-wide text-white">Aún estás solo: invita a tus amigos</p>
      <p className="mt-0.5 text-sm text-slate-300">
        Solo entra quien tenga el enlace. Código: <span className="whitespace-nowrap font-mono tracking-wider text-white">{formatLeagueCode(code)}</span>
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {native ? (
          <button type="button" onClick={share} className="inline-flex h-11.5 items-center gap-2 bg-orange-500 px-4 font-display text-lg font-extrabold uppercase tracking-wide text-slate-950 hover:bg-orange-400 md:h-11">
            <Share2 aria-hidden className="size-4.5" />
            Invitar
          </button>
        ) : (
          <a
            href={whatsapp}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11.5 items-center gap-2 bg-[#25d366] px-4 font-display text-lg font-extrabold uppercase tracking-wide text-slate-950 outline-none hover:bg-[#3ee07a] focus-visible:ring-2 focus-visible:ring-orange-300 md:h-11"
          >
            <Share2 aria-hidden className="size-4.5" />
            Por WhatsApp
          </a>
        )}
        <button
          type="button"
          onClick={copy}
          className="inline-flex h-11.5 items-center gap-2 bg-slate-900 px-4 font-display text-lg font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-slate-700 outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-orange-400 md:h-11"
        >
          {status === "copied" ? <Check aria-hidden className="size-4.5 text-emerald-400" /> : <Copy aria-hidden className="size-4.5" />}
          {status === "copied" ? "Copiado" : "Copiar enlace"}
        </button>
      </div>
    </section>
  );
}

function LeaveLeague({ code, onLeft }: { code: string; onLeft: () => void }) {
  const [armed, setArmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), 4000);
    return () => clearTimeout(timer);
  }, [armed]);

  function leave() {
    if (!armed) return setArmed(true);
    setBusy(true);
    leaveLeague(code).then(onLeft, (e) => {
      setBusy(false);
      setArmed(false);
      setError(e instanceof RankingError ? e.message : "No se ha podido salir.");
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3 border-b border-slate-800 px-4 py-3 md:px-8">
      <button
        type="button"
        onClick={leave}
        disabled={busy}
        className={cn(
          "inline-flex h-11.5 items-center gap-2 px-3 font-display text-base font-bold uppercase tracking-wide outline-none transition-colors focus-visible:ring-2 focus-visible:ring-orange-400 md:h-11",
          armed ? "bg-red-500 text-white" : "text-slate-400 hover:text-white"
        )}
      >
        <LogOut aria-hidden className="size-4" />
        {busy ? "Saliendo…" : armed ? "Toca otra vez para salir" : "Salir de la liga"}
      </button>
      {error && <p className="text-sm text-red-300">{error}</p>}
    </div>
  );
}
