"use client";

// El tablero del Reto los días de mapa de tiro (Tarea 8.13, sacado de Tiro Ciego, Tarea 8.11): el mapa de esta temporada
// (sin la última jornada empezada), las pistas que se destapan con cada fallo y los intentos. Solo pinta lo que devuelve
// el servidor. Rediseño arcade: cada pista nueva se voltea con un muelle.
import type { ReactNode } from "react";
import { m } from "framer-motion";
import { Banknote, Cake, Check, Compass, Lock, PersonStanding, Shield, X, type LucideIcon } from "lucide-react";
import { formatDayMonth } from "@/lib/game-day";
import { CLUE_LABEL, CLUE_ORDER, TIRO_COLOR, type ClueKey, type GuessRow, type RevealedClue, type ShotMap } from "@/lib/tiro-ciego";
import type { PublicSuspect } from "@/lib/adivina";
import { cn } from "@/lib/utils";
import { arcadeKicker, arcadePanel } from "../arcade/ui";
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
    <div className="px-3 pb-4 pt-3 md:px-5 md:pt-4">
      <h2 id="su-mapa" className={cn(arcadeKicker, "text-sky-300")}>
        Su mapa de tiro{map && <> · {mapPeriod(map)}</>}
      </h2>
      {/* Mismo hueco antes de llegar el mapa: nada salta */}
      <div className="mx-auto mt-3 aspect-[500/404.5] w-full max-w-xl">
        {map ? <ShotHexMap bins={map.bins} attempts={map.attempts} /> : <div className="size-full animate-pulse rounded-xl bg-slate-900/60" aria-hidden />}
      </div>
      <dl className="mx-auto mt-3 grid max-w-xl grid-cols-3 gap-1.5">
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
    <div className="arcade-well rounded-xl px-3 py-2">
      <dt className="font-display text-[0.7rem] font-bold uppercase tracking-wider text-slate-300">{label}</dt>
      <dd className={cn("arcade-text font-display text-2xl font-extrabold leading-tight text-white tabular-nums", value === null && "invisible")}>{value ?? "0"}</dd>
      <dd className={cn("text-xs text-slate-400", note === null && "invisible")}>{note ?? "–"}</dd>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Pistas

const CLUE_ICON: Record<ClueKey, LucideIcon> = { conf: Compass, pos: PersonStanding, age: Cake, salary: Banknote, team: Shield };

/**
 * Lo que sabes: las cinco pistas, una más con cada fallo. Las destapadas, en el color del reto; las que faltan, con
 * candado. `animateFrom`: pistas que ya había al abrir la partida (esas no se voltean, solo las nuevas).
 */
export function ClueGrid({ clues, loading, animateFrom }: { clues: RevealedClue[]; loading: boolean; animateFrom: number }) {
  const byKey = new Map(clues.map((c) => [c.key, c.text]));
  return (
    <section aria-labelledby="pistas" className="px-3 pb-3 pt-3 md:px-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="pistas" className="arcade-title font-display text-2xl font-extrabold uppercase leading-none text-white md:text-3xl">
          Pistas
        </h2>
        <p className="text-sm text-slate-300">Una más con cada fallo</p>
      </div>
      <ol className="mt-3 grid grid-cols-2 gap-2" style={{ perspective: 700 }}>
        {CLUE_ORDER.map((key, i) => (
          <ClueTile key={key} clueKey={key} text={byKey.get(key) ?? null} lockedText={`Al ${ordinal(i + 1)} fallo`} loading={loading} wide={key === "team"} fresh={i >= animateFrom} />
        ))}
      </ol>
    </section>
  );
}

function ClueTile({ clueKey, text, lockedText, loading, wide, fresh }: { clueKey: ClueKey; text: string | null; lockedText: string; loading: boolean; wide: boolean; fresh: boolean }) {
  const open = text !== null;
  const Icon = CLUE_ICON[clueKey];
  return (
    <m.li
      // Al destaparse, la carta se da la vuelta con un muelle (la clave cambia: se monta de nuevo ya abierta)
      key={open ? "open" : "locked"}
      initial={open && fresh ? { rotateY: -110, scale: 0.85 } : false}
      animate={{ rotateY: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 15 }}
      className={cn(
        "flex min-h-19 flex-col justify-between gap-1 rounded-xl border-2 px-3 py-2.5",
        wide && "col-span-2",
        open ? "shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_3px_0_rgb(0_0_0/0.45)]" : "arcade-well border-transparent"
      )}
      style={open ? { borderColor: `${TIRO_COLOR}aa`, background: `linear-gradient(180deg, ${TIRO_COLOR}38 0%, ${TIRO_COLOR}12 100%)` } : undefined}
    >
      <p className={cn("flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider", !open && "text-slate-500")} style={open ? { color: TIRO_COLOR } : undefined}>
        <Icon aria-hidden className="size-3.5 shrink-0" />
        {CLUE_LABEL[clueKey]}
      </p>
      {open ? (
        <p className="arcade-text font-display text-xl font-extrabold uppercase leading-tight text-white">{text}</p>
      ) : (
        <p className={cn("flex items-center gap-1.5 text-sm text-slate-500", loading && "invisible")}>
          <Lock aria-hidden className="size-3.5 shrink-0" /> {lockedText}
        </p>
      )}
    </m.li>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Intentos

/** `animateFrom`: intentos que ya había al abrir la partida (esos entran quietos). */
export function TiroGuesses({ guesses, pending, animateFrom }: { guesses: GuessRow[]; pending: PublicSuspect | null; animateFrom: number }) {
  // El último arriba, junto al buscador
  const rows = guesses.map((g, i) => ({ g, n: i + 1 })).reverse();
  return (
    <section aria-label="Tus intentos" className={arcadePanel({ tone: "slate" })}>
      <ol>
        {pending && (
          <GuessShell n={guesses.length + 1} suspect={pending}>
            <span className="arcade-well h-5 w-12 animate-pulse rounded-md" />
          </GuessShell>
        )}
        {rows.map(({ g, n }) => (
          <GuessShell key={g.id} n={n} suspect={g} hit={g.hit} fresh={n > animateFrom}>
            {g.hit ? <Check aria-label="Es él" className="size-5 text-emerald-400" strokeWidth={3} /> : <X aria-label="No es" className="size-5 text-red-400" strokeWidth={3} />}
          </GuessShell>
        ))}
      </ol>
    </section>
  );
}

function GuessShell({ n, suspect, hit, fresh = false, children }: { n: number; suspect: PublicSuspect; hit?: boolean; fresh?: boolean; children: ReactNode }) {
  return (
    <m.li
      initial={fresh ? { x: -24, opacity: 0 } : false}
      animate={{ x: 0, opacity: 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 22 }}
      className="flex items-center gap-2 border-b border-white/5 px-3 py-2.5 last:border-0"
    >
      <span
        className={cn(
          "arcade-text flex size-6 shrink-0 items-center justify-center rounded-md border font-display text-sm font-extrabold tabular-nums text-white",
          hit ? "border-emerald-900 bg-gradient-to-b from-emerald-300 to-emerald-600" : "border-slate-950 bg-gradient-to-b from-slate-500 to-slate-700"
        )}
      >
        {n}
      </span>
      <TeamMark teamId={suspect.teamId} size={24} />
      <span className={cn("min-w-0 truncate text-base font-semibold", hit ? "text-white" : "text-slate-300 line-through decoration-red-400/60")}>{suspect.name}</span>
      <span className="shrink-0 font-display text-sm font-bold uppercase tracking-wide text-slate-500">{suspect.team}</span>
      <span className="ml-auto flex shrink-0 items-center">{children}</span>
    </m.li>
  );
}
