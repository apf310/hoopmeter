// El portal de Minijuegos en el servidor (Tarea 8B.2): cada juego del modo libre, los récords de las cuentas, el top y el
// perfil público. Solo servidor.
//
// Las partidas las llevan los almacenes de cada juego (`*-store.ts`). Al acabar una empezada con la sesión abierta, su
// resultado pasa a `minigame_records` (`backend-data/minijuegos.sql`), que comprueba que la partida es de esa cuenta, ha
// acabado y tiene esa cifra: el resultado nunca lo dice el cliente. El top y el perfil solo dan alias, imagen, Fundador y
// la cifra. Nada depende de partidos: igual en los tres niveles de spoilers.
import { aliasKey } from "./alias";
import { parseAvatar } from "./avatars";
import { radarGame } from "./adivina-store";
import { carreraGame } from "./carrera-store";
import { gridGame } from "./cuadricula-store";
import { callGameDb, gameSecret } from "./game-runs";
import { challengeDay } from "./games";
import { masGame } from "./mas-o-menos-store";
import type { Finish, GameStore } from "./minigame-store";
import {
  MINIGAMES,
  minigameOf,
  parseTop,
  TOP_AROUND,
  TOP_SIZE,
  weekOf,
  type MinigameId,
  type MinigameProfile,
  type TopBoard,
  type TopPeriod,
  type TopStatus,
} from "./minijuegos";
import { aliasShowcase } from "./prizes-server";
import { tiroGame } from "./tiro-ciego-store";

const STORES: Partial<Record<MinigameId, GameStore<unknown>>> = {
  "mas-o-menos": masGame,
  "tiro-ciego": tiroGame,
  radar: radarGame,
  "carrera-oculta": carreraGame,
  "3x3": gridGame,
};

/** El almacén de un juego que ya se puede jugar; null si no existe o aún está en el taller. */
export function storeOf(id: string): GameStore<unknown> | null {
  const game = minigameOf(id);
  return game?.ready ? (STORES[game.id] ?? null) : null;
}

const db = (name: string, args: Record<string, unknown>) => callGameDb(name, { p_secret: gameSecret(), ...args });

// ---------------------------------------------------------------------------------------------------------
// Récords

/** Apunta el resultado de una partida acabada en el top de su juego (si se empezó con la sesión abierta). */
export async function saveRecord(game: MinigameId, run: string, user: string | null, finish: Finish): Promise<TopStatus> {
  if (!user) return { status: "no-session" };
  if (!gameSecret()) return { status: "not-saved" };
  try {
    const raw = (await db("minigame_record_save", {
      p_user: user,
      p_run: run,
      p_game: game,
      p_mode: "",
      p_score: finish.score,
      p_tie: finish.tie,
      p_detail: finish.detail,
    })) as { status?: unknown; best?: unknown; week_best?: unknown } | null;
    if (raw?.status !== "ok") return { status: "not-saved" };
    return { status: "saved", best: raw.best === true, weekBest: raw.week_best === true };
  } catch (error) {
    console.error(`[minijuegos/${game}] récord sin apuntar:`, error instanceof Error ? error.message : error);
    return { status: "not-saved" };
  }
}

/** El top de un juego en la semana en curso o en el histórico; con `user`, su fila y los de alrededor. */
export async function getTop(game: MinigameId, period: TopPeriod, user: string | null, now = Date.now()): Promise<TopBoard> {
  const week = weekOf(challengeDay(now));
  const raw = await db("minigame_top", {
    p_game: game,
    p_mode: "",
    p_period: period === "semana" ? week : "all",
    p_user: user,
    p_top: TOP_SIZE,
    p_around: TOP_AROUND,
  });
  const board = parseTop(raw, game, period, week);
  if (!board) throw new Error("top sin leer");
  return { ...board, rows: board.rows.map((r) => ({ ...r, avatar: parseAvatar(r.avatar) })), me: board.me && { ...board.me, avatar: parseAvatar(board.me.avatar) } };
}

// ---------------------------------------------------------------------------------------------------------
// Perfil público

const ALIAS_KEY = /^[a-z0-9_]{3,16}$/;
const int = (value: unknown): number | null => (typeof value === "number" && Number.isInteger(value) ? value : null);

/** El perfil público de un alias; null si no existe. */
export async function getProfile(alias: string): Promise<MinigameProfile | null> {
  const key = aliasKey(alias.trim());
  if (!ALIAS_KEY.test(key)) return null;
  const [raw, showcase] = await Promise.all([
    db("minigame_profile", { p_alias_key: key }) as Promise<{ alias?: unknown; avatar?: unknown; created_at?: unknown; founder?: unknown; records?: unknown } | null>,
    // Si la vitrina no llega, el perfil sale igual (sin piezas)
    aliasShowcase(alias).catch((error) => {
      console.error("[minijuegos] vitrina sin leer:", error instanceof Error ? error.message : error);
      return null;
    }),
  ]);
  if (!raw || typeof raw.alias !== "string") return null;
  const order = new Map(MINIGAMES.map((g, i) => [g.id, i]));
  const records = (Array.isArray(raw.records) ? raw.records : [])
    .flatMap((r) => {
      const x = r as { game?: unknown; mode?: unknown; score?: unknown; tie?: unknown };
      const game = typeof x.game === "string" ? minigameOf(x.game) : null;
      const score = int(x.score);
      if (!game || score === null || (x.mode ?? "") !== "") return [];
      return [{ game: game.id, score, tie: typeof x.tie === "number" ? x.tie : null }];
    })
    .sort((a, b) => order.get(a.game)! - order.get(b.game)!);
  return {
    alias: raw.alias,
    avatar: parseAvatar(raw.avatar),
    founder: int(raw.founder),
    since: typeof raw.created_at === "string" ? raw.created_at.slice(0, 7) : "",
    records,
    showcase: showcase?.pieces ?? [],
    pieces: showcase?.total ?? 0,
  };
}
