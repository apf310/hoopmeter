// El Reto en el servidor (Tarea 8.13): la foto del día y las partidas. Solo servidor.
//
// La foto (jugador, lo que vale, su radar o su mapa de tiro y a quién se puede decir) la guarda `game-days.ts` en
// `game_days` con el id "reto": la misma para todos durante todo el día y sin repetir jugador en `REPEAT_DAYS` días.
// Lo que vale cada día sale de una mezcla semanal barajada con la clave del servidor (`weekShots`): leyendo el código no
// se puede saber. Todo es de esta temporada: el radar del job diario y los tiros **sin la última jornada empezada**
// (`player_game_shots`, `backend-data/tiro.sql`), así que nada dice cómo fue el partido de anoche.
import { readFile } from "node:fs/promises";
import { hasRadar, radarPuzzleFor, radarSeason, seededRng, seedOf, type SuspectRow, type TeamInfo as RadarTeam } from "./adivina";
import { createDayStore } from "./game-days";
import { seasonOf } from "./game-day";
import { withReceipt } from "./game-receipt";
import { callGameDb, createRunStore, gameSecret } from "./game-runs";
import { getLastStartedDay, getTeams, selectPages } from "./queries";
import { formatOfDay, mondayOf, REPEAT_DAYS, retoCandidates, RETO_ID, SHOT_ORDER, shotOfDay, shotOfMedia, type PoolRow, type RetoFormat, type ShotId } from "./reto";
import { guessReto, isRetoDay, isRetoRun, newRetoRun, retoScore, viewReto, type GuessError, type RetoDay, type RetoRun, type RetoView } from "./reto-game";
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

type DayData = { rows: Row[]; teams: Awaited<ReturnType<typeof getTeams>> };

async function loadData(): Promise<DayData> {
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

/** El rng de la semana de un día: con la clave del servidor (sin ella, en local, solo con el lunes). */
const weekRng = (day: string) => seededRng(seedOf(`${RETO_ID}:semana:${mondayOf(day)}:${gameSecret() ?? ""}`));

/**
 * La foto del día con el formato que toca. Si un día de mapa no se puede hacer (sin tiros cargados o sin nadie con tiros
 * suficientes), ese día va por radar: depende de los datos, nunca del jugador, así que no da pistas de lo que vale.
 */
async function buildDay(data: DayData, day: string, recent: ReadonlySet<number>, rng: () => number): Promise<RetoDay | null> {
  if (formatOfDay(day) === "radar") return buildFor("radar", data, day, recent, rng);
  try {
    const tiro = await buildFor("tiro", data, day, recent, rng);
    if (tiro) return tiro;
  } catch (error) {
    console.error("[juegos/reto] sin mapa de tiro hoy:", error instanceof Error ? error.message : error);
  }
  return buildFor("radar", data, day, recent, rng);
}

async function buildFor(format: RetoFormat, data: DayData, day: string, recent: ReadonlySet<number>, rng: () => number): Promise<RetoDay | null> {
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

  // El tiro del día por la mezcla de la semana; si no hubiera nadie de ese tiro (al empezar la temporada), el siguiente
  const planned = shotOfDay(day, weekRng(day));
  const order: ShotId[] = [planned, ...SHOT_ORDER.filter((s) => s !== planned)];
  let candidates: (PoolRow & { row: Row })[] = [];
  for (const shot of order) {
    candidates = retoCandidates(pool, shot, format, recent);
    if (candidates.length > 0) break;
  }
  if (candidates.length === 0) return null;
  const pick = candidates[Math.floor(rng() * candidates.length)];
  const media = Math.round(pick.media!);
  // Lo que vale lo pone su media (aunque haya salido de otro tiro de la mezcla)
  const shot = shotOfMedia(media);

  if (format === "radar") {
    return { v: 1, day, target: pick.id, shot, media, format, radar: radarPuzzleFor(pick.row, data.rows, radarTeams, day, season) };
  }
  const { shots, games, through } = await playerShots(pick.id, season, before);
  const tiroRows: TiroRow[] = data.rows.map((r) => ({ ...r, radar: r.radar }));
  const target = tiroRows.find((r) => r.id === pick.id)!;
  const tiro = tiroPuzzleFor(target, buildShotMap(shots, season, current ? through : null, games), tiroRows, tiroTeams, day);
  return tiro ? { v: 1, day, target: pick.id, shot, media, format, tiro } : null;
}

/** La foto de un día (el de hoy, o el de una partida empezada antes de las 7:00). */
export const getRetoDay = createDayStore<RetoDay, DayData>(RETO_ID, {
  isPuzzle: isRetoDay,
  repeatDays: REPEAT_DAYS,
  load: loadData,
  build: buildDay,
});

// ---------------------------------------------------------------------------------------------------------
// Partidas (`game-runs.ts`, compartido con los demás retos)

const runs = createRunStore<RetoRun>(RETO_ID, {
  isState: isRetoRun,
  score: (state) => {
    const { points, finished } = retoScore(state);
    return { score: points, totalMs: 0, finished };
  },
});

export type StoredReto = { run: string; view: RetoView; day: RetoDay };

/** Acabada: con su recibo, para pasarla a la cuenta (Tarea 8.5); con la cuenta si se empezó con sesión (8.6). */
function signed(run: string, view: RetoView): RetoView {
  if (!view.summary) return view;
  return { ...view, summary: withReceipt(view.summary, { run, game: RETO_ID, day: view.day, user: runs.userOf(run) }) };
}

/** Una partida guardada con lo que se ve de ella; null si ya no existe. */
export async function getRetoRun(id: string): Promise<StoredReto | null> {
  const state = await runs.get(id);
  if (!state) return null;
  const day = await getRetoDay(state.day);
  return { run: id, view: signed(id, viewReto(state, day)), day };
}

export type RetoGuessResult = StoredReto | { error: GuessError | "not-found" | "conflict" };

/**
 * Intento `index` diciendo `playerId`. Sin partida (`run` null), la empieza con la foto de `day`, que tiene que ser la
 * de hoy. Con sesión, una sola partida por cuenta y día: empezar otra devuelve la que ya tenía, sin esta jugada.
 */
export async function guessRetoRun(run: string | null, day: string, index: number, playerId: number, user: string | null = null): Promise<RetoGuessResult> {
  let id = run;
  if (id === null) {
    if (index !== 0) return { error: "not-found" };
    const photo = await getRetoDay(day);
    const created = await runs.create(newRetoRun(photo), user);
    id = created.id;
    if (created.existing) return (await getRetoRun(id)) ?? { error: "not-found" };
  }
  const state = await runs.get(id, { fresh: false });
  if (!state) return { error: "not-found" };
  const photo = await getRetoDay(state.day);
  const result = await runs.play(id, (s) => guessReto(s, photo, index, playerId));
  if ("error" in result) return result;
  return { run: id, view: signed(id, result.outcome), day: photo };
}
