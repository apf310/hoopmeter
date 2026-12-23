// Tiro Ciego (Tarea 8.11; modo libre con vidas desde la 8B.2; 5 desde el 23-dic): adivinar jugadores por su mapa de tiro. Puro y sin
// dependencias (tests con `node --test`).
//
// Se ve el mapa de tiro de un jugador en hexágonos (tamaño = cuánto tira desde ahí, color = acierto frente a la media de la
// liga en esa zona), sin nombre ni equipo, y se dice quién es. Cada acierto suma 1 y trae otro (al azar entre los ~120
// más conocidos con muestra suficiente: `minShots`); cada fallo quita una de las 5 vidas de la partida y destapa otra
// pista del jugador en curso (de salida, la conferencia; después posición, edad, salario y equipo). Con la última vida
// perdida se acaba y se destapa. El jugador en curso, su mapa y las vidas viven en el servidor (`tiro-ciego-store.ts`).
//
// Spoilers: los mapas son de esta temporada **hasta antes de la última jornada empezada** (como la clasificación de los
// Niveles 1 y 2), con la fecha de corte que congela la foto del día: nada del último partido, igual en los tres niveles.
import { ageOn, positionKey, type Conference, type PublicSuspect } from "./adivina.ts";
import { positionName } from "./carrera.ts";
import { SHOT_ZONES } from "./game-format.ts";
import { zoneOf } from "./game-pbp.ts";
import { applyMove, currentMoves, indexCheck, isPlayerStreak, isStreakOver, newPlayerStreak, type PlayerStreak } from "./racha.ts";

/** Color del juego (acentos de su página). */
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

/** Los conocidos: titulares de 75+ de media o contratos de 20 M$+ (los ~120 de más media; sin media, por salario). */
export const KNOWN_MEDIA = 75;
export const KNOWN_SALARY = 20_000_000;
export const KNOWN_MIN_MINUTES = 20;
export const TARGET_POOL = 120;
/** Muestra suficiente para que el mapa diga algo: 220 tiros de campo... */
export const FULL_SAMPLE = 220;
/** ...desde que la temporada lleva 20 partidos; antes, la parte proporcional (y nunca menos de 30). */
export const FULL_SAMPLE_GAMES = 20;
export const MIN_SAMPLE = 30;

/** Tiros que hacen falta cuando el que más partidos lleva ha jugado `maxGames`. */
export const minShots = (maxGames: number): number =>
  Math.max(MIN_SAMPLE, Math.ceil((FULL_SAMPLE * Math.min(FULL_SAMPLE_GAMES, Math.max(0, maxGames))) / FULL_SAMPLE_GAMES));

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

// ---------------------------------------------------------------------------------------------------------
// Pistas: la conferencia de salida y una más con cada fallo, de la más floja a la más fuerte

export type ClueKey = "conf" | "pos" | "age" | "salary" | "team";
export const CLUE_ORDER: readonly ClueKey[] = ["conf", "pos", "age", "salary", "team"];
export const CLUE_LABEL: Record<ClueKey, string> = { conf: "Conferencia", pos: "Posición", age: "Edad", salary: "Salario", team: "Equipo" };

/** Lo que se sabe de cada jugador que puede salir (de su equipo de hoy). */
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
// Foto del día: a quién se puede decir, quién puede salir y hasta qué día son los mapas

export type TiroPhoto = {
  v: 2;
  day: string;
  target: 0;
  season: string;
  /** Los mapas, con los tiros de antes de este día (la última jornada empezada al hacer la foto); null = temporada cerrada. */
  before: string | null;
  /** A quién se puede decir: los jugadores en activo con equipo, por orden alfabético. */
  suspects: PublicSuspect[];
  /** Los que pueden salir (conocidos y con muestra suficiente) y sus pistas. */
  profiles: Record<string, Profile>;
};

/**
 * La foto del día: `counts` = tiros de campo de cada jugador en `season` antes de `before`. null si nadie llega a la
 * muestra (sin tiros cargados).
 */
export function tiroPhoto(
  rows: readonly TiroRow[],
  teams: ReadonlyMap<number, TeamInfo>,
  counts: ReadonlyMap<number, number>,
  season: string,
  before: string | null,
  day: string
): TiroPhoto | null {
  const maxGames = rows.reduce((max, row) => (row.radar?.season === season ? Math.max(max, num(row.radar.games_played) ?? 0) : max), 0);
  const need = minShots(maxGames);
  const profiles: Record<string, Profile> = {};
  for (const row of knownPlayers(rows)) {
    const team = teams.get(row.teamId!);
    if (!team || (counts.get(row.id) ?? 0) < need) continue;
    profiles[String(row.id)] = {
      conf: team.conf,
      pos: positionKey(row.position),
      age: ageOn(row.birthDate, day),
      salary: row.salary,
      salaryApprox: row.salary !== null && row.salaryApprox,
      teamId: row.teamId!,
      team: team.name,
    };
  }
  if (Object.keys(profiles).length === 0) return null;
  const suspects = rows
    .flatMap((row): PublicSuspect[] => {
      const t = row.teamId === null ? undefined : teams.get(row.teamId);
      return t ? [{ id: row.id, name: row.name, teamId: row.teamId!, team: t.abbr }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name, "es") || a.id - b.id);
  return { v: 2, day, target: 0, season, before, suspects, profiles };
}

/** Los que pueden salir. */
export const tiroCandidates = (photo: TiroPhoto): number[] => Object.keys(photo.profiles).map(Number);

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

const isProfile = (p: unknown): p is Profile => {
  const x = p as Profile | null;
  return !!x && Number.isInteger(x.teamId) && typeof x.team === "string" && (x.salary === null || typeof x.salary === "number");
};

/** Lo que vuelve de la base de datos, sin fiarse de la forma. */
export function isTiroPhoto(value: unknown): value is TiroPhoto {
  const p = value as TiroPhoto | null;
  return (
    !!p &&
    p.v === 2 &&
    typeof p.day === "string" &&
    p.target === 0 &&
    typeof p.season === "string" &&
    (p.before === null || typeof p.before === "string") &&
    Array.isArray(p.suspects) &&
    p.suspects.every(isSuspect) &&
    !!p.profiles &&
    typeof p.profiles === "object" &&
    Object.keys(p.profiles).length > 0 &&
    Object.entries(p.profiles).every(([id, profile]) => Number.isInteger(Number(id)) && isProfile(profile))
  );
}

// ---------------------------------------------------------------------------------------------------------
// Partida: racha de jugadores con 5 vidas (`racha.ts`)

/** Pistas a la vista de salida (la conferencia). */
export const FREE_CLUES = 1;
/**
 * Vidas de toda la partida: una por pista (23-dic; antes 3, y el salario y el equipo no se llegaban a ver nunca). Con el
 * primer jugador se pueden destapar las cinco y aún queda una vida para decirlo.
 */
export const LIVES = CLUE_ORDER.length;

/** El jugador en curso con su mapa (lo carga el servidor al sacarlo). */
export type TiroTarget = { id: number; map: ShotMap };

/** La partida en el servidor (nunca sale tal cual): los ids que se han dicho y el jugador en curso con su mapa. */
export type TiroRun = PlayerStreak<number, TiroTarget>;

export const newTiroRun = (day: string, first: TiroTarget): TiroRun => newPlayerStreak(day, first);

/** Vidas perdidas: cada intento que no fue un acierto. */
export const missesOf = (run: Pick<TiroRun, "answers" | "done">): number => run.answers.length - run.done.length;

export type GuessRow = PublicSuspect & { hit: boolean };
export type RevealedClue = { key: ClueKey; text: string };

export type TiroView = {
  day: string;
  /** El mapa del jugador en curso; null si ya no quedan. */
  map: ShotMap | null;
  /** Las pistas destapadas del jugador en curso: la conferencia y una por fallo con él (todas al perder). */
  clues: RevealedClue[];
  /** Los intentos con el jugador en curso. */
  guesses: GuessRow[];
  /** Vidas que quedan. */
  lives: number;
  /** Intentos de toda la partida: el número de la jugada siguiente. */
  moves: number;
  /** Jugadores acertados: la racha. */
  score: number;
  finished: boolean;
  /** El que se ha escapado, solo al perder. */
  answer: (PublicSuspect & { profile: Profile }) | null;
  /** El último acertado (para el "¡Era él!"). */
  previous: PublicSuspect | null;
};

export function viewTiro(run: TiroRun, photo: TiroPhoto): TiroView {
  const byId = new Map(photo.suspects.map((s) => [s.id, s]));
  const current = run.current;
  const profile = current ? photo.profiles[String(current.id)] : undefined;
  const moves = current ? currentMoves(run) : [];
  const guesses = moves.flatMap((id): GuessRow[] => {
    const s = byId.get(id);
    return s ? [{ ...s, hit: id === current?.id }] : [];
  });
  const shown = run.over ? CLUE_ORDER.length : Math.min(CLUE_ORDER.length, FREE_CLUES + moves.length);
  const last = run.done.at(-1);
  const previous = last === undefined ? undefined : byId.get(last);
  const target = current ? byId.get(current.id) : undefined;
  return {
    day: run.day,
    map: current?.map ?? null,
    clues: profile ? CLUE_ORDER.slice(0, shown).map((key) => ({ key, text: clueText(key, profile) })) : [],
    guesses,
    lives: Math.max(0, LIVES - missesOf(run)),
    moves: run.answers.length,
    score: run.done.length,
    finished: isStreakOver(run),
    answer: run.over && target && profile ? { ...target, profile } : null,
    previous: previous ?? null,
  };
}

export type GuessError = "out-of-order" | "unknown-player" | "repeated";

/**
 * Intento `index` diciendo `playerId`. Lo decide el servidor: un intento ya contestado devuelve lo que hay (`changed`
 * false), y ni un jugador que no está en la lista ni uno ya dicho con este jugador gastan vida. `next` = el siguiente
 * jugador con su mapa si acierta (lo carga el servidor antes; null = no quedan).
 */
export function guessTiro(
  run: TiroRun,
  photo: TiroPhoto,
  index: number,
  playerId: number,
  next: TiroTarget | null
): { state: TiroRun; outcome: TiroView; changed: boolean } | { error: GuessError } {
  const check = indexCheck(run, index);
  if (check === "replay") return { state: run, outcome: viewTiro(run, photo), changed: false };
  if (check === "out-of-order" || !run.current) return { error: "out-of-order" };
  if (!photo.suspects.some((s) => s.id === playerId)) return { error: "unknown-player" };
  if (currentMoves(run).includes(playerId)) return { error: "repeated" };
  const hit = playerId === run.current.id;
  const lost = !hit && missesOf(run) + 1 >= LIVES;
  const state = applyMove(run, playerId, { hit, lost }, next);
  return { state, outcome: viewTiro(state, photo), changed: true };
}

export const isTiroRun = (value: unknown): value is TiroRun =>
  isPlayerStreak(value, (m) => Number.isInteger(m), (c) => !!c && typeof c === "object" && isShotMap((c as TiroTarget).map)) &&
  missesOf(value as TiroRun) <= LIVES;
