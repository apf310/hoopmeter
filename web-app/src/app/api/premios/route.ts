// Tus premios (Tarea 8.7). Todas las llamadas llevan el token de la sesión (`Authorization: Bearer …`).
//   GET                                      → {pieces, showcase}: todas tus piezas (con su dibujo) y las de tu vitrina
//   POST {action: "seen", ids: [...]}         → {ok}: ya las has visto (la entrega con foco no vuelve a salir)
//   POST {action: "showcase", ids: [...]}     → {ok}: las (como mucho) 3 de tu perfil público; [] = tus 3 mejores
// Las piezas las reparte la base de datos (`premios.sql`); nada de aquí depende de partidos.
import { connection } from "next/server";
import { accountsEnabled, accountUser } from "@/lib/account-server";
import { isPieceRef, markSeen, myPrizes, saveShowcase } from "@/lib/prizes-server";
import { SHOWCASE_SIZE } from "@/lib/prizes";
import { createRateLimiter } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_CALLS = 40;
const MAX_SEEN = 100;

const isRateLimited = createRateLimiter();

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: NO_STORE });

async function withUser(request: Request, handler: (user: string) => Promise<Response>): Promise<Response> {
  await connection();
  if (!accountsEnabled()) return json({ error: "Los premios no están disponibles ahora mismo.", code: "disabled" }, 503);
  try {
    const user = await accountUser(request);
    if (!user) return json({ error: "Tu sesión ha caducado: vuelve a entrar.", code: "session" }, 401);
    if (isRateLimited(user, MAX_CALLS)) return json({ error: "Demasiadas peticiones seguidas: espera un minuto." }, 429);
    return await handler(user);
  } catch (error) {
    console.error("[api/premios]", error instanceof Error ? error.message : error);
    return json({ error: "Tus premios no están disponibles ahora mismo. Inténtalo en un rato." }, 503);
  }
}

export function GET(request: Request) {
  return withUser(request, async (user) => json(await myPrizes(user)));
}

export function POST(request: Request) {
  return withUser(request, async (user) => {
    const body = (await request.json().catch(() => null)) as { action?: unknown; ids?: unknown } | null;
    const ids = Array.isArray(body?.ids) ? body.ids : null;
    if (!ids || !ids.every(isPieceRef) || new Set(ids).size !== ids.length) return json({ error: "Petición no válida." }, 400);
    if (body?.action === "seen") {
      if (ids.length > MAX_SEEN) return json({ error: "Petición no válida." }, 400);
      await markSeen(user, ids);
      return json({ ok: true });
    }
    if (body?.action === "showcase") {
      if (ids.length > SHOWCASE_SIZE) return json({ error: `Como mucho ${SHOWCASE_SIZE} piezas.` }, 400);
      const status = await saveShowcase(user, ids);
      return status === "ok" ? json({ ok: true }) : json({ error: "Esa pieza no es tuya.", code: "not-yours" }, 403);
    }
    return json({ error: "Petición no válida." }, 400);
  });
}
