// Carrera oculta en el servidor (Tareas 8.4 y 8.17): los datos con los que se hace la foto del día. Solo servidor.
//
// Desde la Tarea 8.17 la Carrera solo se juega en el Reto: su foto del día (jugador, su carrera con equipos, sus pistas
// y a quién se puede decir) la hace y la guarda `reto-server.ts` con `buildPuzzle` de `carrera.ts`.
import { HONOUR_AWARDS, honoursOf, type PlayerRow, type PuzzleData, type SeasonRow, type TeamInfo } from "./carrera";
import { getTeams, selectPages } from "./queries";
import { getSupabase, type Player, type PlayerContract } from "./supabase";

/** Jugadores (leyendas incluidas), sus temporadas, quién es una figura, su palmarés y los equipos. */
export async function loadCarreraData(): Promise<PuzzleData> {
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
  const supabase = getSupabase();
  const [players, seasons, contracts, awards, teams] = await Promise.all([
    selectPages<PlayerDb>("jugadores", (from, to) =>
      supabase.from("players").select("id, full_name, is_active, team_id, position, height, country, draft_year, draft_number").order("id").range(from, to)
    ),
    // Las ~5.000 temporadas regulares guardadas, en paralelo (incluida "Career", para saber quién tiene la carrera completa)
    selectPages<SeasonDb>(
      "temporadas",
      (from, to) =>
        supabase
          .from("player_season_stats")
          .select("player_id, season_id, team_id, games_played, pts, reb, ast, age:advanced_stats->age, abbr:advanced_stats->team_abbreviation, teams:advanced_stats->teams")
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
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  return {
    players: players.map(
      (p): PlayerRow => ({
        id: p.id,
        name: p.full_name,
        active: p.is_active,
        teamId: p.team_id,
        position: p.position,
        height: p.height,
        country: p.country,
        draftYear: p.draft_year,
        draftNumber: p.draft_number,
        salary: salary.get(p.id) ?? null,
        hasCareer: withCareer.has(p.id),
      })
    ),
    seasons: seasons
      .filter((s) => s.season_id !== "Career")
      .map(
        (s): SeasonRow => ({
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
        })
      ),
    honours: honoursOf(awards),
    // Solo la abreviatura: nunca la clasificación que lleva cada equipo
    teams: new Map<number, TeamInfo>(teams.map((t) => [t.id, { abbr: t.abbreviation }])),
  };
}
