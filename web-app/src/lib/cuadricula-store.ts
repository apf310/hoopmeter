// El 3×3 en el servidor (Tarea 8.10; tablero al azar del modo libre desde la 8B.2): los jugadores, lo puesto en cada
// pareja de criterios y las partidas. Solo servidor.
//
// Los ~5.200 jugadores de la historia (`cuadricula_players`) se cargan una vez al día en cada instancia: con ellos se
// hace el tablero de cada partida (`buildBoard`) y se comprueba cada respuesta. La partida guarda solo sus cabeceras y
// las respuestas: las de cada casilla se vuelven a calcular al responder. Lo puesto para cada pareja (la rareza) va a
// `cuadricula_pair_counts` (`backend-data/cuadricula.sql`): solo totales, nada de quién. Sin la clave del GM, en la
// memoria de cada instancia.
import { readFile } from "node:fs/promises";
import {
  buildBoard,
  cellAnswersFor,
  cellHeaders,
  CELLS,
  gridScore,
  guessGrid,
  isGridRun,
  newGridRun,
  pairKey,
  playerList,
  topAnswers,
  viewGrid,
  withCurrentTeams,
  type Facts,
  type GridPlayer,
  type GridRun,
  type GridView,
  type TopAnswer,
} from "./cuadricula";
import { challengeDay } from "./games";
import { callGameDb, createRunStore, gameSecret } from "./game-runs";
import type { Finish, GameStore } from "./minigame-store";
import { serverRng } from "./player-guess-data";
import { selectPages } from "./queries";
import { getSupabase } from "./supabase";

/** Lo puesto en cada pareja se vuelve a leer pasado este rato. */
const COUNTS_MS = 30_000;

// ---------------------------------------------------------------------------------------------------------
// Jugadores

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

type Players = { list: GridPlayer[]; byId: Map<number, GridPlayer> };

async function loadPlayers(): Promise<Players> {
  const [rows, current] = await Promise.all([loadRows(), loadCurrentTeams().catch(() => new Map<number, number>())]);
  const list = withCurrentTeams(
    rows.filter((r) => r.facts && Array.isArray(r.facts.f)).map((r): GridPlayer => ({ id: r.id, name: r.name, from: r.from_year, to: r.to_year, facts: r.facts })),
    current
  );
  if (list.length === 0) throw new Error("[minijuegos/3x3] sin jugadores");
  return { list, byId: new Map(list.map((p) => [p.id, p])) };
}

/** Los jugadores del día en esta instancia (se recargan al cambiar el día del portal). */
let players: { day: string; value: Promise<Players> } | null = null;

function getPlayers(): Promise<Players> {
  const day = challengeDay(Date.now());
  if (!players || players.day !== day) {
    const value = loadPlayers();
    players = { day, value };
    value.catch(() => {
      if (players?.value === value) players = null;
    });
  }
  return players.value;
}

// ---------------------------------------------------------------------------------------------------------
// Lo puesto en cada pareja

type Counts = Map<number, number>;

const counts = new Map<string, { at: number; value: Counts; shared: boolean }>();
const COUNTS_KEPT = 2_000;

function remember(pair: string, value: Counts, shared: boolean) {
  counts.delete(pair);
  counts.set(pair, { at: Date.now(), value, shared });
  while (counts.size > COUNTS_KEPT) counts.delete(counts.keys().next().value!);
}

/** Lo puesto en esas parejas (de la base de datos cada `COUNTS_MS`; sin ella, lo de esta instancia). */
async function getCounts(pairs: readonly string[]): Promise<Map<string, Counts>> {
  const key = gameSecret();
  const stale = pairs.filter((pair) => {
    const cached = counts.get(pair);
    return !cached || (cached.shared && Date.now() - cached.at >= COUNTS_MS) || (!cached.shared && !!key);
  });
  if (key && stale.length > 0) {
    try {
      const raw = (await callGameDb("cuadricula_pair_counts_get", { p_secret: key, p_pairs: [...new Set(stale)] })) as Record<string, unknown> | null;
      for (const pair of stale) {
        const players = raw?.[pair];
        const map: Counts = new Map();
        if (players && typeof players === "object") {
          for (const [id, n] of Object.entries(players)) if (Number.isInteger(Number(id)) && typeof n === "number" && n > 0) map.set(Number(id), n);
        }
        remember(pair, map, true);
      }
    } catch (error) {
      console.error("[minijuegos/3x3] rareza no leída:", error instanceof Error ? error.message : error);
    }
  }
  return new Map(pairs.map((pair) => [pair, counts.get(pair)?.value ?? new Map()]));
}

/** Suma un acierto a lo puesto para esa pareja (solo las jugadas que se guardan: nunca un reenvío). */
async function addCount(pair: string, player: number) {
  const entry = counts.get(pair) ?? { at: 0, value: new Map(), shared: false };
  entry.value.set(player, (entry.value.get(player) ?? 0) + 1);
  if (!counts.has(pair)) remember(pair, entry.value, false);
  const key = gameSecret();
  if (!key) return;
  try {
    await callGameDb("cuadricula_pair_count", { p_secret: key, p_pair: pair, p_player: player });
  } catch (error) {
    console.error("[minijuegos/3x3] rareza no guardada:", error instanceof Error ? error.message : error);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Partidas

const runs = createRunStore<GridRun>("libre:3x3", {
  isState: isGridRun,
  score: (run) => {
    const { hits, finished } = gridScore(run);
    return { score: hits, totalMs: 0, finished };
  },
});

/** Las tres más puestas de cada casilla (al acabar). */
async function topOf(run: GridRun, data: Players): Promise<TopAnswer[][]> {
  const pairs = Array.from({ length: CELLS }, (_, cell) => pairKey(...cellHeaders(run, cell)));
  const byPair = await getCounts(pairs);
  const names = new Map(data.list.map((p) => [p.id, p.name]));
  return pairs.map((pair, cell) => topAnswers(cellAnswersFor(data.list, ...cellHeaders(run, cell)), byPair.get(pair), names));
}

/** Al acabar: casillas acertadas y, a igualdad, la rareza media (menos es mejor). */
function finishOf(run: GridRun): Finish | null {
  const { hits, rarity, jewels, finished } = gridScore(run);
  return finished ? { score: hits, tie: rarity, detail: { jewels } } : null;
}

async function viewOf(run: GridRun, data: Players): Promise<GridView> {
  return viewGrid(run, data.byId, gridScore(run).finished ? await topOf(run, data) : null);
}

export const gridGame: GameStore<GridView> = {
  async start(user) {
    const data = await getPlayers();
    const board = buildBoard(data.list, serverRng);
    if (!board) throw new Error("[minijuegos/3x3] sin tablero");
    const run = newGridRun(challengeDay(Date.now()), board);
    const { id } = await runs.create(run, user);
    return { id, view: viewGrid(run, data.byId) };
  },

  async get(id) {
    const [run, data] = await Promise.all([runs.get(id), getPlayers()]);
    return run ? { view: await viewOf(run, data), finish: finishOf(run) } : null;
  },

  async move(id, move) {
    if (!Number.isInteger(move.player) || !Number.isInteger(move.cell) || move.cell! < 0 || move.cell! >= CELLS) return { error: "bad-move" };
    const [before, data] = await Promise.all([runs.get(id, { fresh: false }), getPlayers()]);
    if (!before) return { error: "not-found" };
    const [row, col] = cellHeaders(before, move.cell!);
    const pair = pairKey(row, col);
    const pairCounts = (await getCounts([pair])).get(pair);
    let counted = false;
    const result = await runs.play(id, (run) => {
      const r = guessGrid(run, move.index, move.cell!, data.byId.get(move.player!) ?? null, () => cellAnswersFor(data.list, row, col), pairCounts);
      if ("error" in r) return r;
      counted = r.changed && r.state.answers.at(-1)?.s != null;
      return { ...r, outcome: r.state };
    });
    if ("error" in result) return result;
    const run = result.outcome;
    if (counted) await addCount(pair, move.player!);
    return { view: await viewOf(run, data), finish: finishOf(run) };
  },

  list: () => getPlayers().then((data) => playerList(data.list)),

  userOf: (id) => runs.userOf(id),
};
