// El top de cada minijuego (Tarea 8B.2).
//   GET ?juego=radar&periodo=semana|historico → {board}: los mejores (alias, imagen, Fundador y su cifra) y, con la sesión
//   abierta (`Authorization`), tu fila y los de alrededor.
// Sin sesión es igual para todos: en la CDN un rato. Con sesión, `no-store` (lleva tu fila). Nunca ids, emails ni nada de
// Google. Igual en los tres niveles de spoilers (nada depende de partidos).
import { connection } from "next/server";
import { accountsEnabled, accountUser } from "@/lib/account-server";
import { cdnHeaders } from "@/lib/cache-window";
import { getTop } from "@/lib/minijuegos-server";
import { minigameOf, type TopPeriod } from "@/lib/minijuegos";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "no-store" };
const PUBLIC_S = 30;
const MAX_CALLS = 60;

const isRateLimited = createRateLimiter();

const json = (body: unknown, status = 200, headers: Record<string, string> = NO_STORE) => Response.json(body, { status, headers });

export async function GET(request: Request) {
  await connection();
  if (!accountsEnabled()) return json({ error: "El top no está disponible ahora mismo.", code: "disabled" }, 503);
  if (isRateLimited(clientIp(request), MAX_CALLS)) return json({ error: "Demasiadas peticiones seguidas: espera un minuto." }, 429);
  const search = new URL(request.url).searchParams;
  const game = minigameOf(search.get("juego") ?? "");
  const period = search.get("periodo");
  if (!game?.ready) return json({ error: "Juego no encontrado" }, 404);
  if (period !== "semana" && period !== "historico") return json({ error: "Periodo no válido" }, 400);
  try {
    const user = request.headers.has("authorization") ? await accountUser(request) : null;
    const board = await getTop(game.id, period as TopPeriod, user);
    return json({ board }, 200, user ? NO_STORE : cdnHeaders({ fresh: PUBLIC_S, expire: PUBLIC_S * 4 }));
  } catch (error) {
    console.error("[api/minijuegos/top]", error instanceof Error ? error.message : error);
    return json({ error: "El top no está disponible ahora mismo. Inténtalo en un rato." }, 503);
  }
}
