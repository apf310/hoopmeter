// El 3×3 en el servidor (Tareas 8.10 y 8.17): el tablero del día y lo puesto en cada casilla. Solo servidor.
//
// El tablero (respuestas de cada casilla y la lista de jugadores) lo guarda `game-days.ts` en `game_days` con el id
// "3x3": el mismo para todos durante todo el día. Desde la Tarea 8.17 solo se juega en el Reto (`reto-server.ts`, que
// copia este tablero en su foto del día y lleva las partidas). Lo puesto en cada casilla (para la rareza) va a
// `cuadricula_counts` (`backend-data/cuadricula.sql`): solo totales, nada de quién. Sin la clave del GM, todo en la
// memoria de cada instancia.
import { readFile } from "node:fs/promises";
import { buildPuzzle, isDayPuzzle, withCurrentTeams, type CellCounts, type DayPuzzle, type Facts, type GridPlayer } from "./cuadricula";
import { createDayStore } from "./game-days";
import { callGameDb, gameSecret } from "./game-runs";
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

/** Suma un acierto a lo puesto en esa casilla (solo las jugadas que se guardan: nunca un reenvío). */
export async function addCount(day: string, cell: number, player: number) {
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
