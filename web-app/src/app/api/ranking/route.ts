// Ranking de los Juegos (Tarea 8.6): el general y el de cada liga privada. Tarea 8.13: el general (sin `liga`) es el de los
// puntos del Reto de esta temporada y no tiene periodos (`periodo` solo vale en las ligas).
//   GET ?periodo=hoy|semana|mes|temporada                  → {board}: los primeros (público, en la CDN 30 s)
//   GET ?periodo=…&puntos=73                               → {board} con `as`: en qué puesto irías sin cuenta
//   GET ?periodo=…&yo=1      (Authorization: Bearer …)    → {board} con tu fila, los de alrededor y lo que has subido
//   GET ?periodo=…&liga=CODIGO&yo=1 (con sesión)           → {board} de una liga tuya (403 si no estás en ella)
//   …&nivel=3                                             → con la Porra al día (Tarea 8.8); sin él, "antes de la jornada"
// Solo alias, puntos y liga de cada uno: nunca ids ni nada de Google. `yo=1` = otra dirección para la CDN, que así
// nunca da a nadie la tabla de otro. Los retos no dependen de partidos; la Porra sí: en los Niveles 1 y 2 solo suma las
// jornadas anteriores a la última empezada (`porraBefore`).
import { connection } from "next/server";
import { accountsEnabled, accountUser } from "@/lib/account-server";
import { cdnHeaders } from "@/lib/cache-window";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { levelParam } from "@/lib/porra";
import { porraCutoffFor } from "@/lib/porra-server";
import { DEFAULT_PERIOD, isPeriod, parseLeagueCode } from "@/lib/ranking";
import { getBoard } from "@/lib/ranking-server";

const NO_STORE = { "Cache-Control": "no-store" };
const PUBLIC_S = 30;
const MAX_CALLS = 60;
/** Más que esto no se puede sacar en una temporada (20 al día en el Reto; en las ligas, 100 al día). */
const MAX_POINTS = 100 * 366;

const isRateLimited = createRateLimiter();

const json = (body: unknown, status = 200, headers: Record<string, string> = NO_STORE) => Response.json(body, { status, headers });

export async function GET(request: Request) {
  await connection();
  if (!accountsEnabled()) return json({ error: "El ranking no está disponible ahora mismo.", code: "disabled" }, 503);
  if (isRateLimited(clientIp(request), MAX_CALLS)) return json({ error: "Demasiadas peticiones seguidas: espera un minuto." }, 429);

  const params = new URL(request.url).searchParams;
  const periodParam = params.get("periodo");
  const period = isPeriod(periodParam) ? periodParam : DEFAULT_PERIOD;
  const leagueParam = params.get("liga");
  const league = leagueParam === null ? null : parseLeagueCode(leagueParam);
  if (leagueParam !== null && !league) return json({ error: "Esa liga no existe." , code: "not-found" }, 404);
  const pointsParam = params.get("puntos");
  const points = pointsParam !== null && /^\d{1,6}$/.test(pointsParam) ? Math.min(Number(pointsParam), MAX_POINTS) : null;
  const mine = params.get("yo") === "1";
  const level = levelParam(params.get("nivel"));

  try {
    const user = mine ? await accountUser(request) : null;
    if (mine && !user) return json({ error: "Tu sesión ha caducado: vuelve a entrar.", code: "session" }, 401);
    if (league && !user) return json({ error: "Entra con tu cuenta para ver la liga.", code: "session" }, 401);

    const result = await getBoard({ period, league, user, points, porraBefore: await porraCutoffFor(level) });
    if ("error" in result) {
      return result.error === "not-member"
        ? json({ error: "No estás en esta liga.", code: "not-member" }, 403)
        : json({ error: "Esa liga no existe.", code: "not-found" }, 404);
    }
    return json({ board: result.board }, 200, mine ? NO_STORE : cdnHeaders({ fresh: PUBLIC_S, expire: PUBLIC_S * 2 }));
  } catch (error) {
    console.error("[api/ranking]", error instanceof Error ? error.message : error);
    return json({ error: "El ranking no está disponible ahora mismo. Inténtalo en un rato." }, 503);
  }
}
