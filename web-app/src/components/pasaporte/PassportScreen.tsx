"use client";

import { useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronRight, Eye, UserRound, X } from "lucide-react";
import { PureScoreBadge } from "@/components/games/PureScoreBadge";
import { BadgeMedal } from "@/components/pasaporte/BadgeMedal";
import { PassportCardExport } from "@/components/share/PassportShareCard";
import { useSpoilerLevel } from "@/context/SpoilerContext";
import { useAccount } from "@/lib/account-store";
import { useChallengeClock } from "@/lib/games-store";
import { formatDayMonth, formatWeekday } from "@/lib/game-day";
import { teamLogoUrl } from "@/lib/nba-cdn";
import {
  BADGES,
  badgesOf,
  formatRating,
  passportSeasons,
  seasonSummary,
  seenIn,
  stampsOf,
  type PassportEntry,
  type Stamp,
  type StampTeam,
} from "@/lib/pasaporte";
import { usePassportScores } from "@/lib/pasaporte-scores";
import { dismissWitnessNews, grantWitnessFor, usePassport, useWitnessNews } from "@/lib/pasaporte-store";
import { cn } from "@/lib/utils";

/**
 * Pasaporte (Tarea 8.12): los partidos que has visto esta temporada con tu nota, los sellos de las 30 franquicias, las
 * insignias y el resumen para compartir. Todo es del dispositivo (y de tu cuenta): el HTML es el mismo para todos y lo
 * tuyo se pinta al hidratar. En Nivel 1 no hay ninguna nota de Hoopmeter; en Nivel 2 o 3, la de cada partido junto a la
 * tuya y "Testigo" (9,5+) para los vistos que la tengan.
 */
export function PassportScreen({ teams }: { teams: StampTeam[] }) {
  const passport = usePassport();
  const level = useSpoilerLevel();
  const news = useWitnessNews();
  // La hora del dispositivo (null en el servidor y al hidratar: la página es estática)
  const clock = useChallengeClock();
  const now = clock?.now ?? null;
  const seasons = useMemo(() => (passport && now !== null ? passportSeasons(passport, now) : []), [passport, now]);
  const [chosen, setChosen] = useState<string | null>(null);
  const season = chosen && seasons.includes(chosen) ? chosen : (seasons[0] ?? null);
  const seen = useMemo(() => (passport && season ? seenIn(passport, season) : null), [passport, season]);

  // Notas de Hoopmeter: solo en Nivel 2 o 3
  const ids = useMemo(() => (seen ? seen.map((e) => e.id) : []), [seen]);
  const scores = usePassportScores(ids, level >= 2 && ids.length > 0);
  useEffect(() => {
    if (scores && level >= 2) grantWitnessFor(scores, level);
  }, [scores, level]);

  const byId = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const summary = seen && season ? seasonSummary(season, seen, teams, scores) : null;
  const fresh = level >= 2 && seen ? seen.filter((e) => e.witness && news.has(e.id)) : [];

  return (
    <>
      <header className="flex items-end justify-between gap-3 border-b border-slate-800 px-4 pb-3 pt-4 md:px-8 md:pb-5 md:pt-10">
        <div className="min-w-0">
          <p className="truncate font-display text-xs font-semibold uppercase tracking-[0.2em] text-orange-400 sm:tracking-[0.3em]">
            <Link href="/juegos" className="hover:text-orange-300">
              Juegos
            </Link>
            <span className="text-slate-400">{season ? ` · Temporada ${season}` : ""}</span>
          </p>
          <h1 className="font-display text-4xl font-extrabold uppercase leading-none text-white md:text-6xl">Pasaporte</h1>
        </div>
        {summary && summary.seen > 0 && (
          <PassportCardExport summary={summary} badges={badgesOf(seen ?? [])} stamps={stampsOf(seen ?? [], teams)} withScores={scores !== null} />
        )}
      </header>

      {seasons.length > 1 && (
        <nav aria-label="Temporada" className="flex gap-2 overflow-x-auto border-b border-slate-800 px-4 py-2.5 md:px-8">
          {seasons.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={s === season}
              onClick={() => setChosen(s)}
              className={cn(
                "h-9 shrink-0 px-3 font-display text-sm font-bold uppercase tracking-wider ring-1 ring-inset transition-colors",
                s === season ? "bg-orange-500/15 text-orange-300 ring-orange-500/50" : "text-slate-400 ring-slate-700 hover:text-white"
              )}
            >
              {s}
            </button>
          ))}
        </nav>
      )}

      {fresh.length > 0 && (
        <div role="status" className="flex items-center gap-3 border-b border-slate-800 bg-gradient-to-r from-amber-400/15 to-transparent px-4 py-3 md:px-8">
          <BadgeMedal id="testigo" earned className="size-12" />
          <p className="min-w-0 flex-1 text-sm text-slate-300">
            <strong className="block font-display text-base font-bold uppercase tracking-wide text-amber-300">
              Insignia nueva: Testigo{fresh.length > 1 ? ` ×${fresh.length}` : ""}
            </strong>
            {fresh.map((e) => matchupText(e, byId)).join(" · ")}: has visto un 9.5 o más.
          </p>
          <button
            type="button"
            onClick={() => dismissWitnessNews(fresh.map((e) => e.id))}
            aria-label="Cerrar"
            className="p-2 text-slate-400 outline-none hover:text-white focus-visible:text-orange-300"
          >
            <X className="size-4" />
          </button>
        </div>
      )}

      <SummaryStrip summary={summary} withScores={scores !== null} />

      {seen && seen.length === 0 ? <EmptyPassport /> : null}

      <StampsSection stamps={seen ? stampsOf(seen, teams) : null} />
      <BadgesSection seen={seen} />
      {seen && seen.length > 0 && <Diary seen={seen} byId={byId} scores={scores} />}
      <AccountLine />
    </>
  );
}

function matchupText(entry: PassportEntry, byId: ReadonlyMap<number, StampTeam>): string {
  return `${byId.get(entry.away)?.abbreviation ?? "?"} @ ${byId.get(entry.home)?.abbreviation ?? "?"}`;
}

// ---------------------------------------------------------------------------------------------------------
// Resumen

function SummaryStrip({ summary, withScores }: { summary: ReturnType<typeof seasonSummary> | null; withScores: boolean }) {
  const cells = [
    { label: "Vistos", value: summary ? String(summary.seen) : null, extra: null },
    { label: "Franquicias", value: summary ? `${summary.franchises}/30` : null, extra: null },
    {
      label: "Tu nota media",
      value: summary ? (summary.average === null ? "–" : formatRating(summary.average)) : null,
      extra: withScores && summary?.hoopmeterAverage != null ? `Hoopmeter ${formatRating(summary.hoopmeterAverage)}` : null,
    },
    { label: "Insignias", value: summary ? `${summary.badges}/${BADGES.length}` : null, extra: null },
  ];
  return (
    <section aria-label="Tu temporada" className="grid grid-cols-2 border-b border-slate-800 sm:grid-cols-4">
      {cells.map((cell, i) => (
        <div
          key={cell.label}
          className={cn("px-4 py-3 md:px-8 md:py-5", i % 2 === 1 && "border-l border-slate-800", i >= 2 && "border-t border-slate-800 sm:border-t-0", i === 2 && "sm:border-l")}
        >
          <p className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">{cell.label}</p>
          <p className={cn("font-display text-4xl font-extrabold leading-none tabular-nums md:text-5xl", cell.value === null ? "text-transparent" : "text-white")}>
            {cell.value ?? "0"}
          </p>
          <p className="mt-1 min-h-[1lh] text-xs text-slate-400">{cell.extra ?? ""}</p>
        </div>
      ))}
    </section>
  );
}

function EmptyPassport() {
  return (
    <section className="flex items-center gap-4 border-b border-slate-800 px-4 py-6 md:px-8">
      <BadgeMedal id="primer-sello" earned={false} className="size-16" />
      <div className="min-w-0 flex-1">
        <p className="font-display text-xl font-bold uppercase text-white">Tu pasaporte está vacío</p>
        <p className="mt-1 text-sm text-slate-400">
          En la ficha de cada partido, desde su hora, pulsa <strong className="text-slate-200">«Lo he visto»</strong> y ponle tu nota. No destapa nada.
        </p>
        <Link
          href="/"
          className="mt-3 inline-flex items-center gap-1 font-display text-sm font-bold uppercase tracking-wider text-orange-400 hover:text-orange-300"
        >
          Ver los partidos
          <ChevronRight aria-hidden className="size-4" />
        </Link>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Sellos de las 30 franquicias

function StampsSection({ stamps }: { stamps: Stamp[] | null }) {
  const sealed = stamps ? stamps.filter((s) => s.count > 0).length : null;
  const groups = [
    { label: "Este", list: stamps?.filter((s) => s.team.conference === "East") ?? [] },
    { label: "Oeste", list: stamps?.filter((s) => s.team.conference !== "East") ?? [] },
  ];
  return (
    <section aria-labelledby="sellos" className="border-b border-slate-800">
      <SectionTitle id="sellos" title="Sellos" detail={sealed === null ? null : `${sealed} de 30 franquicias`} />
      {stamps === null ? (
        <div aria-hidden className="h-[34rem] md:h-80" />
      ) : (
        <div className="grid gap-x-10 gap-y-5 px-4 pb-6 md:grid-cols-2 md:px-8">
          {groups.map(({ label, list }) => (
            <div key={label}>
              <p className="mb-2 font-display text-xs font-semibold uppercase tracking-[0.25em] text-slate-500">Conferencia {label}</p>
              <ul className="grid grid-cols-5 gap-x-1.5 gap-y-3">
                {list.map((stamp) => (
                  <StampCell key={stamp.team.id} stamp={stamp} />
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Inclinación fija de cada sello (como uno estampado a mano), siempre la misma para cada equipo. */
const tiltOf = (id: number) => ((id * 7919) % 13) - 6;

function StampCell({ stamp }: { stamp: Stamp }) {
  const { team, count, first } = stamp;
  const sealed = count > 0;
  return (
    <li className="flex flex-col items-center text-center" title={sealed ? `${team.name}: ${count} ${count === 1 ? "partido" : "partidos"}` : team.name}>
      <span
        className={cn("relative grid aspect-square w-full max-w-20 place-items-center rounded-full border-2", sealed ? "" : "border-dashed border-slate-700")}
        style={sealed ? { borderColor: team.accent, transform: `rotate(${tiltOf(team.id)}deg)`, background: `${team.accent}14` } : undefined}
      >
        {/* Segundo aro del sello, de trazo fino */}
        {sealed && <span aria-hidden className="absolute inset-[9%] rounded-full border border-dashed" style={{ borderColor: `${team.accent}99` }} />}
        <Image
          src={teamLogoUrl(team.id)}
          alt=""
          width={56}
          height={56}
          unoptimized
          className={cn("size-[58%]", !sealed && "opacity-20 grayscale")}
        />
        {count > 1 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-slate-950 px-1 font-display text-xs font-bold tabular-nums text-white ring-1" style={{ ["--tw-ring-color" as string]: team.accent }}>
            ×{count}
          </span>
        )}
      </span>
      <span className={cn("mt-1 font-display text-sm font-bold uppercase leading-none", sealed ? "text-white" : "text-slate-600")}>{team.abbreviation}</span>
      <span className="mt-0.5 min-h-[1lh] text-[11px] leading-none text-slate-400">{first ? formatDayMonth(first, "short") : ""}</span>
    </li>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Insignias

function BadgesSection({ seen }: { seen: PassportEntry[] | null }) {
  const badges = seen ? badgesOf(seen) : null;
  const earned = badges ? badges.filter((b) => b.earned).length : null;
  return (
    <section aria-labelledby="insignias" className="border-b border-slate-800">
      <SectionTitle id="insignias" title="Insignias" detail={earned === null ? null : `${earned} de ${BADGES.length}`} />
      <ul className="grid grid-cols-3 gap-x-2 gap-y-5 px-4 pb-6 sm:grid-cols-4 md:px-8 lg:grid-cols-6">
        {(badges ?? BADGES.map((b) => ({ ...b, progress: 0, earned: false, count: 0 }))).map((badge) => (
          <li key={badge.id} className={cn("flex flex-col items-center text-center", !badges && "opacity-0")}>
            <BadgeMedal id={badge.id} earned={badge.earned} className="size-16 md:size-20" />
            <p className={cn("mt-1.5 font-display text-sm font-bold uppercase leading-tight", badge.earned ? "text-white" : "text-slate-400")}>
              {badge.name}
              {badge.id === "testigo" && badge.count > 1 && <span className="text-amber-300"> ×{badge.count}</span>}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{badge.rule}</p>
            {!badge.earned && badge.target > 1 && (
              <span className="mt-1.5 flex w-full max-w-24 items-center gap-1.5">
                <span className="h-1 flex-1 bg-slate-800">
                  <span className="block h-full bg-slate-500" style={{ width: `${(badge.progress / badge.target) * 100}%` }} />
                </span>
                <span className="font-display text-[11px] font-semibold tabular-nums text-slate-400">
                  {badge.progress}/{badge.target}
                </span>
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Tus partidos

function Diary({ seen, byId, scores }: { seen: PassportEntry[]; byId: ReadonlyMap<number, StampTeam>; scores: ReadonlyMap<string, number | null> | null }) {
  return (
    <section aria-labelledby="diario" className="border-b border-slate-800">
      <SectionTitle id="diario" title="Tus partidos" detail={scores ? "Tu nota y la de Hoopmeter" : "Tu nota"} />
      <ol>
        {seen.map((entry) => {
          const away = byId.get(entry.away);
          const home = byId.get(entry.home);
          const score = scores?.get(entry.id);
          return (
            <li key={entry.id} className="border-t border-slate-800/70">
              <Link
                href={`/games/${entry.id}`}
                className="flex items-center gap-3 px-4 py-2.5 outline-none transition-colors hover:bg-slate-900/60 focus-visible:bg-slate-900 md:gap-5 md:px-8"
              >
                <span className="w-11 shrink-0 font-display uppercase leading-none">
                  <span className="block text-[11px] font-semibold tracking-wider text-slate-500">{formatWeekday(entry.day)}</span>
                  <span className="block text-sm font-bold text-slate-300">{formatDayMonth(entry.day, "short")}</span>
                </span>
                <span className="flex min-w-0 flex-1 items-center gap-2 font-display text-lg font-extrabold uppercase text-white">
                  <Image src={teamLogoUrl(entry.away)} alt="" width={28} height={28} unoptimized className="size-7" />
                  <span>{away?.abbreviation ?? "?"}</span>
                  <span className="text-sm font-semibold text-slate-500">@</span>
                  <span>{home?.abbreviation ?? "?"}</span>
                  <Image src={teamLogoUrl(entry.home)} alt="" width={28} height={28} unoptimized className="size-7" />
                </span>
                {/* Testigo, solo con las notas a la vista (Nivel 2 o 3) */}
                {scores && entry.witness && <BadgeMedal id="testigo" earned className="size-8" />}
                {scores && <PureScoreBadge score={typeof score === "number" ? score : null} className="min-w-11 px-1.5 py-0.5 text-base" />}
                <span className="w-12 shrink-0 text-right">
                  <span className="block font-display text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Tú</span>
                  <span className={cn("block font-display text-xl font-extrabold leading-none tabular-nums", entry.rating === null ? "text-slate-600" : "text-white")}>
                    {entry.rating === null ? "–" : formatRating(entry.rating)}
                  </span>
                </span>
                <ChevronRight aria-hidden className="size-4 shrink-0 text-slate-600" />
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

// ---------------------------------------------------------------------------------------------------------

function SectionTitle({ id, title, detail }: { id: string; title: string; detail: string | null }) {
  return (
    <div className="flex items-baseline justify-between gap-3 px-4 pb-3 pt-5 md:px-8">
      <h2 id={id} className="font-display text-2xl font-extrabold uppercase text-white">
        {title}
      </h2>
      <p className="min-h-[1lh] font-display text-sm font-semibold uppercase tracking-wider text-slate-400">{detail ?? ""}</p>
    </div>
  );
}

/** Sin cuenta, que no lo pierda al cambiar de móvil; con ella, dónde está guardado. Mismo alto en cualquier estado. */
function AccountLine() {
  const account = useAccount();
  const ready = account.status === "ready";
  const text =
    account.status === "unknown" || account.status === "loading"
      ? null
      : ready
        ? `Guardado en tu cuenta, @${account.account.alias}`
        : account.status === "needs-alias"
          ? "Elige tu alias para guardarlo en tu cuenta"
          : "Entra con tu cuenta para no perderlo al cambiar de móvil";
  return (
    <Link
      href="/cuenta?volver=/juegos/pasaporte"
      className="flex min-h-12 items-center gap-2 border-b border-slate-800 px-4 py-3 text-sm text-slate-400 outline-none transition-colors hover:bg-slate-900/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8"
    >
      {ready ? <UserRound aria-hidden className="size-4 shrink-0 text-orange-400" /> : <Eye aria-hidden className="size-4 shrink-0 text-slate-500" />}
      {text ? <span className="min-w-0 flex-1 truncate">{text}</span> : <span aria-hidden className="h-4 flex-1 animate-pulse bg-slate-900/70" />}
      <ChevronRight aria-hidden className="size-4 shrink-0 text-slate-500" />
    </Link>
  );
}
