"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronRight, Plus, Ticket } from "lucide-react";
import { useSpoilerLevel } from "@/context/SpoilerContext";
import { useAccount } from "@/lib/account-store";
import { checkLeagueName, LEAGUE_NAME_MAX, leagueLine, leaguePath, parseLeagueCode, type MyLeague, type PeriodId } from "@/lib/ranking";
import { cachedLeagues, createLeague, joinLeague, loadMyLeagues, RankingError } from "@/lib/ranking-client";
import { cn } from "@/lib/utils";
import { BoardView, hasSession, RankingRules, useBoard } from "./RankingBoard";
import { ProfileSheet } from "./ProfileSheet";

type View = "general" | "ligas";

/**
 * Ranking de los Juegos (Tarea 8.6, diseño del prototipo aprobado el 25-nov): el general (Tarea 8.13: por los puntos del
 * Reto de esta temporada, sin periodos) con los primeros y tu fila con los de alrededor, y tus ligas privadas. Página estática: todo llega
 * de `/api/ranking` y `/api/ligas` al hidratar. Nada depende de partidos: igual en los tres niveles de spoilers.
 */
export function RankingScreen() {
  return (
    <>
      <header className="border-b border-slate-800 px-4 pb-3 pt-4 md:px-8 md:pb-5 md:pt-10">
        <Link
          href="/juegos"
          className="inline-flex items-center gap-1 font-display text-xs font-semibold uppercase tracking-[0.2em] text-orange-400 hover:text-orange-300 sm:tracking-[0.3em]"
        >
          <ArrowLeft aria-hidden className="size-3.5" />
          Juegos
        </Link>
        <h1 className="font-display text-4xl font-extrabold uppercase leading-none text-white md:text-6xl">Ranking</h1>
      </header>
      {/* La vista y el periodo van en la dirección (?ver=ligas&periodo=semana): se leen al hidratar */}
      <Suspense fallback={<Tabs view="general" onChange={() => {}} />}>
        <RankingBody />
      </Suspense>
    </>
  );
}

function RankingBody() {
  const params = useSearchParams();
  const view: View = params.get("ver") === "ligas" ? "ligas" : "general";
  const [profile, setProfile] = useState<string | null>(null);

  function go(next: { view?: View }) {
    const query = new URLSearchParams();
    const v = next.view ?? view;
    if (v === "ligas") query.set("ver", "ligas");
    const search = query.toString();
    // Sin recargar nada: Next.js sigue el cambio de la dirección
    window.history.replaceState(null, "", search ? `?${search}` : window.location.pathname);
  }

  return (
    <>
      <Tabs view={view} onChange={(v) => go({ view: v })} />
      {view === "general" ? (
        <General onAlias={setProfile} />
      ) : (
        <Leagues />
      )}
      <RankingRules />
      {profile && <ProfileSheet alias={profile} onClose={() => setProfile(null)} />}
    </>
  );
}

function Tabs({ view, onChange }: { view: View; onChange: (view: View) => void }) {
  return (
    <div role="tablist" aria-label="Ranking" className="grid grid-cols-2 border-b border-slate-800">
      {(
        [
          ["general", "General"],
          ["ligas", "Mis ligas"],
        ] as const
      ).map(([id, label]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={view === id}
          onClick={() => onChange(id)}
          className={cn(
            "h-12 font-display text-lg font-extrabold uppercase tracking-wide outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:text-xl",
            view === id ? "bg-slate-900 text-white shadow-[inset_0_-3px_0_#f97316]" : "text-slate-400 hover:bg-slate-900/60 hover:text-white"
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** El general (Tarea 8.13): los puntos del Reto de esta temporada, sin periodos. */
const GENERAL_PERIOD: PeriodId = "temporada";

function General({ onAlias }: { onAlias: (alias: string) => void }) {
  const state = useBoard(GENERAL_PERIOD, null);
  return (
    <section aria-label="Ranking general">
      <BoardView period={GENERAL_PERIOD} state={state} onAlias={onAlias} signInPath="/juegos/ranking" />
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Mis ligas


function Leagues() {
  const account = useAccount();
  const signedIn = hasSession(account);

  if (account.status === "unknown") return <LeaguesSkeleton />;
  if (!signedIn || account.status === "needs-alias") {
    return (
      <section aria-label="Mis ligas" className="border-b border-slate-800 px-4 py-6 md:px-8">
        <h2 className="font-display text-2xl font-extrabold uppercase text-white">Compite con tus amigos</h2>
        <p className="mt-1 max-w-xl text-slate-300">
          Crea una liga, pasa el enlace por WhatsApp y a ver quién sabe más de la NBA. Los puntos son los mismos en todas partes: juegas una
          vez y cuentas en el general y en todas tus ligas.
        </p>
        <Link
          href={`/cuenta?volver=${encodeURIComponent("/juegos/ranking?ver=ligas")}`}
          className="mt-4 inline-flex h-11.5 items-center bg-orange-500 px-5 font-display text-lg font-extrabold uppercase tracking-wide text-slate-950 outline-none transition-colors hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300 md:h-11"
        >
          {account.status === "needs-alias" ? "Elegir alias" : "Entrar para crear una liga"}
        </Link>
      </section>
    );
  }
  return <MyLeagues />;
}

function LeaguesSkeleton() {
  return (
    <div aria-hidden>
      {Array.from({ length: 2 }, (_, i) => (
        <div key={i} className="flex h-18 items-center gap-3 border-b border-slate-800 px-4 md:px-8">
          <span className="h-5 flex-1 animate-pulse bg-slate-900" />
        </div>
      ))}
    </div>
  );
}

function MyLeagues() {
  const router = useRouter();
  // Con el nivel: los puntos llevan la Porra (Tarea 8.8), al día solo en el Nivel 3. Lo de otro nivel nunca se pinta
  const level = useSpoilerLevel();
  const [loaded, setLoaded] = useState<{ level: number; list: MyLeague[] | null; failure: string | null }>(() => ({
    level,
    list: cachedLeagues(level),
    failure: null,
  }));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    loadMyLeagues(level).then(
      (list) => !cancelled && setLoaded({ level, list, failure: null }),
      (error) =>
        !cancelled &&
        setLoaded((s) => ({ level, list: s.level === level ? s.list : null, failure: error instanceof RankingError ? error.message : "No se ha podido conectar." }))
    );
    return () => {
      cancelled = true;
    };
  }, [attempt, level]);

  const list = loaded.level === level ? loaded.list : cachedLeagues(level);
  const failure = loaded.level === level ? loaded.failure : null;
  return (
    <section aria-label="Mis ligas">
      {list === null && !failure ? (
        <LeaguesSkeleton />
      ) : failure && list === null ? (
        <div className="border-b border-slate-800 px-4 py-5 md:px-8">
          <p className="text-sm text-red-300">{failure}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="mt-2 font-display text-base font-bold uppercase tracking-wide text-orange-400 hover:text-orange-300">
            Volver a intentarlo
          </button>
        </div>
      ) : list && list.length > 0 ? (
        <ul>
          {list.map((league) => {
            const line = leagueLine(league);
            return (
              <li key={league.code} className="border-b border-slate-800">
                <Link
                  href={leaguePath(league.code)}
                  className="flex min-h-18 items-center gap-3 px-4 py-3 outline-none transition-colors hover:bg-slate-900/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">{line.status} · {league.kind === "abierta" ? "abierta, este mes" : "esta temporada"}</span>
                    <span className="block truncate font-display text-2xl font-extrabold uppercase leading-tight text-white">{league.name}</span>
                    <span className={cn("block text-sm", league.rank === 1 ? "text-emerald-300" : "text-slate-300")}>{line.detail}</span>
                  </span>
                  <ChevronRight aria-hidden className="size-5 shrink-0 text-slate-500" />
                </Link>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="border-b border-slate-800 px-4 py-5 text-slate-300 md:px-8">
          Aún no estás en ninguna liga. Crea una y pasa el enlace, o entra en la de tus amigos con su código.
        </p>
      )}
      <CreateLeague onCreated={(code) => router.push(leaguePath(code))} />
      <JoinByCode onJoined={(code) => router.push(leaguePath(code))} />
    </section>
  );
}

const inputClass =
  "h-11.5 min-w-0 flex-1 border border-slate-700 bg-slate-900 px-3 text-base text-white placeholder:text-slate-500 outline-none focus-visible:border-orange-500 focus-visible:ring-1 focus-visible:ring-orange-500 md:h-11";
const buttonClass =
  "inline-flex h-11.5 shrink-0 items-center gap-1.5 bg-orange-500 px-4 font-display text-lg font-extrabold uppercase tracking-wide text-slate-950 outline-none transition-colors hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300 disabled:opacity-60 md:h-11";

function CreateLeague({ onCreated }: { onCreated: (code: string) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const check = checkLeagueName(name);
    if (!check.ok) return setError(check.message);
    setBusy(true);
    setError(null);
    createLeague(check.name).then(
      ({ code }) => onCreated(code),
      (e) => {
        setBusy(false);
        setError(e instanceof RankingError ? e.message : "No se ha podido crear.");
      }
    );
  }

  return (
    <form onSubmit={submit} className="border-b border-slate-800 px-4 py-4 md:px-8">
      <label htmlFor="league-name" className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-white">
        <Plus aria-hidden className="size-4.5 text-orange-400" />
        Crear una liga
      </label>
      <div className="mt-2 flex max-w-xl gap-2">
        <input
          id="league-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={LEAGUE_NAME_MAX}
          placeholder="Peña Basket"
          autoComplete="off"
          enterKeyHint="done"
          className={inputClass}
        />
        <button type="submit" disabled={busy} className={buttonClass}>
          {busy ? "Creando…" : "Crear"}
        </button>
      </div>
      <p role="status" className={cn("mt-1.5 min-h-[1lh] text-sm", error ? "text-red-300" : "text-slate-500")}>
        {error ?? "Solo entra quien tenga el enlace: nunca sale en ninguna lista."}
      </p>
    </form>
  );
}

function JoinByCode({ onJoined }: { onJoined: (code: string) => void }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function submit(event: FormEvent) {
    event.preventDefault();
    const code = parseLeagueCode(value);
    if (!code) return setError("Pega el enlace o escribe los 12 caracteres del código.");
    setBusy(true);
    setError(null);
    joinLeague(code).then(
      () => onJoined(code),
      (e) => {
        setBusy(false);
        setError(e instanceof RankingError ? e.message : "No se ha podido entrar.");
      }
    );
  }

  return (
    <form onSubmit={submit} className="border-b border-slate-800 px-4 py-4 md:px-8">
      <label htmlFor="league-code" className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-white">
        <Ticket aria-hidden className="size-4.5 text-orange-400" />
        Tengo un código
      </label>
      <div className="mt-2 flex max-w-xl gap-2">
        <input
          id="league-code"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="K7Q2-M9XW-PB4T"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="go"
          className={cn(inputClass, "font-mono uppercase tracking-wider")}
        />
        <button type="submit" disabled={busy} className={buttonClass}>
          {busy ? "Entrando…" : "Unirme"}
        </button>
      </div>
      <p role="status" className="mt-1.5 min-h-[1lh] text-sm text-red-300">
        {error ?? ""}
      </p>
    </form>
  );
}
