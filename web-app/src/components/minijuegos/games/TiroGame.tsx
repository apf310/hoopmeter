"use client";

// Tiro Ciego del portal (Tarea 8B.2; antes Tarea 8.11): el mapa de tiro de un jugador de esta temporada (sin la última
// jornada empezada: igual en los tres niveles), las pistas (la conferencia y una más con cada fallo) y 3 vidas para toda
// la partida. Cada acierto suma 1 y carga el siguiente. Solo pinta lo que devuelve el servidor.
import { useMemo, useState } from "react";
import type { PublicSuspect } from "@/lib/adivina";
import { formatDayMonth } from "@/lib/game-day";
import type { Minigame } from "@/lib/minijuegos";
import { CLUE_LABEL, CLUE_ORDER, FREE_CLUES, LIVES, salaryText, TIRO_COLOR, type ClueKey, type RevealedClue, type ShotMap, type TiroView } from "@/lib/tiro-ciego";
import { cn } from "@/lib/utils";
import { GameFrame, Lives, RunOver } from "../GameFrame";
import { PlayerSearch } from "../PlayerSearch";
import { ShotHexLegend, ShotHexMap } from "../ShotHexMap";
import { pxPanel } from "../ui";
import { useMinigameRun, usePlayerList } from "../use-run";
import { BoardTitle, Caught, Escaped, GuessList, ordinal } from "./shared";

const PCT = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 1, minimumFractionDigits: 1 });
const pct = (made: number, attempts: number) => (attempts > 0 ? `${PCT.format((made / attempts) * 100)} %` : "–");

/** "2026-27 hasta el 30 nov" o "2025-26 completa". */
const mapPeriod = (map: ShotMap) => (map.through ? `${map.season} hasta el ${formatDayMonth(map.through, "short")}` : `${map.season} completa`);

export function TiroGame({ game }: { game: Minigame }) {
  const run = useMinigameRun<TiroView>(game, { autoStart: true, resultOf: (v) => ({ score: v.score }), movesOf: (v) => v.moves });
  const { view } = run;
  const { list } = usePlayerList<PublicSuspect>(game, view?.day ?? null);
  const [pending, setPending] = useState<PublicSuspect | null>(null);
  const said = useMemo(() => new Set(view?.guesses.map((g) => g.id) ?? []), [view]);
  const finished = view?.finished ?? false;

  const guess = async (suspect: PublicSuspect) => {
    if (!view || finished) return;
    setPending(suspect);
    await run.move({ action: "guess", index: view.moves, player: suspect.id });
    setPending(null);
  };

  const answer = view?.answer;
  return (
    <GameFrame
      game={game}
      hud={[
        { label: "Racha", value: view?.score ?? 0, tone: "orange" },
        { label: "Vidas", value: <Lives left={view?.lives ?? LIVES} total={LIVES} /> },
      ]}
      over={
        view?.finished ? (
          <RunOver game={game} result={{ score: view.score }} record={run.record} top={run.top} starting={run.phase === "loading"} onAgain={run.start}>
            {answer && <Escaped player={answer} note={`${answer.profile.team} · ${salaryText(answer.profile.salary, answer.profile.salaryApprox)}`} />}
          </RunOver>
        ) : null
      }
      failure={run.phase === "failed" ? run.error : null}
      onRetry={run.start}
      saves={run.saves}
    >
      <div className="grid gap-4 md:grid-cols-[minmax(0,6fr)_minmax(0,5fr)] md:items-start">
        <MapPanel map={view?.map ?? null} />
        <div className="flex min-w-0 flex-col gap-3">
          {view && !finished && view.previous && view.guesses.length === 0 && <Caught player={view.previous} />}
          {!finished && (
            <div className={pxPanel("p-3 md:p-4")}>
              <PlayerSearch
                options={list}
                said={said}
                pending={pending !== null || run.pending}
                disabled={!view}
                onPick={guess}
                notice={run.notice}
                placeholder="Escribe un nombre…"
                hint="Cada fallo te quita una vida y te da otra pista."
                nothing="Nadie con ese nombre entre los que pueden salir."
              />
            </div>
          )}
          <ClueGrid key={view ? view.moves - view.guesses.length : -1} clues={view?.clues ?? []} loading={!view} />
          {view && <GuessList guesses={view.guesses} pending={pending} first={view.moves - view.guesses.length} seen={run.seen} />}
        </div>
      </div>
    </GameFrame>
  );
}

function MapPanel({ map }: { map: ShotMap | null }) {
  return (
    <section aria-labelledby="su-mapa" className={pxPanel("p-3 md:p-4")}>
      <BoardTitle id="su-mapa" detail={map ? mapPeriod(map) : null}>
        Su mapa de tiro
      </BoardTitle>
      {/* Mismo hueco antes de llegar el mapa: nada salta */}
      <div className="mx-auto mt-3 aspect-[500/404.5] w-full max-w-xl">
        {map ? <ShotHexMap bins={map.bins} attempts={map.attempts} /> : <div className="size-full animate-pulse bg-px-row" aria-hidden />}
      </div>
      <dl className="mx-auto mt-3 grid max-w-xl grid-cols-3 gap-2">
        <Stat label="Tiros" value={map ? String(map.attempts) : null} note={map ? `${map.games} partidos` : null} />
        <Stat label="Acierto" value={map ? pct(map.made, map.attempts) : null} note={map ? `${map.made} dentro` : null} />
        <Stat label="Triples" value={map ? pct(map.madeThrees, map.threes) : null} note={map ? `${map.madeThrees} de ${map.threes}` : null} />
      </dl>
      <div className="mt-3">
        <ShotHexLegend />
      </div>
    </section>
  );
}

function Stat({ label, value, note }: { label: string; value: string | null; note: string | null }) {
  return (
    <div className="border-2 border-px-line bg-px-bg px-2.5 py-2">
      <dt className="font-pixel text-[10px] uppercase text-px-mute">{label}</dt>
      <dd className={cn("font-score text-xl font-bold leading-tight tabular-nums", value === null && "invisible")}>{value ?? "0"}</dd>
      <dd className={cn("text-xs text-px-mute", note === null && "invisible")}>{note ?? "–"}</dd>
    </div>
  );
}

/** Las cinco pistas: la conferencia de salida y una más con cada fallo. Las que faltan, con candado y cuándo llegan. */
function ClueGrid({ clues, loading }: { clues: RevealedClue[]; loading: boolean }) {
  const byKey = new Map(clues.map((c) => [c.key, c.text]));
  return (
    <section aria-labelledby="pistas" className={pxPanel("p-3 md:p-4")}>
      <BoardTitle id="pistas" detail="Una más con cada fallo">
        Pistas
      </BoardTitle>
      <ol className="mt-2.5 grid grid-cols-2 gap-2">
        {CLUE_ORDER.map((key, i) => (
          <ClueTile key={key} clueKey={key} text={byKey.get(key) ?? null} lockedText={`Al ${ordinal(i - FREE_CLUES + 1)} fallo`} loading={loading} wide={key === "team"} />
        ))}
      </ol>
    </section>
  );
}

function ClueTile({ clueKey, text, lockedText, loading, wide }: { clueKey: ClueKey; text: string | null; lockedText: string; loading: boolean; wide: boolean }) {
  const open = text !== null;
  return (
    <li
      className={cn(
        "flex min-h-16 flex-col justify-between gap-1 border-2 px-2.5 py-2",
        wide && "col-span-2",
        open ? "animate-in zoom-in-95 bg-px-bg shadow-[3px_3px_0_#000] duration-200 motion-reduce:animate-none" : "border-dashed border-px-line"
      )}
      style={open ? { borderColor: TIRO_COLOR } : undefined}
    >
      <p className={cn("font-pixel text-[10px] uppercase", !open && "text-px-mute")} style={open ? { color: TIRO_COLOR } : undefined}>
        {CLUE_LABEL[clueKey]}
      </p>
      {open ? (
        <p className="text-[17px] font-bold uppercase leading-tight">{text}</p>
      ) : (
        <p className={cn("font-score text-xs text-px-mute", loading && "invisible")}>▣ {lockedText}</p>
      )}
    </li>
  );
}
