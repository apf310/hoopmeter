"use client";

// Carrera oculta del portal (Tarea 8B.2; antes Tarea 8.4): la carrera de un jugador temporada a temporada, sin nombre ni
// equipos; una pista más con cada fallo y, si hace falta, ver sus equipos a cambio de un intento. Fallar uno acaba la
// partida. Solo pinta lo que devuelve el servidor.
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { careerTimeline, CLUE_LABEL, CLUE_ORDER, MAX_MOVES, type CareerSuspect, type CareerTeam, type CarreraView, type PublicSeason, type RevealedClue } from "@/lib/carrera";
import type { Minigame } from "@/lib/minijuegos";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { cn } from "@/lib/utils";
import { GameFrame, RunOver } from "../GameFrame";
import { PlayerSearch } from "../PlayerSearch";
import { pxButton, pxPanel } from "../ui";
import { useMinigameRun, usePlayerList } from "../use-run";
import { BoardTitle, Caught, Escaped, GuessList, ordinal, Pips } from "./shared";

/** Lo que dura el "toca otra vez" de ver los equipos. */
const ARM_MS = 4_000;
const CARRERA_COLOR = "#fbbf24";

const ONE_DECIMAL = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const decimal = (n: number | null) => (n === null ? "–" : ONE_DECIMAL.format(n));

/** La temporada en que más puntos hizo (la primera si empata). */
const peakOf = (seasons: readonly PublicSeason[]) => seasons.reduce((best, s, i) => ((s.pts ?? -1) > (seasons[best]?.pts ?? -1) ? i : best), 0);

/** Sus equipos en orden, sin repetir el de la temporada anterior: SEA → OKC → GSW → BKN → PHX → HOU. */
function teamPath(teams: readonly (readonly CareerTeam[])[]): CareerTeam[] {
  const out: CareerTeam[] = [];
  for (const list of teams) for (const t of list) if (out.at(-1)?.id !== t.id) out.push(t);
  return out;
}

export function CarreraGame({ game }: { game: Minigame }) {
  const run = useMinigameRun<CarreraView>(game, { autoStart: true, resultOf: (v) => ({ score: v.score }), movesOf: (v) => v.moves });
  const { view } = run;
  const { list } = usePlayerList<CareerSuspect>(game, view?.day ?? null);
  const [pending, setPending] = useState<CareerSuspect | null>(null);
  const [revealing, setRevealing] = useState(false);
  const said = useMemo(() => new Set(view?.guesses.map((g) => g.id) ?? []), [view]);
  const finished = view?.finished ?? false;

  const guess = async (suspect: CareerSuspect) => {
    if (!view || finished) return;
    setPending(suspect);
    await run.move({ action: "guess", index: view.moves, player: suspect.id });
    setPending(null);
  };

  const showTeams = async () => {
    if (!view || finished) return;
    setRevealing(true);
    await run.move({ action: "teams", index: view.moves });
    setRevealing(false);
  };

  const playerKey = view ? view.moves - view.guesses.length - (view.withTeams ? 1 : 0) : -1;
  return (
    <GameFrame
      game={game}
      hud={[
        { label: "Racha", value: view?.score ?? 0, tone: "orange" },
        { label: "Intentos", value: view ? <Pips left={view.left} total={MAX_MOVES} /> : " " },
      ]}
      over={
        view?.finished ? (
          <RunOver game={game} result={{ score: view.score }} record={run.record} top={run.top} starting={run.phase === "loading"} onAgain={run.start}>
            {view.answer && <Escaped player={view.answer} />}
          </RunOver>
        ) : null
      }
      failure={run.phase === "failed" ? run.error : null}
      onRetry={run.start}
      saves={run.saves}
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-start">
        <section aria-labelledby="su-carrera" className={pxPanel("overflow-hidden")}>
          <CareerTable seasons={view?.seasons ?? null} current={view?.current ?? null} teams={view?.teams ?? null} />
        </section>
        <div className="flex min-w-0 flex-col gap-3">
          {view && !finished && view.previous && view.guesses.length === 0 && !view.withTeams && <Caught player={view.previous} />}
          {!finished && (
            <div className={pxPanel("p-3 md:p-4")}>
              <PlayerSearch
                options={list}
                said={said}
                pending={pending !== null || revealing || run.pending}
                disabled={!view}
                onPick={guess}
                notice={run.notice}
                placeholder="Escribe un nombre…"
                hint="Activos y retirados. Cada fallo destapa una pista."
                nothing="Nadie con ese nombre: prueba con el apellido."
              />
            </div>
          )}
          <Clues
            key={playerKey}
            clues={view?.clues ?? []}
            loading={!view}
            teams={view?.teams ?? null}
            offer={
              view && !finished && !view.withTeams
                ? { left: view.left, loading: revealing, disabled: revealing || pending !== null || run.pending || view.left <= 1, onConfirm: showTeams }
                : null
            }
          />
          {view && <GuessList guesses={view.guesses} pending={pending} first={view.moves - view.guesses.length} seen={run.seen} />}
        </div>
      </div>
    </GameFrame>
  );
}

/** Temporada a temporada: edad, equipo (escudo, o "?" mientras no se ven), partidos, puntos, rebotes y asistencias. */
function CareerTable({ seasons, current, teams }: { seasons: PublicSeason[] | null; current: string | null; teams: CareerTeam[][] | null }) {
  const timeline = useMemo(() => (seasons ? careerTimeline(seasons) : []), [seasons]);
  const peak = seasons ? peakOf(seasons) : -1;
  const th = "px-1.5 py-2 text-right font-pixel text-[10px] font-normal uppercase text-px-mute first:pl-3 last:pr-3 md:first:pl-4 md:last:pr-4";
  const td = "px-1.5 py-1.5 text-right first:pl-3 last:pr-3 md:first:pl-4 md:last:pr-4";
  return (
    <>
      <div className="px-3 pb-2 pt-3 md:px-4 md:pt-4">
        <BoardTitle id="su-carrera" detail={seasons ? `${seasons.length} temporadas` : null}>
          Su carrera
        </BoardTitle>
      </div>
      {!seasons ? (
        <div className="mx-3 mb-3 h-72 animate-pulse bg-px-row md:mx-4" aria-hidden />
      ) : (
        <table className="w-full font-score text-[13px] tabular-nums md:text-sm">
          <thead className="border-y-2 border-px-line bg-px-bg">
            <tr>
              <th scope="col" className={cn(th, "text-left")}>
                Temp.
              </th>
              <th scope="col" className={th}>
                Edad
              </th>
              <th scope="col" className={cn(th, "text-center")}>
                Eq.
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
                  <tr key={`gap-${entry.from}`} className="border-b-2 border-px-bg bg-px-bg/60">
                    <td colSpan={7} className="px-3 py-1.5 text-left text-px-mute md:px-4">
                      {entry.from === entry.to ? entry.from : `${entry.from} a ${entry.to}`} · No jugó
                    </td>
                  </tr>
                );
              }
              const s = seasons[entry.index];
              const ongoing = current !== null && entry.index === seasons.length - 1 && s.season === current;
              return (
                <tr key={s.season} className="border-b-2 border-px-bg last:border-b-0">
                  <th scope="row" className={cn(td, "text-left font-normal text-px-mute")}>
                    {s.season}
                    {ongoing && <span className="block font-pixel text-[9px] leading-none text-px-orange">EN CURSO</span>}
                  </th>
                  <td className={td}>{s.age ?? "–"}</td>
                  <td className={cn(td, "text-center")}>
                    <SeasonTeams teams={teams?.[entry.index] ?? null} />
                  </td>
                  <td className={td}>{s.gp ?? "–"}</td>
                  <td className={cn(td, "font-bold", entry.index === peak ? "text-px-orange" : "text-px-ink")}>{decimal(s.pts)}</td>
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
      <span aria-label="Equipo oculto" className="inline-grid size-6 place-items-center border-2 border-px-line bg-px-bg align-middle font-pixel text-[11px] text-px-mute">
        ?
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center gap-0.5 align-middle">
      {teams.map((t) => (
        <Image key={t.id} src={teamLogoUrl(t.id)} alt={t.abbr} title={t.abbr} width={24} height={24} unoptimized className="size-6 shrink-0 animate-in zoom-in-75 duration-200 motion-reduce:animate-none" />
      ))}
    </span>
  );
}

type TeamsOffer = { left: number; loading: boolean; disabled: boolean; onConfirm: () => void };

/** Las cinco pistas (una más con cada fallo) y, como sexta ficha, ver sus equipos a cambio de un intento. */
function Clues({ clues, loading, teams, offer }: { clues: RevealedClue[]; loading: boolean; teams: CareerTeam[][] | null; offer: TeamsOffer | null }) {
  const byKey = new Map(clues.map((c) => [c.key, c.text]));
  return (
    <section aria-labelledby="pistas" className={pxPanel("p-3 md:p-4")}>
      <BoardTitle id="pistas" detail="Una más con cada fallo">
        Pistas
      </BoardTitle>
      <ol className="mt-2.5 grid grid-cols-2 gap-2">
        {CLUE_ORDER.map((key, i) => {
          const text = byKey.get(key) ?? null;
          return (
            <li
              key={key}
              aria-label={CLUE_LABEL[key]}
              className={cn(
                "flex min-h-16 flex-col justify-between gap-1 border-2 px-2.5 py-2",
                text !== null ? "animate-in zoom-in-95 bg-px-bg shadow-[3px_3px_0_#000] duration-200 motion-reduce:animate-none" : "border-dashed border-px-line"
              )}
              style={text !== null ? { borderColor: CARRERA_COLOR } : undefined}
            >
              <p className={cn("font-pixel text-[10px] uppercase", text === null && "text-px-mute")} style={text !== null ? { color: CARRERA_COLOR } : undefined}>
                {CLUE_LABEL[key]}
              </p>
              {text !== null ? (
                <p className="text-[15px] font-bold uppercase leading-tight">{text}</p>
              ) : (
                <p className={cn("font-score text-xs text-px-mute", loading && "invisible")}>▣ Al {ordinal(i + 1)} fallo</p>
              )}
            </li>
          );
        })}
        <li className="contents">
          <TeamsTile teams={teams} offer={offer} />
        </li>
      </ol>
    </section>
  );
}

/** Ver sus equipos (un toque lo prepara y otro lo confirma) o, ya vistos, su camino en escudos. */
function TeamsTile({ teams, offer }: { teams: CareerTeam[][] | null; offer: TeamsOffer | null }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const timer = setTimeout(() => setArmed(false), ARM_MS);
    return () => clearTimeout(timer);
  }, [armed]);
  if (teams) {
    const path = teamPath(teams);
    return (
      <div className="col-span-2 flex flex-col gap-1.5 border-2 bg-px-bg px-2.5 py-2 shadow-[3px_3px_0_#000]" style={{ borderColor: CARRERA_COLOR }}>
        <p className="font-pixel text-[10px] uppercase" style={{ color: CARRERA_COLOR }}>
          Sus equipos
        </p>
        <p className="flex flex-wrap items-center gap-1" aria-label={path.map((t) => t.abbr).join(", ")}>
          {path.map((t, i) => (
            <span key={`${t.id}-${i}`} className="inline-flex items-center gap-1">
              {i > 0 && <span aria-hidden className="font-score text-xs text-px-mute">›</span>}
              <Image src={teamLogoUrl(t.id)} alt="" title={t.abbr} width={32} height={32} unoptimized className="size-8 animate-in zoom-in-75 duration-200 motion-reduce:animate-none" />
            </span>
          ))}
        </p>
      </div>
    );
  }
  if (!offer) return null;
  const last = offer.left <= 1;
  return (
    <button
      type="button"
      disabled={offer.disabled}
      onClick={() => {
        if (!armed) return setArmed(true);
        setArmed(false);
        offer.onConfirm();
      }}
      className={cn(pxButton({ active: armed }), "col-span-2 h-auto min-h-14 flex-col items-start justify-center gap-0.5 px-3 py-2 text-left disabled:opacity-50")}
    >
      <span className="font-pixel text-[13px] font-bold">{offer.loading ? "DESTAPANDO…" : armed ? "TOCA OTRA VEZ PARA VERLOS" : "VER SUS EQUIPOS"}</span>
      <span className="text-[13px] font-medium opacity-85">{last ? "Te queda un intento: úsalo para decir un jugador." : "Gasta uno de tus intentos con este jugador."}</span>
    </button>
  );
}
