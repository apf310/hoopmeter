// Tiro Ciego (Tarea 8.11): adivinar al jugador del día por su mapa de tiro. Puro y sin dependencias (tests con `node --test`).
//
// Igual para todos, como Adivina el jugador (8.3): un jugador al día (cambia a las 7:00 de España) entre los ~120 más
// conocidos, sin repetir en dos meses. Se ve su mapa de tiro en hexágonos (tamaño = cuánto tira desde ahí, color =
// acierto frente a la media de la liga en esa zona), sin nombre ni equipo, y hay 6 intentos: cada fallo destapa una
// pista, de la más floja a la más fuerte (conferencia, posición, edad, salario y equipo). Así el mapa manda y no es un
// calco de Adivina, que compara cada intento. La solución, las pistas que tocan, el número de intento y los puntos viven
// en el servidor (`tiro-ciego-store.ts` y `/api/juegos/tiro-ciego`); como la solución es la misma para todos y se podría
// copiar, da 20 puntos como mucho y nunca premio de campeón (Tarea 8.6).
//
// Spoilers: el mapa es de esta temporada **hasta antes de la última jornada empezada** (como la clasificación de los
// Niveles 1 y 2) o, si aún lleva pocos tiros (octubre), de la temporada cerrada anterior. Todo sale de la "foto del día"
// que congela el servidor con el primer jugador del día: nada del último partido, igual en los tres niveles.
import { ageOn, positionKey, type Conference, type PublicSuspect, type Rng } from "./adivina.ts";
import { positionName } from "./carrera.ts";
import { SHOT_ZONES } from "./game-format.ts";
import { zoneOf } from "./game-pbp.ts";
import type { Mark } from "./games.ts";

/** Color del reto (tarjeta de `/juegos` y acentos de su página). */
export const TIRO_COLOR = "#a3e635";

// ---------------------------------------------------------------------------------------------------------
// Mapa de tiro en hexágonos

/** Un tiro tal como lo guarda `player_game_shots`: coordenadas clásicas de la NBA (décimas de pie, aro en 0,0). */
export type ShotTuple = [x: number, y: number, made: 0 | 1, three: 0 | 1];

/** Radio de cada hexágono (décimas de pie): 2 pies, unas 14 columnas en el ancho de la pista. */
export const HEX_R = 20;
/** Más allá (33 pies del aro) solo hay lanzamientos sobre la bocina: fuera del mapa, aunque cuentan en el total. */
export const MAP_MAX_Y = 330;
const SQRT3 = Math.sqrt(3);

/** Hexágono (coordenadas axiales, con punta arriba) en el que cae un punto. */
export function hexOf(x: number, y: number): [q: number, r: number] {
  const qf = ((SQRT3 / 3) * x - y / 3) / HEX_R;
  const rf = ((2 / 3) * y) / HEX_R;
  // Redondeo cúbico: el hexágono más cercano
  const sf = -qf - rf;
  let q = Math.round(qf);
  let r = Math.round(rf);
  const s = Math.round(sf);
  const dq = Math.abs(q - qf);
  const dr = Math.abs(r - rf);
  const ds = Math.abs(s - sf);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return [q + 0, r + 0];
}

/** Centro de un hexágono. */
export const hexCenter = (q: number, r: number): [x: number, y: number] => [HEX_R * SQRT3 * (q + r / 2), HEX_R * 1.5 * r];

/** Las seis esquinas de un hexágono de radio `radius` alrededor de su centro (para el `points` de un polígono). */
export function hexCorners(cx: number, cy: number, radius: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = ((60 * i - 30) * Math.PI) / 180;
    return `${(cx + radius * Math.cos(a)).toFixed(1)},${(cy + radius * Math.sin(a)).toFixed(1)}`;
  }).join(" ");
}

const LEAGUE_PCT = new Map(SHOT_ZONES.map((z) => [z.zone, z.league]));

/** Acierto medio de la liga desde donde salió un tiro (por su zona). */
export const leagueExpected = (x: number, y: number, three: boolean): number => LEAGUE_PCT.get(zoneOf(x, y, three)) ?? 0.45;

/**
 * Un hexágono: intentos, anotados y el acierto que tendría la media de la liga con esos mismos tiros (en milésimas:
 * así un hexágono partido por la línea de triple compara bien).
 */
export type HexBin = [q: number, r: number, attempts: number, made: number, league: number];

export type ShotMap = {
  /** "2026-27". */
  season: string;
  /** Último día con tiros (jornada de Nueva York); null = temporada cerrada entera. */
  through: string | null;
  games: number;
  attempts: number;
  made: number;
  threes: number;
  madeThrees: number;
  bins: HexBin[];
};

/** El mapa de una temporada: todos los tiros cuentan en los totales; en los hexágonos, solo los de hasta 33 pies. */
export function buildShotMap(shots: readonly ShotTuple[], season: string, through: string | null, games: number): ShotMap {
  const bins = new Map<string, { q: number; r: number; attempts: number; made: number; expected: number }>();
  let made = 0;
  let threes = 0;
  let madeThrees = 0;
  for (const [x, y, hit, three] of shots) {
    if (hit) made++;
    if (three) threes++;
    if (hit && three) madeThrees++;
    if (y > MAP_MAX_Y) continue;
    const [q, r] = hexOf(x, y);
    const key = `${q},${r}`;
    const bin = bins.get(key) ?? { q, r, attempts: 0, made: 0, expected: 0 };
    bin.attempts++;
    if (hit) bin.made++;
    bin.expected += leagueExpected(x, y, three === 1);
    bins.set(key, bin);
  }
  return {
    season,
    through,
    games,
    attempts: shots.length,
    made,
    threes,
    madeThrees,
    bins: [...bins.values()]
      .sort((a, b) => a.r - b.r || a.q - b.q)
      .map((b): HexBin => [b.q, b.r, b.attempts, b.made, Math.round((b.expected / b.attempts) * 1000)]),
  };
}

/** Tiros que pesan como la media de la liga antes de colorear un hexágono: con dos tiros no se sabe nada. */
export const TONE_PRIOR = 6;
/** Diferencia con la liga que ya es el color más intenso (12 puntos de acierto). */
export const TONE_SPAN = 0.12;
/** Alcance del suavizado (décimas de pie): cada hexágono se colorea también con los tiros de alrededor (3 pies). */
export const TONE_SIGMA = 30;

/**
 * Lo caliente (1) o frío (-1) que está cada hexágono frente a la liga. Como en los mapas de tiro de la tele, el color
 * es de la zona y no de un solo hexágono: suma sus tiros y los de alrededor (con menos peso cuanto más lejos) frente a lo
 * que habría metido la media de la liga con esos mismos tiros, y con pocos tiros se acerca a la media. Un hexágono de
 * uno de uno en una zona fría sigue siendo frío.
 */
export function hexTones(bins: readonly HexBin[]): number[] {
  const centers = bins.map((b) => hexCenter(b[0], b[1]));
  const reach = 3 * TONE_SIGMA;
  return bins.map((_, i) => {
    let attempts = 0;
    let made = 0;
    let expected = 0;
    for (let j = 0; j < bins.length; j++) {
      const d = Math.hypot(centers[i][0] - centers[j][0], centers[i][1] - centers[j][1]);
      if (d > reach) continue;
      const w = Math.exp(-(d * d) / (2 * TONE_SIGMA * TONE_SIGMA));
      attempts += w * bins[j][2];
      made += w * bins[j][3];
      expected += (w * bins[j][2] * bins[j][4]) / 1000;
    }
    if (attempts <= 0) return 0;
    const league = expected / attempts;
    const shrunk = (made + TONE_PRIOR * league) / (attempts + TONE_PRIOR);
    return Math.max(-1, Math.min(1, (shrunk - league) / TONE_SPAN));
  });
}

/**
 * Tamaño de cada hexágono (de 0,3 a 1 del radio): por la raíz de sus intentos frente al hexágono del percentil 90, para
 * que el del aro (el que más tiros tiene casi siempre) no deje a todos los demás en puntos.
 */
export function hexScales(bins: readonly HexBin[]): number[] {
  if (bins.length === 0) return [];
  const sorted = bins.map((b) => b[2]).sort((a, b) => a - b);
  const ref = Math.max(1, sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.9))]);
  return bins.map((b) => Math.max(0.3, Math.min(1, Math.sqrt(b[2] / ref))));
}

// ---------------------------------------------------------------------------------------------------------
// Jugador del día

/** Lo que hace falta de cada jugador en activo con equipo (`players` con su radar y su contrato). */
export type TiroRow = {
  id: number;
  name: string;
  teamId: number | null;
  position: string | null;
  birthDate: string | null;
  /** Salario de esta temporada con cifra pública; null sin contrato o sin cifra. */
  salary: number | null;
  /** La cifra es aproximada (prensa redondeada o mínimo prorrateado): se enseña con "≈". */
  salaryApprox: boolean;
  radar: { season?: unknown; overall?: unknown; qualified?: unknown; games_played?: unknown; minutes?: unknown };
};

export type TeamInfo = { abbr: string; name: string; conf: Conference | null };

/** Tiros de campo de cada jugador en una temporada (hasta antes de la última jornada empezada). */
export type SeasonShots = { season: string; counts: ReadonlyMap<number, number> };

/** Los conocidos: titulares de 75+ de media o contratos de 20 M$+ (los ~120 de más media; sin media, por salario). */
export const KNOWN_MEDIA = 75;
export const KNOWN_SALARY = 20_000_000;
export const KNOWN_MIN_MINUTES = 20;
export const TARGET_POOL = 120;
/** Tiros para que el mapa diga algo (unos 10 partidos de un titular). */
export const MIN_SHOTS = 150;
/** Días sin repetir jugador. */
export const REPEAT_DAYS = 60;

const num = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);

/** La media de esta temporada (null si no ha jugado o no es de `season`). */
function mediaOf(row: TiroRow, season: string | null): number | null {
  if (season === null || row.radar?.season !== season || (num(row.radar.games_played) ?? 0) <= 0) return null;
  return num(row.radar.overall);
}

/** Temporada de los radares (la más reciente que haya). */
function radarSeasonOf(rows: readonly TiroRow[]): string | null {
  let season: string | null = null;
  for (const row of rows) {
    const s = row.radar?.season;
    if (typeof s === "string" && (season === null || s > season)) season = s;
  }
  return season;
}

/** Los más conocidos, de más a menos media (los que aún no tienen, por salario): como mucho `TARGET_POOL`. */
export function knownPlayers(rows: readonly TiroRow[]): TiroRow[] {
  const season = radarSeasonOf(rows);
  const starter = (row: TiroRow) => {
    const media = mediaOf(row, season);
    const gp = num(row.radar?.games_played) ?? 0;
    const minutes = num(row.radar?.minutes);
    return media !== null && media >= KNOWN_MEDIA && row.radar.qualified === true && gp > 0 && minutes !== null && minutes / gp >= KNOWN_MIN_MINUTES;
  };
  return rows
    .filter((row) => row.teamId !== null && (starter(row) || (row.salary ?? 0) >= KNOWN_SALARY))
    .sort((a, b) => (mediaOf(b, season) ?? -1) - (mediaOf(a, season) ?? -1) || (b.salary ?? 0) - (a.salary ?? 0) || a.id - b.id)
    .slice(0, TARGET_POOL);
}

/**
 * El jugador del día y de qué temporada es su mapa: al azar entre los conocidos con un mapa que diga algo (esta
 * temporada con `MIN_SHOTS` tiros o, si no, la anterior) y que no hayan salido en `REPEAT_DAYS` días (si ya han salido
 * todos, entre todos). null si no hay nadie.
 */
export function pickTarget(
  rows: readonly TiroRow[],
  teams: ReadonlyMap<number, unknown>,
  current: SeasonShots,
  previous: SeasonShots,
  recent: ReadonlySet<number>,
  rng: Rng
): { row: TiroRow; season: string } | null {
  const candidates = knownPlayers(rows).flatMap((row) => {
    if (!teams.has(row.teamId!)) return [];
    if ((current.counts.get(row.id) ?? 0) >= MIN_SHOTS) return [{ row, season: current.season }];
    if ((previous.counts.get(row.id) ?? 0) >= MIN_SHOTS) return [{ row, season: previous.season }];
    return [];
  });
  const fresh = candidates.filter((c) => !recent.has(c.row.id));
  const pool = fresh.length > 0 ? fresh : candidates;
  return pool.length === 0 ? null : pool[Math.floor(rng() * pool.length)];
}

// ---------------------------------------------------------------------------------------------------------
// Pistas: una más con cada fallo, de la más floja a la más fuerte

export type ClueKey = "conf" | "pos" | "age" | "salary" | "team";
export const CLUE_ORDER: readonly ClueKey[] = ["conf", "pos", "age", "salary", "team"];
export const CLUE_LABEL: Record<ClueKey, string> = { conf: "Conferencia", pos: "Posición", age: "Edad", salary: "Salario", team: "Equipo" };

/** Lo que se sabe del jugador del día (de su equipo de hoy, aunque el mapa sea de la temporada pasada). */
export type Profile = {
  conf: Conference | null;
  /** "G", "G-F", "F-C"… */
  pos: string | null;
  age: number | null;
  salary: number | null;
  salaryApprox: boolean;
  teamId: number;
  /** Nombre completo del equipo ("Los Angeles Lakers"). */
  team: string;
};

const CONFERENCE_NAME: Record<Conference, string> = { East: "Este", West: "Oeste" };
const MILLIONS = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "34,8 M$" (o "≈ 2,3 M$" si la cifra no es exacta). Nunca una cifra inventada: sin cifra pública, se dice. */
export function salaryText(salary: number | null, approx: boolean): string {
  if (salary === null) return "Sin cifra pública";
  return `${approx ? "≈ " : ""}${MILLIONS.format(salary / 1_000_000)} M$`;
}

/** Cada pista tal como se lee: "Oeste", "Alero-pívot", "27 años", "34,8 M$", "Denver Nuggets". */
export function clueText(key: ClueKey, profile: Profile): string {
  switch (key) {
    case "conf":
      return profile.conf ? CONFERENCE_NAME[profile.conf] : "–";
    case "pos":
      return positionName(profile.pos) ?? "–";
    case "age":
      return profile.age === null ? "–" : `${profile.age} años`;
    case "salary":
      return salaryText(profile.salary, profile.salaryApprox);
    case "team":
      return profile.team;
  }
}

// ---------------------------------------------------------------------------------------------------------
// Foto del día

export type DayPuzzle = {
  v: 1;
  day: string;
  /** El jugador del día: nunca sale del servidor hasta acabar la partida. */
  target: number;
  map: ShotMap;
  profile: Profile;
  /** A quién se puede decir: los jugadores en activo con equipo, por orden alfabético. */
  suspects: PublicSuspect[];
};

/** Lo que ve el cliente antes de jugar: el mapa y a quién se puede decir. */
export type PublicPuzzle = { day: string; map: ShotMap; suspects: PublicSuspect[] };

export function buildPuzzle(
  target: TiroRow,
  map: ShotMap,
  rows: readonly TiroRow[],
  teams: ReadonlyMap<number, TeamInfo>,
  day: string
): DayPuzzle | null {
  const team = target.teamId === null ? undefined : teams.get(target.teamId);
  if (!team) return null;
  const suspects = rows
    .flatMap((row): PublicSuspect[] => {
      const t = row.teamId === null ? undefined : teams.get(row.teamId);
      return t ? [{ id: row.id, name: row.name, teamId: row.teamId!, team: t.abbr }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name, "es") || a.id - b.id);
  return {
    v: 1,
    day,
    target: target.id,
    map,
    profile: {
      conf: team.conf,
      pos: positionKey(target.position),
      age: ageOn(target.birthDate, day),
      salary: target.salary,
      salaryApprox: target.salary !== null && target.salaryApprox,
      teamId: target.teamId!,
      team: team.name,
    },
    suspects,
  };
}

export const publicPuzzle = (puzzle: DayPuzzle): PublicPuzzle => ({ day: puzzle.day, map: puzzle.map, suspects: puzzle.suspects });

const isBin = (b: unknown): b is HexBin => Array.isArray(b) && b.length === 5 && b.every((n) => Number.isInteger(n));

export function isShotMap(value: unknown): value is ShotMap {
  const m = value as ShotMap | null;
  return (
    !!m &&
    typeof m.season === "string" &&
    (m.through === null || typeof m.through === "string") &&
    [m.games, m.attempts, m.made, m.threes, m.madeThrees].every((n) => Number.isInteger(n)) &&
    Array.isArray(m.bins) &&
    m.bins.every(isBin)
  );
}

const isSuspect = (s: unknown): s is PublicSuspect => {
  const x = s as PublicSuspect | null;
  return !!x && Number.isInteger(x.id) && typeof x.name === "string" && Number.isInteger(x.teamId) && typeof x.team === "string";
};

/** Lo que vuelve de la base de datos, sin fiarse de la forma. */
export function isDayPuzzle(value: unknown): value is DayPuzzle {
  const p = value as DayPuzzle | null;
  return (
    !!p &&
    p.v === 1 &&
    typeof p.day === "string" &&
    Number.isInteger(p.target) &&
    isShotMap(p.map) &&
    !!p.profile &&
    Number.isInteger(p.profile.teamId) &&
    typeof p.profile.team === "string" &&
    Array.isArray(p.suspects) &&
    p.suspects.every(isSuspect) &&
    p.suspects.some((s) => s.id === p.target)
  );
}

// ---------------------------------------------------------------------------------------------------------
// Partida

export const MAX_GUESSES = 6;
/** Puntos según el intento en que se acierta (20 como mucho, como Adivina). Sin acertar, 0, pero cuenta para la racha. */
export const POINTS_BY_GUESS: readonly number[] = [20, 17, 14, 11, 8, 5];

export const pointsFor = (attempts: number, solved: boolean): number => (solved ? (POINTS_BY_GUESS[attempts - 1] ?? 0) : 0);

/** La partida en el servidor (nunca sale tal cual): el jugador del día y los ids que se han dicho. */
export type TiroRun = { v: 1; day: string; target: number; answers: number[] };

export const newRun = (puzzle: Pick<DayPuzzle, "day" | "target">): TiroRun => ({ v: 1, day: puzzle.day, target: puzzle.target, answers: [] });

export function isTiroRun(value: unknown): value is TiroRun {
  const run = value as TiroRun | null;
  return (
    !!run &&
    run.v === 1 &&
    typeof run.day === "string" &&
    Number.isInteger(run.target) &&
    Array.isArray(run.answers) &&
    run.answers.length <= MAX_GUESSES &&
    run.answers.every((id) => Number.isInteger(id))
  );
}

/** Cómo va: si ha acertado, en qué intento, cuántos fallos, si ha acabado y sus puntos. */
export function runScore(run: TiroRun): { solved: boolean; attempts: number; misses: number; finished: boolean; points: number } {
  const hit = run.answers.indexOf(run.target);
  const solved = hit >= 0;
  const attempts = solved ? hit + 1 : run.answers.length;
  return { solved, attempts, misses: solved ? attempts - 1 : attempts, finished: solved || attempts >= MAX_GUESSES, points: pointsFor(attempts, solved) };
}

export type GuessRow = PublicSuspect & { hit: boolean };
export type RevealedClue = { key: ClueKey; text: string };

export type RunSummary = { points: number; attempts: number; solved: boolean; rows: string[]; /** Lo añade la API (Tarea 8.5, `game-receipt.ts`). */ receipt?: string };

export type RunView = {
  day: string;
  guesses: GuessRow[];
  /** Las pistas destapadas: una por fallo (todas al acabar). */
  clues: RevealedClue[];
  solved: boolean;
  finished: boolean;
  /** El jugador del día, solo al acabar. */
  answer: (PublicSuspect & { profile: Profile }) | null;
  summary: RunSummary | null;
};

/** Para compartir: una fila con un cuadro por intento (🟥 los fallos, 🟩 el acierto). Nunca el nombre. */
export const shareRow = (guesses: readonly Pick<GuessRow, "hit">[]): string => guesses.map((g): Mark => (g.hit ? "o" : "x")).join("");

export function viewRun(run: TiroRun, puzzle: DayPuzzle): RunView {
  const byId = new Map(puzzle.suspects.map((s) => [s.id, s]));
  const targetId = byId.has(run.target) ? run.target : puzzle.target;
  const guesses = run.answers.flatMap((id): GuessRow[] => {
    const s = byId.get(id);
    return s ? [{ ...s, hit: id === targetId }] : [];
  });
  const { solved, attempts, misses, finished, points } = runScore(run);
  const shown = finished ? CLUE_ORDER.length : Math.min(misses, CLUE_ORDER.length);
  return {
    day: run.day,
    guesses,
    clues: CLUE_ORDER.slice(0, shown).map((key) => ({ key, text: clueText(key, puzzle.profile) })),
    solved,
    finished,
    answer: finished ? { ...byId.get(targetId)!, profile: puzzle.profile } : null,
    summary: finished ? { points, attempts, solved, rows: [shareRow(guesses)] } : null,
  };
}

export type GuessError = "out-of-order" | "unknown-player" | "repeated";

/**
 * Intento `index` diciendo `playerId`. Lo decide el servidor: un intento ya contestado devuelve lo que contó
 * (`changed` false), y ni un jugador que no está en la lista ni uno ya dicho gastan intento.
 */
export function guessRun(run: TiroRun, puzzle: DayPuzzle, index: number, playerId: number): { state: TiroRun; outcome: RunView; changed: boolean } | { error: GuessError } {
  if (!Number.isInteger(index) || index < 0) return { error: "out-of-order" };
  if (index < run.answers.length) return { state: run, outcome: viewRun(run, puzzle), changed: false };
  if (index !== run.answers.length || runScore(run).finished) return { error: "out-of-order" };
  if (!puzzle.suspects.some((s) => s.id === playerId)) return { error: "unknown-player" };
  if (run.answers.includes(playerId)) return { error: "repeated" };
  const state: TiroRun = { ...run, answers: [...run.answers, playerId] };
  return { state, outcome: viewRun(state, puzzle), changed: true };
}
