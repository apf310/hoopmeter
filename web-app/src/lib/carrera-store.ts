// Carrera oculta en el servidor (Tarea 8.4; racha del modo libre desde la 8B.2): los datos, la foto del día y las
// partidas. Solo servidor.
//
// La foto del día (`game_days`, "libre:carrera-oculta") lleva a quién se puede decir y quién puede salir (leyendas y
// figuras en activo), hecha con todas las temporadas guardadas (`loadCarreraData`, pesada: una vez al día). La carrera y
// las pistas de cada jugador se cargan al sacarlo (`loadCarreraTarget`, solo las suyas) y van dentro de la partida: al
// cliente le llegan sus temporadas sin equipos; los equipos, al verlos o al perder; el jugador, al perder.
import { carreraPhoto, carreraTarget, HONOUR_AWARDS, honoursOf, isCarreraPhoto, isCarreraRun, newCarreraRun, pickCarrera, playCarrera, TEAMS_MOVE, viewCarrera, type CarreraPhoto, type CarreraRun, type CarreraTarget, type CarreraView, type PlayerRow, type PuzzleData, type SeasonRow, type TeamInfo } from "./carrera";
import { challengeDay } from "./games";
import { createDayStore } from "./game-days";
import { createRunStore } from "./game-runs";
import { streakFinish, type GameStore } from "./minigame-store";
import { serverRng } from "./player-guess-data";
import { getTeams, selectPages } from "./queries";
import { isStreakOver, usedIds } from "./racha";
import { getSupabase, type Player, type PlayerContract } from "./supabase";

type PlayerDb = Pick<Player, "id" | "full_name" | "is_active" | "team_id" | "position" | "height" | "country" | "draft_year" | "draft_number">;
type SeasonDb = {
  player_id: number;
  season_id: string;
  team_id: number | null;
  pts: number | null;
  reb: number | null;
  ast: number | null;
  games_played: number | null;
  age: unknown;
  abbr: unknown;
  teams: unknown;
};

const PLAYER_COLUMNS = "id, full_name, is_active, team_id, position, height, country, draft_year, draft_number";
const SEASON_COLUMNS =
  "player_id, season_id, team_id, games_played, pts, reb, ast, age:advanced_stats->age, abbr:advanced_stats->team_abbreviation, teams:advanced_stats->teams";
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

const playerRow = (p: PlayerDb, salary: number | null, hasCareer: boolean): PlayerRow => ({
  id: p.id,
  name: p.full_name,
  active: p.is_active,
  teamId: p.team_id,
  position: p.position,
  height: p.height,
  country: p.country,
  draftYear: p.draft_year,
  draftNumber: p.draft_number,
  salary,
  hasCareer,
});

const seasonRow = (s: SeasonDb): SeasonRow => ({
  playerId: s.player_id,
  season: s.season_id,
  teamId: s.team_id,
  abbr: typeof s.abbr === "string" ? s.abbr : null,
  teams: Array.isArray(s.teams) ? (s.teams as SeasonRow["teams"]) : null,
  age: num(s.age),
  gp: s.games_played,
  pts: s.pts,
  reb: s.reb,
  ast: s.ast,
});

/** Solo la abreviatura: nunca la clasificación que lleva cada equipo. */
const teamAbbrs = (teams: Awaited<ReturnType<typeof getTeams>>) => new Map<number, TeamInfo>(teams.map((t) => [t.id, { abbr: t.abbreviation }]));

/** Jugadores (leyendas incluidas), sus temporadas, quién es una figura, su palmarés y los equipos. */
export async function loadCarreraData(): Promise<PuzzleData> {
  const supabase = getSupabase();
  const [players, seasons, contracts, awards, teams] = await Promise.all([
    selectPages<PlayerDb>("jugadores", (from, to) =>
      supabase.from("players").select(PLAYER_COLUMNS).order("id").range(from, to)
    ),
    // Las ~5.000 temporadas regulares guardadas, en paralelo (incluida "Career", para saber quién tiene la carrera completa)
    selectPages<SeasonDb>(
      "temporadas",
      (from, to) =>
        supabase
          .from("player_season_stats")
          .select(SEASON_COLUMNS)
          .eq("season_type", "Regular Season")
          .order("id")
          .range(from, to),
      6
    ),
    // Solo para saber quién es una figura (nunca sale de aquí)
    selectPages<Pick<PlayerContract, "player_id" | "salary_current">>("contratos", (from, to) =>
      supabase.from("player_contracts").select("player_id, salary_current").order("player_id").range(from, to)
    ),
    selectPages<{ player_id: number; award_name: string }>(
      "palmarés",
      (from, to) => supabase.from("player_awards").select("player_id, award_name").in("award_name", Object.values(HONOUR_AWARDS)).order("id").range(from, to),
      2
    ),
    getTeams(),
  ]);

  const salary = new Map(contracts.map((c) => [c.player_id, c.salary_current]));
  const withCareer = new Set(seasons.filter((s) => s.season_id === "Career").map((s) => s.player_id));
  return {
    players: players.map((p) => playerRow(p, salary.get(p.id) ?? null, withCareer.has(p.id))),
    seasons: seasons.filter((s) => s.season_id !== "Career").map(seasonRow),
    honours: honoursOf(awards),
    teams: teamAbbrs(teams),
  };
}

/** Lo de un solo jugador para jugarlo: sus temporadas, su ficha y su palmarés (tres consultas pequeñas). */
async function loadCarreraTarget(id: number): Promise<CarreraTarget | null> {
  const supabase = getSupabase();
  const [player, seasons, awards, teams] = await Promise.all([
    supabase.from("players").select(PLAYER_COLUMNS).eq("id", id).maybeSingle(),
    supabase.from("player_season_stats").select(SEASON_COLUMNS).eq("player_id", id).eq("season_type", "Regular Season").neq("season_id", "Career"),
    supabase.from("player_awards").select("player_id, award_name").eq("player_id", id).in("award_name", Object.values(HONOUR_AWARDS)),
    getTeams(),
  ]);
  const error = player.error ?? seasons.error ?? awards.error;
  if (error) throw new Error(`Carrera de ${id}: ${error.message}`);
  if (!player.data) return null;
  return carreraTarget(
    {
      players: [playerRow(player.data as PlayerDb, null, true)],
      seasons: ((seasons.data ?? []) as SeasonDb[]).map(seasonRow),
      honours: honoursOf(awards.data ?? []),
      teams: teamAbbrs(teams),
    },
    id
  );
}

// ---------------------------------------------------------------------------------------------------------
// Foto del día y partidas

const getPhoto = createDayStore<CarreraPhoto, PuzzleData>("libre:carrera-oculta", {
  isPuzzle: isCarreraPhoto,
  repeatDays: 0,
  load: loadCarreraData,
  build: (data, day) => carreraPhoto(data, day),
});

/** Carreras ya cargadas en esta instancia (por día y jugador). */
const targets = new Map<string, Promise<CarreraTarget | null>>();
const TARGETS_KEPT = 400;

function targetOf(day: string, id: number): Promise<CarreraTarget | null> {
  const key = `${day}:${id}`;
  let value = targets.get(key);
  if (!value) {
    value = loadCarreraTarget(id);
    targets.set(key, value);
    value.catch(() => targets.delete(key));
    while (targets.size > TARGETS_KEPT) targets.delete(targets.keys().next().value!);
  }
  return value;
}

/** El siguiente que se puede jugar (si a uno le faltan datos, otro). */
async function nextTarget(photo: CarreraPhoto, used: ReadonlySet<number>): Promise<CarreraTarget | null> {
  const skip = new Set(used);
  for (let tries = 0; tries < 5; tries++) {
    const id = pickCarrera(photo, skip, serverRng);
    if (id === null) return null;
    const target = await targetOf(photo.day, id);
    if (target) return target;
    skip.add(id);
  }
  return null;
}

const runs = createRunStore<CarreraRun>("libre:carrera-oculta", {
  isState: isCarreraRun,
  score: (run) => ({ score: run.done.length, totalMs: 0, finished: isStreakOver(run) }),
});

export const carreraGame: GameStore<CarreraView> = {
  async start(user) {
    const day = challengeDay(Date.now());
    const photo = await getPhoto(day);
    const first = await nextTarget(photo, new Set());
    if (!first) throw new Error("[minijuegos/carrera-oculta] nadie puede salir");
    const run = newCarreraRun(day, first);
    const { id } = await runs.create(run, user);
    return { id, view: viewCarrera(run, photo) };
  },

  async get(id) {
    const run = await runs.get(id);
    if (!run) return null;
    const view = viewCarrera(run, await getPhoto(run.day));
    return { view, finish: streakFinish(view, run) };
  },

  async move(id, move) {
    const play = move.teams ? TEAMS_MOVE : move.player;
    if (play === undefined || (play !== TEAMS_MOVE && !Number.isInteger(play))) return { error: "bad-move" };
    const before = await runs.get(id, { fresh: false });
    if (!before) return { error: "not-found" };
    const photo = await getPhoto(before.day);
    // El siguiente solo hace falta si acierta
    const next = play === before.current?.id ? await nextTarget(photo, usedIds(before)) : null;
    const result = await runs.play(id, (run) => playCarrera(run, photo, move.index, play, next));
    if ("error" in result) return result;
    const view = result.outcome;
    return { view, finish: streakFinish(view, view.finished ? await runs.get(id, { fresh: false }) : null) };
  },

  list: (day) => getPhoto(day).then((photo) => photo.suspects),

  userOf: (id) => runs.userOf(id),
};
