// El Reto (Tareas 8.13 y 8.17). Todo se decide aquí: el juego del día, jugador o tablero, pistas, número de intento y puntos.
//   GET ?juego                                            → {day, game}: qué juego toca hoy (la portada de Juegos)
//   GET                                                   → {puzzle}: el juego del día y sus piezas sin la solución
//   GET ?run=ID                                           → {puzzle, run, view}: una partida empezada (null si ya no existe)
//   POST {action: "guess", run|null, day, index, player, cell?} → {run, view}: decir un jugador (en el 3×3, en la casilla `cell`)
//   POST {action: "teams", run|null, day, index}          → {run, view}: Carrera oculta, ver sus equipos (la mitad de los puntos)
//   POST {action: "start", run|null, day}                 → {run, view}: ¿Más o menos?, empezar (o seguir) la partida de hoy
//   POST {action: "answer", run, index, choice}           → {run, view}: ¿Más o menos?, responder (choice null = sin tiempo)
// El jugador del día solo sale en la vista al acabar; en ¿Más o menos?, la cifra del segundo jugador solo al responder.
// Con la sesión abierta (`Authorization`), la partida es de la cuenta y solo hay una al día. La IP solo cuenta peticiones
// en memoria durante un minuto: nunca se guarda.
import { connection } from "next/server";
import { playingUser } from "@/lib/account-server";
import { cdnHeaders } from "@/lib/cache-window";
import { challengeDay, nextChallengeAt } from "@/lib/games";
import { parseChoice } from "@/lib/mas-o-menos";
import { GRID_CELLS, MAS_QUESTIONS, RETO_GUESSES } from "@/lib/reto";
import { publicReto } from "@/lib/reto-game";
import { answerMasRun, getRetoDay, getRetoRun, moveRetoRun, startMasRun, type RetoMoveResult } from "@/lib/reto-server";

const NO_STORE = { "Cache-Control": "no-store" };
const WINDOW_MS = 60_000;
const MAX_STARTS = 10;
const MAX_MOVES_PER_MINUTE = 60;
/** Lo que la CDN guarda el reto del día (y nunca pasadas las 7:00, cuando cambia). */
const PUZZLE_CACHE_S = 600;
/** Jugadas de una partida: 6 intentos y ver los equipos, 10 preguntas o 9 casillas. */
const MAX_INDEX = Math.max(RETO_GUESSES + 1, MAS_QUESTIONS, GRID_CELLS);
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

/** Cabeceras de la CDN para lo que es igual para todos hasta las 7:00. */
function sharedHeaders(now: number) {
  const untilNext = Math.max(0, Math.floor((nextChallengeAt(now) - now) / 1000));
  const window = Math.min(PUZZLE_CACHE_S, untilNext);
  return cdnHeaders({ fresh: window, expire: window });
}

export async function GET(request: Request) {
  await connection();
  const params = new URL(request.url).searchParams;
  const run = params.get("run");
  if (run !== null && !UUID.test(run)) return json({ error: "Partida no válida" }, 400);
  try {
    const now = Date.now();
    if (run) {
      const stored = await getRetoRun(run);
      if (stored) return json({ puzzle: publicReto(stored.day), run: stored.run, view: stored.view });
    }
    const photo = await getRetoDay(challengeDay(now));
    if (params.has("juego")) return json({ day: photo.day, game: photo.game }, 200, sharedHeaders(now));
    const puzzle = publicReto(photo);
    if (run) return json({ puzzle, run: null, view: null });
    return json({ puzzle }, 200, sharedHeaders(now));
  } catch (error) {
    return unavailable(error);
  }
}

function moveError(result: Extract<RetoMoveResult, { error: string }>) {
  switch (result.error) {
    case "not-found":
      return json({ error: "Esta partida ya no existe.", code: "not-found" }, 404);
    case "unknown-player":
      return json({ error: "Ese jugador no está en la lista de hoy." }, 400);
    case "repeated":
      return json({ error: "Ya lo has dicho." }, 409);
    case "cell-done":
      return json({ error: "Esa casilla ya está jugada." }, 409);
    case "bad-cell":
      return json({ error: "Elige una casilla." }, 400);
    case "wrong-game":
      return json({ error: "Hoy toca otro juego.", code: "new-day" }, 409);
    default:
      return json({ error: "Esa jugada no toca ahora.", code: "out-of-order" }, 409);
  }
}

export async function POST(request: Request) {
  const client = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = body?.action;
  if (action !== "guess" && action !== "teams" && action !== "start" && action !== "answer") return json({ error: "Acción no válida" }, 400);
  const { run, day, index, player, cell } = body!;
  const validRun = run === null || (typeof run === "string" && UUID.test(run));
  if (!validRun) return json({ error: "Partida no válida" }, 400);
  if (isRateLimited(`move:${client}`, MAX_MOVES_PER_MINUTE)) return json({ error: "Demasiadas jugadas seguidas: espera un minuto." }, 429);

  try {
    // ¿Más o menos?: responder (la partida ya existe)
    if (action === "answer") {
      const choice = parseChoice(body!.choice);
      if (typeof run !== "string" || !Number.isInteger(index) || (index as number) < 0 || (index as number) >= MAS_QUESTIONS || choice === undefined) {
        return json({ error: "Respuesta no válida" }, 400);
      }
      const result = await answerMasRun(run, index as number, choice);
      return "error" in result ? moveError(result) : json({ run: result.run, view: result.view });
    }

    if (typeof day !== "string" || !DAY.test(day)) return json({ error: "Jugada no válida" }, 400);
    // El juego cambia a las 7:00: quien tenía la página abierta desde antes estaba viendo el de ayer
    const starting = run === null || action === "start";
    if (starting) {
      if (isRateLimited(`start:${client}`, MAX_STARTS)) return json({ error: "Demasiadas partidas seguidas: espera un minuto." }, 429);
      if (day !== challengeDay(Date.now()) && run === null) return json({ error: "Ya hay Reto nuevo.", code: "new-day" }, 409);
    }
    // Con sesión, la partida es de la cuenta (solo hace falta al empezar: después va con la partida)
    const user = starting ? await playingUser(request) : null;

    // ¿Más o menos?: empezar o seguir
    if (action === "start") {
      const result = await startMasRun(run as string | null, day, user);
      return "error" in result ? moveError(result) : json({ run: result.run, view: result.view });
    }

    if (!Number.isInteger(index) || (index as number) < 0 || (index as number) >= MAX_INDEX) return json({ error: "Jugada no válida" }, 400);
    if (action === "guess" && (!Number.isInteger(player) || (cell !== undefined && cell !== null && !Number.isInteger(cell)))) {
      return json({ error: "Jugada no válida" }, 400);
    }
    const move = action === "teams" ? ({ kind: "teams" } as const) : ({ kind: "guess", player: player as number, cell: Number.isInteger(cell) ? (cell as number) : null } as const);
    const result = await moveRetoRun(run as string | null, day, index as number, move, user);
    return "error" in result ? moveError(result) : json({ run: result.run, view: result.view });
  } catch (error) {
    return unavailable(error);
  }
}
