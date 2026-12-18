// Lo que necesitan el Radar y Tiro Ciego para su foto del día (Tarea 8B.2; antes en `reto-server.ts`): los jugadores en
// activo con su radar y su contrato, y los equipos. Solo servidor.
import { randomInt } from "node:crypto";
import type { Conference, SuspectRow } from "./adivina";
import { getTeams, selectPages } from "./queries";
import { getSupabase, type ContractSource, type Player, type PlayerContract } from "./supabase";

export type GuessRow = SuspectRow & { salaryApprox: boolean };

export type GuessData = { rows: GuessRow[]; teams: Awaited<ReturnType<typeof getTeams>> };

/** Los jugadores en activo con equipo, su radar (job diario) y su salario de esta temporada si tiene cifra pública. */
export async function loadGuessData(): Promise<GuessData> {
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
    rows: players.map((p): GuessRow => {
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

const conference = (value: string | null | undefined): Conference | null => (value === "East" || value === "West" ? value : null);

/** Abreviatura, nombre y conferencia de cada equipo: nunca la clasificación que lleva `Team`. */
export const teamInfo = (teams: GuessData["teams"]) =>
  new Map(teams.map((t) => [t.id, { abbr: t.abbreviation, name: t.name, conf: conference(t.conference) }]));

/** Azar del servidor para cada partida (las fotos del día van con su semilla). */
export const serverRng = (): number => randomInt(0, 2 ** 47) / 2 ** 47;
