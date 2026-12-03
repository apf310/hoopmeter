// El 3×3 en el servidor (Tarea 8.10): la foto del día, las partidas y lo puesto en cada casilla. Solo servidor.
//
// La foto del día (tablero, respuestas de cada casilla y la lista de jugadores) la guarda `game-days.ts` en `game_days`,
// como Adivina y Carrera oculta: el mismo tablero para todos durante todo el día. Las partidas, en `game_runs`
// (`game-runs.ts`). Lo puesto en cada casilla (para la rareza) va a `cuadricula_counts` (`backend-data/cuadricula.sql`):
// solo totales, nada de quién. Sin la clave del GM, todo en la memoria de cada instancia.
import { readFile } from "node:fs/promises";
import {
  buildPuzzle,
  guessRun,
  isCuadriculaRun,
  newRun,
  runScore,
  viewRun,
  isDayPuzzle,
  withCurrentTeams,
  type CellCounts,
  type CuadriculaRun,
  type DayPuzzle,
  type Facts,
  type GridPlayer,
  type GuessError,
  type RunView,
} from "./cuadricula";
import { createDayStore } from "./game-days";
import { withReceipt } from "./game-receipt";
import { callGameDb, createRunStore, gameSecret } from "./game-runs";
import { selectPages } from "./queries";
import { getSupabase } from "./supabase";

const GAME = "3x3";
/** Lo puesto en cada casilla se vuelve a leer pasado este rato. */
const COUNTS_MS = 30_000;

// ---------------------------------------------------------------------------------------------------------
// Foto del día

type Row = { id: number; name: string; from_year: number; to_year: number; facts: Facts };

/**
 * Los jugadores de `cuadricula_players`. Para probar en local antes de crear la tabla, `CUADRICULA_LOCAL_ROWS` puede
 * apuntar al `rows.json` que deja `fetch_cuadricula.py` en su caché.
 */
async function loadRows(): Promise<Row[]> {
  const local = process.env.CUADRICULA_LOCAL_ROWS;
  if (local && !process.env.VERCEL) return JSON.parse(await readFile(local, "utf8")) as Row[];
  const supabase = getSupabase();
  return selectPages<Row>(
    "jugadores del 3×3",
    (from, to) => supabase.from("cuadricula_players").select("id, name, from_year, to_year, facts").order("id").range(from, to),
    6
  );
}

/** El equipo de hoy de los jugadores en activo (un traspaso aún sin partidos con su equipo nuevo también cuenta). */
async function loadCurrentTeams(): Promise<Map<number, number>> {
  const supabase = getSupabase();
  const rows = await selectPages<{ id: number; team_id: number }>("equipos de hoy", (from, to) =>
    supabase.from("players").select("id, team_id").eq("is_active", true).not("team_id", "is", null).order("id").range(from, to)
  );
  return new Map(rows.map((r) => [r.id, r.team_id]));
}

async function loadPlayers(): Promise<GridPlayer[]> {
  const [rows, current] = await Promise.all([loadRows(), loadCurrentTeams().catch(() => new Map<number, number>())]);
  const players = rows
    .filter((r) => r.facts && Array.isArray(r.facts.f))
    .map((r): GridPlayer => ({ id: r.id, name: r.name, from: r.from_year, to: r.to_year, facts: r.facts }));
  return withCurrentTeams(players, current);
}

/** La foto de un día (el de hoy, o el de una partida empezada antes de las 7:00). */
export const getPuzzle = createDayStore<DayPuzzle, GridPlayer[]>(GAME, {
  isPuzzle: isDayPuzzle,
  repeatDays: 1,
  load: loadPlayers,
  build: (players, day, _recent, rng) => buildPuzzle(players, day, rng),
});

// ---------------------------------------------------------------------------------------------------------
// Lo puesto en cada casilla

type Counts = Map<number, Map<number, number>>;

const counts = new Map<string, { at: number; value: Counts; shared: boolean }>();

function parseCounts(value: unknown): Counts {
  const out: Counts = new Map();
  if (!value || typeof value !== "object") return out;
  for (const [cell, players] of Object.entries(value as Record<string, unknown>)) {
    const c = Number(cell);
    if (!Number.isInteger(c) || !players || typeof players !== "object") continue;
    const map = new Map<number, number>();
    for (const [id, n] of Object.entries(players as Record<string, unknown>)) {
      if (Number.isInteger(Number(id)) && typeof n === "number" && n > 0) map.set(Number(id), n);
    }
    out.set(c, map);
  }
  return out;
}

/** Lo puesto en cada casilla de ese día (de la base de datos cada `COUNTS_MS`; sin ella, lo de esta instancia). */
export async function getCounts(day: string): Promise<CellCounts> {
  const cached = counts.get(day);
  const key = gameSecret();
  if (cached && (!cached.shared || Date.now() - cached.at < COUNTS_MS)) return cached.value;
  if (key) {
    try {
      const value = parseCounts(await callGameDb("cuadricula_counts_get", { p_secret: key, p_day: day }));
      counts.set(day, { at: Date.now(), value, shared: true });
      while (counts.size > 3) counts.delete(counts.keys().next().value!);
      return value;
    } catch (error) {
      console.error("[juegos/3x3] rareza no leída:", error instanceof Error ? error.message : error);
    }
  }
  return cached?.value ?? new Map();
}

async function addCount(day: string, cell: number, player: number) {
  // En memoria al momento (la siguiente lectura de la base de datos ya lo traerá)
  let entry = counts.get(day);
  if (!entry) {
    entry = { at: 0, value: new Map(), shared: false };
    counts.set(day, entry);
  }
  const map = entry.value.get(cell) ?? new Map<number, number>();
  map.set(player, (map.get(player) ?? 0) + 1);
  entry.value.set(cell, map);
  const key = gameSecret();
  if (!key) return;
  try {
    await callGameDb("cuadricula_count", { p_secret: key, p_day: day, p_cell: cell, p_player: player });
  } catch (error) {
    console.error("[juegos/3x3] rareza no guardada:", error instanceof Error ? error.message : error);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Partidas

const runs = createRunStore<CuadriculaRun>(GAME, {
  isState: isCuadriculaRun,
  score: (state) => {
    const { points, finished } = runScore(state);
    return { score: points, totalMs: 0, finished };
  },
});

export type StoredView = { run: string; view: RunView; puzzle: DayPuzzle };

/** Acabada: con su recibo, para pasarla a la cuenta (Tarea 8.5); con la cuenta si se empezó con sesión (8.6). */
const signed = (run: string, view: RunView): RunView =>
  view.summary ? { ...view, summary: withReceipt(view.summary, { run, game: GAME, day: view.day, user: runs.userOf(run) }) } : view;

/** Una partida guardada con lo que se ve de ella; null si ya no existe. */
export async function getRun(id: string): Promise<StoredView | null> {
  const state = await runs.get(id);
  if (!state) return null;
  const puzzle = await getPuzzle(state.day);
  const view = viewRun(state, puzzle, state.answers.length >= puzzle.cells.length ? await getCounts(state.day) : undefined);
  return { run: id, view: signed(id, view), puzzle };
}

export type GuessResult = StoredView | { error: GuessError | "not-found" | "conflict" };

/**
 * Intento `index`: `playerId` en la casilla `cell`. Sin partida (`run` null), la empieza con el tablero de `day`, que
 * tiene que ser el de hoy (cambia a las 7:00).
 */
export async function guess(
  run: string | null,
  day: string,
  index: number,
  cell: number,
  playerId: number,
  user: string | null = null
): Promise<GuessResult> {
  let id = run;
  if (id === null) {
    if (index !== 0) return { error: "not-found" };
    const puzzle = await getPuzzle(day);
    const created = await runs.create(newRun(puzzle), user);
    id = created.id;
    // Con sesión, la de hoy de esta cuenta (empezada en otro dispositivo, Tarea 8.6): se sigue en ella, sin esta jugada
    if (created.existing) return (await getRun(id)) ?? { error: "not-found" };
  }
  const state = await runs.get(id, { fresh: false });
  if (!state) return { error: "not-found" };
  const [puzzle, cellCounts] = await Promise.all([getPuzzle(state.day), getCounts(state.day)]);
  // Solo cuenta para la rareza la jugada que se guarda (no un reenvío ni la que pierde frente a otra petición)
  let fresh = false;
  const result = await runs.play(id, (s) => {
    const applied = guessRun(s, puzzle, index, cell, playerId, cellCounts);
    fresh = !("error" in applied) && applied.changed;
    return applied;
  });
  if ("error" in result) return result;
  if (fresh && result.outcome.cells[cell]?.hit) await addCount(state.day, cell, playerId);
  // Al acabar, las más puestas de cada casilla (con la que se acaba de poner)
  const finalState = result.outcome.finished ? await runs.get(id, { fresh: false }) : null;
  const view = finalState ? viewRun(finalState, puzzle, await getCounts(state.day)) : result.outcome;
  return { run: id, view: signed(id, view), puzzle };
}
