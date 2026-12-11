// Cuentas (Tarea 8.5). Todas las llamadas llevan el token de la sesión (`Authorization: Bearer …`), que se comprueba con
// Supabase Auth: la base de datos solo recibe el id del usuario ya comprobado.
//   GET                                          → {account}: la cuenta, o null si aún no ha elegido alias
//   POST {action: "create", alias, adult: true}  → {account} (409 code "taken" si el alias ya es de otra persona)
//   POST {action: "rename", alias}               → {alias} (409 code "taken" o "too-soon" con `next`)
//   POST {action: "claim", receipts: [...]}      → {results}: apunta los resultados con recibo válido y da todos los de la cuenta
//   POST {action: "favorites", favorites, at}    → {favorites, at}: los que valen (gana el cambio más reciente)
//   POST {action: "passport", changes: [...]}    → {entries}: apunta los cambios del pasaporte y da el de la cuenta (8.12)
//   POST {action: "avatar", avatar: "a:balon"|null} → {avatar}: avatar de dibujo o la inicial (Tarea 8.22)
//   POST {action: "photo", image: "<base64>"}    → {avatar}: la foto, solo si la aprueba la revisión (422 code "rejected")
//   POST {action: "report", alias}               → {status, message}: denuncia la foto de ese alias
//   DELETE                                        → {ok}: borra la cuenta, sus datos y el usuario de Auth
// El alias se comprueba aquí (`checkAlias`: formato, reservados y palabras ofensivas). Nunca el nivel de spoilers.
import { ALIAS_MESSAGES, aliasKey, checkAlias } from "@/lib/alias";
import { saveAppError } from "@/lib/app-errors";
import { isAvatarId, PHOTO_MAX_BYTES, PHOTO_TRIES_PER_DAY, REPORT_MESSAGES, sniffPhoto } from "@/lib/avatars";
import { buildReport } from "@/lib/error-report";
import { REJECT_MESSAGE, reviewPhoto } from "@/lib/photo-review";
import {
  accountsEnabled,
  accountUser,
  claimResults,
  createAccount,
  deleteAccount,
  getAccount,
  MAX_CLAIM,
  renameAccount,
  reportPhoto,
  saveFavorites,
  savePhoto,
  setAvatar,
  syncPassport,
  tryPhoto,
} from "@/lib/account-server";
import { parseFavorites } from "@/lib/favorites";
import { LEGAL } from "@/lib/legal";
import { readChanges } from "@/lib/pasaporte";

const NO_STORE = { "Cache-Control": "no-store" };
const WINDOW_MS = 60_000;
const MAX_CALLS = 40;

const recent = new Map<string, number[]>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const hits = (recent.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  hits.push(now);
  recent.set(key, hits);
  if (recent.size > 5_000) {
    for (const [k, times] of recent) if (times.every((at) => now - at >= WINDOW_MS)) recent.delete(k);
  }
  return hits.length > MAX_CALLS;
}

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: NO_STORE });

type Handler = (user: string, request: Request) => Promise<Response>;

/** Comprueba que hay cuentas, la sesión y el ritmo de llamadas; los fallos de Supabase, 503 (la app no cierra la sesión). */
async function withUser(request: Request, handler: Handler): Promise<Response> {
  if (!accountsEnabled()) return json({ error: "Las cuentas no están disponibles ahora mismo.", code: "disabled" }, 503);
  try {
    const user = await accountUser(request);
    if (!user) return json({ error: "Tu sesión ha caducado: vuelve a entrar.", code: "session" }, 401);
    if (isRateLimited(user)) return json({ error: "Demasiadas peticiones seguidas: espera un minuto." }, 429);
    return await handler(user, request);
  } catch (error) {
    console.error("[api/cuenta]", error instanceof Error ? error.message : error);
    if (error instanceof Error && /Sin cuenta/.test(error.message)) return json({ error: "Aún no has creado tu cuenta.", code: "no-account" }, 404);
    return json({ error: "Tu cuenta no está disponible ahora mismo. Inténtalo en un rato." }, 503);
  }
}

export async function GET(request: Request) {
  return withUser(request, async (user) => json({ account: await getAccount(user) }));
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  return withUser(request, async (user) => {
    switch (body?.action) {
      case "create": {
        if (body.adult !== true) return json({ error: `Hace falta tener ${LEGAL.minAge} años o más.` }, 400);
        const check = checkAlias(typeof body.alias === "string" ? body.alias : "");
        if (!check.ok) return json({ error: check.message, code: check.problem }, 400);
        const status = await createAccount(user, check.alias, check.key);
        if (status === "taken") return json({ error: ALIAS_MESSAGES.taken, code: "taken" }, 409);
        return json({ account: await getAccount(user) });
      }
      case "rename": {
        const check = checkAlias(typeof body.alias === "string" ? body.alias : "");
        if (!check.ok) return json({ error: check.message, code: check.problem }, 400);
        const result = await renameAccount(user, check.alias, check.key);
        if (result.status === "taken") return json({ error: ALIAS_MESSAGES.taken, code: "taken" }, 409);
        if (result.status === "too-soon") return json({ error: "Solo se puede cambiar una vez por semana.", code: "too-soon", next: result.next }, 409);
        return json({ alias: check.alias });
      }
      case "claim": {
        const receipts = body.receipts;
        if (!Array.isArray(receipts) || receipts.length > MAX_CLAIM) return json({ error: "Resultados no válidos" }, 400);
        return json({ results: await claimResults(user, receipts) });
      }
      case "favorites": {
        const at = body.at;
        if (typeof at !== "number" || !Number.isSafeInteger(at) || at <= 0) return json({ error: "Favoritos no válidos" }, 400);
        // Solo lo que se guardaría en el dispositivo: ids, nombres y equipo, con el tope de siempre
        const favorites = parseFavorites(JSON.stringify(body.favorites ?? null));
        return json(await saveFavorites(user, favorites, at));
      }
      case "passport": {
        const changes = readChanges(body.changes);
        if (!changes) return json({ error: "Pasaporte no válido" }, 400);
        return json({ entries: await syncPassport(user, changes) });
      }
      case "avatar": {
        const id = typeof body.avatar === "string" && body.avatar.startsWith("a:") ? body.avatar.slice(2) : null;
        if (body.avatar !== null && !isAvatarId(id)) return json({ error: "Avatar no válido" }, 400);
        const avatar = id ? `a:${id}` : null;
        await setAvatar(user, avatar);
        return json({ avatar });
      }
      case "photo":
        return photo(user, body.image);
      case "report": {
        const key = aliasKey(typeof body.alias === "string" ? body.alias.trim() : "");
        if (!/^[a-z0-9_]{3,16}$/.test(key)) return json({ error: "Alias no válido" }, 400);
        const status = await reportPhoto(user, key);
        // Aviso diario (`check_errors.py`): alguien tiene que mirar las fotos denunciadas (solo el total, sin quién)
        if (status === "ok" || status === "removed") {
          const report = buildReport({ message: status === "removed" ? "Foto de perfil quitada por denuncias" : "Foto de perfil denunciada", path: "/api/cuenta" });
          if (report) void saveAppError("web-server", report);
        }
        return json({ status, message: REPORT_MESSAGES[status] });
      }
      default:
        return json({ error: "Acción no válida" }, 400);
    }
  });
}

/**
 * Una foto de perfil (Tarea 8.22): ya recortada a 192 px en el dispositivo (WebP o JPEG). Se cuenta el intento (tope
 * diario), la revisa Gemini y solo si la aprueba se guarda. Si la revisión no responde, no se guarda.
 */
async function photo(user: string, image: unknown): Promise<Response> {
  if (typeof image !== "string" || image.length > Math.ceil(PHOTO_MAX_BYTES / 3) * 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) {
    return json({ error: "La foto pesa demasiado o no es una imagen." }, 400);
  }
  const bytes = Uint8Array.from(Buffer.from(image, "base64"));
  const mime = sniffPhoto(bytes);
  if (!mime || bytes.length < 100 || bytes.length > PHOTO_MAX_BYTES) return json({ error: "La foto pesa demasiado o no es una imagen." }, 400);

  const attempt = await tryPhoto(user, PHOTO_TRIES_PER_DAY);
  if (attempt === "limit") return json({ error: `Ya has probado ${PHOTO_TRIES_PER_DAY} fotos hoy: mañana puedes subir otra.`, code: "limit" }, 429);
  if (attempt === "blocked") return json({ error: "Tu última foto se quitó por denuncias: dentro de unos días podrás subir otra.", code: "blocked" }, 403);

  let review;
  try {
    review = await reviewPhoto(mime, Buffer.from(bytes).toString("base64"));
  } catch {
    return json({ error: "Ahora mismo no podemos revisar la foto. Inténtalo en un rato.", code: "review" }, 503);
  }
  if (!review.ok) return json({ error: REJECT_MESSAGE, code: "rejected" }, 422);
  return json({ avatar: await savePhoto(user, mime, Buffer.from(bytes).toString("base64")) });
}

export async function DELETE(request: Request) {
  return withUser(request, async (user) => {
    await deleteAccount(user);
    return json({ ok: true });
  });
}
