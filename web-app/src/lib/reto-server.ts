// El Reto en el servidor (Tareas 8.13 y 8.17): el juego del día, su foto y las partidas. Solo servidor.
//
// Cada día, antes de nada, se decide el juego (`retoGameOrder`: al azar con la clave del servidor y sin el de ayer) y
// después, con él, el jugador o el tablero: el juego nunca depende de ellos. Si el que toca no se puede hacer (sin tiros
// cargados, sin datos), el siguiente del orden. La foto (juego, jugador y todo lo que hace falta para jugar) la guarda
// `game-days.ts` en `game_days` con el id "reto": la misma para todos durante todo el día y sin repetir jugador en
// `REPEAT_DAYS` días (en cualquiera de los juegos de adivinar). El 3×3 copia el tablero del día de `cuadricula-store.ts`
// (así lo puesto en cada casilla, la rareza, es de ese tablero). Todo lo de esta temporada sale del job diario y los
// tiros **sin la última jornada empezada** (`player_game_shots`, `backend-data/tiro.sql`): nada dice cómo fue anoche.
import { randomInt } from "node:crypto";
import { readFile } from "node:fs/promises";
import { hasRadar, radarPuzzleFor, radarSeason, type Rng, type SuspectRow, type TeamInfo as RadarTeam } from "./adivina";
import { buildPuzzle as carreraPuzzleFor, type PuzzleData as CarreraData } from "./carrera";
import { loadCarreraData } from "./carrera-store";
import { addCount, getCounts, getPuzzle as getGridPuzzle } from "./cuadricula-store";
import { createDayStore } from "./game-days";
import { addDays, seasonOf } from "./game-day";
import { withReceipt } from "./game-receipt";
import { callGameDb, createRunStore, gameSecret } from "./game-runs";
import { buildQuestions, DAILY_PLAN, seededRng as masRng } from "./mas-o-menos";
import { getPool } from "./mas-o-menos-store";
import { getLastStartedDay, getTeams, selectPages } from "./queries";
import { isRetoGame, REPEAT_DAYS, retoCandidates, retoGameOrder, RETO_ID, type PoolRow, type RetoGame } from "./reto";
import {
  isRetoDay,
  isRetoRun,
  matchesDay,
  newRetoRun,
  playReto,
  resumeReto,
  retoScore,
  viewReto,
  type RetoDay,
  type RetoMove,
  type RetoMoveError,
  type RetoRun,
  type RetoView,
} from "./reto-game";
import { getSupabase, type ContractSource, type Player, type PlayerContract } from "./supabase";
import { buildPuzzle as tiroPuzzleFor, buildShotMap, type ShotTuple, type TeamInfo as TiroTeam, type TiroRow } from "./tiro-ciego";

// ---------------------------------------------------------------------------------------------------------
// Tiros (con la clave del servidor; en local, del JSON de `fetch_shots.py --local`)

type LocalRow = { player_id: number; season_id: string; game_date: string; shots: ShotTuple[] };

/** Para probar en local antes de crear la tabla: `TIRO_LOCAL_SHOTS` apunta al JSON de `fetch_shots.py --local`. */
let localRows: Promise<LocalRow[]> | null = null;
function loadLocal(): Promise<LocalRow[]> | null {
  const path = process.env.TIRO_LOCAL_SHOTS;
  if (!path || process.env.VERCEL) return null;
  localRows ??= readFile(path, "utf8").then((text) => JSON.parse(text) as LocalRow[]);
  return localRows;
}

const inRange = (row: LocalRow, season: string, before: string | null) => row.season_id === season && (before === null || row.game_date < before);

/** Tiros de campo de cada jugador en la temporada, antes de `before` (vacío si no hay ni tabla ni JSON). */
async function shotCounts(season: string, before: string | null): Promise<Map<number, number>> {
  const counts = new Map<number, number>();
  const local = loadLocal();
  if (local) {
    for (const row of await local) if (inRange(row, season, before)) counts.set(row.player_id, (counts.get(row.player_id) ?? 0) + row.shots.length);
    return counts;
  }
  const key = gameSecret();
  if (!key) return counts;
  const raw = (await callGameDb("tiro_counts", { p_secret: key, p_season: season, p_before: before })) as Record<string, unknown> | null;
  for (const [id, n] of Object.entries(raw ?? {})) if (typeof n === "number") counts.set(Number(id), n);
  return counts;
}

/** Los tiros de un jugador en la temporada, antes de `before`. */
async function playerShots(player: number, season: string, before: string | null): Promise<{ shots: ShotTuple[]; games: number; through: string | null }> {
  const local = loadLocal();
  if (local) {
    const rows = (await local).filter((r) => r.player_id === player && inRange(r, season, before));
    return { shots: rows.flatMap((r) => r.shots), games: rows.length, through: rows.reduce<string | null>((max, r) => (max === null || r.game_date > max ? r.game_date : max), null) };
  }
  const raw = (await callGameDb("tiro_shots", { p_secret: gameSecret(), p_player: player, p_season: season, p_before: before })) as {
    shots?: unknown;
    games?: unknown;
    through?: unknown;
  } | null;
  const isShot = (s: unknown): s is ShotTuple => Array.isArray(s) && s.length === 4 && s.every((n) => Number.isInteger(n));
  return {
    shots: Array.isArray(raw?.shots) ? raw.shots.filter(isShot) : [],
    games: typeof raw?.games === "number" ? raw.games : 0,
    through: typeof raw?.through === "string" ? raw.through : null,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Foto del día

type Row = SuspectRow & { salaryApprox: boolean };

type GuessData = { rows: Row[]; teams: Awaited<ReturnType<typeof getTeams>> };

/** Los jugadores en activo con su radar y su contrato (radar y mapa de tiro). */
async function loadGuessData(): Promise<GuessData> {
  type PlayerRow = Pick<Player, "id" | "full_name" | "position" | "height" | "birth_date" | "team_id"> & { radar_attributes: SuspectRow["radar"] | null };
  type Contract = Pick<PlayerContract, "player_id" | "salary_current" | "status"> & { source: ContractSource | null };
  const supabase = getSupabase();
  const [players, contracts, teams] = await Promise.all([
    selectPages<PlayerRow>("jugadores", (from, to) =>
      supabase
        .from("players")
        .select("id, full_name, position, height, birth_date, team_id, radar_attributes")
        .eq("is_active", true)
        .not("team_id", "is", null)
        .order("id")
        .range(from, to)
    ),
    selectPages<Contract>("contratos", (from, to) =>
      supabase.from("player_contracts").select("player_id, salary_current, status, source").order("player_id").range(from, to)
    ),
    getTeams(),
  ]);
  // Solo cifras publicadas (Tarea 4.4): un contrato sin cifra se dice "sin cifra pública", nunca se estima
  const contract = new Map(contracts.map((c) => [c.player_id, c]));
  return {
    rows: players.map((p): Row => {
      const c = contract.get(p.id);
      const salary = c && c.status !== "pending" ? c.salary_current : null;
      return {
        id: p.id,
        name: p.full_name,
        position: p.position,
        height: p.height,
        birthDate: p.birth_date,
        teamId: p.team_id,
        salary,
        salaryApprox: salary !== null && c?.source?.precision === "approx",
        radar: p.radar_attributes ?? {},
      };
    }),
    teams,
  };
}

const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** Los datos de cada juego, solo si hace falta (la foto del día se hace con uno). */
type Lazy = { guess: () => Promise<GuessData>; carrera: () => Promise<CarreraData> };

function lazy<T>(load: () => Promise<T>): () => Promise<T> {
  let value: Promise<T> | null = null;
  return () => (value ??= load());
}

/** El jugador del día por su radar o su mapa de tiro: con media y 10 partidos o más esta temporada. */
async function buildGuess(format: "radar" | "tiro", data: GuessData, day: string, recent: ReadonlySet<number>, rng: Rng): Promise<RetoDay | null> {
  const season = radarSeason(data.rows);
  if (!season) return null;
  const radarTeams = new Map<number, RadarTeam>(
    data.teams.map((t) => [t.id, { abbr: t.abbreviation, conf: t.conference === "East" || t.conference === "West" ? t.conference : null }])
  );
  const tiroTeams = new Map<number, TiroTeam>(
    data.teams.map((t) => [t.id, { abbr: t.abbreviation, name: t.name, conf: t.conference === "East" || t.conference === "West" ? t.conference : null }])
  );

  // Esta temporada siempre; el mapa, sin la última jornada empezada (si es la temporada en curso)
  const current = season === seasonOf(new Date().toISOString());
  const before = current ? await getLastStartedDay() : null;
  const counts = format === "tiro" ? await shotCounts(season, before) : new Map<number, number>();

  const pool = data.rows.flatMap((row): (PoolRow & { row: Row })[] => {
    if (row.teamId === null || !radarTeams.has(row.teamId) || row.radar?.season !== season) return [];
    const games = num(row.radar.games_played) ?? 0;
    const media = games > 0 ? num(row.radar.overall) : null;
    if (format === "radar" && !hasRadar(row)) return [];
    return [{ id: row.id, media, games, shots: counts.get(row.id) ?? 0, row }];
  });
  const candidates = retoCandidates(pool, format, recent);
  if (candidates.length === 0) return null;
  const pick = candidates[Math.floor(rng() * candidates.length)];

  if (format === "radar") {
    return { v: 2, day, target: pick.id, game: "radar", radar: radarPuzzleFor(pick.row, data.rows, radarTeams, day, season) };
  }
  const { shots, games, through } = await playerShots(pick.id, season, before);
  const tiroRows: TiroRow[] = data.rows.map((r) => ({ ...r, radar: r.radar }));
  const target = tiroRows.find((r) => r.id === pick.id)!;
  const tiro = tiroPuzzleFor(target, buildShotMap(shots, season, current ? through : null, games), tiroRows, tiroTeams, day);
  return tiro ? { v: 2, day, target: pick.id, game: "tiro", tiro } : null;
}

/** La foto de un juego; null si hoy no se puede hacer (sin datos, sin tiros cargados). */
async function buildFor(game: RetoGame, data: Lazy, day: string, recent: ReadonlySet<number>, rng: Rng): Promise<RetoDay | null> {
  switch (game) {
    case "radar":
    case "tiro":
      return buildGuess(game, await data.guess(), day, recent, rng);
    case "carrera": {
      // Mitad leyendas y mitad figuras en activo, como la Carrera oculta de siempre (Tarea 8.4)
      const carrera = carreraPuzzleFor(await data.carrera(), day, recent, rng);
      return carrera ? { v: 2, day, target: carrera.target, game: "carrera", carrera } : null;
    }
    case "3x3":
      return { v: 2, day, target: 0, game: "3x3", grid: await getGridPuzzle(day) };
    case "mas-o-menos":
      // Las preguntas son de cada partida: aquí solo se comprueba que hoy salen
      buildQuestions(await getPool(), DAILY_PLAN, masRng(1));
      return { v: 2, day, target: 0, game: "mas-o-menos" };
  }
}

/** Los juegos de los últimos días que ha visto esta instancia (sin la base de datos, para no repetir el de ayer). */
const knownGames = new Map<string, RetoGame>();

/** El juego de ayer: de su foto guardada (o de esta instancia sin la base de datos); null si ayer no hubo Reto. */
async function previousGame(day: string): Promise<RetoGame | null> {
  const yesterday = addDays(day, -1);
  const key = gameSecret();
  if (key) {
    try {
      const stored = (await callGameDb("game_day_get", { p_secret: key, p_game: RETO_ID, p_day: yesterday })) as { game?: unknown; format?: unknown } | null;
      // Las fotos de la Tarea 8.13 llevaban el formato (radar o tiro)
      const game = stored?.game ?? stored?.format;
      if (isRetoGame(game)) return game;
    } catch (error) {
      console.error("[juegos/reto] juego de ayer no leído:", error instanceof Error ? error.message : error);
    }
  }
  return knownGames.get(yesterday) ?? null;
}

/** Primero el juego (sin mirar a nadie) y después, con él, el jugador o el tablero. */
async function buildDay(data: Lazy, day: string, recent: ReadonlySet<number>, rng: Rng): Promise<RetoDay | null> {
  for (const game of retoGameOrder(rng, await previousGame(day))) {
    try {
      const photo = await buildFor(game, data, day, recent, rng);
      if (photo) return photo;
    } catch (error) {
      console.error(`[juegos/reto] hoy no hay ${game}:`, error instanceof Error ? error.message : error);
    }
  }
  return null;
}

const dayStore = createDayStore<RetoDay, Lazy>(RETO_ID, {
  isPuzzle: isRetoDay,
  repeatDays: REPEAT_DAYS,
  load: async () => ({ guess: lazy(loadGuessData), carrera: lazy(loadCarreraData) }),
  build: buildDay,
});

/** La foto de un día (el de hoy, o el de una partida empezada antes de las 7:00). */
export async function getRetoDay(day: string): Promise<RetoDay> {
  const photo = await dayStore(day);
  knownGames.set(day, photo.game);
  while (knownGames.size > 4) knownGames.delete(knownGames.keys().next().value!);
  return photo;
}

// ---------------------------------------------------------------------------------------------------------
// Partidas (`game-runs.ts`, compartido con los demás retos)

const runs = createRunStore<RetoRun>(RETO_ID, {
  isState: isRetoRun,
  score: (state) => {
    const { points, ms, finished } = retoScore(state);
    return { score: points, totalMs: ms, finished };
  },
  step: (state) => state.run.answers.length,
});

export type StoredReto = { run: string; view: RetoView; day: RetoDay };

/** Acabada: con su recibo, para pasarla a la cuenta (Tarea 8.5); con la cuenta si se empezó con sesión (8.6). */
function signed(run: string, view: RetoView): RetoView {
  if (!view.summary) return view;
  return { ...view, summary: withReceipt(view.summary, { run, game: RETO_ID, day: view.day, ms: view.summary.ms, user: runs.userOf(run) }) };
}

/** Lo que se ve de una partida; el 3×3 acabado, con lo más puesto en cada casilla. */
async function viewOf(id: string, state: RetoRun, photo: RetoDay): Promise<StoredReto> {
  const counts = state.game === "3x3" && retoScore(state).finished ? await getCounts(state.day) : undefined;
  return { run: id, view: signed(id, viewReto(state, photo, counts)), day: photo };
}

/** Una partida guardada con lo que se ve de ella; null si ya no existe (o es de una foto que ya no está). */
export async function getRetoRun(id: string): Promise<StoredReto | null> {
  const state = await runs.get(id);
  if (!state) return null;
  const photo = await getRetoDay(state.day);
  return matchesDay(state, photo) ? viewOf(id, state, photo) : null;
}

export type RetoMoveResult = StoredReto | { error: RetoMoveError | "not-found" | "conflict" };

/**
 * Jugada `index` (decir un jugador, en el 3×3 en una casilla; ver los equipos en la Carrera). Sin partida (`run` null),
 * la empieza con la foto de `day`, que tiene que ser la de hoy. Con sesión, una sola partida por cuenta y día: empezar
 * otra devuelve la que ya tenía, sin esta jugada.
 */
export async function moveRetoRun(run: string | null, day: string, index: number, move: Exclude<RetoMove, { kind: "answer" }>, user: string | null = null): Promise<RetoMoveResult> {
  let id = run;
  if (id === null) {
    if (index !== 0) return { error: "not-found" };
    const photo = await getRetoDay(day);
    if (photo.game === "mas-o-menos") return { error: "wrong-game" };
    const created = await runs.create(newRetoRun(photo), user);
    id = created.id;
    if (created.existing) return (await getRetoRun(id)) ?? { error: "not-found" };
  }
  const state = await runs.get(id, { fresh: false });
  if (!state) return { error: "not-found" };
  const photo = await getRetoDay(state.day);
  const counts = photo.game === "3x3" ? await getCounts(state.day) : undefined;
  // En el 3×3, solo cuenta para la rareza la jugada que se guarda (no un reenvío ni la que pierde frente a otra petición)
  let fresh = false;
  const result = await runs.play(id, (s) => {
    const applied = playReto(s, photo, index, move, { now: Date.now(), counts });
    fresh = !("error" in applied) && applied.changed;
    return applied;
  });
  if ("error" in result) return result;
  if (fresh && move.kind === "guess" && move.cell !== null && result.outcome.game === "3x3" && result.outcome.board.cells[move.cell]?.hit) {
    await addCount(state.day, move.cell, move.player);
  }
  if (result.outcome.finished && result.outcome.game === "3x3") {
    // Al acabar, las más puestas de cada casilla (con la que se acaba de poner)
    const finalState = await runs.get(id, { fresh: false });
    if (finalState) return viewOf(id, finalState, photo);
  }
  return { run: id, view: signed(id, result.outcome), day: photo };
}

/**
 * ¿Más o menos?: empieza la partida de hoy con sus 10 preguntas (propias de cada partida, con la misma dificultad para
 * todos) o sigue la que ya había (`run` de este dispositivo, o la de la cuenta con sesión): la pregunta que estaba en
 * pantalla cuenta como fallo (`resumeReto`). Ya acabada, devuelve su resultado.
 */
export async function startMasRun(run: string | null, day: string, user: string | null): Promise<RetoMoveResult> {
  const now = Date.now();
  let id: string | null = null;
  if (run) {
    const state = await runs.get(run);
    if (state && state.game === "mas-o-menos" && state.day === day) id = run;
  }
  if (id === null) {
    const photo = await getRetoDay(day);
    if (photo.game !== "mas-o-menos") return { error: "wrong-game" };
    const questions = buildQuestions(await getPool(), DAILY_PLAN, masRng(randomInt(2 ** 32)));
    const created = await runs.create(newRetoRun(photo, { questions, now }), user);
    if (!created.existing) return (await getRetoRun(created.id)) ?? { error: "not-found" };
    id = created.id;
  }
  const resumed = await runs.play<null, never>(id, (s) => ({ ...resumeReto(s, now), outcome: null }));
  if ("error" in resumed) return resumed;
  return (await getRetoRun(id)) ?? { error: "not-found" };
}

/** ¿Más o menos?: responde la pregunta `index` con la hora del servidor (null = se acabó el tiempo en el cliente). */
export async function answerMasRun(id: string, index: number, choice: "mas" | "menos" | null): Promise<RetoMoveResult> {
  const state = await runs.get(id, { fresh: false });
  if (!state) return { error: "not-found" };
  const photo = await getRetoDay(state.day);
  const result = await runs.play(id, (s) => playReto(s, photo, index, { kind: "answer", choice }, { now: Date.now() }));
  if ("error" in result) return result;
  return { run: id, view: signed(id, result.outcome), day: photo };
}
