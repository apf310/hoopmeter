// La Porra (Tarea 8.8): ganador y franja de nota de cada partido de la jornada, antes de su salto inicial.
//   GET ?nivel=1|2|3                       → {porra}: la jornada de ahora (y, con sesión, la anterior), sin resultados
//                                            salvo que ese nivel pueda verlos (Nivel 3, o jornadas anteriores a la
//                                            última empezada: "antes de la jornada")
//   POST {game, winner, band} (con sesión) → {mine, counts}: guarda la elección (sin ganador ni franja, la borra)
// Sin sesión, la previa es pública y va a la CDN 30 s (cada nivel en su dirección). El cierre lo decide la base de datos
// con su hora: el reloj del dispositivo no cuenta. La IP solo cuenta peticiones en memoria durante un minuto.
import { connection } from "next/server";
import { accountsEnabled, accountUser } from "@/lib/account-server";
import { cdnHeaders } from "@/lib/cache-window";
import { levelParam, parsePickRequest } from "@/lib/porra";
import { getPorra, savePick } from "@/lib/porra-server";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "no-store" };
const PUBLIC_S = 30;
const MAX_READS = 60;
const MAX_PICKS = 90;

const isRateLimited = createRateLimiter();

const json = (body: unknown, status = 200, headers: Record<string, string> = NO_STORE) => Response.json(body, { status, headers });

const unavailable = (error: unknown) => {
  console.error("[api/juegos/porra]", error instanceof Error ? error.message : error);
  return json({ error: "La Porra no está disponible ahora mismo. Inténtalo en un rato." }, 503);
};

export async function GET(request: Request) {
  await connection();
  if (!accountsEnabled()) return json({ error: "La Porra no está disponible ahora mismo.", code: "disabled" }, 503);
  if (isRateLimited(`r|${clientIp(request)}`, MAX_READS)) return json({ error: "Demasiadas peticiones seguidas: espera un minuto." }, 429);
  const level = levelParam(new URL(request.url).searchParams.get("nivel"));
  const signedIn = request.headers.has("authorization");
  try {
    const user = signedIn ? await accountUser(request) : null;
    if (signedIn && !user) return json({ error: "Tu sesión ha caducado: vuelve a entrar.", code: "session" }, 401);
    const porra = await getPorra({ user, level });
    return json({ porra }, 200, user ? NO_STORE : cdnHeaders({ fresh: PUBLIC_S, expire: PUBLIC_S * 2 }));
  } catch (error) {
    return unavailable(error);
  }
}

export async function POST(request: Request) {
  await connection();
  if (!accountsEnabled()) return json({ error: "La Porra no está disponible ahora mismo.", code: "disabled" }, 503);
  if (isRateLimited(`w|${clientIp(request)}`, MAX_PICKS)) return json({ error: "Demasiadas elecciones seguidas: espera un minuto." }, 429);
  const pick = parsePickRequest(await request.json().catch(() => null));
  if (!pick) return json({ error: "Elección no válida." }, 400);
  try {
    const user = await accountUser(request);
    if (!user) return json({ error: "Entra con tu cuenta para jugar la Porra.", code: "session" }, 401);
    const result = await savePick(user, pick.game, pick.winner, pick.band);
    switch (result.status) {
      case "ok":
        return json({ mine: result.mine, counts: result.counts });
      case "closed":
        return json({ error: "Ese partido ya ha empezado: la porra está cerrada.", code: "closed" }, 409);
      case "not-found":
        return json({ error: "Ese partido no existe.", code: "not-found" }, 404);
      case "no-account":
        return json({ error: "Elige tu alias para jugar la Porra.", code: "no-account" }, 403);
    }
  } catch (error) {
    return unavailable(error);
  }
}
