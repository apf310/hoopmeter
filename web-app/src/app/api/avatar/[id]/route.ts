// Foto de perfil (Tarea 8.22): GET /api/avatar/<id> → la imagen (WebP o JPEG de 192 px).
// El id es al azar (nunca el de la cuenta) y solo responde mientras la foto siga siendo la imagen de su cuenta: al
// cambiarla, quitarla o por denuncias, deja de existir. La CDN la guarda un día (el ranking ya no la nombra al quitarla).
import { connection } from "next/server";
import { accountsEnabled, getPhoto } from "@/lib/account-server";
import { isPhotoId } from "@/lib/avatars";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const MAX_CALLS = 300;
const isRateLimited = createRateLimiter();

const notFound = () => new Response(null, { status: 404, headers: { "Cache-Control": "public, max-age=60, s-maxage=300" } });

export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await ctx.params;
  if (!isPhotoId(id) || !accountsEnabled()) return notFound();
  if (isRateLimited(clientIp(request), MAX_CALLS)) return new Response(null, { status: 429, headers: { "Cache-Control": "no-store" } });
  try {
    const photo = await getPhoto(id);
    if (!photo) return notFound();
    return new Response(photo.bytes, {
      headers: {
        "Content-Type": photo.mime,
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'",
      },
    });
  } catch (error) {
    console.error("[api/avatar]", error instanceof Error ? error.message : error);
    return new Response(null, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
