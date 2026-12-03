// Ligas privadas de los Juegos (Tarea 8.6): por enlace, con código secreto (nunca se listan).
//   GET ?codigo=X                          → {league: {name, members}}: lo que ve quien abre el enlace antes de entrar
//   GET (con sesión)                       → {leagues}: las tuyas (Tarea 8.14: con tu puesto en la temporada o el mes, el
//                                             líder, sus 2 retos de hoy y si ya los has hecho)
//   POST {action: "create", name}          → {code, name} (409 code "limit": ya estás en 10)
//   POST {action: "abierta"}               → {code, name}: entra en una liga abierta de este mes de tu nivel (Tarea 8.14)
//   POST {action: "join", code}            → {name} (404 "not-found", 409 "full" o "limit"; ya estar dentro vale)
//   POST {action: "leave", code}           → {ok}: la liga que se queda sin nadie se borra
// Todas menos la primera llevan el token de la sesión (`Authorization: Bearer …`). El nombre se comprueba aquí
// (`checkLeagueName`: sin insultos ni hacerse pasar por la app). La IP solo cuenta peticiones en memoria un minuto.
import { connection } from "next/server";
import { accountsEnabled, accountUser } from "@/lib/account-server";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { checkLeagueName, MAX_LEAGUE_MEMBERS, MAX_LEAGUES, parseLeagueCode } from "@/lib/ranking";
import { createLeague, joinLeague, joinOpenLeague, leagueInfo, leaveLeague, myLeagues } from "@/lib/ranking-server";
import { levelParam } from "@/lib/porra";
import { porraCutoffFor } from "@/lib/porra-server";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_CALLS = 40;
const MAX_LOOKUPS = 20;

const isRateLimited = createRateLimiter();

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: NO_STORE });

const unavailable = (error: unknown) => {
  console.error("[api/ligas]", error instanceof Error ? error.message : error);
  return json({ error: "Las ligas no están disponibles ahora mismo. Inténtalo en un rato." }, 503);
};

type Handler = (user: string) => Promise<Response>;

async function withUser(request: Request, handler: Handler): Promise<Response> {
  try {
    const user = await accountUser(request);
    if (!user) return json({ error: "Tu sesión ha caducado: vuelve a entrar.", code: "session" }, 401);
    if (isRateLimited(`user:${user}`, MAX_CALLS)) return json({ error: "Demasiadas peticiones seguidas: espera un minuto." }, 429);
    return await handler(user);
  } catch (error) {
    return unavailable(error);
  }
}

export async function GET(request: Request) {
  await connection();
  if (!accountsEnabled()) return json({ error: "Las ligas no están disponibles ahora mismo.", code: "disabled" }, 503);
  const params = new URL(request.url).searchParams;
  const codeParam = params.get("codigo");
  if (codeParam !== null) {
    // Probar códigos al azar no lleva a ninguna parte (60 bits), pero tampoco se deja intentarlo
    if (isRateLimited(`info:${clientIp(request)}`, MAX_LOOKUPS)) return json({ error: "Demasiadas peticiones seguidas: espera un minuto." }, 429);
    const code = parseLeagueCode(codeParam);
    if (!code) return json({ error: "Ese enlace no es de ninguna liga.", code: "not-found" }, 404);
    try {
      const league = await leagueInfo(code);
      return league ? json({ league }) : json({ error: "Esa liga ya no existe.", code: "not-found" }, 404);
    } catch (error) {
      return unavailable(error);
    }
  }
  const level = levelParam(params.get("nivel"));
  return withUser(request, async (user) => json({ leagues: await myLeagues(user, await porraCutoffFor(level)) }));
}

export async function POST(request: Request) {
  if (!accountsEnabled()) return json({ error: "Las ligas no están disponibles ahora mismo.", code: "disabled" }, 503);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  return withUser(request, async (user) => {
    switch (body?.action) {
      case "create": {
        const check = checkLeagueName(typeof body.name === "string" ? body.name : "");
        if (!check.ok) return json({ error: check.message, code: "name" }, 400);
        const created = await createLeague(user, check.name);
        if (created.status === "ok" && "code" in created) return json({ code: created.code, name: check.name });
        if (created.status === "limit") return json({ error: `Ya estás en ${MAX_LEAGUES} ligas: sal de alguna para crear otra.`, code: "limit" }, 409);
        return json({ error: "Antes tienes que crear tu cuenta.", code: "no-account" }, 404);
      }
      case "join": {
        const code = parseLeagueCode(typeof body.code === "string" ? body.code : "");
        if (!code) return json({ error: "Ese código no es de ninguna liga.", code: "not-found" }, 404);
        const { status, name } = await joinLeague(user, code);
        switch (status) {
          case "ok":
          case "already":
            return json({ code, name, already: status === "already" });
          case "full":
            return json({ error: `Esta liga ya está completa (${MAX_LEAGUE_MEMBERS} personas).`, code: "full" }, 409);
          case "limit":
            return json({ error: `Ya estás en ${MAX_LEAGUES} ligas: sal de alguna para entrar en esta.`, code: "limit" }, 409);
          case "no-account":
            return json({ error: "Antes tienes que crear tu cuenta.", code: "no-account" }, 404);
          default:
            return json({ error: "Esa liga ya no existe.", code: "not-found" }, 404);
        }
      }
      case "abierta": {
        const joined = await joinOpenLeague(user);
        if (joined.status === "ok" || joined.status === "already") return json({ code: joined.code, name: joined.name, already: joined.status === "already" });
        if (joined.status === "limit") return json({ error: `Ya estás en ${MAX_LEAGUES} ligas: sal de alguna para entrar en una abierta.`, code: "limit" }, 409);
        return json({ error: "Antes tienes que crear tu cuenta.", code: "no-account" }, 404);
      }
      case "leave": {
        const code = parseLeagueCode(typeof body.code === "string" ? body.code : "");
        if (!code) return json({ error: "Esa liga no existe.", code: "not-found" }, 404);
        await leaveLeague(user, code);
        return json({ ok: true });
      }
      default:
        return json({ error: "Acción no válida" }, 400);
    }
  });
}
