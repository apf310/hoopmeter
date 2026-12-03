// Llamadas a los retos que se juegan con calma (Adivina el jugador, Carrera oculta, 3×3 y Tiro Ciego): errores con su código y texto.
import { sessionHeaders } from "@/lib/account-store";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string | null
  ) {
    super(message);
  }
}

export async function api<T>(input: string, init?: RequestInit & { session?: boolean }): Promise<T> {
  const { session, ...rest } = init ?? {};
  // Con sesión (al empezar una partida, Tarea 8.6), la partida es de la cuenta y puntúa en el ranking
  const auth = session ? await sessionHeaders() : {};
  const response = await fetch(input, { ...rest, headers: { "Content-Type": "application/json", ...auth } });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string; code?: string };
  if (!response.ok) throw new ApiError(data.error ?? "No se ha podido conectar.", response.status, data.code ?? null);
  return data;
}

/**
 * Una jugada, con un reintento si falla la red (reenviarla nunca cuenta dos veces: lo comprueba el servidor). La primera
 * (sin partida) lleva la sesión: con ella, si la cuenta ya tenía la de hoy, el servidor devuelve esa.
 */
export async function postMove<T>(url: string, body: { run: string | null } & Record<string, unknown>): Promise<T> {
  const init = { method: "POST", cache: "no-store" as const, body: JSON.stringify(body), session: body.run === null };
  try {
    return await api<T>(url, init);
  } catch (error) {
    // Sin partida, reintentar podría empezar otra: solo se reintenta lo que ya tiene número
    if ((error instanceof ApiError && error.status < 500) || body.run === null) throw error;
    await new Promise((resolve) => setTimeout(resolve, 600));
    return api<T>(url, init);
  }
}

export const errorText = (error: unknown) => (error instanceof ApiError ? error.message : "Se ha perdido la conexión.");

/** "a la primera", "a la 3.ª". */
export const attemptText = (n: number) => (n === 1 ? "a la primera" : `a la ${n}.ª`);
