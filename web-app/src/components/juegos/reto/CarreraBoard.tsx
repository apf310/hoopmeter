"use client";

// El tablero del Reto los días de Carrera oculta (Tarea 8.17, sacado de la Carrera oculta de la Tarea 8.4): la carrera
// del jugador del día temporada a temporada, sin nombre ni equipos; las cinco pistas que se destapan con cada fallo; ver
// sus equipos por la mitad de los puntos (un toque lo prepara y otro lo confirma) y los intentos. Solo pinta lo que
// devuelve el servidor.
import Image from "next/image";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { m } from "framer-motion";
import { Check, ChevronRight, Globe, Hash, Lock, Ruler, Shirt, Trophy, Type, X, type LucideIcon } from "lucide-react";
import { careerTimeline, CLUE_LABEL, CLUE_ORDER, type CareerSuspect, type CareerTeam, type ClueKey, type GuessRow, type PublicSeason, type RevealedClue } from "@/lib/carrera";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { guessPoints, RETO_GAME_INFO } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { arcadeButton, arcadeKicker, arcadePanel } from "../arcade/ui";
import { teamText, TeamMark } from "../PlayerGuessInput";

/** Lo que dura el "toca otra vez" de ver los equipos. */
const ARM_MS = 4_000;
const CARRERA_COLOR = RETO_GAME_INFO.carrera.color;

const ONE_DECIMAL = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const decimal = (n: number | null) => (n === null ? "–" : ONE_DECIMAL.format(n));

/** "1.er", "2.º", "3.er"… */
const ordinal = (n: number) => `${n}.${n === 1 || n === 3 ? "er" : "º"}`;

/** La temporada en que más puntos hizo (la primera si empata). */
const peakOf = (seasons: readonly PublicSeason[]) =>
  seasons.reduce((best, s, i) => ((s.pts ?? -1) > (seasons[best]?.pts ?? -1) ? i : best), 0);

/** Sus equipos en orden, sin repetir el de la temporada anterior: SEA → OKC → GSW → BKN → PHX → HOU. */
export function teamPath(teams: readonly (readonly CareerTeam[])[]): CareerTeam[] {
  const out: CareerTeam[] = [];
  for (const list of teams) for (const t of list) if (out.at(-1)?.id !== t.id) out.push(t);
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// La carrera

/** Temporada a temporada: edad, equipo (escudo, o "?" mientras no se ven), partidos, puntos, rebotes y asistencias. */
export function CareerTable({ seasons, current, teams }: { seasons: PublicSeason[] | null; current: string | null; teams: CareerTeam[][] | null }) {
  const timeline = useMemo(() => (seasons ? careerTimeline(seasons) : []), [seasons]);
  const peak = seasons ? peakOf(seasons) : -1;
  const th = "px-1.5 py-2 text-right font-display text-xs font-semibold uppercase tracking-wider text-slate-400 first:pl-3 last:pr-3 md:first:pl-5 md:last:pr-5";
  const td = "px-1.5 py-1.5 text-right first:pl-3 last:pr-3 md:first:pl-5 md:last:pr-5";
  const first = seasons?.[0];
  return (
    <>
      <div className="flex items-baseline justify-between gap-3 px-3 pb-2 pt-3 md:px-5 md:pt-4">
        <h2 id="su-carrera" className={cn(arcadeKicker, "text-amber-300")}>
          Su carrera
        </h2>
        <p className="min-h-[1lh] truncate text-sm text-slate-300">
          {seasons && first && (
            <>
              {seasons.length} temporadas{first.age !== null && <> · debutó con {first.age} años</>}
            </>
          )}
        </p>
      </div>
      {!seasons ? (
        <div className="mx-3 mb-3 h-72 animate-pulse rounded-xl bg-slate-900/60 md:mx-5" aria-hidden />
      ) : (
        <table className="w-full text-sm tabular-nums text-slate-200">
          <thead className="border-b border-slate-800">
            <tr>
              <th scope="col" className={cn(th, "text-left")}>
                Temp.
              </th>
              <th scope="col" className={th}>
                Edad
              </th>
              <th scope="col" className={cn(th, "text-center")}>
                Equipo
              </th>
              <th scope="col" className={th}>
                PJ
              </th>
              <th scope="col" className={th}>
                PTS
              </th>
              <th scope="col" className={th}>
                REB
              </th>
              <th scope="col" className={th}>
                AST
              </th>
            </tr>
          </thead>
          <tbody>
            {timeline.map((entry) => {
              if (entry.kind === "gap") {
                return (
                  <tr key={`gap-${entry.from}`} className="border-b border-white/5 bg-slate-900/50">
                    <td colSpan={7} className="px-3 py-1.5 text-left text-slate-400 md:px-5">
                      {entry.from === entry.to ? entry.from : `${entry.from} a ${entry.to}`} · No jugó
                    </td>
                  </tr>
                );
              }
              const s = seasons[entry.index];
              const isOngoing = current !== null && entry.index === seasons.length - 1 && s.season === current;
              return (
                <tr key={s.season} className="border-b border-white/5 last:border-0">
                  <th scope="row" className={cn(td, "text-left font-normal text-slate-300")}>
                    {s.season}
                    {isOngoing && <span className="block font-display text-[0.65rem] font-bold uppercase leading-none tracking-wider text-orange-400">en curso</span>}
                  </th>
                  <td className={td}>{s.age ?? "–"}</td>
                  <td className={cn(td, "text-center")}>
                    <SeasonTeams teams={teams?.[entry.index] ?? null} />
                  </td>
                  <td className={td}>{s.gp ?? "–"}</td>
                  <td className={cn(td, "font-semibold text-white", entry.index === peak && "text-orange-400")}>{decimal(s.pts)}</td>
                  <td className={td}>{decimal(s.reb)}</td>
                  <td className={td}>{decimal(s.ast)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </>
  );
}

/** Los escudos de la temporada (dos con traspaso) o, mientras no se ven, un "?". */
function SeasonTeams({ teams }: { teams: CareerTeam[] | null }) {
  if (!teams) {
    return (
      <span aria-label="Equipo oculto" className="inline-flex size-6 items-center justify-center bg-slate-800/80 font-display text-sm font-bold text-slate-500 align-middle">
        ?
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center gap-0.5 align-middle">
      {teams.map((t) => (
        <Image
          key={t.id}
          src={teamLogoUrl(t.id)}
          alt={t.abbr}
          title={t.abbr}
          width={24}
          height={24}
          unoptimized
          className="size-6 shrink-0 animate-in fade-in zoom-in-75 duration-300 motion-reduce:animate-none"
        />
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Pistas

const CLUE_ICON: Record<ClueKey, LucideIcon> = { body: Ruler, country: Globe, draft: Hash, honours: Trophy, initials: Type };

type TeamsOfferProps = { used: number; shown: boolean; disabled: boolean; loading: boolean; onConfirm: () => void };

/**
 * Lo que sabes: las cinco pistas (una más con cada fallo) y, como sexta ficha, ver sus equipos por la mitad de los
 * puntos. Las destapadas, en el color del juego; las que faltan, con candado y cuándo llegan. `animateFrom`: pistas que
 * ya había al abrir la partida (esas no se voltean, solo las nuevas).
 */
export function CarreraClues({
  clues,
  loading,
  teams,
  offer,
  animateFrom,
}: {
  clues: RevealedClue[];
  loading: boolean;
  teams: CareerTeam[][] | null;
  offer: TeamsOfferProps | null;
  animateFrom: number;
}) {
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
          <ClueTile key={key} icon={CLUE_ICON[key]} label={CLUE_LABEL[key]} text={byKey.get(key) ?? null} lockedText={`Al ${ordinal(i + 1)} fallo`} loading={loading} fresh={i >= animateFrom} />
        ))}
        <li className="contents">
          {/* Tras cada intento cambia lo que vale: el "toca otra vez" vuelve a empezar */}
          <TeamsTile key={offer?.used ?? -1} teams={teams} offer={offer} />
        </li>
      </ol>
    </section>
  );
}

function ClueTile({ icon: Icon, label, text, lockedText, loading, fresh }: { icon: LucideIcon; label: string; text: string | null; lockedText: string; loading: boolean; fresh: boolean }) {
  const open = text !== null;
  return (
    <m.li
      // Al destaparse, la carta se da la vuelta con un muelle (la clave cambia: se monta de nuevo ya abierta)
      key={open ? "open" : "locked"}
      initial={open && fresh ? { rotateY: -110, scale: 0.85 } : false}
      animate={{ rotateY: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 15 }}
      className={cn(
        "flex min-h-19 flex-col justify-between gap-1 rounded-xl border-2 px-3 py-2.5",
        open ? "shadow-[inset_0_1px_0_rgb(255_255_255/0.18),0_3px_0_rgb(0_0_0/0.45)]" : "arcade-well border-transparent"
      )}
      style={open ? { borderColor: `${CARRERA_COLOR}aa`, background: `linear-gradient(180deg, ${CARRERA_COLOR}38 0%, ${CARRERA_COLOR}12 100%)` } : undefined}
    >
      <p className={cn("flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider", !open && "text-slate-500")} style={open ? { color: CARRERA_COLOR } : undefined}>
        <Icon aria-hidden className="size-3.5 shrink-0" />
        {label}
      </p>
      {open ? (
        <p className="arcade-text font-display text-lg font-extrabold uppercase leading-tight text-white">{text}</p>
      ) : (
        <p className={cn("flex items-center gap-1.5 text-sm text-slate-500", loading && "invisible")}>
          <Lock aria-hidden className="size-3.5 shrink-0" /> {lockedText}
        </p>
      )}
    </m.li>
  );
}

/** La sexta ficha: ver sus equipos (un toque lo prepara y otro lo confirma) o, ya vistos, su camino en escudos. */
function TeamsTile({ teams, offer }: { teams: CareerTeam[][] | null; offer: TeamsOfferProps | null }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), ARM_MS);
    return () => clearTimeout(timer);
  }, [armed]);
  if (teams) {
    const path = teamPath(teams);
    return (
      <div className="col-span-2 flex flex-col gap-1.5 rounded-xl border-2 border-amber-400/60 bg-gradient-to-b from-amber-400/20 to-amber-400/5 px-3 py-2.5">
        <p className="flex items-center gap-1.5 font-display text-xs font-bold uppercase tracking-wider text-amber-300">
          <Shirt aria-hidden className="size-3.5 shrink-0" />
          Sus equipos{offer?.shown && " · la mitad de puntos"}
        </p>
        <p className="flex flex-wrap items-center gap-x-1 gap-y-1" aria-label={path.map((t) => t.abbr).join(", ")}>
          {path.map((t, i) => (
            <span key={`${t.id}-${i}`} className="inline-flex items-center gap-1">
              {i > 0 && <ChevronRight aria-hidden className="size-3.5 text-slate-500" />}
              <Image src={teamLogoUrl(t.id)} alt="" title={t.abbr} width={32} height={32} unoptimized className="size-8 animate-in fade-in zoom-in-75 duration-300 motion-reduce:animate-none" />
            </span>
          ))}
        </p>
      </div>
    );
  }
  if (!offer) return null;
  // Lo que vale acertar en el intento que toca, con y sin los equipos (la escala del Reto)
  const now = guessPoints(offer.used + 1, true);
  const half = guessPoints(offer.used + 1, true, true);
  return (
    <button
      type="button"
      disabled={offer.disabled}
      onClick={() => {
        if (!armed) return setArmed(true);
        setArmed(false);
        offer.onConfirm();
      }}
      className={cn(arcadeButton({ tone: armed ? "gold" : "slate", size: "md" }), "col-span-2 h-auto min-h-14 justify-start py-2 text-left normal-case")}
    >
      <Shirt aria-hidden className={cn("size-5 shrink-0", !armed && "text-amber-300")} />
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-extrabold uppercase leading-tight">
          {offer.loading ? "Destapando…" : armed ? "Toca otra vez para verlos" : "Ver sus equipos"}
        </span>
        <span className="block font-sans text-sm font-medium tracking-normal opacity-85">
          Desde ahí, la mitad: +{half} en vez de +{now}
        </span>
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------------------------------------
// Intentos

/** `animateFrom`: intentos que ya había al abrir la partida (esos entran quietos). */
export function CarreraGuesses({ guesses, pending, animateFrom }: { guesses: GuessRow[]; pending: CareerSuspect | null; animateFrom: number }) {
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

function GuessShell({ n, suspect, hit, fresh = false, children }: { n: number; suspect: CareerSuspect; hit?: boolean; fresh?: boolean; children: ReactNode }) {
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
      <span className="shrink-0 font-display text-sm font-bold uppercase tracking-wide text-slate-500">{teamText(suspect)}</span>
      <span className="ml-auto flex shrink-0 items-center">{children}</span>
    </m.li>
  );
}
