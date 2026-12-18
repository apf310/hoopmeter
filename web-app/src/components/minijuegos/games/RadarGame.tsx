"use client";

// El Radar del portal (Tarea 8B.2; antes Adivina el jugador, Tarea 8.3): el radar de un jugador, sus intentos con las cinco
// pistas y, al acertarlo, el siguiente. Fallar uno acaba la partida. Solo pinta lo que devuelve el servidor.
import { useMemo, useState, type ReactNode } from "react";
import { CLUE_LABEL, CLUE_ORDER, clueText, MAX_GUESSES, NEAR, type Clue, type ClueKey, type GuessRow, type PublicSuspect, type RadarView } from "@/lib/adivina";
import type { Minigame } from "@/lib/minijuegos";
import { cn } from "@/lib/utils";
import { GameFrame, RunOver } from "../GameFrame";
import { PlayerSearch, TeamMark } from "../PlayerSearch";
import { RadarHuella } from "../RadarHuella";
import { pxPanel } from "../ui";
import { useMinigameRun, usePlayerList } from "../use-run";
import { AttemptNumber, BoardTitle, Caught, Escaped, Pips } from "./shared";

export function RadarGame({ game }: { game: Minigame }) {
  const run = useMinigameRun<RadarView>(game, { autoStart: true, resultOf: (v) => ({ score: v.score }), movesOf: (v) => v.moves });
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

  return (
    <GameFrame
      game={game}
      hud={[
        { label: "Racha", value: view?.score ?? 0, tone: "orange" },
        { label: "Intentos", value: view ? <Pips left={view.left} total={MAX_GUESSES} /> : " " },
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
      <div className="grid gap-4 md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-start">
        <section aria-labelledby="su-radar" className={pxPanel("p-3 md:p-4")}>
          <BoardTitle id="su-radar" detail={view ? `Temporada ${view.season}` : null}>
            Su radar
          </BoardTitle>
          <div className="mx-auto mt-2 aspect-[400/312] w-full max-w-md">
            {view?.radar ? <RadarHuella key={view.moves - view.guesses.length} radar={view.radar} /> : <div className="size-full animate-pulse bg-px-row" aria-hidden />}
          </div>
          <p className="text-center text-xs text-px-mute">De 40 a 99 frente a la rotación · discontinua: la mitad de la liga</p>
        </section>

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
                hint={`Tienes ${MAX_GUESSES} intentos con cada jugador. Cada pista te acerca.`}
                nothing="Nadie con ese nombre entre los que pueden salir."
              />
            </div>
          )}
          {view && (view.guesses.length > 0 || pending) && <RadarGuesses guesses={view.guesses} pending={pending} first={view.moves - view.guesses.length} seen={run.seen} />}
          <RadarLegend />
        </div>
      </div>
    </GameFrame>
  );
}

function RadarGuesses({ guesses, pending, first, seen }: { guesses: GuessRow[]; pending: PublicSuspect | null; first: number; seen: number }) {
  const rows = guesses.map((g, i) => ({ g, n: i + 1, fresh: first + i >= seen })).reverse();
  return (
    <section aria-label="Tus intentos con este jugador" className={pxPanel()}>
      <div className="grid grid-cols-5 gap-1.5 px-3 pt-2.5">
        {CLUE_ORDER.map((k) => (
          <span key={k} className="text-center font-pixel text-[10px] uppercase text-px-mute">
            {CLUE_LABEL[k]}
          </span>
        ))}
      </div>
      <ol>
        {pending && (
          <Row n={guesses.length + 1} suspect={pending}>
            {CLUE_ORDER.map((k) => (
              <span key={k} className="h-11 animate-pulse bg-px-row" />
            ))}
          </Row>
        )}
        {rows.map(({ g, n, fresh }) => (
          <Row key={g.id} n={n} suspect={g} hit={g.hit}>
            {CLUE_ORDER.map((k, i) => (
              <Tile key={k} clueKey={k} clue={g.clues[k]} text={clueText(k, g)} delay={fresh ? i : null} />
            ))}
          </Row>
        ))}
      </ol>
    </section>
  );
}

function Row({ n, suspect, hit, children }: { n: number; suspect: PublicSuspect; hit?: boolean; children: ReactNode }) {
  return (
    <li className="border-b-2 border-px-bg px-3 py-2.5 last:border-b-0">
      <p className="mb-1.5 flex min-w-0 items-center gap-2">
        <AttemptNumber n={n} hit={hit} />
        <TeamMark teamId={suspect.teamId} size={24} />
        <span className="min-w-0 truncate text-[15px] font-semibold">{suspect.name}</span>
        <span className="shrink-0 font-score text-xs text-px-mute">{suspect.team}</span>
      </p>
      <div className="grid grid-cols-5 gap-1.5">{children}</div>
    </li>
  );
}

const MARK_CLASS = {
  o: "border-black bg-emerald-500 text-px-bg",
  c: "border-black bg-px-gold text-px-bg",
  x: "border-[#5b1d24] bg-[#2a1014] text-red-200",
} as const;

const MARK_WORD = { o: "coincide", c: "cerca", x: "no coincide" } as const;

const DIRECTION_WORD: Record<"age" | "height" | "media", Record<"up" | "down", string>> = {
  age: { up: "es mayor", down: "es más joven" },
  height: { up: "es más alto", down: "es más bajo" },
  media: { up: "tiene más media", down: "tiene menos media" },
};

/** Una pista: el dato del que has dicho, su color y, si no coincide, hacia dónde está el de verdad. */
function Tile({ clueKey, clue, text, delay }: { clueKey: ClueKey; clue: Clue; text: string; delay: number | null }) {
  const direction = clue.dir && clueKey !== "conf" && clueKey !== "pos" ? `: el de verdad ${DIRECTION_WORD[clueKey][clue.dir]}` : "";
  return (
    <span
      role="img"
      aria-label={`${CLUE_LABEL[clueKey]} ${text}, ${MARK_WORD[clue.mark]}${direction}`}
      style={delay === null ? undefined : { animationDelay: `${delay * 90}ms`, animationFillMode: "backwards" }}
      className={cn(
        "relative flex h-11 items-center justify-center border-2 px-0.5 font-score font-bold leading-none whitespace-nowrap shadow-[2px_2px_0_#000]",
        text.length > 5 ? "text-[11px] tracking-tight md:text-[13px]" : text.length > 3 ? "text-sm md:text-base" : "text-base md:text-lg",
        MARK_CLASS[clue.mark],
        delay !== null && "animate-in zoom-in-50 duration-200 motion-reduce:animate-none"
      )}
    >
      {text}
      {clue.dir && (
        <span aria-hidden className="absolute right-0.5 top-0.5 text-[9px] leading-none md:text-[10px]">
          {clue.dir === "up" ? "▲" : "▼"}
        </span>
      )}
    </span>
  );
}

function RadarLegend() {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-px-mute">
      <span className="flex items-center gap-1.5">
        <span className="size-3 border border-black bg-emerald-500" aria-hidden /> Coincide
      </span>
      <span className="flex items-center gap-1.5">
        <span className="size-3 border border-black bg-px-gold" aria-hidden /> Cerca: ±{NEAR.age} años, ±{NEAR.height} cm, ±{NEAR.media} de media o posición en parte
      </span>
      <span>▲▼ Hacia dónde está el de verdad</span>
    </p>
  );
}
