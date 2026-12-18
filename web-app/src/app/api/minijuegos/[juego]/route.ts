// Cada minijuego del modo libre (Tarea 8B.2). Todo se decide aquí: jugadores, preguntas, tableros, intentos y resultado.
//   GET ?lista&dia=YYYY-MM-DD                 → {list}: a quién se puede decir en las partidas de ese día (igual para todos)
//   GET ?run=ID                               → {run, view, top?}: una partida empezada (run null si ya no existe)
//   POST {action: "start"}                    → {run, view}: partida nueva (con `Authorization`, de la cuenta: entra en el top)
//   POST {action: "answer", run, index, choice}        → ¿Más o menos?: responder (choice null = sin tiempo)
//   POST {action: "guess", run, index, player, cell?}  → decir un jugador (en el 3×3, en la casilla `cell`)
//   POST {action: "teams", run, index}                 → Carrera oculta: ver sus equipos (gasta una jugada)
// Las jugadas responden {run, view, top?}: `top` al acabar (si entró en el top o por qué no). La solución solo sale en la
// vista al acabar (o al acertar, el jugador acertado). La IP solo cuenta peticiones en memoria durante un minuto: nunca se
// guarda.
import { connection } from "next/server";
import { playingUser } from "@/lib/account-server";
import { cdnHeaders } from "@/lib/cache-window";
import { addDays } from "@/lib/game-day";
import { challengeDay, nextChallengeAt } from "@/lib/games";
import { parseChoice } from "@/lib/mas-o-menos";
import type { MoveError, MoveInput } from "@/lib/minigame-store";
import { saveRecord, storeOf } from "@/lib/minijuegos-server";
import type { MinigameId } from "@/lib/minijuegos";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";

const NO_STORE = { "Cache-Control": "no-store" };
const MAX_STARTS = 12;
const MAX_MOVES_PER_MINUTE = 90;
/** Lo que la CDN guarda la lista de un día (y nunca pasadas las 7:00, cuando cambia). */
const LIST_CACHE_S = 3_600;
/** Jugadas de una partida, como mucho (una racha muy larga en Carrera: 6 por jugador). */
const MAX_INDEX = 2_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const isRateLimited = createRateLimiter();

const json = (body: unknown, status = 200, headers: Record<string, string> = NO_STORE) => Response.json(body, { status, headers });

const unavailable = (game: string, error: unknown) => {
  console.error(`[api/minijuegos/${game}]`, error);
  return json({ error: "Este juego no está disponible ahora mismo. Inténtalo en un rato." }, 503);
};

function moveError(error: MoveError) {
  switch (error) {
    case "not-found":
      return json({ error: "Esta partida ya no existe.", code: "not-found" }, 404);
    case "unknown-player":
      return json({ error: "Ese jugador no está en la lista." }, 400);
    case "repeated":
      return json({ error: "Ya lo has dicho." }, 409);
    case "cell-done":
      return json({ error: "Esa casilla ya está jugada." }, 409);
    case "bad-cell":
      return json({ error: "Elige una casilla." }, 400);
    case "last-move":
      return json({ error: "Te queda un intento: úsalo para decir un jugador." }, 409);
    case "bad-move":
      return json({ error: "Jugada no válida" }, 400);
    default:
      return json({ error: "Esa jugada no toca ahora.", code: "out-of-order" }, 409);
  }
}

type Params = { params: Promise<{ juego: string }> };

export async function GET(request: Request, { params }: Params) {
  await connection();
  const { juego } = await params;
  const store = storeOf(juego);
  if (!store) return json({ error: "Juego no encontrado" }, 404);
  const search = new URL(request.url).searchParams;
  try {
    if (search.has("lista")) {
      const now = Date.now();
      const today = challengeDay(now);
      const day = search.get("dia") ?? today;
      // Hoy o ayer (una partida empezada antes de las 7:00): nada de hacer fotos de otros días
      if (day !== today && day !== addDays(today, -1)) return json({ error: "Día no válido" }, 400);
      const list = store.list(day);
      if (!list) return json({ error: "Este juego no tiene lista" }, 404);
      const untilNext = Math.max(0, Math.floor((nextChallengeAt(now) - now) / 1000));
      const window = Math.min(LIST_CACHE_S, untilNext);
      return json({ day, list: await list }, 200, day === today && window > 0 ? cdnHeaders({ fresh: window, expire: window }) : NO_STORE);
    }
    const run = search.get("run");
    if (!run || !UUID.test(run)) return json({ error: "Partida no válida" }, 400);
    const found = await store.get(run);
    if (!found) return json({ run: null, view: null });
    const top = found.finish ? await saveRecord(juego as MinigameId, run, store.userOf(run), found.finish) : undefined;
    return json({ run, view: found.view, ...(top ? { top } : {}) });
  } catch (error) {
    return unavailable(juego, error);
  }
}

export async function POST(request: Request, { params }: Params) {
  const { juego } = await params;
  const store = storeOf(juego);
  if (!store) return json({ error: "Juego no encontrado" }, 404);
  const client = clientIp(request);
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  const action = body?.action;
  if (action !== "start" && action !== "answer" && action !== "guess" && action !== "teams") return json({ error: "Acción no válida" }, 400);
  if (isRateLimited(`move:${client}`, MAX_MOVES_PER_MINUTE)) return json({ error: "Demasiadas jugadas seguidas: espera un minuto." }, 429);

  try {
    if (action === "start") {
      if (isRateLimited(`start:${client}`, MAX_STARTS)) return json({ error: "Demasiadas partidas seguidas: espera un minuto." }, 429);
      // Con sesión, la partida es de la cuenta (y entra en el top al acabar)
      const user = await playingUser(request);
      const { id, view } = await store.start(user);
      return json({ run: id, view });
    }

    const { run, index } = body!;
    if (typeof run !== "string" || !UUID.test(run)) return json({ error: "Partida no válida" }, 400);
    if (!Number.isInteger(index) || (index as number) < 0 || (index as number) > MAX_INDEX) return json({ error: "Jugada no válida" }, 400);
    const move: MoveInput = { index: index as number };
    if (action === "answer") {
      const choice = parseChoice(body!.choice);
      if (choice === undefined) return json({ error: "Respuesta no válida" }, 400);
      move.choice = choice;
    } else if (action === "teams") {
      move.teams = true;
    } else {
      if (!Number.isInteger(body!.player)) return json({ error: "Jugada no válida" }, 400);
      move.player = body!.player as number;
      if (body!.cell !== undefined && body!.cell !== null) {
        if (!Number.isInteger(body!.cell)) return json({ error: "Jugada no válida" }, 400);
        move.cell = body!.cell as number;
      }
    }
    const result = await store.move(run, move);
    if ("error" in result) return moveError(result.error);
    const top = result.finish ? await saveRecord(juego as MinigameId, run, store.userOf(run), result.finish) : undefined;
    return json({ run, view: result.view, ...(top ? { top } : {}) });
  } catch (error) {
    return unavailable(juego, error);
  }
}
