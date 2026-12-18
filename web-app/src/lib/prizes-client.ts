"use client";

// Premios en el dispositivo (Tarea 8.7): `/api/premios` (los tuyos, con sesión), con
// caché en memoria para que volver al portal (/minijuegos) o a /cuenta sea instantáneo. Nada se guarda en el dispositivo.
import { useEffect, useState, useSyncExternalStore } from "react";
import { sessionToken, useAccount } from "@/lib/account-store";
import { parsePieces, type Piece } from "@/lib/prizes";

export class PrizesError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

async function request<T>(url: string, { token, body }: { token?: string | null; body?: unknown } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: body === undefined ? "GET" : "POST",
      cache: token ? "no-store" : "default",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new PrizesError("Se ha perdido la conexión.", 0);
  }
  const data = (await response.json().catch(() => ({}))) as T & { error?: string };
  if (!response.ok) throw new PrizesError(data.error ?? "No se ha podido conectar.", response.status);
  return data;
}

// ---------------------------------------------------------------------------------------------------------
// Los tuyos

export type MyPrizes = { pieces: Piece[]; showcase: string[] };

let mine: { at: number; value: MyPrizes } | null = null;
let pending: Promise<MyPrizes> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const FRESH_MS = 60_000;

export function loadMyPrizes(force = false): Promise<MyPrizes> {
  if (!force && mine && Date.now() - mine.at < FRESH_MS) return Promise.resolve(mine.value);
  pending ??= (async () => {
    const token = await sessionToken();
    if (!token) throw new PrizesError("Entra con tu cuenta.", 401);
    const raw = await request<{ pieces?: unknown; showcase?: unknown }>("/api/premios", { token });
    const value = { pieces: parsePieces(raw.pieces), showcase: Array.isArray(raw.showcase) ? raw.showcase.filter((x): x is string => typeof x === "string") : [] };
    mine = { at: Date.now(), value };
    emit();
    return value;
  })().finally(() => {
    pending = null;
  });
  return pending;
}

function update(change: (value: MyPrizes) => MyPrizes) {
  if (!mine) return;
  mine = { at: mine.at, value: change(mine.value) };
  emit();
}

/** Ya has visto estas piezas: la entrega no vuelve a salir (también en tus otros dispositivos). */
export async function markSeen(ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  update((v) => ({ ...v, pieces: v.pieces.map((p) => (ids.includes(p.id) ? { ...p, seen: true } : p)) }));
  const token = await sessionToken();
  if (token) await request("/api/premios", { token, body: { action: "seen", ids } }).catch(() => undefined);
}

/** Guarda las piezas de tu perfil público. */
export async function saveShowcase(ids: readonly string[]): Promise<void> {
  const token = await sessionToken();
  if (!token) throw new PrizesError("Entra con tu cuenta.", 401);
  await request("/api/premios", { token, body: { action: "showcase", ids } });
  update((v) => ({ ...v, showcase: [...ids] }));
}

/** Al cerrar sesión. */
export function forgetMyPrizes() {
  mine = null;
  emit();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/**
 * Tus premios con la sesión abierta: `undefined` mientras no se sabe, `null` sin cuenta (o si no llegan). Se piden al
 * montar y se refrescan cada minuto como mucho.
 */
export function useMyPrizes(): MyPrizes | null | undefined {
  const account = useAccount();
  const alias = account.status === "ready" ? account.account.alias : null;
  const value = useSyncExternalStore(subscribe, () => mine?.value, () => undefined);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!alias) return;
    // Otra cuenta en este dispositivo: lo de la anterior no vale
    if (owner !== alias) {
      owner = alias;
      forgetMyPrizes();
    }
    let alive = true;
    loadMyPrizes().then(
      () => alive && setFailed(false),
      () => alive && setFailed(true)
    );
    return () => {
      alive = false;
    };
  }, [alias]);
  if (account.status === "unknown" || account.status === "loading") return undefined;
  if (!alias) return null;
  return value ?? (failed ? null : undefined);
}

/** De quién son las piezas guardadas en memoria. */
let owner: string | null = null;
