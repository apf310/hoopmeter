// El Quinteto de 160 M$ (Tarea 8.9): cinco jugadores de esa noche y un sexto hombre, antes del primer salto inicial.
//   GET ?nivel=1|2|3                         → {quinteto}: la jornada de ahora (partidos, quién se puede fichar y, con
//                                              sesión, tu quinteto y el de la jornada anterior), sin cómo les fue salvo
//                                              que ese nivel pueda verlo (Nivel 3, o jornadas anteriores a la última
//                                              empezada: "antes de la jornada")
//   POST {day, lineup} (con sesión)          → {picks}: guarda el quinteto entero (seis huecos; todo null lo borra)
// Sin sesión, la previa es pública y va a la CDN 30 s (cada nivel en su dirección). El cierre y las reglas los comprueba la
// base de datos con su hora y sus salarios: el cliente solo manda ids. La IP solo cuenta peticiones en memoria un minuto.
import { connection } from "next/server";
import { accountsEnabled, accountUser } from "@/lib/account-server";
import { cdnHeaders } from "@/lib/cache-window";
import { levelParam } from "@/lib/porra";
import { parseLineupRequest, SLOT_PROBLEM_TEXT } from "@/lib/quinteto";
import { getQuinteto, saveLineup } from "@/lib/quinteto-server";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "no-store" };
const PUBLIC_S = 30;
const MAX_READS = 60;
const MAX_SAVES = 90;

const isRateLimited = createRateLimiter();

const json = (body: unknown, status = 200, headers: Record<string, string> = NO_STORE) => Response.json(body, { status, headers });

const unavailable = (error: unknown) => {
  console.error("[api/juegos/quinteto]", error instanceof Error ? error.message : error);
  return json({ error: "El Quinteto no está disponible ahora mismo. Inténtalo en un rato." }, 503);
};

export async function GET(request: Request) {
  await connection();
  if (!accountsEnabled()) return json({ error: "El Quinteto no está disponible ahora mismo.", code: "disabled" }, 503);
  if (isRateLimited(`r|${clientIp(request)}`, MAX_READS)) return json({ error: "Demasiadas peticiones seguidas: espera un minuto." }, 429);
  const level = levelParam(new URL(request.url).searchParams.get("nivel"));
  const signedIn = request.headers.has("authorization");
  try {
    const user = signedIn ? await accountUser(request) : null;
    if (signedIn && !user) return json({ error: "Tu sesión ha caducado: vuelve a entrar.", code: "session" }, 401);
    const quinteto = await getQuinteto({ user, level });
    return json({ quinteto }, 200, user ? NO_STORE : cdnHeaders({ fresh: PUBLIC_S, expire: PUBLIC_S * 2 }));
  } catch (error) {
    return unavailable(error);
  }
}

export async function POST(request: Request) {
  await connection();
  if (!accountsEnabled()) return json({ error: "El Quinteto no está disponible ahora mismo.", code: "disabled" }, 503);
  if (isRateLimited(`w|${clientIp(request)}`, MAX_SAVES)) return json({ error: "Demasiados cambios seguidos: espera un minuto." }, 429);
  const body = parseLineupRequest(await request.json().catch(() => null));
  if (!body) return json({ error: "Quinteto no válido." }, 400);
  try {
    const user = await accountUser(request);
    if (!user) return json({ error: "Entra con tu cuenta para jugar el Quinteto.", code: "session" }, 401);
    const result = await saveLineup(user, body.day, body.lineup);
    switch (result.status) {
      case "ok":
        return json({ picks: result.picks });
      case "closed":
        return json({ error: "Ya ha empezado el primer partido: el quinteto está cerrado.", code: "closed" }, 409);
      case "no-account":
        return json({ error: "Elige tu alias para jugar el Quinteto.", code: "no-account" }, 403);
      case "invalid":
        return json({ error: `${SLOT_PROBLEM_TEXT[result.reason]}.`, code: result.reason }, 422);
    }
  } catch (error) {
    return unavailable(error);
  }
}
