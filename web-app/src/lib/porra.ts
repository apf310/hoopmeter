// La Porra (Tarea 8.8): antes del salto inicial de cada partido de la jornada, ganador y franja de nota (8+, 5-7,9, <5).
// Puro y sin dependencias de React (tests con `node --test`); la base de datos está en `backend-data/porra.sql`, que
// suma los mismos puntos para el ranking.
//
// Decidido el 30-nov:
//   - Se juega con cuenta: las elecciones se guardan en el servidor, que cierra cada partido con su propia hora y cuenta
//     los porcentajes de la comunidad. Sin cuenta se ve la previa (y los porcentajes de los partidos ya cerrados).
//   - 2 puntos por el ganador y 1 por la franja de la nota en cada partido, sin tope. Suman en el ranking del día del reto
//     que coincide con la jornada (la noche del lunes, en el lunes). No cuentan para los puntos del Reto ni para la racha.
//   - Los porcentajes de un partido se ven al elegir en él (o cuando cierra): nadie se limita a copiar a la mayoría.
//   - Spoilers (regla de la Tarea 8.6): en los Niveles 1 y 2, aciertos y puntos solo de las jornadas anteriores a la última
//     empezada ("antes de la jornada", como la clasificación); al día, solo en el Nivel 3. Las elecciones y los
//     porcentajes no destripan nada: se ven en los tres niveles.
//   - Los premios se reparten 48 h después de cerrar cada periodo (`premios.sql`), así que nunca delatan la Porra.
import { EXCITEMENT_THRESHOLDS, type SpoilerLevel } from "./spoilers.ts";
import { formatCountdown } from "./games.ts";

export type Band = "alta" | "media" | "baja";

export const BANDS: readonly { id: Band; label: string; name: string }[] = [
  { id: "alta", label: "8+", name: "8 o más" },
  { id: "media", label: "5-7,9", name: "de 5 a 7,9" },
  { id: "baja", label: "<5", name: "menos de 5" },
];

export const isBand = (value: unknown): value is Band => value === "alta" || value === "media" || value === "baja";

/** La franja de una nota (los cortes de `getExcitementTone`); null sin nota. */
export function bandOf(score: number | null | undefined): Band | null {
  if (typeof score !== "number" || Number.isNaN(score)) return null;
  return score >= EXCITEMENT_THRESHOLDS.high ? "alta" : score >= EXCITEMENT_THRESHOLDS.mid ? "media" : "baja";
}

export const WINNER_POINTS = 2;
export const BAND_POINTS = 1;
/** Lo más que da un partido. */
export const GAME_POINTS = WINNER_POINTS + BAND_POINTS;

// ---------------------------------------------------------------------------------------------------------
// Una jornada

/** Lo que eligió alguien en un partido: ganador (id del equipo), franja o las dos cosas. */
export type PorraPick = { winner: number | null; band: Band | null };

/** Lo que eligió la comunidad en un partido. */
export type PorraCounts = { n: number; home: number; away: number; alta: number; media: number; baja: number };

/** Cómo acabó un partido (solo cuando se puede enseñar). `band` falta mientras no hay nota. */
export type PorraOutcome = { winner: number; band: Band | null };

export type PorraGame = {
  id: string;
  utc: string;
  home: number;
  away: number;
  /** Cerrado: ya empezó (lo dice el servidor con su hora). */
  closed: boolean;
  mine: PorraPick | null;
  /** Solo si ya elegiste en él o está cerrado. */
  counts: PorraCounts | null;
  outcome: PorraOutcome | null;
};

export type PorraDay = {
  /** La jornada (fecha de Nueva York). */
  day: string;
  /** Cuántas cuentas han jugado esa jornada. */
  players: number;
  games: PorraGame[];
  /** Se pueden enseñar los aciertos (Nivel 3 o jornada anterior a la última empezada). */
  outcomes: boolean;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const GAME_ID = /^\d{10}$/;
const count = (value: unknown) => (Number.isInteger(value) && (value as number) >= 0 ? (value as number) : 0);
const teamId = (value: unknown) => (Number.isInteger(value) && (value as number) > 0 ? (value as number) : null);

function pickOf(raw: unknown, home: number, away: number): PorraPick | null {
  if (!raw || typeof raw !== "object") return null;
  const { winner, band } = raw as Record<string, unknown>;
  const w = teamId(winner);
  const pick = { winner: w === home || w === away ? w : null, band: isBand(band) ? band : null };
  return pick.winner === null && pick.band === null ? null : pick;
}

function countsOf(raw: unknown): PorraCounts | null {
  if (!raw || typeof raw !== "object") return null;
  const c = raw as Record<string, unknown>;
  return { n: count(c.n), home: count(c.home), away: count(c.away), alta: count(c.alta), media: count(c.media), baja: count(c.baja) };
}

function outcomeOf(raw: unknown, home: number, away: number): PorraOutcome | null {
  if (!raw || typeof raw !== "object") return null;
  const { winner, band } = raw as Record<string, unknown>;
  const w = teamId(winner);
  return w === home || w === away ? { winner: w, band: isBand(band) ? band : null } : null;
}

/**
 * La jornada tal como la devuelve `porra_day`, sin fiarse. Sin `outcomes`, nunca lleva cómo acabaron los partidos (aunque
 * llegaran): es lo que viaja a los Niveles 1 y 2.
 */
export function toPorraDay(raw: unknown, day: string, outcomes: boolean): PorraDay {
  const data = (raw && typeof raw === "object" ? raw : {}) as { players?: unknown; games?: unknown };
  const games = (Array.isArray(data.games) ? data.games : []).flatMap((g: Record<string, unknown>): PorraGame[] => {
    const home = teamId(g?.home);
    const away = teamId(g?.away);
    if (typeof g?.id !== "string" || !GAME_ID.test(g.id) || typeof g.utc !== "string" || Number.isNaN(Date.parse(g.utc)) || !home || !away) return [];
    return [
      {
        id: g.id,
        utc: new Date(g.utc).toISOString(),
        home,
        away,
        closed: g.closed === true,
        mine: pickOf(g.mine, home, away),
        counts: countsOf(g.counts),
        outcome: outcomes ? outcomeOf(g.outcome, home, away) : null,
      },
    ];
  });
  return { day, players: count(data.players), games, outcomes };
}

// ---------------------------------------------------------------------------------------------------------
// Puntos

export type PickResult = { winner: boolean | null; band: boolean | null; points: number };

/** Lo que da una elección: `null` = aún no se sabe (o no eligió eso). Los mismos puntos que `porra_days`. */
export function pickPoints(pick: PorraPick | null, outcome: PorraOutcome | null): PickResult {
  if (!pick || !outcome) return { winner: null, band: null, points: 0 };
  const winner = pick.winner === null ? null : pick.winner === outcome.winner;
  const band = pick.band === null || outcome.band === null ? null : pick.band === outcome.band;
  return { winner, band, points: (winner ? WINNER_POINTS : 0) + (band ? BAND_POINTS : 0) };
}

export type NightSummary = {
  points: number;
  /** Ganadores y franjas acertados. */
  winners: number;
  bands: number;
  /** Partidos en los que eligió algo. */
  picked: number;
  /** De esos, los que ya se saben (con nota, si eligió la franja). */
  settled: number;
  games: number;
};

/** El resumen de una jornada: puntos y aciertos de lo que ya se sabe. */
export function nightSummary(games: readonly PorraGame[]): NightSummary {
  const summary: NightSummary = { points: 0, winners: 0, bands: 0, picked: 0, settled: 0, games: games.length };
  for (const game of games) {
    if (!game.mine) continue;
    summary.picked += 1;
    const result = pickPoints(game.mine, game.outcome);
    summary.points += result.points;
    if (result.winner) summary.winners += 1;
    if (result.band) summary.bands += 1;
    const winnerKnown = game.mine.winner === null || result.winner !== null;
    const bandKnown = game.mine.band === null || result.band !== null;
    if (game.outcome && winnerKnown && bandKnown) summary.settled += 1;
  }
  return summary;
}

// ---------------------------------------------------------------------------------------------------------
// Cierre y porcentajes

/** Cerrado según el servidor o porque ya pasó su hora (el reloj del dispositivo solo sirve para pintar). */
export const isClosed = (game: Pick<PorraGame, "closed" | "utc">, now: number): boolean => game.closed || now >= Date.parse(game.utc);

/** "Cierra en 3 h 12 min" o "Cerrado". */
export function closesText(game: Pick<PorraGame, "closed" | "utc">, now: number): string {
  return isClosed(game, now) ? "Cerrado" : `Cierra en ${formatCountdown(Date.parse(game.utc) - now)}`;
}

/** El siguiente cierre de la jornada (para la cuenta atrás), o null si ya están todos cerrados. */
export function nextClose(games: readonly Pick<PorraGame, "closed" | "utc">[], now: number): number | null {
  const open = games.filter((g) => !isClosed(g, now)).map((g) => Date.parse(g.utc));
  return open.length ? Math.min(...open) : null;
}

/** Porcentajes enteros que suman 100 (resto mayor); todo a 0 si no hay nadie. */
export function percentages(values: readonly number[]): number[] {
  const total = values.reduce((sum, v) => sum + Math.max(0, v), 0);
  if (total <= 0) return values.map(() => 0);
  const exact = values.map((v) => (Math.max(0, v) / total) * 100);
  const floors = exact.map(Math.floor);
  let left = 100 - floors.reduce((sum, v) => sum + v, 0);
  const order = exact.map((v, i) => ({ i, rest: v - floors[i] })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    floors[i] += 1;
    left -= 1;
  }
  return floors;
}

/** Porcentaje de cada equipo y de cada franja (de quienes eligieron eso). */
export function shares(counts: PorraCounts): { home: number; away: number; bands: Record<Band, number> } {
  const [home, away] = percentages([counts.home, counts.away]);
  const [alta, media, baja] = percentages([counts.alta, counts.media, counts.baja]);
  return { home, away, bands: { alta, media, baja } };
}

/** Lo que cambia una elección en los totales (para pintarla al momento, antes de que conteste el servidor). */
export function applyPick(counts: PorraCounts | null, before: PorraPick | null, after: PorraPick | null, game: Pick<PorraGame, "home" | "away">): PorraCounts {
  const next = { ...(counts ?? { n: 0, home: 0, away: 0, alta: 0, media: 0, baja: 0 }) };
  const move = (pick: PorraPick | null, step: 1 | -1) => {
    if (!pick) return;
    next.n += step;
    if (pick.winner === game.home) next.home += step;
    if (pick.winner === game.away) next.away += step;
    if (pick.band) next[pick.band] += step;
  };
  move(before, -1);
  move(after, 1);
  for (const key of Object.keys(next) as (keyof PorraCounts)[]) next[key] = Math.max(0, next[key]);
  return next;
}

// ---------------------------------------------------------------------------------------------------------
// Spoilers

/**
 * Hasta qué jornada (sin incluirla) suma la Porra en lo que ve cada nivel: en el Nivel 3, todas (null); en los Niveles 1 y
 * 2, las anteriores a la última empezada. Sin saber cuál es, la de hoy: ante la duda, se oculta.
 */
export function porraCutoff(level: SpoilerLevel, lastStarted: string | null, today: string): string | null {
  if (level === 3) return null;
  return lastStarted && DAY.test(lastStarted) && lastStarted <= today ? lastStarted : today;
}

/** El nivel que pide la app en una API (`?nivel=3`): ante la duda, el 1 (nunca resultados por un parámetro raro). */
export const levelParam = (value: string | null): SpoilerLevel => (value === "3" ? 3 : value === "2" ? 2 : 1);

/** Si los aciertos de una jornada se pueden enseñar en ese nivel. */
export const outcomesVisible = (level: SpoilerLevel, day: string, cutoff: string | null): boolean => level === 3 || (cutoff !== null && day < cutoff);

// ---------------------------------------------------------------------------------------------------------
// Lo que manda la app

export type PickRequest = { game: string; winner: number | null; band: Band | null };

/** Una elección tal como llega a la API (sin fiarse): partido, ganador (o null) y franja (o null). */
export function parsePickRequest(body: unknown): PickRequest | null {
  if (!body || typeof body !== "object") return null;
  const { game, winner, band } = body as Record<string, unknown>;
  if (typeof game !== "string" || !GAME_ID.test(game)) return null;
  if (winner !== null && teamId(winner) === null) return null;
  if (band !== null && !isBand(band)) return null;
  return { game, winner: winner === null ? null : (winner as number), band: band === null ? null : (band as Band) };
}
