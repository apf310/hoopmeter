// Llamadas del portal de Minijuegos (Tarea 8B.2): partidas de cada juego (`/api/minijuegos/{id}`), a quién se puede
// decir, el top y los perfiles. Errores con su código y texto. Solo navegador.
import { sessionHeaders } from "@/lib/account-store";
import type { MinigameId, MinigameProfile, TopBoard, TopPeriod, TopStatus } from "@/lib/minijuegos";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null
  ) {
    super(message);
  }
}

async function api<T>(input: string, init?: RequestInit & { session?: boolean }): Promise<T> {
  const { session, ...rest } = init ?? {};
  // Con sesión, la partida es de la cuenta (entra en el top) y el top lleva tu fila
  const auth = session ? await sessionHeaders() : {};
  const response = await fetch(input, { ...rest, headers: { "Content-Type": "application/json", ...auth } });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!response.ok) throw new ApiError(data.error ?? "No se ha podido conectar.", response.status, data.code ?? null);
  return data;
}

export const errorText = (error: unknown) => (error instanceof ApiError ? error.message : "Se ha perdido la conexión.");

const gameUrl = (game: MinigameId) => `/api/minijuegos/${encodeURIComponent(game)}`;

/** Lo que devuelve cada jugada: la partida, lo que se ve y, al acabar, qué ha pasado con el top. */
export type RunReply<V> = { run: string | null; view: V | null; top?: TopStatus };

/** Partida nueva, con la sesión si la hay (solo así entra en el top). */
export const startRun = <V>(game: MinigameId) =>
  api<RunReply<V>>(gameUrl(game), { method: "POST", cache: "no-store", body: JSON.stringify({ action: "start" }), session: true });

/** Una partida empezada (al recargar la página); `run` null si ya no existe. */
export const getRun = <V>(game: MinigameId, run: string) => api<RunReply<V>>(`${gameUrl(game)}?run=${encodeURIComponent(run)}`, { cache: "no-store" });

/** Una jugada, con un reintento si falla la red (reenviarla nunca cuenta dos veces: lo comprueba el servidor). */
export async function postMove<V>(game: MinigameId, body: { action: "answer" | "guess" | "teams"; run: string; index: number } & Record<string, unknown>) {
  const init = { method: "POST", cache: "no-store" as const, body: JSON.stringify(body) };
  try {
    return await api<RunReply<V>>(gameUrl(game), init);
  } catch (error) {
    if (error instanceof ApiError && error.status < 500) throw error;
    await new Promise((resolve) => setTimeout(resolve, 600));
    return api<RunReply<V>>(gameUrl(game), init);
  }
}

// A quién se puede decir en las partidas de un día: igual para todos (la CDN la guarda) y una vez por visita
const lists = new Map<string, Promise<unknown[]>>();

export function loadList<T>(game: MinigameId, day: string): Promise<T[]> {
  const key = `${game}|${day}`;
  let list = lists.get(key);
  if (!list) {
    list = api<{ list: unknown[] }>(`${gameUrl(game)}?lista&dia=${encodeURIComponent(day)}`).then((r) => r.list);
    list.catch(() => lists.delete(key));
    lists.set(key, list);
  }
  return list as Promise<T[]>;
}

/** El top de un juego: público (la CDN lo guarda) o, con sesión, con tu fila. */
export async function loadTop(game: MinigameId, period: TopPeriod, signedIn: boolean): Promise<TopBoard> {
  const url = `/api/minijuegos/top?juego=${encodeURIComponent(game)}&periodo=${period}`;
  const { board } = await api<{ board: TopBoard }>(url, signedIn ? { cache: "no-store", session: true } : undefined);
  return board;
}

export async function loadProfile(alias: string): Promise<MinigameProfile> {
  const { profile } = await api<{ profile: MinigameProfile }>(`/api/minijuegos/perfil?alias=${encodeURIComponent(alias)}`);
  return profile;
}
