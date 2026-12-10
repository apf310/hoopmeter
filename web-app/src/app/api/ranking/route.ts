// Ranking general de los Juegos (Tareas 8.6, 8.13 y 8.18): los puntos del Reto de esta temporada.
//   GET                                     → {board}: el podio y los mejores (público, en la CDN 30 s)
//   GET ?puntos=73                          → {board} con `as`: en qué puesto irías sin cuenta
//   GET ?yo=1 (Authorization: Bearer …)    → {board} con tu fila y los de tu alrededor
// Solo alias, puntos y liga de cada uno: nunca ids ni nada de Google. `yo=1` = otra dirección para la CDN, que así nunca
// da a nadie la tabla de otro. El Reto no depende de partidos: igual en los tres niveles de spoilers.
import { connection } from "next/server";
import { accountsEnabled, accountUser } from "@/lib/account-server";
import { cdnHeaders } from "@/lib/cache-window";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { getBoard } from "@/lib/ranking-server";

const NO_STORE = { "Cache-Control": "no-store" };
const PUBLIC_S = 30;
const MAX_CALLS = 60;
/** Más que esto no lo guarda una cuenta (`account_set_elo`, cuentas.sql). */
const MAX_POINTS = 100_000;

const isRateLimited = createRateLimiter();

const json = (body: unknown, status = 200, headers: Record<string, string> = NO_STORE) => Response.json(body, { status, headers });

export async function GET(request: Request) {
  await connection();
  if (!accountsEnabled()) return json({ error: "El ranking no está disponible ahora mismo.", code: "disabled" }, 503);
  if (isRateLimited(clientIp(request), MAX_CALLS)) return json({ error: "Demasiadas peticiones seguidas: espera un minuto." }, 429);

  const params = new URL(request.url).searchParams;
  const pointsParam = params.get("puntos");
  const points = pointsParam !== null && /^\d{1,6}$/.test(pointsParam) ? Math.min(Number(pointsParam), MAX_POINTS) : null;
  const mine = params.get("yo") === "1";

  try {
    const user = mine ? await accountUser(request) : null;
    if (mine && !user) return json({ error: "Tu sesión ha caducado: vuelve a entrar.", code: "session" }, 401);
    const board = await getBoard({ user, points });
    return json({ board }, 200, mine ? NO_STORE : cdnHeaders({ fresh: PUBLIC_S, expire: PUBLIC_S * 2 }));
  } catch (error) {
    console.error("[api/ranking]", error instanceof Error ? error.message : error);
    return json({ error: "El ranking no está disponible ahora mismo. Inténtalo en un rato." }, 503);
  }
}
