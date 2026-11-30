"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check, Copy, LogOut, Share2, Users } from "lucide-react";
import { useAccount } from "@/lib/account-store";
import { isNativeApp, shareTextNatively } from "@/lib/native";
import { DEFAULT_PERIOD, formatLeagueCode, leaguePath, parseLeagueCode, type PeriodId } from "@/lib/ranking";
import { forgetInvite, joinLeague, leaveLeague, loadLeagueInfo, pendingInvite, RankingError, rememberInvite } from "@/lib/ranking-client";
import { cn } from "@/lib/utils";
import { BoardView, hasSession, PeriodTabs, RankingRules, useBoard } from "./RankingBoard";
import { ProfileSheet } from "./ProfileSheet";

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
          href="/juegos/ranking?ver=ligas"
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

function MemberView({ code }: { code: string }) {
  const router = useRouter();
  const [period, setPeriod] = useState<PeriodId>(DEFAULT_PERIOD);
  const [profile, setProfile] = useState<string | null>(null);
  const state = useBoard(period, code);
  const league = state.board?.league ?? null;

  useEffect(() => {
    if (league) forgetInvite();
  }, [league]);

  if (state.code === "not-member") return <JoinView code={code} onJoined={state.retry} />;
  if (state.code === "not-found") {
    return (
      <>
        <LeagueHeader name="Liga privada" kicker="Mis ligas" />
        <Message>Esta liga ya no existe: se borra cuando se queda sin nadie.</Message>
      </>
    );
  }

  return (
    <>
      <LeagueHeader name={league?.name ?? null} kicker={league ? `Liga privada · ${people(league.members)}` : "Liga privada"}>
        {league && <InviteButton code={code} name={league.name} />}
      </LeagueHeader>
      {league && league.members < 2 && <InvitePrompt code={code} name={league.name} />}
      <section aria-label="Clasificación de la liga">
        <PeriodTabs period={period} onChange={setPeriod} />
        <BoardView period={period} state={state} onAlias={setProfile} signInPath={leaguePath(code)} />
      </section>
      {league && <LeaveLeague code={code} onLeft={() => router.push("/juegos/ranking?ver=ligas")} />}
      <RankingRules />
      {profile && <ProfileSheet alias={profile} onClose={() => setProfile(null)} />}
    </>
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
          <p className="max-w-xl text-slate-300">Te han invitado a esta liga. Tus puntos de los retos cuentan aquí igual que en el general.</p>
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
        Solo entra quien tenga el enlace. Código: <span className="font-mono tracking-wider text-white">{formatLeagueCode(code)}</span>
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
