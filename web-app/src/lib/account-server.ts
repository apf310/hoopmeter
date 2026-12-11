// Cuentas en el servidor (Tarea 8.5): quién llama (token de Supabase Auth) y las funciones de `cuentas.sql`. Solo servidor.
//
// La base de datos se fía de lo que le diga la web (con la clave del GM): por eso aquí se comprueba siempre el token de
// la sesión con Supabase Auth antes de pasar el id del usuario, y los resultados solo llegan con recibo válido.
import { accountFromRow, resultsFromRows, type AccountView } from "./account";
import { isPhotoId, REPORTS_TO_REMOVE, sniffPhoto, type PhotoMime } from "./avatars";
import { puntosOf, retoSeason, RETO_ID } from "./reto";
import { verifyReceipt, receiptKey, type Receipt } from "./game-receipt";
import { callGameDb, gameSecret } from "./game-runs";
import { parseFavorites, type Favorites } from "./favorites";
import { entriesFromRows, type PassportChange, type PassportEntry } from "./pasaporte";
import { challengeDay, type ChallengeResult } from "./games";
import { keepLigaPrizes, keepStreakPrizes } from "./prizes-server";
import { countsForRanking } from "./ranking";
import { getSupabase } from "./supabase";

/** Sin la clave del GM (en local) no hay cuentas: la web lo dice y todo sigue funcionando sin ellas. */
export const accountsEnabled = () => gameSecret() !== null;

/**
 * El usuario de la sesión que manda la app (`Authorization: Bearer …`), comprobado con Supabase Auth; null si el token no
 * vale (caducado, de una cuenta borrada…). Si Supabase Auth no responde, lanza: la app no debe cerrar la sesión por eso.
 */
export async function accountUser(request: Request): Promise<string | null> {
  const token = request.headers.get("authorization")?.match(/^Bearer ([\w.-]{20,4096})$/)?.[1];
  if (!token) return null;
  const { data, error } = await getSupabase().auth.getUser(token);
  if (error) {
    if (error.status !== undefined && error.status >= 400 && error.status < 500) return null;
    throw new Error(`Supabase Auth: ${error.message}`);
  }
  return data.user?.id ?? null;
}

/**
 * Quién empieza una partida de un reto (Tarea 8.6): la cuenta si se juega con la sesión abierta (solo esas puntúan en el
 * ranking), o null sin sesión o con un token que ya no vale. Si Supabase Auth no responde, lanza: mejor un "inténtalo en un
 * rato" que una partida que no puntúa sin avisar.
 */
export async function playingUser(request: Request): Promise<string | null> {
  if (!accountsEnabled() || !request.headers.has("authorization")) return null;
  return accountUser(request);
}

const db = (name: string, args: Record<string, unknown>) => callGameDb(name, { p_secret: gameSecret(), ...args });

export async function getAccount(user: string): Promise<AccountView | null> {
  const row = await db("account_get", { p_user: user });
  const account = accountFromRow(row);
  if (account) {
    await keepPoints(user, account.results, row as { elo?: unknown; elo_season?: unknown });
    // Tarea 8.7: la Constancia, con la misma racha que ve el usuario; Tarea 8.15: la cancha y los puntos de cada temporada
    await keepStreakPrizes(user, account.results, challengeDay(Date.now()));
    await keepLigaPrizes(user, account.results);
  }
  return account;
}

/**
 * Los puntos del Reto de la cuenta (Tarea 8.13) los calcula el servidor con sus propios resultados, igual que el
 * dispositivo (`puntosOf`), y los guarda con la temporada de su último Reto: con ellos se ordena el ranking general y se
 * enseña la liga de cada uno. Van en `accounts.elo` (la columna de cuando era un ELO). Nunca hace fallar la petición: si no
 * se guardan, se guardan la próxima vez.
 */
async function keepPoints(user: string, results: readonly ChallengeResult[], stored?: { elo?: unknown; elo_season?: unknown }) {
  const { points } = puntosOf(results);
  const last = results.reduce((max, r) => (r.game === RETO_ID && r.day > max ? r.day : max), "");
  const season = last ? retoSeason(last) : null;
  if (stored && stored.elo === points && (stored.elo_season ?? null) === season) return;
  try {
    await db("account_set_elo", { p_user: user, p_elo: points, p_season: season });
  } catch (error) {
    console.error("[cuenta] puntos sin guardar:", error instanceof Error ? error.message : error);
  }
}

export async function createAccount(user: string, alias: string, key: string): Promise<"ok" | "taken" | "exists"> {
  const status = await db("account_create", { p_user: user, p_alias: alias, p_key: key });
  return status === "taken" ? "taken" : status === "exists" ? "exists" : "ok";
}

export type RenameStatus = { status: "ok" | "same" | "taken" } | { status: "too-soon"; next: string };

export async function renameAccount(user: string, alias: string, key: string): Promise<RenameStatus> {
  const result = (await db("account_rename", { p_user: user, p_alias: alias, p_key: key })) as { status?: unknown; next?: unknown } | null;
  if (result?.status === "too-soon" && typeof result.next === "string") return { status: "too-soon", next: result.next };
  return { status: result?.status === "taken" ? "taken" : result?.status === "same" ? "same" : "ok" };
}

/** Máximo de recibos de una vez: unos tres meses jugando los cinco retos cada día. */
export const MAX_CLAIM = 500;

/**
 * Apunta en la cuenta los resultados de los recibos buenos (los demás no cuentan) y devuelve todos los de la cuenta.
 * Un recibo repetido, de una partida ya apuntada en otra cuenta o de un reto que ya tenía resultado ese día no cambia nada.
 * Puntúan en el ranking los de partidas empezadas con la sesión de esta cuenta que llegan a tiempo (`countsForRanking`).
 */
export async function claimResults(user: string, tokens: readonly unknown[], now = Date.now()): Promise<ChallengeResult[]> {
  const key = receiptKey();
  const seen = new Set<string>();
  const valid: Receipt[] = [];
  for (const token of tokens.slice(0, MAX_CLAIM)) {
    const receipt = key ? verifyReceipt(token, key) : null;
    if (!receipt || seen.has(receipt.run)) continue;
    seen.add(receipt.run);
    valid.push(receipt);
  }
  const rows = valid.map((r) => ({
    game: r.game,
    day: r.day,
    points: r.points,
    total_ms: r.ms,
    rows: r.rows,
    run_id: r.run,
    ranked: countsForRanking({ receiptUser: r.user, user, day: r.day, at: now }),
  }));
  const results = resultsFromRows(await db("account_claim", { p_user: user, p_results: rows }));
  if (rows.length > 0) {
    await keepPoints(user, results);
    await keepStreakPrizes(user, results, challengeDay(now));
    await keepLigaPrizes(user, results);
  }
  return results;
}

/** Guarda los favoritos si son más recientes que los de la cuenta; devuelve los que valen. */
export async function saveFavorites(user: string, favorites: Favorites, at: number): Promise<{ favorites: Favorites; at: number }> {
  const saved = (await db("account_favorites", { p_user: user, p_favorites: favorites, p_at: at })) as { favorites?: unknown; favorites_at?: unknown } | null;
  const savedAt = typeof saved?.favorites_at === "number" ? saved.favorites_at : at;
  return { favorites: parseFavorites(JSON.stringify(saved?.favorites ?? null)), at: savedAt };
}

/**
 * El pasaporte (Tarea 8.12): apunta los cambios (para cada partido gana el más reciente) y devuelve todo el de la cuenta.
 * Jornada, hora y equipos los pone la base de datos con el calendario; "Testigo" solo vale en un partido con 9,5 o más.
 */
export async function syncPassport(user: string, changes: readonly PassportChange[]): Promise<PassportEntry[]> {
  return entriesFromRows(await db("passport_sync", { p_user: user, p_changes: changes }));
}

/** Borra la cuenta y el usuario de Auth (el id y el email de Google). */
export async function deleteAccount(user: string): Promise<void> {
  await db("account_delete", { p_user: user });
}

// ---------------------------------------------------------------------------------------------------------
// Imagen de perfil (Tarea 8.22)

/** Un avatar de dibujo ("a:balon") o la inicial (null); si tenía foto, se borra. */
export async function setAvatar(user: string, avatar: string | null): Promise<void> {
  await db("account_set_avatar", { p_user: user, p_avatar: avatar });
}

/** Cuenta un intento de foto antes de revisarla: "ok", "limit" (ya lleva los del día) o "blocked" (tras denuncias). */
export async function tryPhoto(user: string, max: number): Promise<"ok" | "limit" | "blocked"> {
  const status = await db("account_photo_try", { p_user: user, p_today: challengeDay(Date.now()), p_max: max });
  return status === "limit" || status === "blocked" ? status : "ok";
}

/** Guarda la foto ya revisada y la pone de imagen: devuelve el valor de `accounts.avatar` ("p:<id>"). */
export async function savePhoto(user: string, mime: PhotoMime, base64: string): Promise<string> {
  const id = await db("account_photo_save", { p_user: user, p_mime: mime, p_image: base64 });
  if (!isPhotoId(id)) throw new Error("Foto sin guardar");
  return `p:${id}`;
}

/** Una foto para servirla, mientras siga siendo la imagen de su cuenta; null si ya no. */
export async function getPhoto(id: string): Promise<{ mime: PhotoMime; bytes: Uint8Array<ArrayBuffer> } | null> {
  const row = (await db("account_photo_get", { p_id: id })) as { mime?: unknown; data?: unknown } | null;
  if (!row || typeof row.data !== "string") return null;
  const decoded = Buffer.from(row.data, "base64");
  const bytes = new Uint8Array(decoded.length);
  bytes.set(decoded);
  const mime = sniffPhoto(bytes);
  return mime ? { mime, bytes } : null;
}

/** Denuncia la foto de un alias (`REPORTS_TO_REMOVE` la quitan). */
export async function reportPhoto(user: string, aliasKey: string): Promise<"ok" | "removed" | "none" | "self"> {
  const status = await db("account_photo_report", { p_reporter: user, p_alias_key: aliasKey, p_limit: REPORTS_TO_REMOVE });
  return status === "removed" || status === "none" || status === "self" ? status : "ok";
}
