// El Radar (Tarea 8.3 "Adivina el jugador"; modo libre en la Tarea 8B.2): pistas e intentos. Puro y sin dependencias
// (tests con `node --test`).
//
// En el portal de Minijuegos (`/minijuegos/radar`): racha de jugadores adivinados. Se ve el radar de un jugador (seis
// atributos de 40 a 99, sin nombre ni colores de equipo) y hay 6 intentos: cada jugador que se dice destapa cinco pistas
// comparándolo con el escondido (conferencia, posición, edad, altura y media), con 🟩 si coincide, 🟨 si se acerca y
// flecha hacia dónde está. Acertarlo suma 1 y trae otro (al azar entre los más conocidos, sin repetir en la partida);
// fallar los 6 intentos acaba la partida. El jugador, las pistas y la racha los lleva el servidor (`adivina-store.ts`).
//
// Todo sale de la "foto del día" que congela el servidor a las 7:00 (radares, medias, edades y equipos de ese momento):
// el job diario no cambia las pistas a media partida. Nada depende del último partido: igual en los tres niveles de
// spoilers.
import type { Mark } from "./games.ts";
import { applyMove, currentMoves, indexCheck, isPlayerStreak, isStreakOver, newPlayerStreak, type PlayerStreak } from "./racha.ts";
import { search } from "./search.ts";
import type { RadarCategory } from "./supabase.ts";

export const RADAR_KEYS: readonly RadarCategory[] = ["scoring", "shooting", "playmaking", "defense", "rebounding", "efficiency"];
export type Radar = Record<RadarCategory, number>;

export type Conference = "East" | "West";

/** Lo que se sabe de cada jugador que se puede decir (en activo y con equipo), tal como estaba al empezar el día. */
export type Suspect = {
  id: number;
  name: string;
  teamId: number;
  /** Abreviatura del equipo. */
  team: string;
  conf: Conference | null;
  /** "G", "G-F", "F-C"… (siempre en ese orden: exterior, alero, pívot). */
  pos: string | null;
  age: number | null;
  /** Altura en centímetros. */
  cm: number | null;
  /** Media de 40 a 99 de esta temporada; null si aún no ha jugado. */
  media: number | null;
};

/** Lo que viaja al buscador: sin pistas (así no se puede filtrar la lista hasta dar con él). */
export type PublicSuspect = Pick<Suspect, "id" | "name" | "teamId" | "team">;

// ---------------------------------------------------------------------------------------------------------
// Datos de cada jugador

/** "2.06 m" → 206; "6-11" (pies y pulgadas) → 211. */
export function parseHeight(text: string | null | undefined): number | null {
  const value = (text ?? "").trim();
  const feet = /^(\d)-(\d{1,2})$/.exec(value);
  if (feet) return Math.round((Number(feet[1]) * 12 + Number(feet[2])) * 2.54);
  const meters = Number.parseFloat(value.replace(",", "."));
  return Number.isFinite(meters) && meters > 1 && meters < 3 ? Math.round(meters * 100) : null;
}

const POSITION_ORDER = ["G", "F", "C"] as const;

/** "Forward-Center" → "F-C", "C-F" → "F-C", "F-G" → "G-F"; null si no se reconoce. */
export function positionKey(position: string | null | undefined): string | null {
  const groups = new Set((position ?? "").split("-").map((part) => part.trim().charAt(0).toUpperCase()));
  const key = POSITION_ORDER.filter((p) => groups.has(p)).join("-");
  return key || null;
}

const POSITION_NAME: Record<string, string> = { G: "Ext", F: "Ale", C: "Pív" };

/** "G-F" → "Ext/Ale" (exterior, alero, pívot: como el explorador de jugadores). */
export const positionLabel = (key: string | null): string => (key ? key.split("-").map((p) => POSITION_NAME[p] ?? p).join("/") : "–");

/** Años cumplidos el día del reto. */
export function ageOn(birthDate: string | null | undefined, day: string): number | null {
  const birth = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthDate ?? "");
  const today = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!birth || !today) return null;
  const [, by, bm, bd] = birth.map(Number);
  const [, ty, tm, td] = today.map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

// ---------------------------------------------------------------------------------------------------------
// Quién se puede decir y quién puede salir

/** Lo que hace falta de cada jugador para la foto del día (`players` con su radar). */
export type SuspectRow = {
  id: number;
  name: string;
  position: string | null;
  height: string | null;
  birthDate: string | null;
  teamId: number | null;
  /** Salario de esta temporada (para saber quién es una figura); null sin contrato o sin cifra. */
  salary: number | null;
  radar: {
    season?: unknown;
    overall?: unknown;
    qualified?: unknown;
    games_played?: unknown;
    minutes?: unknown;
  } & Partial<Record<RadarCategory, unknown>>;
};

export type TeamInfo = { abbr: string; conf: Conference | null };

/**
 * Quién puede ser el del día: los que conoce todo el mundo. Titulares (rotación y 24+ minutos) que sean figura por su
 * media esta temporada (80+: Wembanyama o Flagg con contrato de novato) o por su contrato (25 M$+: las estrellas y los
 * titulares de siempre aunque hoy rindan menos). Con 2026-27, unos 70; la media sola metía a suplentes de buen año.
 */
export const TARGET_MIN_MINUTES = 24;
export const STAR_MEDIA = 80;
export const STAR_SALARY = 25_000_000;
/** Tope por si un año hubiera muchos más (los de más media). */
export const TARGET_POOL = 100;
/** Partidos para entrar (menos al empezar la temporada: una cuarta parte de los del que más lleva). */
export const TARGET_MIN_GAMES = 5;

const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** La temporada de los radares: la más reciente que haya. */
export function radarSeason(rows: readonly SuspectRow[]): string | null {
  let season: string | null = null;
  for (const row of rows) {
    const s = row.radar?.season;
    if (typeof s === "string" && (season === null || s > season)) season = s;
  }
  return season;
}

const hasPlayed = (row: SuspectRow, season: string) => row.radar?.season === season && (num(row.radar.games_played) ?? 0) > 0;

/** Todos los que se pueden decir (en activo con equipo), por orden alfabético. */
export function buildSuspects(rows: readonly SuspectRow[], teams: ReadonlyMap<number, TeamInfo>, day: string, season: string): Suspect[] {
  return rows
    .flatMap((row): Suspect[] => {
      const team = row.teamId === null ? undefined : teams.get(row.teamId);
      if (!team) return [];
      const overall = hasPlayed(row, season) ? num(row.radar.overall) : null;
      return [
        {
          id: row.id,
          name: row.name,
          teamId: row.teamId!,
          team: team.abbr,
          conf: team.conf,
          pos: positionKey(row.position),
          age: ageOn(row.birthDate, day),
          cm: parseHeight(row.height),
          media: overall === null ? null : Math.round(overall),
        },
      ];
    })
    .sort((a, b) => a.name.localeCompare(b.name, "es") || a.id - b.id);
}

/** Candidatos a jugador del día, de más a menos media: titulares con radar de esta temporada que sean figura. */
export function targetCandidates(rows: readonly SuspectRow[], season: string): SuspectRow[] {
  const games = (row: SuspectRow) => num(row.radar?.games_played) ?? 0;
  const maxGames = rows.reduce((max, row) => Math.max(max, row.radar?.season === season ? games(row) : 0), 0);
  const minGames = Math.min(TARGET_MIN_GAMES, Math.max(1, Math.ceil(maxGames / 4)));
  return rows
    .filter((row) => {
      const gp = games(row);
      const minutes = num(row.radar?.minutes);
      return (
        row.teamId !== null &&
        hasPlayed(row, season) &&
        row.radar.qualified === true &&
        gp >= minGames &&
        minutes !== null &&
        minutes / gp >= TARGET_MIN_MINUTES &&
        num(row.radar.overall) !== null &&
        (num(row.radar.overall)! >= STAR_MEDIA || (row.salary ?? 0) >= STAR_SALARY) &&
        RADAR_KEYS.every((k) => num(row.radar[k]) !== null)
      );
    })
    .sort((a, b) => num(b.radar.overall)! - num(a.radar.overall)! || a.id - b.id)
    .slice(0, TARGET_POOL);
}

export type Rng = () => number;

/** Generador con semilla (mulberry32): la foto del día sin la base de datos sale igual en todas las instancias. */
export function seededRng(seed: number): Rng {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Semilla a partir de un texto ("libre:radar:2026-12-18"). */
export function seedOf(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Tiene los seis valores del radar (los necesita para salir). */
export const hasRadar = (row: SuspectRow): boolean => RADAR_KEYS.every((k) => num(row.radar?.[k]) !== null);

const radarOf = (row: SuspectRow): Radar => Object.fromEntries(RADAR_KEYS.map((k) => [k, Math.round(num(row.radar[k]) ?? 0)])) as Radar;

/**
 * La foto del día del Radar (igual para todos hasta las 7:00): a quién se puede decir, con lo que dicen sus pistas, y el
 * radar de cada uno de los que pueden salir. `target` 0: no hay jugador del día (lo pide `game_days`).
 */
export type RadarPhoto = { v: 2; day: string; target: 0; season: string; suspects: Suspect[]; radars: Record<string, Radar> };

/** La foto del día; null si aún no hay radares (o nadie puede salir). */
export function radarPhoto(rows: readonly SuspectRow[], teams: ReadonlyMap<number, TeamInfo>, day: string): RadarPhoto | null {
  const season = radarSeason(rows);
  if (!season) return null;
  const candidates = targetCandidates(rows, season).filter((row) => teams.has(row.teamId!) && hasRadar(row));
  if (candidates.length === 0) return null;
  return {
    v: 2,
    day,
    target: 0,
    season,
    suspects: buildSuspects(rows, teams, day, season),
    radars: Object.fromEntries(candidates.map((row) => [String(row.id), radarOf(row)])),
  };
}

/** Los que pueden salir (los de la foto con radar). */
export const radarCandidates = (photo: RadarPhoto): number[] => Object.keys(photo.radars).map(Number);

const isSuspect = (s: unknown): s is Suspect => {
  const x = s as Suspect | null;
  return !!x && Number.isInteger(x.id) && typeof x.name === "string" && Number.isInteger(x.teamId) && typeof x.team === "string";
};

const isRadar = (r: unknown): r is Radar => !!r && RADAR_KEYS.every((k) => typeof (r as Radar)[k] === "number");

/** Lo que vuelve de la base de datos, sin fiarse de la forma. */
export function isRadarPhoto(value: unknown): value is RadarPhoto {
  const p = value as RadarPhoto | null;
  return (
    !!p &&
    p.v === 2 &&
    typeof p.day === "string" &&
    p.target === 0 &&
    typeof p.season === "string" &&
    Array.isArray(p.suspects) &&
    p.suspects.every(isSuspect) &&
    !!p.radars &&
    typeof p.radars === "object" &&
    Object.entries(p.radars).every(([id, r]) => Number.isInteger(Number(id)) && isRadar(r)) &&
    Object.keys(p.radars).length > 0
  );
}

// ---------------------------------------------------------------------------------------------------------
// Pistas

export type ClueKey = "conf" | "pos" | "age" | "height" | "media";
export const CLUE_ORDER: readonly ClueKey[] = ["conf", "pos", "age", "height", "media"];

export const CLUE_LABEL: Record<ClueKey, string> = { conf: "Conf.", pos: "Pos.", age: "Edad", height: "Altura", media: "Media" };

/** Hasta dónde una pista numérica está "cerca" (🟨): 2 años, 5 cm (dos pulgadas) y 3 de media. */
export const NEAR: Readonly<Record<"age" | "height" | "media", number>> = { age: 2, height: 5, media: 3 };

/** Hacia dónde está el del día: "up" = es mayor, más alto o tiene más media que el que has dicho. */
export type Direction = "up" | "down";
export type Clue = { mark: Mark; dir: Direction | null };

function compareNumber(guess: number | null, target: number | null, near: number): Clue {
  if (guess === null || target === null) return { mark: "x", dir: null };
  if (guess === target) return { mark: "o", dir: null };
  return { mark: Math.abs(guess - target) <= near ? "c" : "x", dir: target > guess ? "up" : "down" };
}

/** Exterior/alero/pívot: 🟩 las mismas, 🟨 alguna en común ("G-F" frente a "F"). */
function comparePosition(guess: string | null, target: string | null): Clue {
  if (!guess || !target) return { mark: "x", dir: null };
  if (guess === target) return { mark: "o", dir: null };
  const mine = new Set(guess.split("-"));
  return { mark: target.split("-").some((p) => mine.has(p)) ? "c" : "x", dir: null };
}

export function compareSuspects(guess: Suspect, target: Suspect): Record<ClueKey, Clue> {
  return {
    conf: { mark: guess.conf !== null && guess.conf === target.conf ? "o" : "x", dir: null },
    pos: comparePosition(guess.pos, target.pos),
    age: compareNumber(guess.age, target.age, NEAR.age),
    height: compareNumber(guess.cm, target.cm, NEAR.height),
    media: compareNumber(guess.media, target.media, NEAR.media),
  };
}

const CONFERENCE_NAME: Record<Conference, string> = { East: "Este", West: "Oeste" };
const METERS = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Cada pista como se pinta en su casilla: "Oeste", "Ext/Ale", "27", "2,06", "84". */
export function clueText(key: ClueKey, s: Pick<Suspect, "conf" | "pos" | "age" | "cm" | "media">): string {
  switch (key) {
    case "conf":
      return s.conf ? CONFERENCE_NAME[s.conf] : "–";
    case "pos":
      return positionLabel(s.pos);
    case "age":
      return s.age === null ? "–" : String(s.age);
    case "height":
      return s.cm === null ? "–" : METERS.format(s.cm / 100);
    case "media":
      return s.media === null ? "–" : String(s.media);
  }
}

// ---------------------------------------------------------------------------------------------------------
// Partida: racha de jugadores (`racha.ts`)

export const MAX_GUESSES = 6;

/** La partida en el servidor (nunca sale tal cual): los ids que se han dicho y el jugador en curso. */
export type RadarRun = PlayerStreak<number, { id: number }>;

export const newRadarRun = (day: string, first: number): RadarRun => newPlayerStreak(day, { id: first });

/** Un intento ya contestado: el jugador que se dijo, sus datos y las cinco pistas. */
export type GuessRow = PublicSuspect & Pick<Suspect, "conf" | "pos" | "age" | "cm" | "media"> & { clues: Record<ClueKey, Clue>; hit: boolean };

export type RadarView = {
  day: string;
  season: string;
  /** El radar del jugador en curso; null si ya no quedan. */
  radar: Radar | null;
  /** Los intentos del jugador en curso. */
  guesses: GuessRow[];
  /** Intentos que le quedan con este jugador. */
  left: number;
  /** Intentos de toda la partida: el número de la jugada siguiente. */
  moves: number;
  /** Jugadores acertados: la racha. */
  score: number;
  finished: boolean;
  /** El que se ha escapado, solo al perder. */
  answer: Suspect | null;
  /** El último acertado (para el "¡Era él!"). */
  previous: PublicSuspect | null;
};

/** Marcas para compartir (🟩🟨🟥): una fila por intento con sus cinco pistas. */
export const rowMarks = (row: Pick<GuessRow, "clues">): string => CLUE_ORDER.map((k) => row.clues[k].mark).join("");

const publicOf = (s: Suspect): PublicSuspect => ({ id: s.id, name: s.name, teamId: s.teamId, team: s.team });

export function viewRadar(run: RadarRun, photo: RadarPhoto): RadarView {
  const byId = new Map(photo.suspects.map((s) => [s.id, s]));
  const target = run.current ? byId.get(run.current.id) : undefined;
  const moves = run.current ? currentMoves(run) : [];
  const guesses = target
    ? moves.flatMap((id): GuessRow[] => {
        const s = byId.get(id);
        if (!s) return [];
        const hit = id === target.id;
        const clues = compareSuspects(s, target);
        // El acierto, todo en verde (aunque otro jugador pudiera coincidir en las cinco pistas)
        if (hit) for (const k of CLUE_ORDER) clues[k] = { mark: "o", dir: null };
        return [{ id: s.id, name: s.name, teamId: s.teamId, team: s.team, conf: s.conf, pos: s.pos, age: s.age, cm: s.cm, media: s.media, clues, hit }];
      })
    : [];
  const last = run.done.at(-1);
  const previous = last === undefined ? undefined : byId.get(last);
  return {
    day: run.day,
    season: photo.season,
    radar: run.current ? (photo.radars[String(run.current.id)] ?? null) : null,
    guesses,
    left: Math.max(0, MAX_GUESSES - moves.length),
    moves: run.answers.length,
    score: run.done.length,
    finished: isStreakOver(run),
    answer: run.over && target ? target : null,
    previous: previous ? publicOf(previous) : null,
  };
}

export type GuessError = "out-of-order" | "unknown-player" | "repeated";

/**
 * Intento `index` diciendo `playerId`. Lo decide el servidor: un intento ya contestado devuelve lo que hay (`changed`
 * false), y ni un jugador que no está en la lista ni uno ya dicho con este jugador gastan intento. `next` = el
 * siguiente jugador si acierta (lo elige el servidor antes; null = no quedan).
 */
export function guessRadar(
  run: RadarRun,
  photo: RadarPhoto,
  index: number,
  playerId: number,
  next: number | null
): { state: RadarRun; outcome: RadarView; changed: boolean } | { error: GuessError } {
  const check = indexCheck(run, index);
  if (check === "replay") return { state: run, outcome: viewRadar(run, photo), changed: false };
  if (check === "out-of-order" || !run.current) return { error: "out-of-order" };
  if (!photo.suspects.some((s) => s.id === playerId)) return { error: "unknown-player" };
  if (currentMoves(run).includes(playerId)) return { error: "repeated" };
  const hit = playerId === run.current.id;
  const lost = !hit && currentMoves(run).length + 1 >= MAX_GUESSES;
  const state = applyMove(run, playerId, { hit, lost }, next === null ? null : { id: next });
  return { state, outcome: viewRadar(state, photo), changed: true };
}

export const isRadarRun = (value: unknown): value is RadarRun =>
  isPlayerStreak(value, (m) => Number.isInteger(m), (c) => !!c && typeof c === "object");

// ---------------------------------------------------------------------------------------------------------
// Buscador

/**
 * Los que encajan con lo escrito (como el buscador de la app: apellido, iniciales, sin tildes), sin los ya dichos.
 * También para Carrera oculta (Tarea 8.4), donde un retirado no tiene equipo.
 */
export function findSuspects<T extends { id: number; name: string; teamId: number | null }>(suspects: readonly T[], query: string, exclude: ReadonlySet<number>, limit = 6): T[] {
  const left = suspects.filter((s) => !exclude.has(s.id));
  const byId = new Map(left.map((s) => [s.id, s]));
  const index = { teams: [], players: left.map((s) => ({ id: s.id, full_name: s.name, position: null, team_id: s.teamId, is_active: true })) };
  return search(index, query, { teams: 0, players: limit }).players.map((p) => byId.get(p.id)!);
}
