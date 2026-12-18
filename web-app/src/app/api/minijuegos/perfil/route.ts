// Perfil público de un alias en los minijuegos (Tarea 8B.2): al tocarlo en el top.
//   GET ?alias=Triple_23 → {profile}: alias, imagen, Fundador, desde cuándo, su récord en cada juego y su vitrina
// Público (como el alias en el top) y en la CDN un minuto. Nunca el email, el nombre ni la foto de Google. Igual en los
// tres niveles de spoilers.
import { connection } from "next/server";
import { accountsEnabled } from "@/lib/account-server";
import { cdnHeaders } from "@/lib/cache-window";
import { getProfile } from "@/lib/minijuegos-server";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "no-store" };
const PUBLIC_S = 60;
const MAX_CALLS = 60;

const isRateLimited = createRateLimiter();

const json = (body: unknown, status = 200, headers: Record<string, string> = NO_STORE) => Response.json(body, { status, headers });

export async function GET(request: Request) {
  await connection();
  if (!accountsEnabled()) return json({ error: "Los perfiles no están disponibles ahora mismo.", code: "disabled" }, 503);
  if (isRateLimited(clientIp(request), MAX_CALLS)) return json({ error: "Demasiadas peticiones seguidas: espera un minuto." }, 429);
  const alias = new URL(request.url).searchParams.get("alias") ?? "";
  try {
    const profile = await getProfile(alias);
    if (!profile) return json({ error: "Ese alias no existe.", code: "not-found" }, 404);
    return json({ profile }, 200, cdnHeaders({ fresh: PUBLIC_S, expire: PUBLIC_S * 2 }));
  } catch (error) {
    console.error("[api/minijuegos/perfil]", error instanceof Error ? error.message : error);
    return json({ error: "El perfil no está disponible ahora mismo. Inténtalo en un rato." }, 503);
  }
}
