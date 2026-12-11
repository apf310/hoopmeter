"use client";

// Ranking general en el dispositivo (Tareas 8.6 y 8.18): llamadas a `/api/ranking` y `/api/ranking/perfil`, con una caché
// en memoria para que volver a la tabla sea instantáneo (lo guardado se pinta al momento y se pide de nuevo detrás). Con
// sesión, la tabla lleva tu fila (`yo=1`, nunca de la CDN); sin ella, la pública y en qué puesto irías con lo jugado en
// este dispositivo. Nada se guarda en el dispositivo. Igual en los tres niveles de spoilers.
import { sessionToken } from "@/lib/account-store";
import type { Board, Profile } from "@/lib/ranking";

export class RankingError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null
  ) {
    super(message);
  }
}

async function request<T>(url: string, token: string | null = null): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      cache: token ? "no-store" : "default",
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
  } catch {
    throw new RankingError("Se ha perdido la conexión.", 0, "network");
  }
  const data = (await response.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!response.ok) throw new RankingError(data.error ?? "No se ha podido conectar.", response.status, data.code ?? null);
  return data;
}

// ---------------------------------------------------------------------------------------------------------
// La tabla, con caché en memoria

const FRESH_MS = 20_000;
const boards = new Map<string, { at: number; board: Board }>();

const boardKey = (signedIn: boolean, points: number | null) => (signedIn ? "yo" : `p${points ?? "-"}`);

/** La última tabla que se ha visto así (para pintarla al momento). */
export function cachedBoard(signedIn: boolean, points: number | null): Board | null {
  return boards.get(boardKey(signedIn, points))?.board ?? null;
}

/**
 * La tabla. `signedIn` = hay sesión en el dispositivo (entonces va el token y llega tu fila); `points` = sin sesión, tus
 * puntos del Reto en este dispositivo (para "irías el 37.º").
 */
export async function loadBoard({ signedIn, points }: { signedIn: boolean; points: number | null }): Promise<Board> {
  const key = boardKey(signedIn, points);
  const cached = boards.get(key);
  if (cached && Date.now() - cached.at < FRESH_MS) return cached.board;
  const token = signedIn ? await sessionToken() : null;
  // Con sesión guardada y sin token, lo normal es que no haya conexión para renovarlo (la sesión sigue: Tarea 8.21)
  if (signedIn && !token) throw new RankingError("No se ha podido comprobar tu sesión: revisa la conexión.", 0, "network");
  const params = new URLSearchParams();
  if (token) params.set("yo", "1");
  else if (points !== null) params.set("puntos", String(points));
  const search = params.toString();
  const { board } = await request<{ board: Board }>(`/api/ranking${search ? `?${search}` : ""}`, token);
  boards.set(key, { at: Date.now(), board });
  return board;
}

// ---------------------------------------------------------------------------------------------------------
// Perfil

const profiles = new Map<string, Promise<Profile>>();

export function loadProfile(alias: string): Promise<Profile> {
  const key = alias.toLowerCase();
  let profile = profiles.get(key);
  if (!profile) {
    profile = request<{ profile: Profile }>(`/api/ranking/perfil?${new URLSearchParams({ alias })}`).then((data) => data.profile);
    profiles.set(key, profile);
    profile.catch(() => profiles.delete(key));
    // Un minuto, como la CDN
    setTimeout(() => profiles.delete(key), 60_000);
  }
  return profile;
}
