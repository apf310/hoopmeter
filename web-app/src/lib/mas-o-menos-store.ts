// ¿Más o menos? en el servidor (Tareas 8.2 y 8.17): los jugadores de las preguntas. Solo servidor.
//
// Desde la Tarea 8.17 solo se juega en el Reto: las preguntas de cada partida y las partidas las lleva `reto-server.ts`.
import { buildPool, type Pool, type TeamTag } from "./mas-o-menos";
import { getExplorerSeasons, getPlayerExplorer, getTeams } from "./queries";
import { teamAccent, teamBackdrop } from "./team-colors";

// ---------------------------------------------------------------------------------------------------------
// Jugadores: los del explorador (job diario, caché compartida hasta el siguiente) con su equipo de hoy

const POOL_MS = 10 * 60_000;
let pool: { at: number; value: Promise<Pool> } | null = null;

async function loadPool(): Promise<Pool> {
  const [seasons, teams] = await Promise.all([getExplorerSeasons(), getTeams()]);
  const explorer = await getPlayerExplorer(seasons[0]);
  // Solo abreviatura y colores: nunca la clasificación que lleva cada equipo
  const tags = new Map<number, TeamTag>(
    teams.map((team) => [team.id, { abbr: team.abbreviation, color: teamBackdrop(team.primary_color), accent: teamAccent(team) }])
  );
  return buildPool(explorer.current ? explorer.rows : explorer.rows.map((row) => ({ ...row, overall: null })), tags, explorer.season);
}

export function getPool(): Promise<Pool> {
  if (!pool || Date.now() - pool.at > POOL_MS) {
    const value = loadPool();
    pool = { at: Date.now(), value };
    // Si falla, la próxima petición lo vuelve a intentar
    value.catch(() => {
      if (pool?.value === value) pool = null;
    });
  }
  return pool.value;
}
