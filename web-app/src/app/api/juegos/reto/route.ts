// El Reto (Tarea 8.13). Todo se decide aquí: jugador del día, lo que vale, pistas, número de intento y puntos.
//   GET                                               → {puzzle}: el formato del día, su radar o su mapa y a quién se puede decir
//   GET ?run=ID                                       → {puzzle, run, view}: una partida empezada (null si ya no existe)
//   POST {action: "guess", run|null, day, index, player} → {run, view}: sin partida, la empieza con ese intento
// Lo que vale (el tiro, por la media del jugador) y el jugador del día solo salen en `view.summary` y `view.board.answer`
// al acabar: nunca antes. Con la sesión abierta (`Authorization`), la partida es de la cuenta y solo hay una al día. La IP
// solo cuenta peticiones en memoria durante un minuto: nunca se guarda.
import { connection } from "next/server";
import { playingUser } from "@/lib/account-server";
import { cdnHeaders } from "@/lib/cache-window";
import { challengeDay, nextChallengeAt } from "@/lib/games";
import { RETO_GUESSES } from "@/lib/reto";
import { publicReto } from "@/lib/reto-game";
import { getRetoDay, getRetoRun, guessRetoRun } from "@/lib/reto-server";

const NO_STORE = { "Cache-Control": "no-store" };
const WINDOW_MS = 60_000;
const MAX_STARTS = 10;
const MAX_GUESSES_PER_MINUTE = 40;
/** Lo que la CDN guarda el reto del día (y nunca pasadas las 7:00, cuando cambia). */
const PUZZLE_CACHE_S = 600;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

const recent = new Map<string, number[]>();

function isRateLimited(key: string, max: number): boolean {
  const now = Date.now();
  const hits = (recent.get(key) ?? []).filter((at) => now - at < WINDOW_MS);
  hits.push(now);
  recent.set(key, hits);
  if (recent.size > 5_000) {
    for (const [k, times] of recent) if (times.every((at) => now - at >= WINDOW_MS)) recent.delete(k);
  }
  return hits.length > max;
}

const json = (body: unknown, status = 200, headers: Record<string, string> = NO_STORE) => Response.json(body, { status, headers });

const unavailable = (error: unknown) => {
  console.error("[api/juegos/reto]", error);
  return json({ error: "El Reto no está disponible ahora mismo. Inténtalo en un rato." }, 503);
};

export async function GET(request: Request) {
  await connection();
  const run = new URL(request.url).searchParams.get("run");
  if (run !== null && !UUID.test(run)) return json({ error: "Partida no válida" }, 400);
  try {
    const now = Date.now();
    if (run) {
      const stored = await getRetoRun(run);
      if (stored) return json({ puzzle: publicReto(stored.day), run: stored.run, view: stored.view });
    }
    const puzzle = publicReto(await getRetoDay(challengeDay(now)));
    if (run) return json({ puzzle, run: null, view: null });
    const untilNext = Math.max(0, Math.floor((nextChallengeAt(now) - now) / 1000));
    const window = Math.min(PUZZLE_CACHE_S, untilNext);
    return json({ puzzle }, 200, cdnHeaders({ fresh: window, expire: window }));
  } catch (error) {
    return unavailable(error);
  }
}

export async function POST(request: Request) {
  const client = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (body?.action !== "guess") return json({ error: "Acción no válida" }, 400);

  const { run, day, index, player } = body;
  if (
    (run !== null && (typeof run !== "string" || !UUID.test(run))) ||
    typeof day !== "string" ||
    !DAY.test(day) ||
    !Number.isInteger(index) ||
    (index as number) < 0 ||
    (index as number) >= RETO_GUESSES ||
    !Number.isInteger(player)
  ) {
    return json({ error: "Intento no válido" }, 400);
  }
  if (isRateLimited(`guess:${client}`, MAX_GUESSES_PER_MINUTE)) return json({ error: "Demasiados intentos seguidos: espera un minuto." }, 429);
  if (run === null) {
    if (isRateLimited(`start:${client}`, MAX_STARTS)) return json({ error: "Demasiadas partidas seguidas: espera un minuto." }, 429);
    // El jugador cambia a las 7:00: quien tenía la página abierta desde antes estaba viendo el de ayer
    if (day !== challengeDay(Date.now())) return json({ error: "Ya hay Reto nuevo.", code: "new-day" }, 409);
  }

  try {
    const user = run === null ? await playingUser(request) : null;
    const result = await guessRetoRun(run as string | null, day, index as number, player as number, user);
    if (!("error" in result)) return json({ run: result.run, view: result.view });
    switch (result.error) {
      case "not-found":
        return json({ error: "Esta partida ya no existe.", code: "not-found" }, 404);
      case "unknown-player":
        return json({ error: "Ese jugador no está en la lista de hoy." }, 400);
      case "repeated":
        return json({ error: "Ya lo has dicho." }, 409);
      default:
        return json({ error: "Ese intento no toca ahora.", code: "out-of-order" }, 409);
    }
  } catch (error) {
    return unavailable(error);
  }
}
