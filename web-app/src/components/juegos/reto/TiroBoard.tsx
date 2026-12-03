"use client";

// El tablero del Reto los días de mapa de tiro (Tarea 8.13, sacado de Tiro Ciego, Tarea 8.11): el mapa de esta temporada
// (sin la última jornada empezada), las pistas que se destapan con cada fallo y los intentos. Solo pinta lo que devuelve
// el servidor.
import type { ReactNode } from "react";
import { Banknote, Cake, Check, Compass, Lock, PersonStanding, Shield, X, type LucideIcon } from "lucide-react";
import { formatDayMonth } from "@/lib/game-day";
import { CLUE_LABEL, CLUE_ORDER, TIRO_COLOR, type ClueKey, type GuessRow, type RevealedClue, type ShotMap } from "@/lib/tiro-ciego";
import type { PublicSuspect } from "@/lib/adivina";
import { cn } from "@/lib/utils";
import { TeamMark } from "../PlayerGuessInput";
import { ShotHexLegend, ShotHexMap } from "../ShotHexMap";

const PCT = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
/** "1.er", "2.º", "3.er"… */
const ordinal = (n: number) => `${n}.${n === 1 || n === 3 ? "er" : "º"}`;
const pct = (made: number, attempts: number) => (attempts > 0 ? `${PCT.format((made / attempts) * 100)} %` : "–");

/** "2026-27 hasta el 30 nov" o "2025-26 completa". */
function mapPeriod(map: ShotMap): string {
  return map.through ? `${map.season} hasta el ${formatDayMonth(map.through, "short")}` : `${map.season} completa`;
}

export function MapPanel({ map }: { map: ShotMap | null }) {
  return (
    <div className="px-4 pb-4 pt-4 md:px-8 md:pt-6">
      <h2 id="su-mapa" className="font-display text-xs font-semibold uppercase tracking-[0.25em] text-slate-400">
        Su mapa de tiro{map && <> · {mapPeriod(map)}</>}
      </h2>
      {/* Mismo hueco antes de llegar el mapa: nada salta */}
      <div className="mx-auto mt-3 aspect-[500/404.5] w-full max-w-xl">
        {map ? <ShotHexMap bins={map.bins} attempts={map.attempts} /> : <div className="size-full animate-pulse bg-slate-900/60" aria-hidden />}
      </div>
      <dl className="mx-auto mt-3 grid max-w-xl grid-cols-3 border-l border-t border-slate-800">
        <Stat label="Tiros de campo" value={map ? String(map.attempts) : null} note={map ? `${map.games} partidos` : null} />
        <Stat label="Acierto" value={map ? pct(map.made, map.attempts) : null} note={map ? `${map.made} dentro` : null} />
        <Stat label="Triples" value={map ? pct(map.madeThrees, map.threes) : null} note={map ? `${map.madeThrees} de ${map.threes}` : null} />
      </dl>
      <div className="mt-3">
        <ShotHexLegend />
      </div>
    </div>
  );
}

function Stat({ label, value, note }: { label: string; value: string | null; note: string | null }) {
  return (
    <div className="border-b border-r border-slate-800 px-3 py-2">
      <dt className="font-display text-[0.7rem] font-semibold uppercase tracking-wider text-slate-400">{label}</dt>
      <dd className={cn("font-display text-2xl font-extrabold leading-tight text-white tabular-nums", value === null && "invisible")}>{value ?? "0"}</dd>
      <dd className={cn("text-xs text-slate-500", note === null && "invisible")}>{note ?? "–"}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Pistas

const CLUE_ICON: Record<ClueKey, LucideIcon> = { conf: Compass, pos: PersonStanding, age: Cake, salary: Banknote, team: Shield };

/** Lo que sabes: las cinco pistas, una más con cada fallo. Las destapadas, en el color del reto; las que faltan, con candado. */
export function ClueGrid({ clues, loading }: { clues: RevealedClue[]; loading: boolean }) {
  const byKey = new Map(clues.map((c) => [c.key, c.text]));
  return (
    <section aria-labelledby="pistas" className="px-4 pb-4 pt-4 md:px-8 md:pt-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="pistas" className="font-display text-xl font-extrabold uppercase leading-none text-white md:text-2xl">
          Pistas
        </h2>
        <p className="text-sm text-slate-400">Una más con cada fallo</p>
      </div>
      <ol className="mt-3 grid grid-cols-2 gap-1.5">
        {CLUE_ORDER.map((key, i) => (
          <ClueTile key={key} clueKey={key} text={byKey.get(key) ?? null} lockedText={`Al ${ordinal(i + 1)} fallo`} loading={loading} wide={key === "team"} />
        ))}
      </ol>
    </section>
  );
}

function ClueTile({ clueKey, text, lockedText, loading, wide }: { clueKey: ClueKey; text: string | null; lockedText: string; loading: boolean; wide: boolean }) {
  const open = text !== null;
  const Icon = CLUE_ICON[clueKey];
  return (
    <li
      className={cn("flex min-h-19 flex-col justify-between gap-1 px-3 py-2.5 ring-1 ring-inset", wide && "col-span-2", !open && "bg-slate-900/60 ring-slate-800")}
      style={open ? { background: `${TIRO_COLOR}14`, boxShadow: `inset 0 0 0 1px ${TIRO_COLOR}80` } : undefined}
    >
      <p className={cn("flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider", !open && "text-slate-500")} style={open ? { color: TIRO_COLOR } : undefined}>
        <Icon aria-hidden className="size-3.5 shrink-0" />
        {CLUE_LABEL[clueKey]}
      </p>
      {open ? (
        <p className="font-display text-lg font-extrabold uppercase leading-tight text-white animate-in fade-in zoom-in-95 duration-300 motion-reduce:animate-none">{text}</p>
      ) : (
        <p className={cn("flex items-center gap-1.5 text-sm text-slate-500", loading && "invisible")}>
          <Lock aria-hidden className="size-3.5 shrink-0" /> {lockedText}
        </p>
      )}
    </li>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Intentos

export function TiroGuesses({ guesses, pending }: { guesses: GuessRow[]; pending: PublicSuspect | null }) {
  // El último arriba, junto al buscador
  const rows = guesses.map((g, i) => ({ g, n: i + 1 })).reverse();
  return (
    <section aria-label="Tus intentos" className="border-t border-slate-800">
      <ol>
        {pending && (
          <GuessShell n={guesses.length + 1} suspect={pending}>
            <span className="h-5 w-12 animate-pulse bg-slate-800" />
          </GuessShell>
        )}
        {rows.map(({ g, n }) => (
          <GuessShell key={g.id} n={n} suspect={g} hit={g.hit}>
            {g.hit ? <Check aria-label="Es él" className="size-5 text-emerald-400" strokeWidth={3} /> : <X aria-label="No es" className="size-5 text-red-400" strokeWidth={3} />}
          </GuessShell>
        ))}
      </ol>
    </section>
  );
}

function GuessShell({ n, suspect, hit, children }: { n: number; suspect: PublicSuspect; hit?: boolean; children: ReactNode }) {
  return (
    <li className="flex items-center gap-2 border-b border-slate-800/70 px-4 py-2 last:border-0 md:px-8 animate-in fade-in duration-300 motion-reduce:animate-none">
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center font-display text-sm font-bold tabular-nums",
          hit ? "bg-emerald-500 text-slate-950" : "bg-slate-800 text-slate-300"
        )}
      >
        {n}
      </span>
      <TeamMark teamId={suspect.teamId} size={24} />
      <span className={cn("min-w-0 truncate text-base font-semibold", hit ? "text-white" : "text-slate-300 line-through decoration-red-400/60")}>{suspect.name}</span>
      <span className="shrink-0 font-display text-sm font-bold uppercase tracking-wide text-slate-500">{suspect.team}</span>
      <span className="ml-auto flex shrink-0 items-center">{children}</span>
    </li>
  );
}
