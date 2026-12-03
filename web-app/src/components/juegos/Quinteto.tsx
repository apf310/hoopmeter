"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, Clock3, EyeOff, Lock, Plus, RotateCcw, Search, ShieldCheck, Shuffle, Wallet, X } from "lucide-react";
import { PlayerPhoto } from "@/components/players/PlayerPhoto";
import { useSpoilerLevel } from "@/context/SpoilerContext";
import { useAccount } from "@/lib/account-store";
import { formatGameTime, formatShortDay, madridDayIfDifferent, type TeamLite } from "@/lib/game-day";
import { formatCountdown } from "@/lib/games";
import { useChallengeClock } from "@/lib/games-store";
import { teamLogoUrl } from "@/lib/nba-cdn";
import {
  CAP,
  candidatesFor,
  emptyLineup,
  filledStarters,
  formatSalary,
  formatValuation,
  isLocked,
  lineupOf,
  lineupSalary,
  linesMap,
  nightScore,
  ROLES,
  SIXTH,
  SIXTH_MAX,
  SLOT_PROBLEM_TEXT,
  slotLabel,
  slotProblem,
  SLOTS,
  valuation,
  VALUATION_PER_POINT,
  type Lineup,
  type NightScore,
  type PlayerLine,
  type PoolPlayer,
  type QuintetoDay,
  type QuintetoPick,
  type Signable,
} from "@/lib/quinteto";
import { cn } from "@/lib/utils";
import { api, ApiError, errorText } from "./game-api";
import { useGameBack } from "./liga/LeagueGate";

const API = "/api/juegos/quinteto";

type Game = { id: string; utc: string; home: number; away: number };
type View = { current: QuintetoDay; games: Game[]; pool: PoolPlayer[]; last: QuintetoDay | null; now: number };

/** Lo que se pinta de un jugador elegido (del buscador o de lo guardado). */
type Known = { id: number; name: string; team: number; salary: number; val: number | null };

/**
 * El Quinteto de 160 M$ (Tarea 8.9): 2 exteriores, 2 aleros y 1 pívot que juegan esa noche, sin pasar de 160 M$, y un sexto
 * hombre de hasta 15 M$ que entra si uno no juega. Se juega con cuenta; cada cambio se guarda al momento y el servidor lo
 * comprueba todo con sus salarios y su hora (cierra con el primer salto inicial). Cómo les fue, solo si el nivel puede
 * verlo: en el Nivel 3 o, en los Niveles 1 y 2, de las jornadas anteriores a la última empezada. Lo de otro nivel nunca
 * se pinta.
 */
export function Quinteto({ teams }: { teams: TeamLite[] }) {
  const back = useGameBack();
  const level = useSpoilerLevel();
  const account = useAccount();
  const clock = useChallengeClock();
  const known = account.status !== "unknown";
  const signedIn = known && account.status !== "signed-out";
  const canPlay = account.status === "ready";
  const key = `${level}|${signedIn}`;
  const [loaded, setLoaded] = useState<{ key: string; view: View | null; failure: string | null; offset: number }>({ key: "", view: null, failure: null, offset: 0 });
  // Lo elegido en este dispositivo antes de que conteste el servidor (null = lo guardado)
  const [draft, setDraft] = useState<{ key: string; lineup: Lineup; picks: QuintetoPick[] | null } | null>(null);
  const [closedNow, setClosedNow] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const latest = useRef(0);

  useEffect(() => {
    if (!known) return;
    let cancelled = false;
    api<{ quinteto: View }>(`${API}?nivel=${level}`, { session: signedIn, cache: signedIn ? "no-store" : "default" }).then(
      ({ quinteto }) => {
        if (cancelled) return;
        setDraft(null);
        setClosedNow(false);
        setLoaded({ key, view: quinteto, failure: null, offset: quinteto.now - Date.now() });
      },
      (error) => !cancelled && setLoaded({ key, view: null, failure: errorText(error), offset: 0 })
    );
    return () => {
      cancelled = true;
    };
  }, [key, known, level, signedIn, attempt]);

  const current = loaded.key === key ? loaded : null;
  const view = current?.view ?? null;
  const now = clock ? clock.now + (current?.offset ?? 0) : null;
  const day = view?.current ?? null;
  const mineDraft = draft && day && draft.key === `${key}|${day.day}` ? draft : null;
  const picks = mineDraft?.picks ?? day?.picks ?? [];
  const lineup = mineDraft?.lineup ?? (day ? lineupOf(day.picks) : emptyLineup());
  const locked = !day || closedNow || (now !== null && isLocked(day, now));
  const editable = canPlay && !locked && now !== null;

  const pool = new Map((view?.pool ?? []).map((p) => [p.id, p]));
  const signable = new Map<number, Signable>((view?.pool ?? []).map((p) => [p.id, p]));
  const people = new Map<number, Known>();
  for (const p of picks) people.set(p.id, { id: p.id, name: p.name, team: p.team, salary: p.salary, val: pool.get(p.id)?.val ?? null });
  for (const p of view?.pool ?? []) people.set(p.id, p);
  const salaries = new Map([...people.values()].map((p) => [p.id, { salary: p.salary }]));
  const spent = lineupSalary(lineup, salaries);
  const teamById = new Map(teams.map((t) => [t.id, t]));
  const gameOf = new Map<number, Game>();
  for (const g of view?.games ?? []) {
    if (!gameOf.has(g.home)) gameOf.set(g.home, g);
    if (!gameOf.has(g.away)) gameOf.set(g.away, g);
  }
  const lines = day ? linesMap(day) : new Map<number, PlayerLine>();
  const score = day?.outcomes && day.picks.length > 0 ? nightScore(lineupOf(day.picks), lines) : null;

  function place(slot: number, id: number | null) {
    if (!editable || !day) return;
    const before = { lineup, picks };
    const next = lineup.slice();
    next[slot] = id;
    const stamp = ++latest.current;
    const draftKey = `${key}|${day.day}`;
    setNotice(null);
    setOpen(null);
    setDraft({ key: draftKey, lineup: next, picks: null });
    // En orden: cada guardado espera al anterior; manda el último
    queue.current = queue.current
      .catch(() => undefined)
      .then(() => api<{ picks: QuintetoPick[] }>(API, { method: "POST", cache: "no-store", session: true, body: JSON.stringify({ day: day.day, lineup: next }) }))
      .then(
        (saved) => {
          if (stamp === latest.current) setDraft({ key: draftKey, lineup: lineupOf(saved.picks), picks: saved.picks });
        },
        (error) => {
          if (error instanceof ApiError && error.code === "closed") setClosedNow(true);
          if (stamp === latest.current) setDraft({ key: draftKey, lineup: before.lineup, picks: before.picks });
          setNotice(errorText(error));
        }
      );
  }

  return (
    <>
      <header className="border-b border-slate-800 px-4 pb-3 pt-4 md:px-8 md:pb-5 md:pt-10">
        <Link
          href={back.href}
          className="inline-flex items-center gap-1 font-display text-xs font-semibold uppercase tracking-[0.2em] text-orange-400 hover:text-orange-300 sm:tracking-[0.3em]"
        >
          <ArrowLeft aria-hidden className="size-3.5" />
          {back.label} · {day ? `Jornada del ${formatShortDay(day.day)}` : "Cada noche"}
        </Link>
        <h1 className="font-display text-4xl font-extrabold uppercase leading-none text-white md:text-6xl">El Quinteto</h1>
      </header>

      {/* Estado de la noche: siempre una franja del mismo alto */}
      <section aria-label="Tu presupuesto" className="min-h-16 border-b border-slate-800 bg-gradient-to-r from-amber-400/10 to-transparent px-4 py-3 md:px-8">
        {view && day ? (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <p className="font-display uppercase">
              {score ? (
                <>
                  <span className="text-3xl font-extrabold text-white tabular-nums">{score.points}</span>{" "}
                  <span className="text-sm font-semibold text-slate-400">
                    puntos · valoración {score.value}
                    {score.settled ? "" : " y subiendo"}
                  </span>
                </>
              ) : (
                <>
                  <span className="text-3xl font-extrabold text-white tabular-nums">{formatSalary(spent).replace(" M$", "")}</span>
                  <span className="text-sm font-semibold text-slate-400"> de 160 M$</span>
                </>
              )}
            </p>
            <p className="flex items-center gap-1.5 text-sm text-slate-300">
              <Clock3 aria-hidden className="size-4 text-amber-300" />
              {view.games.length === 0
                ? "Sin partidos en los próximos días"
                : !locked && day.lockAt && now !== null
                  ? `Cierra en ${formatCountdown(Date.parse(day.lockAt) - now)}`
                  : "Cerrado: ya no se puede cambiar"}
            </p>
            {day.players > 0 && (
              <p className="text-sm text-slate-400">
                {day.players.toLocaleString("es-ES")} {day.players === 1 ? "quinteto" : "quintetos"}
              </p>
            )}
            {!score && (
              <div aria-hidden className="h-1.5 w-full overflow-hidden bg-slate-800">
                <div className="h-full bg-amber-400 transition-[width] duration-300" style={{ width: `${Math.min(100, (spent / CAP) * 100)}%` }} />
              </div>
            )}
          </div>
        ) : current?.failure ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-red-300">{current.failure}</p>
            <button
              type="button"
              onClick={() => setAttempt((n) => n + 1)}
              className="inline-flex h-10 items-center gap-2 bg-slate-900 px-3 font-display text-base font-bold uppercase tracking-wide text-white ring-1 ring-inset ring-slate-700 hover:bg-slate-800"
            >
              <RotateCcw aria-hidden className="size-4" />
              Volver a intentarlo
            </button>
          </div>
        ) : (
          <span aria-hidden className="block h-8 w-40 animate-pulse bg-slate-900" />
        )}
      </section>

      <AccountGate status={account.status} />
      {day && !day.outcomes && locked && day.picks.length > 0 && <HiddenNote day={day.day} />}
      {notice && (
        <p role="status" className="border-b border-slate-800 bg-red-500/10 px-4 py-2 text-sm text-red-200 md:px-8">
          {notice}
        </p>
      )}

      <section aria-label="Tu quinteto" className="border-b border-slate-800 px-4 py-3 md:px-8 md:py-5">
        {view && day ? (
          view.games.length === 0 ? (
            <p className="py-6 text-sm text-slate-400">No hay partidos en los próximos días: vuelve cuando empiece la jornada siguiente.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2 md:grid-cols-6">
              {lineup.map((id, slot) => (
                <SlotTile
                  key={slot}
                  slot={slot}
                  player={id === null ? null : (people.get(id) ?? null)}
                  team={id === null ? undefined : teamById.get(people.get(id)?.team ?? 0)}
                  match={id === null ? "" : matchText(people.get(id)?.team ?? 0, gameOf.get(people.get(id)?.team ?? 0), teamById, day.day)}
                  line={id === null ? null : day.outcomes ? (lines.get(id) ?? null) : null}
                  score={score}
                  people={people}
                  active={open === slot}
                  stale={id !== null && !locked && view.pool.length > 0 && !pool.has(id)}
                  editable={editable}
                  onOpen={() => setOpen((o) => (o === slot ? null : slot))}
                />
              ))}
            </div>
          )
        ) : (
          <div aria-hidden className="grid grid-cols-2 gap-2 md:grid-cols-6">
            {Array.from({ length: SIXTH + 1 }, (_, i) => (
              <span key={i} className="h-44 animate-pulse bg-slate-900/60" />
            ))}
          </div>
        )}
      </section>

      {open !== null && view && day && editable && (
        <Picker
          slot={open}
          lineup={lineup}
          pool={view.pool}
          signable={signable}
          teams={teamById}
          games={gameOf}
          day={day.day}
          left={CAP - spent}
          onPick={(id) => place(open, id)}
          onClose={() => setOpen(null)}
        />
      )}

      {view?.last && <LastNight day={view.last} teams={teamById} />}

      <Rules />
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Sin cuenta

function AccountGate({ status }: { status: ReturnType<typeof useAccount>["status"] }) {
  if (status === "ready" || status === "unknown" || status === "loading") return null;
  const back = encodeURIComponent("/juegos/quinteto");
  if (status === "needs-alias") {
    return (
      <div className="border-b border-slate-800 px-4 py-3 md:px-8">
        <p className="text-sm text-slate-200">Elige tu alias para jugar el Quinteto: es lo único tuyo que verá la gente.</p>
        <Link href={`/cuenta?volver=${back}`} className="mt-1 inline-block font-display text-base font-bold uppercase tracking-wide text-orange-400 hover:text-orange-300">
          Elegir alias ›
        </Link>
      </div>
    );
  }
  if (status === "unavailable") {
    return <p className="border-b border-slate-800 px-4 py-3 text-sm text-slate-300 md:px-8">Tu cuenta no responde ahora mismo: vuelve en un rato para fichar.</p>;
  }
  return (
    <div className="border-b border-slate-800 px-4 py-4 md:px-8">
      <p className="text-slate-200">El Quinteto se juega con cuenta: tu quinteto se guarda hasta el primer partido y su valoración suma en el ranking y en tus ligas.</p>
      <Link
        href={`/cuenta?volver=${back}`}
        className="mt-3 inline-flex h-11.5 items-center bg-orange-500 px-5 font-display text-lg font-extrabold uppercase tracking-wide text-slate-950 outline-none transition-colors hover:bg-orange-400 focus-visible:ring-2 focus-visible:ring-orange-300 md:h-11"
      >
        Entrar para jugar
      </Link>
    </div>
  );
}

/** En los Niveles 1 y 2, la jornada en juego nunca enseña cómo les fue. */
function HiddenNote({ day }: { day: string }) {
  return (
    <p className="flex items-start gap-2 border-b border-slate-800 px-4 py-2 text-xs text-slate-400 md:px-8">
      <EyeOff aria-hidden className="mt-px size-3.5 shrink-0" />
      <span>Tu valoración de la jornada del {formatShortDay(day)}, cuando empiece la siguiente · mantén pulsado Resultados para verla ya</span>
    </p>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Un hueco

/** Rival y hora: "vs LAL · 01:00" (o "en LAL"). */
function matchText(team: number, game: Game | undefined, teams: Map<number, TeamLite>, day: string): string {
  if (!game) return "";
  const home = game.home === team;
  const rival = teams.get(home ? game.away : game.home)?.abbreviation ?? "";
  const other = madridDayIfDifferent(game.utc, day);
  return `${home ? "vs" : "en"} ${rival} · ${other ? `${other} ` : ""}${formatGameTime(game.utc)}`;
}

function SlotTile({
  slot,
  player,
  team,
  match,
  line,
  score,
  people,
  active,
  stale,
  editable,
  onOpen,
}: {
  slot: number;
  player: Known | null;
  team: TeamLite | undefined;
  /** "vs LAL · 01:00" */
  match: string;
  line: PlayerLine | null;
  score: NightScore | null;
  people: Map<number, Known>;
  active: boolean;
  stale: boolean;
  editable: boolean;
  onOpen: () => void;
}) {
  const sixth = slot === SIXTH;
  const role = sixth ? "Sexto hombre" : ROLES[SLOTS[slot]].label;
  const subIn = score?.sub && score.sub.slot === slot ? people.get(score.sub.in) : null;
  const subFor = sixth && score?.sub ? people.get(score.sub.out) : null;
  const benchUnused = sixth && score && !score.sub;

  const body = player ? (
    <>
      <span className="relative block aspect-[4/3] w-full overflow-hidden bg-gradient-to-b from-slate-800 to-slate-900" style={team ? { backgroundColor: `${team.accent}22` } : undefined}>
        {team && <Image src={teamLogoUrl(team.id)} alt="" width={40} height={40} unoptimized className="absolute right-1 top-1 size-7 opacity-80" />}
        <PlayerPhoto id={player.id} alt="" fill sizes="(min-width: 768px) 180px, 45vw" className={cn("object-cover object-top", (line?.status === "dnp" || benchUnused) && "grayscale opacity-50")} />
        {line?.status === "played" && (
          <span className={cn("absolute bottom-1 left-1 bg-slate-950/85 px-1.5 font-display text-2xl font-extrabold tabular-nums", benchUnused ? "text-slate-500" : "text-white")}>
            {valuation(line.line)}
          </span>
        )}
      </span>
      <span className="block px-2 pb-2 pt-1.5 text-left">
        <span className="block truncate font-display text-base font-extrabold uppercase leading-tight text-white">{player.name}</span>
        <span className="block truncate text-xs text-slate-400">
          {line ? (
            <LineText line={line} subIn={subIn ?? null} subFor={subFor ?? null} benchUnused={!!benchUnused} />
          ) : stale ? (
            <span className="text-red-300">Ya no se puede fichar</span>
          ) : (
            <>
              {formatSalary(player.salary)}
              {match ? ` · ${match}` : ""}
            </>
          )}
        </span>
      </span>
    </>
  ) : (
    <span className="flex aspect-[4/3] w-full flex-col items-center justify-center gap-1 text-slate-400">
      <Plus aria-hidden className="size-7" />
      <span className="font-display text-sm font-bold uppercase tracking-wide">{editable ? "Fichar" : "Vacío"}</span>
    </span>
  );

  return (
    <div className={cn("min-w-0", sixth && "md:border-l md:border-dashed md:border-slate-700 md:pl-2")}>
      <p className="mb-1 font-display text-xs font-bold uppercase tracking-[0.2em] text-slate-400">
        {role}
        {sixth && <span className="tracking-normal text-slate-500"> · hasta 15 M$</span>}
      </p>
      {editable ? (
        <button
          type="button"
          onClick={onOpen}
          aria-expanded={active}
          aria-label={player ? `${role}: ${player.name}. Cambiar` : `Fichar ${role.toLowerCase()}`}
          className={cn(
            "block w-full bg-slate-900 ring-1 ring-inset outline-none transition-colors hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-orange-400",
            active ? "ring-2 ring-amber-400" : stale ? "ring-red-500/70" : "ring-slate-700"
          )}
        >
          {body}
        </button>
      ) : (
        <div className={cn("bg-slate-900 ring-1 ring-inset ring-slate-800", !player && "opacity-60")}>{body}</div>
      )}
    </div>
  );
}

function LineText({ line, subIn, subFor, benchUnused }: { line: PlayerLine; subIn: Known | null; subFor: Known | null; benchUnused: boolean }) {
  if (line.status === "pending") return <>Por jugar</>;
  if (line.status === "dnp") return <span className="text-red-300">{subIn ? `No jugó · entra ${surname(subIn.name)}` : "No jugó"}</span>;
  const s = line.line;
  const text = `${s.pts} PTS · ${s.reb} REB · ${s.ast} AST`;
  if (subFor) return <span className="text-emerald-300">Entra por {surname(subFor.name)} · {text}</span>;
  if (benchUnused) return <>No hizo falta · {text}</>;
  return <>{text}</>;
}

const surname = (name: string) => name.split(" ").slice(1).join(" ") || name;

// ---------------------------------------------------------------------------------------------------------
// El buscador de un hueco

function Picker({
  slot,
  lineup,
  pool,
  signable,
  teams,
  games,
  day,
  left,
  onPick,
  onClose,
}: {
  slot: number;
  lineup: Lineup;
  pool: PoolPlayer[];
  signable: Map<number, Signable>;
  teams: Map<number, TeamLite>;
  games: Map<number, Game>;
  day: string;
  left: number;
  onPick: (id: number | null) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [onlyFits, setOnlyFits] = useState(false);
  const ref = useRef<HTMLElement>(null);
  const current = lineup[slot];

  // Al abrirlo, la página baja hasta él (en el móvil, la pista ocupa la pantalla)
  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [slot]);

  const list = candidatesFor(pool, slot, query)
    .map((p) => ({ player: p, problem: p.id === current ? null : slotProblem(lineup, slot, p.id, signable) }))
    .filter((c) => !onlyFits || c.problem === null);
  const free = slot === SIXTH ? SIXTH_MAX : left + (current !== null ? (signable.get(current)?.salary ?? 0) : 0);

  return (
    <section ref={ref} aria-label={`Fichar ${slotLabel(slot).toLowerCase()}`} className="scroll-mt-16 border-b border-slate-800">
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-4 md:px-8">
        <h2 className="font-display text-2xl font-extrabold uppercase leading-none text-white">
          {slot === SIXTH ? "Sexto hombre" : `Fichar ${ROLES[SLOTS[slot]].label.toLowerCase()}`}
          <span className="ml-2 align-middle font-sans text-sm font-normal normal-case text-slate-400">
            {slot === SIXTH ? "hasta 15 M$" : `hasta ${formatSalary(Math.max(0, free))}`}
          </span>
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="inline-flex size-11.5 shrink-0 items-center justify-center text-slate-300 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-orange-400 md:size-11"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-2 px-4 pb-3 md:px-8">
        <label className="flex h-11.5 min-w-0 flex-1 items-center gap-2 bg-slate-900 px-3 ring-1 ring-inset ring-slate-700 focus-within:ring-2 focus-within:ring-orange-400 md:h-11">
          <Search aria-hidden className="size-4 shrink-0 text-slate-400" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar jugador"
            aria-label="Buscar jugador"
            className="min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-slate-500"
          />
        </label>
        <button
          type="button"
          aria-pressed={onlyFits}
          onClick={() => setOnlyFits((v) => !v)}
          className={cn(
            "inline-flex h-11.5 items-center gap-1.5 px-3 font-display text-base font-bold uppercase tracking-wide ring-1 ring-inset outline-none focus-visible:ring-2 focus-visible:ring-orange-400 md:h-11",
            onlyFits ? "bg-amber-400 text-slate-950 ring-amber-400" : "bg-slate-900 text-slate-200 ring-slate-700 hover:bg-slate-800"
          )}
        >
          <Wallet aria-hidden className="size-4" />
          Caben
        </button>
        {current !== null && (
          <button
            type="button"
            onClick={() => onPick(null)}
            className="inline-flex h-11.5 items-center px-3 font-display text-base font-bold uppercase tracking-wide text-red-300 ring-1 ring-inset ring-slate-700 outline-none hover:bg-slate-900 focus-visible:ring-2 focus-visible:ring-orange-400 md:h-11"
          >
            Quitar
          </button>
        )}
      </div>
      <p className="grid grid-cols-[1fr_auto_auto] gap-3 border-t border-slate-800 px-4 py-1.5 font-display text-xs font-bold uppercase tracking-wide text-slate-400 md:px-8">
        <span>Jugador</span>
        <span className="w-12 text-right">Val.</span>
        <span className="w-16 text-right">Salario</span>
      </p>
      <ul className="max-h-[60vh] overflow-y-auto border-t border-slate-800 [content-visibility:auto]">
        {list.length === 0 && <li className="px-4 py-6 text-sm text-slate-400 md:px-8">Nadie con ese nombre en esta posición esta noche.</li>}
        {list.map(({ player, problem }) => {
          const team = teams.get(player.team);
          const chosen = player.id === current;
          return (
            <li key={player.id} className="border-b border-slate-800/70 last:border-b-0">
              <button
                type="button"
                disabled={problem !== null || chosen}
                onClick={() => onPick(player.id)}
                className={cn(
                  "grid w-full grid-cols-[2.75rem_1fr_auto_auto] items-center gap-3 px-4 py-2 text-left outline-none transition-colors focus-visible:bg-slate-800 md:px-8",
                  chosen ? "bg-amber-400/10" : problem ? "opacity-45" : "hover:bg-slate-900"
                )}
              >
                <span className="relative size-11 overflow-hidden bg-slate-800">
                  <PlayerPhoto id={player.id} alt="" fill sizes="48px" className="object-cover object-top" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-display text-lg font-bold uppercase leading-tight text-white">{player.name}</span>
                  <span className="block truncate text-xs text-slate-400">
                    {problem ? SLOT_PROBLEM_TEXT[problem] : `${team?.abbreviation ?? ""} ${matchText(player.team, games.get(player.team), teams, day)}`}
                  </span>
                </span>
                <span className="w-12 text-right font-display text-lg font-bold tabular-nums text-slate-200">{formatValuation(player.val)}</span>
                <span className="w-16 text-right font-display text-lg font-bold tabular-nums text-amber-300">{formatSalary(player.salary).replace(" M$", "")}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="border-t border-slate-800 px-4 py-2 text-xs text-slate-500 md:px-8">Val. = valoración media de la temporada · salario en millones de dólares</p>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Tu quinteto de anoche

function LastNight({ day, teams }: { day: QuintetoDay; teams: Map<number, TeamLite> }) {
  if (day.picks.length === 0) return null;
  const lines = linesMap(day);
  const score = day.outcomes ? nightScore(lineupOf(day.picks), lines) : null;
  const sub = score?.sub ?? null;
  return (
    <section aria-labelledby="quinteto-anterior" className="border-b border-slate-800">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 pb-2 pt-5 md:px-8">
        <h2 id="quinteto-anterior" className="font-display text-2xl font-extrabold uppercase text-white">
          Tu quinteto del {formatShortDay(day.day)}
        </h2>
        {score && (
          <p className="font-display text-base font-bold uppercase tracking-wide text-amber-300">
            {score.points} puntos · valoración {score.value}
          </p>
        )}
      </div>
      {score ? (
        <ul>
          {day.picks.map((pick) => {
            const line = lines.get(pick.id);
            const counts = pick.slot < SIXTH ? line?.status === "played" : sub?.in === pick.id;
            return (
              <li key={pick.slot} className="flex items-center gap-3 border-t border-slate-800/70 px-4 py-2 text-sm md:px-8">
                <span className="w-10 shrink-0 font-display text-xs font-bold uppercase text-slate-500">{pick.slot === SIXTH ? "6.º" : ROLES[SLOTS[pick.slot]].short}</span>
                <span className="min-w-0 flex-1 truncate text-slate-200">
                  {pick.name} <span className="text-slate-500">{teams.get(pick.team)?.abbreviation}</span>
                </span>
                <span className="shrink-0 text-xs text-slate-400">
                  {line?.status === "played" ? `${line.line.pts} PTS · ${line.line.reb} REB · ${line.line.ast} AST` : line?.status === "dnp" ? "No jugó" : "Por jugar"}
                </span>
                <span className={cn("w-9 shrink-0 text-right font-display text-base font-extrabold tabular-nums", counts ? "text-white" : "text-slate-600")}>
                  {line?.status === "played" ? valuation(line.line) : "–"}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="flex items-start gap-2 px-4 pb-4 text-sm text-slate-400 md:px-8">
          <EyeOff aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            Fichaste a {filledStarters(lineupOf(day.picks))} de 5. Su valoración, cuando empiece la jornada siguiente o con Resultados (mantén pulsado).
          </span>
        </p>
      )}
    </section>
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
        <Rule icon={Wallet} title="160 M$ para cinco">
          Dos exteriores, dos aleros y un pívot que jueguen esa noche, con sus salarios reales de esta temporada. Los de doble posición
          valen para las dos. Los contratos sin cifra pública no se pueden fichar.
        </Rule>
        <Rule icon={Shuffle} title="Sexto hombre">
          Uno más de hasta 15 M$, fuera del tope. Si alguno de tus cinco no juega (una baja de última hora), entra él en su lugar.
        </Rule>
        <Rule icon={Lock} title="Hasta el primer partido">
          Puedes cambiarlo todo hasta el primer salto inicial de la jornada. Manda el reloj del servidor, no el de tu móvil.
        </Rule>
        <Rule icon={ShieldCheck} title="Valoración, sin spoilers">
          Puntos + rebotes + asistencias + robos + tapones − tiros fallados − pérdidas. Cada {VALUATION_PER_POINT} de valoración, un punto
          en el ranking y en tus ligas. Llega con Resultados o cuando empieza la jornada siguiente.
        </Rule>
      </div>
    </details>
  );
}

function Rule({ icon: Icon, title, children }: { icon: typeof Wallet; title: string; children: React.ReactNode }) {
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
