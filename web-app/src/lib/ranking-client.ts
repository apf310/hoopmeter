"use client";

// Ranking y ligas en el dispositivo (Tarea 8.6): llamadas a `/api/ranking`, `/api/ranking/perfil` y `/api/ligas`, con una
// caché en memoria para que cambiar de periodo sea instantáneo (lo guardado se pinta al momento y se pide de nuevo detrás).
// Con sesión, la tabla lleva tu fila (`yo=1`, nunca de la CDN); sin ella, la pública y en qué puesto irías con lo jugado
// en este dispositivo. Nada se guarda en el dispositivo.
// Tarea 8.8: todo va con el nivel de spoilers (`nivel=3` = la Porra al día; si no, "antes de la jornada"), cada nivel en su
// propia entrada de la caché.
import { sessionToken } from "@/lib/account-store";
import { LEAGUE_INVITE_KEY, type Board, type MyLeague, type PeriodId, type Profile } from "@/lib/ranking";
import type { SpoilerLevel } from "@/lib/spoilers";

/** Para la API: solo importa si es el Nivel 3 (la Porra al día). */
const porraLevel = (level: SpoilerLevel): "3" | "1" => (level === 3 ? "3" : "1");

export class RankingError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null
  ) {
    super(message);
  }
}

async function request<T>(url: string, { token, method = "GET", body }: { token?: string | null; method?: "GET" | "POST"; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      cache: token || method === "POST" ? "no-store" : "default",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new RankingError("Se ha perdido la conexión.", 0, "network");
  }
  const data = (await response.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!response.ok) throw new RankingError(data.error ?? "No se ha podido conectar.", response.status, data.code ?? null);
  return data;
}

async function requireToken(): Promise<string> {
  const token = await sessionToken();
  if (!token) throw new RankingError("Entra con tu cuenta.", 401, "session");
  return token;
}

// ---------------------------------------------------------------------------------------------------------
// Tablas, con caché en memoria

const FRESH_MS = 20_000;
const boards = new Map<string, { at: number; board: Board }>();

const boardKey = (period: PeriodId, league: string | null, signedIn: boolean, points: number | null, level: SpoilerLevel) =>
  [period, league ?? "-", signedIn ? "yo" : `p${points ?? "-"}`, porraLevel(level)].join("|");

/** La última tabla de esa vista que se ha visto en ese nivel (para pintarla al momento). */
export function cachedBoard(period: PeriodId, league: string | null, signedIn: boolean, points: number | null, level: SpoilerLevel): Board | null {
  return boards.get(boardKey(period, league, signedIn, points, level))?.board ?? null;
}

/**
 * La tabla de un periodo. `signedIn` = hay sesión en el dispositivo (entonces va el token y llega tu fila); `points` =
 * sin sesión, lo que has sacado en este dispositivo en ese periodo (para "irías el 37.º").
 */
export async function loadBoard({
  period,
  league,
  signedIn,
  points,
  level,
}: {
  period: PeriodId;
  league: string | null;
  signedIn: boolean;
  points: number | null;
  level: SpoilerLevel;
}): Promise<Board> {
  const key = boardKey(period, league, signedIn, points, level);
  const cached = boards.get(key);
  if (cached && Date.now() - cached.at < FRESH_MS) return cached.board;
  const token = signedIn ? await requireToken() : null;
  const params = new URLSearchParams({ periodo: period });
  if (league) params.set("liga", league);
  if (token) params.set("yo", "1");
  else if (points !== null) params.set("puntos", String(points));
  params.set("nivel", porraLevel(level));
  const { board } = await request<{ board: Board }>(`/api/ranking?${params}`, { token });
  boards.set(key, { at: Date.now(), board });
  return board;
}

/** Tras jugar o entrar en una liga: lo guardado ya no vale. */
export function forgetBoards() {
  boards.clear();
  leagues = null;
}

// ---------------------------------------------------------------------------------------------------------
// Perfil

const profiles = new Map<string, Promise<Profile>>();

export function loadProfile(alias: string, level: SpoilerLevel): Promise<Profile> {
  const key = `${alias.toLowerCase()}|${porraLevel(level)}`;
  let profile = profiles.get(key);
  if (!profile) {
    profile = request<{ profile: Profile }>(`/api/ranking/perfil?${new URLSearchParams({ alias, nivel: porraLevel(level) })}`).then((data) => data.profile);
    profiles.set(key, profile);
    profile.catch(() => profiles.delete(key));
    // Un minuto, como la CDN
    setTimeout(() => profiles.delete(key), 60_000);
  }
  return profile;
}

// ---------------------------------------------------------------------------------------------------------
// Ligas

let leagues: { at: number; key: string; list: MyLeague[] } | null = null;

const leaguesKey = (level: SpoilerLevel) => porraLevel(level);

export const cachedLeagues = (level: SpoilerLevel): MyLeague[] | null => (leagues?.key === leaguesKey(level) ? leagues.list : null);

/** Tus ligas (Tarea 8.14: con tu puesto en la temporada o el mes y sus 2 retos de hoy). */
export async function loadMyLeagues(level: SpoilerLevel, { fresh = false }: { fresh?: boolean } = {}): Promise<MyLeague[]> {
  const key = leaguesKey(level);
  if (!fresh && leagues?.key === key && Date.now() - leagues.at < FRESH_MS) return leagues.list;
  const token = await requireToken();
  const { leagues: list } = await request<{ leagues: MyLeague[] }>(`/api/ligas?${new URLSearchParams({ nivel: porraLevel(level) })}`, { token });
  leagues = { at: Date.now(), key, list };
  return list;
}

/** Lo que ve quien abre el enlace antes de entrar. */
export async function loadLeagueInfo(code: string): Promise<{ name: string; members: number }> {
  const { league } = await request<{ league: { name: string; members: number } }>(`/api/ligas?${new URLSearchParams({ codigo: code })}`);
  return league;
}

export async function createLeague(name: string): Promise<{ code: string; name: string }> {
  const result = await request<{ code: string; name: string }>("/api/ligas", { token: await requireToken(), method: "POST", body: { action: "create", name } });
  forgetBoards();
  return result;
}

export async function joinLeague(code: string): Promise<{ code: string; name: string }> {
  const result = await request<{ code: string; name: string }>("/api/ligas", { token: await requireToken(), method: "POST", body: { action: "join", code } });
  forgetBoards();
  return result;
}

/** Entra en una liga abierta de este mes de tu nivel (Tarea 8.14). */
export async function joinOpenLeague(): Promise<{ code: string; name: string }> {
  const result = await request<{ code: string; name: string }>("/api/ligas", { token: await requireToken(), method: "POST", body: { action: "abierta" } });
  forgetBoards();
  return result;
}

export async function leaveLeague(code: string): Promise<void> {
  await request("/api/ligas", { token: await requireToken(), method: "POST", body: { action: "leave", code } });
  forgetBoards();
}

// ---------------------------------------------------------------------------------------------------------
// La invitación pendiente mientras se entra con Google (en esta pestaña: se borra al cerrarla)

export function rememberInvite(code: string) {
  try {
    sessionStorage.setItem(LEAGUE_INVITE_KEY, code);
  } catch {
    // Sin almacenamiento: al volver, el enlace otra vez
  }
}

export function pendingInvite(): string | null {
  try {
    return sessionStorage.getItem(LEAGUE_INVITE_KEY);
  } catch {
    return null;
  }
}

export function forgetInvite() {
  try {
    sessionStorage.removeItem(LEAGUE_INVITE_KEY);
  } catch {
    // Nada que borrar
  }
}
