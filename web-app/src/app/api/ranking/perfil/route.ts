// Perfil de un alias en el ranking (Tarea 8.6): al tocarlo en una tabla.
//   GET ?alias=Triple_23 → {profile}: liga y puntos del Reto, racha y su puesto en el general
//   …&nivel=3            → con la Porra al día (Tarea 8.8); sin él, "antes de la jornada"
// Público (como el alias en las tablas) y en la CDN un minuto. Nunca el email, el nombre ni la foto de Google.
import { connection } from "next/server";
import { accountsEnabled } from "@/lib/account-server";
import { cdnHeaders } from "@/lib/cache-window";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { levelParam } from "@/lib/porra";
import { porraCutoffFor } from "@/lib/porra-server";
import { getProfile } from "@/lib/ranking-server";

const NO_STORE = { "Cache-Control": "no-store" };
const PUBLIC_S = 60;
const MAX_CALLS = 60;

const isRateLimited = createRateLimiter();

const json = (body: unknown, status = 200, headers: Record<string, string> = NO_STORE) => Response.json(body, { status, headers });

export async function GET(request: Request) {
  await connection();
  if (!accountsEnabled()) return json({ error: "El ranking no está disponible ahora mismo.", code: "disabled" }, 503);
  if (isRateLimited(clientIp(request), MAX_CALLS)) return json({ error: "Demasiadas peticiones seguidas: espera un minuto." }, 429);
  const params = new URL(request.url).searchParams;
  const alias = params.get("alias") ?? "";
  try {
    const profile = await getProfile(alias, await porraCutoffFor(levelParam(params.get("nivel"))));
    if (!profile) return json({ error: "Ese alias no existe.", code: "not-found" }, 404);
    return json({ profile }, 200, cdnHeaders({ fresh: PUBLIC_S, expire: PUBLIC_S * 2 }));
  } catch (error) {
    console.error("[api/ranking/perfil]", error instanceof Error ? error.message : error);
    return json({ error: "El perfil no está disponible ahora mismo. Inténtalo en un rato." }, 503);
  }
}
