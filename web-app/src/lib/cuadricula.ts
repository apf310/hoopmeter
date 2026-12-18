// 3×3 (Tarea 8.10; tablero al azar del modo libre desde la 8B.2): cuadrícula de franquicias y logros. Puro y sin
// dependencias (tests con `node --test`).
//
// Cada partida, un tablero al azar (de dificultad parecida: el mediano de `CANDIDATES` válidos). Arriba, tres
// franquicias; a la izquierda, tres franquicias o logros (MVP, campeón, n.º 1 del draft, temporada de 25+ puntos…). En
// cada casilla vale cualquier jugador de la historia de la NBA que cumpla las dos cosas, en cualquier momento de su
// carrera (no hace falta que fuera con ese equipo). 9 intentos, uno por casilla: fallar la gasta. Un jugador vale para
// una sola casilla. Cuentan las casillas acertadas y, a igualdad, la menor rareza media.
//
// Rareza: qué parte de la gente ha puesto a ese jugador para esa **pareja de criterios** (`pairKey`: Lakers y Celtics es
// la misma pregunta en cualquier tablero). Mientras la han jugado pocos se estima con lo conocido que es cada uno
// (`fame`). Una "joya" es un acierto que pone menos del 5 % de la gente. La rareza de cada respuesta se congela al darla.
//
// Datos: los ~5.200 jugadores de la historia (`cuadricula_players`, `backend-data/extractors/fetch_cuadricula.py`) con sus
// franquicias, premios, mejor temporada y totales (`cuadricula-store.ts`). Nada depende del último partido: igual en los
// tres niveles de spoilers.
import type { Rng } from "./adivina.ts";

/** El color del 3×3 (acentos de su página). */
export const CUADRICULA_COLOR = "#f472b6";

// ---------------------------------------------------------------------------------------------------------
// Jugadores

export type AwardCode = "mvp" | "champ" | "as" | "roy" | "dpoy" | "smoy" | "mip" | "fmvp" | "allnba" | "alldef" | "allrookie" | "hof" | "gold";

/** Lo que guarda `cuadricula_players.facts` de cada jugador (ver `fetch_cuadricula.py`). */
export type Facts = {
  /** Franquicias en las que jugó (ids de la NBA, que se conservan al mudarse). */
  f: number[];
  /** Premios: cuántas veces. */
  a: Partial<Record<AwardCode, number>>;
  /** Mejor temporada regular por partido, solo con el 70 % de los partidos jugados. */
  b: Partial<Record<"pts" | "reb" | "ast" | "stl" | "blk", number>>;
  /** Totales de temporada regular. */
  t: { gp: number; pts: number; reb: number; ast: number; fg3m: number; seasons: number };
  /** Draft: [año, ronda, número]; null si no fue elegido. */
  d: [number, number, number] | null;
  /** País según la NBA. */
  c: string | null;
  /** Universidad (o procedencia) según la NBA. */
  u: string | null;
  /** Posición ("G", "F-C"…). */
  p: string | null;
};

export type GridPlayer = { id: number; name: string; from: number; to: number; facts: Facts };

/** Lo que se sabe de cada jugador en el buscador: [id, nombre, primera temporada, última]. */
export type PlayerTuple = [id: number, name: string, from: number, to: number];

/** "1996-2016" (o "2025" si solo ha jugado una temporada). */
export const yearsText = (from: number, to: number): string => (to - from <= 1 ? String(from) : `${from}-${to}`);

/** Lo conocido que es un jugador: puntos de carrera con extra por All-Star, MVP y quintetos All-NBA. */
export function fame(f: Facts): number {
  return f.t.pts + 1_200 * (f.a.as ?? 0) + 3_000 * (f.a.mvp ?? 0) + 600 * (f.a.allnba ?? 0);
}

/** Lo conoce cualquier aficionado: All-Star alguna vez o 12.000 puntos. */
export const KNOWN_POINTS = 12_000;
export const isKnown = (f: Facts): boolean => (f.a.as ?? 0) > 0 || f.t.pts >= KNOWN_POINTS;

/** Le suma la franquicia de hoy (un traspaso de esta temporada aún sin partidos con ella). */
export function withCurrentTeams(players: readonly GridPlayer[], current: ReadonlyMap<number, number>): GridPlayer[] {
  return players.map((p) => {
    const team = current.get(p.id);
    if (team === undefined || !FRANCHISE_IDS.has(team) || p.facts.f.includes(team)) return p;
    return { ...p, facts: { ...p.facts, f: [...p.facts.f, team].sort((a, b) => a - b) } };
  });
}

// ---------------------------------------------------------------------------------------------------------
// Franquicias: el id de la NBA se conserva al mudarse, así que cada una cuenta con toda su historia

export type Franchise = { id: number; abbr: string; name: string; /** Otros nombres que cuentan. */ also: string | null };

/** Los que se dicen en singular ("en el Heat"); los demás, en plural ("en los Lakers"). */
const SINGULAR = new Set(["Heat", "Magic"]);

/** "los Lakers", "el Heat". */
export const withArticle = (name: string): string => `${SINGULAR.has(name) ? "el" : "los"} ${name}`;

export const FRANCHISES: readonly Franchise[] = [
  { id: 1610612737, abbr: "ATL", name: "Hawks", also: "St. Louis y Milwaukee Hawks" },
  { id: 1610612738, abbr: "BOS", name: "Celtics", also: null },
  { id: 1610612751, abbr: "BKN", name: "Nets", also: "New Jersey Nets" },
  { id: 1610612766, abbr: "CHA", name: "Hornets", also: "Charlotte Bobcats y los Hornets de 1988-2002" },
  { id: 1610612741, abbr: "CHI", name: "Bulls", also: null },
  { id: 1610612739, abbr: "CLE", name: "Cavaliers", also: null },
  { id: 1610612742, abbr: "DAL", name: "Mavericks", also: null },
  { id: 1610612743, abbr: "DEN", name: "Nuggets", also: null },
  { id: 1610612765, abbr: "DET", name: "Pistons", also: "Fort Wayne Pistons" },
  { id: 1610612744, abbr: "GSW", name: "Warriors", also: "San Francisco y Philadelphia Warriors" },
  { id: 1610612745, abbr: "HOU", name: "Rockets", also: "San Diego Rockets" },
  { id: 1610612754, abbr: "IND", name: "Pacers", also: null },
  { id: 1610612746, abbr: "LAC", name: "Clippers", also: "San Diego Clippers y Buffalo Braves" },
  { id: 1610612747, abbr: "LAL", name: "Lakers", also: "Minneapolis Lakers" },
  { id: 1610612763, abbr: "MEM", name: "Grizzlies", also: "Vancouver Grizzlies" },
  { id: 1610612748, abbr: "MIA", name: "Heat", also: null },
  { id: 1610612749, abbr: "MIL", name: "Bucks", also: null },
  { id: 1610612750, abbr: "MIN", name: "Timberwolves", also: null },
  { id: 1610612740, abbr: "NOP", name: "Pelicans", also: "New Orleans Hornets (2002-2013)" },
  { id: 1610612752, abbr: "NYK", name: "Knicks", also: null },
  { id: 1610612760, abbr: "OKC", name: "Thunder", also: "Seattle SuperSonics" },
  { id: 1610612753, abbr: "ORL", name: "Magic", also: null },
  { id: 1610612755, abbr: "PHI", name: "76ers", also: "Syracuse Nationals" },
  { id: 1610612756, abbr: "PHX", name: "Suns", also: null },
  { id: 1610612757, abbr: "POR", name: "Trail Blazers", also: null },
  { id: 1610612758, abbr: "SAC", name: "Kings", also: "Kansas City Kings y Cincinnati Royals" },
  { id: 1610612759, abbr: "SAS", name: "Spurs", also: null },
  { id: 1610612761, abbr: "TOR", name: "Raptors", also: null },
  { id: 1610612762, abbr: "UTA", name: "Jazz", also: "New Orleans Jazz" },
  { id: 1610612764, abbr: "WAS", name: "Wizards", also: "Washington Bullets" },
];

const FRANCHISE_BY_ID = new Map(FRANCHISES.map((f) => [f.id, f]));
const FRANCHISE_IDS = new Set(FRANCHISE_BY_ID.keys());

// ---------------------------------------------------------------------------------------------------------
// Logros

export type Achievement = {
  id: string;
  /** En la cabecera: dos o tres palabras. */
  label: string;
  /** En la pregunta de la casilla: "Jugó en los Lakers y {phrase}". */
  phrase: string;
  /** Al tocar la cabecera: qué cuenta exactamente. */
  hint: string;
  test: (f: Facts) => boolean;
};

const award = (code: AwardCode) => (f: Facts) => (f.a[code] ?? 0) > 0;
const best = (key: keyof Facts["b"], min: number) => (f: Facts) => (f.b[key] ?? 0) >= min;

export const ACHIEVEMENTS: readonly Achievement[] = [
  { id: "mvp", label: "MVP", phrase: "fue MVP", hint: "MVP de la temporada regular alguna vez.", test: award("mvp") },
  { id: "fmvp", label: "MVP de las Finales", phrase: "fue MVP de las Finales", hint: "MVP de unas Finales de la NBA.", test: award("fmvp") },
  { id: "champ", label: "Campeón", phrase: "ganó el anillo", hint: "Campeón de la NBA con cualquier equipo.", test: award("champ") },
  { id: "as", label: "All-Star", phrase: "fue All-Star", hint: "Elegido para algún All-Star.", test: award("as") },
  { id: "allnba", label: "All-NBA", phrase: "entró en un quinteto All-NBA", hint: "En el primer, segundo o tercer quinteto de la temporada.", test: award("allnba") },
  { id: "alldef", label: "Quinteto defensivo", phrase: "entró en un quinteto defensivo", hint: "En el primer o segundo quinteto defensivo de la temporada.", test: award("alldef") },
  { id: "roy", label: "Rookie del Año", phrase: "fue Rookie del Año", hint: "Mejor novato de su temporada.", test: award("roy") },
  { id: "allrookie", label: "Quinteto de rookies", phrase: "entró en el quinteto de rookies", hint: "En el primer o segundo quinteto de novatos.", test: award("allrookie") },
  { id: "dpoy", label: "Defensor del Año", phrase: "fue Defensor del Año", hint: "Mejor defensor de la temporada.", test: award("dpoy") },
  { id: "smoy", label: "Sexto Hombre", phrase: "fue Sexto Hombre del Año", hint: "Mejor suplente de la temporada.", test: award("smoy") },
  { id: "mip", label: "Más Mejorado", phrase: "fue el Jugador Más Mejorado", hint: "Premio al que más mejoró de una temporada a otra.", test: award("mip") },
  { id: "hof", label: "Hall of Fame", phrase: "está en el Hall of Fame", hint: "En el Salón de la Fama del baloncesto como jugador.", test: award("hof") },
  { id: "gold", label: "Oro olímpico", phrase: "ganó el oro olímpico", hint: "Oro en unos Juegos Olímpicos (con cualquier país).", test: award("gold") },
  { id: "pick1", label: "N.º 1 del draft", phrase: "fue n.º 1 del draft", hint: "Elegido el primero de su draft.", test: (f) => f.d?.[2] === 1 },
  { id: "top3", label: "Top 3 del draft", phrase: "salió entre los 3 primeros del draft", hint: "Elegido 1.º, 2.º o 3.º de su draft.", test: (f) => f.d !== null && f.d[2] <= 3 },
  { id: "round2", label: "Segunda ronda", phrase: "salió en la segunda ronda del draft", hint: "Elegido en la segunda ronda del draft (o más tarde, en los antiguos).", test: (f) => f.d !== null && f.d[1] >= 2 },
  { id: "undrafted", label: "Sin draft", phrase: "llegó sin pasar por el draft", hint: "Nadie lo eligió en el draft (según la NBA).", test: (f) => f.d === null },
  { id: "intl", label: "Internacional", phrase: "no es de EE. UU.", hint: "Su país en la ficha de la NBA no es Estados Unidos.", test: (f) => f.c !== null && f.c !== "USA" },
  { id: "ppg25", label: "25+ puntos", phrase: "promedió 25+ puntos en una temporada", hint: "Una temporada regular con 25 puntos o más por partido (jugando el 70 % de los partidos).", test: best("pts", 25) },
  { id: "ppg20", label: "20+ puntos", phrase: "promedió 20+ puntos en una temporada", hint: "Una temporada regular con 20 puntos o más por partido (jugando el 70 % de los partidos).", test: best("pts", 20) },
  { id: "rpg10", label: "10+ rebotes", phrase: "promedió 10+ rebotes en una temporada", hint: "Una temporada regular con 10 rebotes o más por partido (jugando el 70 % de los partidos).", test: best("reb", 10) },
  { id: "apg8", label: "8+ asistencias", phrase: "promedió 8+ asistencias en una temporada", hint: "Una temporada regular con 8 asistencias o más por partido (jugando el 70 % de los partidos).", test: best("ast", 8) },
  { id: "bpg2", label: "2+ tapones", phrase: "promedió 2+ tapones en una temporada", hint: "Una temporada regular con 2 tapones o más por partido (se cuentan desde 1973-74).", test: best("blk", 2) },
  { id: "spg2", label: "2+ robos", phrase: "promedió 2+ robos en una temporada", hint: "Una temporada regular con 2 robos o más por partido (se cuentan desde 1973-74).", test: best("stl", 2) },
  { id: "pts10k", label: "10.000 puntos", phrase: "pasó de 10.000 puntos", hint: "10.000 puntos o más en temporada regular, sumando toda su carrera.", test: (f) => f.t.pts >= 10_000 },
  { id: "pts20k", label: "20.000 puntos", phrase: "pasó de 20.000 puntos", hint: "20.000 puntos o más en temporada regular, sumando toda su carrera.", test: (f) => f.t.pts >= 20_000 },
  { id: "fg3k", label: "1.000 triples", phrase: "metió 1.000 triples", hint: "1.000 triples o más en temporada regular, sumando toda su carrera.", test: (f) => f.t.fg3m >= 1_000 },
  { id: "gp1000", label: "1.000 partidos", phrase: "jugó 1.000 partidos", hint: "1.000 partidos o más de temporada regular.", test: (f) => f.t.gp >= 1_000 },
  { id: "seasons15", label: "15 temporadas", phrase: "jugó 15 temporadas", hint: "15 temporadas o más en la NBA.", test: (f) => f.t.seasons >= 15 },
  { id: "oneteam", label: "Un solo equipo", phrase: "no jugó en ningún otro equipo", hint: "Toda su carrera en la NBA con la misma franquicia.", test: (f) => f.f.length === 1 },
  { id: "center", label: "Pívot", phrase: "jugó de pívot", hint: "Pívot (o ala-pívot/pívot) según su ficha de la NBA.", test: (f) => (f.p ?? "").includes("C") },
];

const ACHIEVEMENT_BY_ID = new Map(ACHIEVEMENTS.map((a) => [a.id, a]));

// ---------------------------------------------------------------------------------------------------------
// Tablero

export type Header =
  | { kind: "team"; id: number; abbr: string; name: string; also: string | null }
  | { kind: "logro"; id: string; label: string; hint: string };

/** Las respuestas válidas de una casilla, con lo que se espera que las elija la gente (de 0 a 1, suman 1). */
export type CellAnswers = { ids: number[]; prior: number[] };

export const SIZE = 3;
export const CELLS = SIZE * SIZE;

/** Un tablero: casilla `fila * 3 + columna`. */
export type Board = { rows: Header[]; cols: Header[]; cells: CellAnswers[] };

/** Cada cabecera, como se cuenta la rareza: "t:1610612747" o "l:mvp". */
export const headerKey = (h: Header): string => (h.kind === "team" ? `t:${h.id}` : `l:${h.id}`);
/** La pareja de criterios de una casilla, sin orden (Lakers-Celtics = Celtics-Lakers). */
export const pairKey = (a: Header, b: Header): string => [headerKey(a), headerKey(b)].sort().join("|");
/** La forma de una pareja (la comprueba también `cuadricula.sql`). */
export const PAIR_PATTERN = /^[tl]:[a-z0-9]+\|[tl]:[a-z0-9]+$/;

/** Cada casilla tiene al menos estas respuestas, y tantas de jugadores conocidos. */
export const MIN_ANSWERS = 4;
export const MIN_KNOWN = 2;
/** Tableros válidos entre los que se elige el de cada partida (el de dificultad mediana). */
const CANDIDATES = 40;
const MAX_TRIES = 4_000;
/** Cuántas filas son franquicias (el resto, logros): casi siempre una o dos. */
const ROW_TEAMS: readonly [teams: number, weight: number][] = [[0, 0.2], [1, 0.4], [2, 0.3], [3, 0.1]];
/** Lo que más se elige pesa más (los famosos se repiten mucho más de lo que dice su fama). */
const PRIOR_POWER = 1.6;
const PRIOR_FLOOR = 300;

export const cellIndex = (row: number, col: number): number => row * SIZE + col;

const teamHeader = (f: Franchise): Header => ({ kind: "team", id: f.id, abbr: f.abbr, name: f.name, also: f.also });
const logroHeader = (a: Achievement): Header => ({ kind: "logro", id: a.id, label: a.label, hint: a.hint });

/** Los jugadores que cumplen una cabecera. */
function headerTest(header: Header): (p: GridPlayer) => boolean {
  if (header.kind === "team") return (p) => p.facts.f.includes(header.id);
  const achievement = ACHIEVEMENT_BY_ID.get(header.id);
  return achievement ? (p) => achievement.test(p.facts) : () => false;
}

/** La pregunta de una casilla: "Jugó en los Lakers y en los Celtics", "Jugó en el Heat y fue MVP". */
export function cellQuestion(row: Header, col: Header): string {
  const team = (h: Header) => (h.kind === "team" ? withArticle(h.name) : "");
  if (row.kind === "team" && col.kind === "team") return `Jugó en ${team(row)} y en ${team(col)}`;
  const [t, l] = row.kind === "team" ? [row, col] : [col, row];
  const phrase = l.kind === "logro" ? (ACHIEVEMENT_BY_ID.get(l.id)?.phrase ?? l.label) : "";
  return `Jugó en ${team(t)} y ${phrase}`;
}

function sample<T>(list: readonly T[], n: number, rng: Rng): T[] {
  const left = [...list];
  const out: T[] = [];
  while (out.length < n && left.length) out.push(left.splice(Math.floor(rng() * left.length), 1)[0]);
  return out;
}

function weighted<T>(list: readonly (readonly [T, number])[], rng: Rng): T {
  let r = rng() * list.reduce((s, [, w]) => s + w, 0);
  for (const [value, w] of list) {
    r -= w;
    if (r <= 0) return value;
  }
  return list[list.length - 1][0];
}

/** ¿Se pueden llenar las 9 casillas con jugadores distintos? (emparejamiento con caminos de aumento) */
export function canFill(cells: readonly (readonly number[])[]): boolean {
  const owner = new Map<number, number>();
  const tryCell = (cell: number, seen: Set<number>): boolean => {
    for (const id of cells[cell]) {
      if (seen.has(id)) continue;
      seen.add(id);
      const other = owner.get(id);
      if (other === undefined || tryCell(other, seen)) {
        owner.set(id, cell);
        return true;
      }
    }
    return false;
  };
  return cells.every((_, cell) => tryCell(cell, new Set()));
}

/** Respuestas de una casilla, de más a menos conocido, con lo que se espera que las elija la gente. */
export function cellAnswers(players: readonly GridPlayer[]): CellAnswers {
  const sorted = [...players].sort((a, b) => fame(b.facts) - fame(a.facts) || a.id - b.id);
  const weights = sorted.map((p) => (Math.max(0, fame(p.facts)) + PRIOR_FLOOR) ** PRIOR_POWER);
  const total = weights.reduce((s, w) => s + w, 0);
  return { ids: sorted.map((p) => p.id), prior: weights.map((w) => Math.round((w / total) * 1e5) / 1e5) };
}

/** Las respuestas de la casilla de dos cabeceras (las calcula el servidor al responder). */
export function cellAnswersFor(players: readonly GridPlayer[], row: Header, col: Header): CellAnswers {
  const [a, b] = [headerTest(row), headerTest(col)];
  return cellAnswers(players.filter((p) => a(p) && b(p)));
}

/** Si un jugador cumple las dos cabeceras. */
export const fitsCell = (player: GridPlayer, row: Header, col: Header): boolean => headerTest(row)(player) && headerTest(col)(player);

/**
 * Un tablero al azar: arriba tres franquicias; a la izquierda, franquicias o logros. Cada casilla con `MIN_ANSWERS`
 * respuestas o más (`MIN_KNOWN` de jugadores conocidos) y las 9 se pueden llenar con jugadores distintos. De
 * `CANDIDATES` tableros así, el de dificultad mediana (cuántos conocidos hay en cada casilla): todas las partidas cuestan
 * parecido. null si no hay datos para ninguno.
 */
export function buildBoard(players: readonly GridPlayer[], rng: Rng): Board | null {
  const known = new Set(players.filter((p) => isKnown(p.facts)).map((p) => p.id));
  const usable = ACHIEVEMENTS.filter((a) => players.filter((p) => a.test(p.facts)).length >= MIN_ANSWERS * 3);
  const match = new Map<string, GridPlayer[]>();
  const matching = (h: Header) => {
    const key = h.kind === "team" ? `t${h.id}` : `l${h.id}`;
    let list = match.get(key);
    if (!list) {
      const test = headerTest(h);
      list = players.filter(test);
      match.set(key, list);
    }
    return list;
  };

  type Candidate = { rows: Header[]; cols: Header[]; cells: GridPlayer[][]; difficulty: number };
  const candidates: Candidate[] = [];
  for (let attempt = 0; attempt < MAX_TRIES && candidates.length < CANDIDATES; attempt++) {
    const teams = sample(FRANCHISES, 3 + SIZE, rng);
    const cols = teams.slice(0, SIZE).map(teamHeader);
    const rowTeams = weighted(ROW_TEAMS, rng);
    const logros = sample(usable, SIZE - rowTeams, rng);
    if (logros.length < SIZE - rowTeams) continue;
    const rows = sample([...teams.slice(SIZE, SIZE + rowTeams).map(teamHeader), ...logros.map(logroHeader)], SIZE, rng);
    const cells: GridPlayer[][] = [];
    let ok = true;
    for (const row of rows) {
      const inRow = new Set(matching(row).map((p) => p.id));
      for (const col of cols) {
        const list = matching(col).filter((p) => inRow.has(p.id));
        if (list.length < MIN_ANSWERS || list.filter((p) => known.has(p.id)).length < MIN_KNOWN) ok = false;
        cells.push(list);
      }
      if (!ok) break;
    }
    if (!ok || !canFill(cells.map((c) => c.map((p) => p.id)))) continue;
    // Más fácil cuantos más conocidos hay en cada casilla (hasta 10: más ya no ayuda)
    const difficulty = -cells.reduce((s, c) => s + Math.log1p(Math.min(10, c.filter((p) => known.has(p.id)).length)), 0);
    candidates.push({ rows, cols, cells, difficulty });
  }
  if (candidates.length === 0) return null;
  const order = candidates.map((c, i) => ({ c, i })).sort((a, b) => a.c.difficulty - b.c.difficulty || a.i - b.i);
  const chosen = order[Math.floor(order.length / 2)].c;
  return { rows: chosen.rows, cols: chosen.cols, cells: chosen.cells.map(cellAnswers) };
}

/** Todos los que se pueden decir, por orden alfabético (lo que viaja al buscador). */
export const playerList = (players: readonly GridPlayer[]): PlayerTuple[] =>
  players.map((p): PlayerTuple => [p.id, p.name, p.from, p.to]).sort((a, b) => a[1].localeCompare(b[1], "es") || a[0] - b[0]);

const isHeader = (h: unknown): h is Header => {
  const x = h as Header | null;
  if (!x) return false;
  if (x.kind === "team") return Number.isInteger(x.id) && typeof x.name === "string" && typeof x.abbr === "string";
  return x.kind === "logro" && typeof x.id === "string" && typeof x.label === "string" && typeof x.hint === "string";
};

// ---------------------------------------------------------------------------------------------------------
// Rareza

/** Partidas ficticias que pesa lo esperado: con pocas de verdad, manda lo conocido que es cada uno. */
export const PRIOR_WEIGHT = 25;
/** Una "joya": un acierto que pone menos de esta parte de la gente. */
export const JEWEL_SHARE = 0.05;

/** Cuántas veces se ha puesto a cada jugador para cada pareja de criterios (`pairKey` → jugador → veces). */
export type PairCounts = ReadonlyMap<string, ReadonlyMap<number, number>>;

/**
 * Qué parte de la gente pone a ese jugador en esa casilla (de 0 a 1; `counts` = los de su pareja de criterios): lo que se ha visto, acercado a lo esperado
 * mientras haya pocas partidas. `extra` = esta misma respuesta, que aún no está en `counts`.
 */
export function shareOf(answers: CellAnswers, counts: ReadonlyMap<number, number> | undefined, playerId: number, extra = 0): number {
  const index = answers.ids.indexOf(playerId);
  if (index < 0) return 0;
  let total = extra;
  for (const n of counts?.values() ?? []) total += n;
  const mine = (counts?.get(playerId) ?? 0) + extra;
  return (mine + PRIOR_WEIGHT * answers.prior[index]) / (total + PRIOR_WEIGHT);
}

/** "34 %", "4 %", "<1 %". */
export function shareText(share: number): string {
  const pct = share * 100;
  return pct < 1 ? "<1 %" : `${Math.round(pct)} %`;
}

// ---------------------------------------------------------------------------------------------------------
// Partida

export const MAX_GUESSES = CELLS;

/** Cada intento: casilla, jugador y, si acertó, qué parte de la gente lo ponía en ese momento (fija su rareza). */
export type Answer = { c: number; p: number; s: number | null };

/** La partida en el servidor: su tablero (sin las respuestas, que se calculan al responder) y los intentos. */
export type GridRun = { v: 2; day: string; rows: Header[]; cols: Header[]; /** Respuestas válidas de cada casilla. */ sizes: number[]; answers: Answer[] };

export const newGridRun = (day: string, board: Board): GridRun => ({
  v: 2,
  day,
  rows: board.rows,
  cols: board.cols,
  sizes: board.cells.map((c) => c.ids.length),
  answers: [],
});

export function isGridRun(value: unknown): value is GridRun {
  const run = value as GridRun | null;
  return (
    !!run &&
    run.v === 2 &&
    typeof run.day === "string" &&
    Array.isArray(run.rows) &&
    run.rows.length === SIZE &&
    run.rows.every(isHeader) &&
    Array.isArray(run.cols) &&
    run.cols.length === SIZE &&
    run.cols.every(isHeader) &&
    Array.isArray(run.sizes) &&
    run.sizes.length === CELLS &&
    run.sizes.every((n) => Number.isInteger(n)) &&
    Array.isArray(run.answers) &&
    run.answers.length <= MAX_GUESSES &&
    run.answers.every(
      (a) => !!a && Number.isInteger(a.c) && a.c >= 0 && a.c < CELLS && Number.isInteger(a.p) && (a.s === null || (typeof a.s === "number" && a.s >= 0 && a.s <= 1))
    )
  );
}

export const isJewel = (a: Answer): boolean => a.s !== null && a.s < JEWEL_SHARE;

/** Fila y columna de una casilla. */
export const cellHeaders = (run: Pick<GridRun, "rows" | "cols">, cell: number): [row: Header, col: Header] => [
  run.rows[Math.floor(cell / SIZE)],
  run.cols[cell % SIZE],
];

/**
 * Cómo va: aciertos (lo que cuenta para el récord) y, a igualdad, la rareza media de los aciertos en % con un decimal
 * (menos es mejor; null sin aciertos).
 */
export function gridScore(run: Pick<GridRun, "answers">): { hits: number; rarity: number | null; jewels: number; finished: boolean } {
  const shares = run.answers.flatMap((a) => (a.s === null ? [] : [a.s]));
  const rarity = shares.length === 0 ? null : Math.round((shares.reduce((s, x) => s + x, 0) / shares.length) * 1000) / 10;
  return { hits: shares.length, rarity, jewels: run.answers.filter(isJewel).length, finished: run.answers.length >= MAX_GUESSES };
}

/** Lo que se ve de una casilla jugada. */
export type CellView = { id: number; name: string; from: number; to: number; hit: boolean; share: number | null; jewel: boolean };

/** Al acabar, en cada casilla: las respuestas más puestas. */
export type TopAnswer = { id: number; name: string; share: number };

export type GridView = {
  day: string;
  rows: Header[];
  cols: Header[];
  sizes: number[];
  cells: (CellView | null)[];
  used: number;
  finished: boolean;
  /** Casillas acertadas. */
  score: number;
  /** Rareza media de los aciertos, en % (null sin aciertos). */
  rarity: number | null;
  jewels: number;
  /** Al acabar: las tres más puestas de cada casilla (las añade el servidor con `topAnswers`). */
  top: TopAnswer[][] | null;
};

export const TOP_ANSWERS = 3;

/** Las más puestas de una casilla (con las respuestas y lo puesto para su pareja). */
export function topAnswers(answers: CellAnswers, counts: ReadonlyMap<number, number> | undefined, names: ReadonlyMap<number, string>): TopAnswer[] {
  return answers.ids
    .map((id) => ({ id, name: names.get(id) ?? "", share: shareOf(answers, counts, id) }))
    .sort((a, b) => b.share - a.share || a.id - b.id)
    .slice(0, TOP_ANSWERS);
}

export function viewGrid(run: GridRun, names: ReadonlyMap<number, Pick<GridPlayer, "name" | "from" | "to">>, top: TopAnswer[][] | null = null): GridView {
  const cells: (CellView | null)[] = Array.from({ length: CELLS }, () => null);
  for (const a of run.answers) {
    const p = names.get(a.p);
    cells[a.c] = { id: a.p, name: p?.name ?? "", from: p?.from ?? 0, to: p?.to ?? 0, hit: a.s !== null, share: a.s, jewel: isJewel(a) };
  }
  const { hits, rarity, jewels, finished } = gridScore(run);
  return {
    day: run.day,
    rows: run.rows,
    cols: run.cols,
    sizes: run.sizes,
    cells,
    used: run.answers.length,
    finished,
    score: hits,
    rarity,
    jewels,
    top: finished ? top : null,
  };
}

export type GuessError = "out-of-order" | "unknown-player" | "repeated" | "cell-done" | "bad-cell";

/**
 * Intento `index`: el jugador `player` (null = no está en la lista) en la casilla `cell`. Lo decide el servidor: un
 * intento ya contestado no cambia nada (`changed` false); ni un jugador que no está en la lista, ni uno ya puesto, ni una
 * casilla ya jugada gastan intento. `answers` = las respuestas de esa casilla (`cellAnswersFor`) y `counts` = lo puesto
 * para su pareja hasta ahora: congelan la rareza del acierto.
 */
export function guessGrid(
  run: GridRun,
  index: number,
  cell: number,
  player: GridPlayer | null,
  answers: () => CellAnswers,
  counts: ReadonlyMap<number, number> | undefined
): { state: GridRun; changed: boolean } | { error: GuessError } {
  if (!Number.isInteger(index) || index < 0) return { error: "out-of-order" };
  if (index < run.answers.length) return { state: run, changed: false };
  if (index !== run.answers.length || run.answers.length >= MAX_GUESSES) return { error: "out-of-order" };
  if (!Number.isInteger(cell) || cell < 0 || cell >= CELLS) return { error: "bad-cell" };
  if (run.answers.some((a) => a.c === cell)) return { error: "cell-done" };
  if (!player) return { error: "unknown-player" };
  if (run.answers.some((a) => a.p === player.id)) return { error: "repeated" };
  const [row, col] = cellHeaders(run, cell);
  const hit = fitsCell(player, row, col);
  const share = hit ? Math.round(shareOf(answers(), counts, player.id, 1) * 1e4) / 1e4 : null;
  return { state: { ...run, answers: [...run.answers, { c: cell, p: player.id, s: share }] }, changed: true };
}
