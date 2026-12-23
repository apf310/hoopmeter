// Portal de Minijuegos (Tareas 8B.1 y 8B.2): los 10 cartuchos, sus filtros, tu récord de este dispositivo y el top de cada
// juego. Puro (lo usan los tests con `node --test`); el almacén del navegador está en `minijuegos-store.ts`, el servidor en
// `minijuegos-server.ts` y los dibujos en `components/minijuegos/`.
//
// Todo en modo libre: sin límite diario y sin cuenta para jugar. El récord del dispositivo es solo tuyo; el del top lo
// apunta el servidor al acabar una partida empezada con la sesión abierta (`minigame_records`, `backend-data/minijuegos.sql`):
// el resultado nunca lo dice el cliente. Nada de aquí depende de partidos: igual en los tres niveles de spoilers.
import type { Piece } from "./prizes.ts";

export type MinigameId =
  | "mas-o-menos"
  | "tiro-ciego"
  | "radar"
  | "carrera-oculta"
  | "3x3"
  | "82-0"
  | "retrato-robot"
  | "triples"
  | "ultima-posesion"
  | "2x2";

/** Pizarra = juegos de datos; Cancha = juegos de pista en pixel (motor de la Tarea 8B.5). */
export type MinigameShelf = "pizarra" | "cancha";
export type MinigameFilter = "todos" | MinigameShelf;

export type Minigame = {
  id: MinigameId;
  name: string;
  /** Etiqueta de la esquina del cartucho. */
  tag: string;
  shelf: MinigameShelf;
  /** Tarea del README en la que llega. */
  task: string;
  /** Ya se puede jugar; los demás salen como "Próximamente". */
  ready: boolean;
  /** Qué mide el récord. */
  unit: string;
  /** Cómo se cuenta: "1 acierto seguido", "14 aciertos seguidos". */
  noun: readonly [one: string, many: string];
  /** Qué será, mientras está en el taller. */
  pitch: string;
  /** El récord: un número (aciertos, racha…) o casillas de 9 (3×3, con la rareza de desempate). */
  record: "count" | "grid";
  /** Desempate del récord, si lo hay: "asc" = menos es mejor (rareza del 3×3). */
  tie?: "asc" | "desc";
  /** Lo esencial en una línea, para la vista previa del destacado. */
  facts?: string;
};

/**
 * Los 10 cartuchos, en el orden del portal. Los cinco de datos se encendieron con la Tarea 8B.2 (`ready`); los demás, con
 * la suya. Nombres y mecánicas propios: nunca el nombre, la rejilla o los efectos de un juego concreto.
 */
export const MINIGAMES: readonly Minigame[] = [
  {
    id: "mas-o-menos",
    name: "¿Más o menos?",
    tag: "Racha",
    shelf: "pizarra",
    task: "8B.2",
    ready: true,
    unit: "Aciertos seguidos hasta el primer fallo",
    noun: ["acierto seguido", "aciertos seguidos"],
    pitch: "Salarios, medias y promedios contrarreloj: ¿el segundo jugador tiene más o menos? Hasta el primer fallo.",
    record: "count",
  },
  {
    id: "tiro-ciego",
    name: "Tiro Ciego",
    tag: "5 vidas",
    shelf: "pizarra",
    task: "8B.2",
    ready: true,
    unit: "Mapas acertados antes de perder las 5 vidas",
    noun: ["mapa acertado", "mapas acertados"],
    pitch: "Adivina al jugador por su mapa de tiro de esta temporada. Tienes 5 vidas: cada fallo destapa una pista y cada acierto carga el siguiente.",
    record: "count",
  },
  {
    id: "radar",
    name: "El Radar",
    tag: "Racha",
    shelf: "pizarra",
    task: "8B.2",
    ready: true,
    unit: "Jugadores adivinados seguidos",
    noun: ["jugador seguido", "jugadores seguidos"],
    pitch: "Seis atributos y un jugador detrás. Adivínalo y salta al siguiente: fallar uno acaba la partida.",
    record: "count",
  },
  {
    id: "carrera-oculta",
    name: "Carrera oculta",
    tag: "Racha",
    shelf: "pizarra",
    task: "8B.2",
    ready: true,
    unit: "Jugadores adivinados seguidos",
    noun: ["jugador seguido", "jugadores seguidos"],
    pitch: "Su carrera temporada a temporada, sin nombre y sin equipos. ¿Cuántos seguidos eres capaz de sacar?",
    record: "count",
  },
  {
    id: "3x3",
    name: "3×3",
    tag: "9 casillas",
    shelf: "pizarra",
    task: "8B.2",
    ready: true,
    unit: "Casillas acertadas · a igualdad, menos rareza",
    noun: ["casilla", "casillas"],
    pitch: "Una franquicia arriba, otra o un logro a la izquierda: un jugador de la historia que cumpla los dos en cada casilla.",
    record: "grid",
    tie: "asc",
  },
  {
    id: "82-0",
    name: "El 82-0",
    tag: "Draft",
    shelf: "pizarra",
    task: "8B.3",
    ready: false,
    unit: "Victorias de la temporada",
    noun: ["victoria", "victorias"],
    pitch: "Gira la ruleta, ficha un jugador de cada franquicia que salga y simula la temporada entera. ¿Hasta dónde llega tu quinteto?",
    record: "count",
    facts: "Ruleta · 6 rondas · 82 partidos y playoffs · Actual o Leyendas",
  },
  {
    id: "retrato-robot",
    name: "Retrato robot",
    tag: "8 intentos",
    shelf: "pizarra",
    task: "8B.4",
    ready: false,
    unit: "Jugadores adivinados seguidos",
    noun: ["jugador seguido", "jugadores seguidos"],
    pitch: "Adivina al jugador por su conferencia, división, puesto, altura, edad y dorsal. Cada intento te acerca.",
    record: "count",
  },
  {
    id: "triples",
    name: "Triples",
    tag: "Física",
    shelf: "cancha",
    task: "8B.6",
    ready: false,
    unit: "Puntos del concurso",
    noun: ["punto", "puntos"],
    pitch: "Concurso de 5 carros con el tiro de verdad de cada jugador: su altura, su arco y su acierto real.",
    record: "count",
  },
  {
    id: "ultima-posesion",
    name: "Última posesión",
    tag: "Media pista",
    shelf: "cancha",
    task: "8B.7",
    ready: false,
    unit: "Finales ganados seguidos",
    noun: ["final ganado", "finales ganados"],
    pitch: "Quedan 12 segundos y pierdes de 2. Amaga, busca al tirador abierto o atrévete con el taponador delante.",
    record: "count",
  },
  {
    id: "2x2",
    name: "2×2",
    tag: "2 contra 2",
    shelf: "cancha",
    task: "8B.8",
    ready: false,
    unit: "Equipos de la torre superados",
    noun: ["equipo superado", "equipos superados"],
    pitch: "Partidos arcade a 21 con un dúo real, subiendo la torre de los 30 equipos.",
    record: "count",
  },
];

export const MINIGAME_FILTERS: readonly { id: MinigameFilter; label: string }[] = [
  { id: "todos", label: "Todos" },
  { id: "pizarra", label: "Pizarra" },
  { id: "cancha", label: "Cancha" },
];

/** El primero de la lista de la recreativa: el próximo en salir del taller o el último en llegar. Cambiarlo al publicar uno. */
export const FEATURED_GAME: MinigameId = "82-0";

export const minigamePath = (id: MinigameId) => `/minijuegos/${id}`;

/** Los que ya se juegan dentro de la recreativa; los demás listos siguen con su página de antes (`GameFrame`). */
export const CABINET_GAMES: readonly MinigameId[] = ["mas-o-menos", "radar", "carrera-oculta", "tiro-ciego"];

/** Qué enseña el cristal en una dirección del portal: el menú, un juego o nada (esa página va sin el mueble). */
export function cabinetScreen(path: string): "menu" | Minigame | null {
  if (path === "/minijuegos") return "menu";
  return MINIGAMES.find((g) => g.ready && CABINET_GAMES.includes(g.id) && minigamePath(g.id) === path) ?? null;
}

const byId = new Map(MINIGAMES.map((g) => [g.id, g]));

export function minigameOf(id: string): Minigame | null {
  return byId.get(id as MinigameId) ?? null;
}

export function gamesOn(filter: MinigameFilter): Minigame[] {
  return MINIGAMES.filter((g) => filter === "todos" || g.shelf === filter);
}

export function filterCount(filter: MinigameFilter): number {
  return gamesOn(filter).length;
}

/** Los que ya se pueden jugar. */
export const readyGames = (): Minigame[] => MINIGAMES.filter((g) => g.ready);

// ---------------------------------------------------------------------------------------------------------
// La recreativa de la portada: la lista por la que se mueve el cursor

/** La lista tal como sale en la pantalla: el destacado, el primero; los demás, en el orden del portal. */
export function menuGames(filter: MinigameFilter): Minigame[] {
  const games = gamesOn(filter);
  return [...games.filter((g) => g.id === FEATURED_GAME), ...games.filter((g) => g.id !== FEATURED_GAME)];
}

/** Dónde queda el cursor al cambiar de categoría: el mismo juego si sigue a la vista; si no, el primero que se puede jugar. */
export function keepPick(filter: MinigameFilter, id: MinigameId | null): MinigameId {
  const games = menuGames(filter);
  return (games.find((g) => g.id === id) ?? games.find((g) => g.ready) ?? games[0]).id;
}

const wrap = (index: number, length: number) => ((index % length) + length) % length;

/** El juego de arriba (-1) o de abajo (1); de un extremo se pasa al otro, como en las recreativas. */
export function stepGame(filter: MinigameFilter, id: MinigameId, delta: 1 | -1): MinigameId {
  const games = menuGames(filter);
  return games[wrap(games.findIndex((g) => g.id === id) + delta, games.length)].id;
}

/** La categoría de al lado, también en redondo. */
export function stepFilter(filter: MinigameFilter, delta: 1 | -1): MinigameFilter {
  return MINIGAME_FILTERS[wrap(MINIGAME_FILTERS.findIndex((f) => f.id === filter) + delta, MINIGAME_FILTERS.length)].id;
}

/** Las tres iniciales de la tabla de HIGH SCORES: "ale_97" → "ALE"; si no llega a tres, con guiones. */
export function initials(alias: string): string {
  return alias.replace(/[^\p{L}\p{N}]/gu, "").slice(0, 3).toUpperCase().padEnd(3, "-");
}

/** Las letras que se pueden elegir para tus tres iniciales, en el orden en que pasan. */
const LETTERS = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ0123456789";

/** La letra siguiente o la anterior, en redondo. */
export function stepLetter(letter: string, delta: 1 | -1): string {
  return LETTERS[wrap(LETTERS.indexOf(letter) + delta, LETTERS.length)];
}

/** Una tecla como letra de las iniciales ("a" → "A", "á" → "A"), o null si no vale. */
export function toLetter(key: string): string | null {
  const upper = key.toUpperCase();
  const letter = upper === "Ñ" ? upper : upper.normalize("NFD")[0];
  return key.length === 1 && LETTERS.includes(letter) ? letter : null;
}

/** Tus iniciales guardadas en el dispositivo, sin fiarse de la forma. */
export const parseInitials = (raw: string | null): string | null => (raw?.length === 3 && [...raw].every((c) => LETTERS.includes(c)) ? raw : null);

/** El puesto como en una recreativa: 1ST, 2ND, 3RD, 4TH… 11TH, 21ST. */
export function rankText(pos: number): string {
  const tens = pos % 100;
  const suffix = tens >= 11 && tens <= 13 ? "TH" : (["TH", "ST", "ND", "RD"][pos % 10] ?? "TH");
  return `${pos}${suffix}`;
}

/** "14 aciertos seguidos", "1 mapa acertado", "8 casillas". */
export const scoreText = (game: Pick<Minigame, "noun">, score: number): string =>
  `${score.toLocaleString("es-ES")} ${score === 1 ? game.noun[0] : game.noun[1]}`;

// ---------------------------------------------------------------------------------------------------------
// Tu récord en este dispositivo

export const MINIJUEGOS_STORAGE_KEY = "hoopmeter:minijuegos";

/** Si has silenciado la recreativa de la portada ("off"); con sonido no se guarda nada. */
export const MINIJUEGOS_SOUND_KEY = "hoopmeter:minijuegos-sonido";

/** Las tres iniciales que pones al batir tu récord sin cuenta (con ella, salen del alias). */
export const MINIJUEGOS_INITIALS_KEY = "hoopmeter:minijuegos-iniciales";

/** La partida en curso de cada juego en esta pestaña (sessionStorage + id del juego): al recargar, se sigue. */
export const MINIJUEGOS_RUN_PREFIX = "hoopmeter:minijuegos-partida:";

export type DeviceRecord = {
  score: number;
  /** Desempate (la rareza del 3×3 en %). */
  tie?: number;
  /** Cuándo (ms). */
  at: number;
};

export type DeviceRecords = Partial<Record<MinigameId, DeviceRecord>>;

const isScore = (value: unknown): value is number => typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100_000;
const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/** Lo guardado en el dispositivo; lo que no se entiende (otra versión, un juego que ya no existe) se descarta. */
export function parseRecords(raw: string | null): DeviceRecords {
  if (!raw) return {};
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  if (!data || typeof data !== "object") return {};
  const { v, records } = data as { v?: unknown; records?: unknown };
  if (v !== 1 || !records || typeof records !== "object") return {};
  const out: DeviceRecords = {};
  for (const [id, value] of Object.entries(records)) {
    const game = minigameOf(id);
    const { score, tie, at } = (value ?? {}) as Record<string, unknown>;
    if (!game || !isScore(score) || !isFiniteNumber(at)) continue;
    if (game.record === "grid" && score > 9) continue;
    out[game.id] = tie !== undefined && isFiniteNumber(tie) && game.tie ? { score, tie, at } : { score, at };
  }
  return out;
}

export function serializeRecords(records: DeviceRecords): string {
  return JSON.stringify({ v: 1, records });
}

/** Si `next` supera a `best`: más puntos y, a igualdad, el desempate del juego. Igualarlo no lo cambia (manda el primero). */
export function beats(game: Minigame, next: Pick<DeviceRecord, "score" | "tie">, best: Pick<DeviceRecord, "score" | "tie"> | undefined): boolean {
  if (!best) return true;
  if (next.score !== best.score) return next.score > best.score;
  if (!game.tie || next.tie === undefined) return false;
  if (best.tie === undefined) return true;
  return game.tie === "asc" ? next.tie < best.tie : next.tie > best.tie;
}

/** Los récords con una partida nueva (si no supera al de antes, los mismos). */
export function keepRecord(records: DeviceRecords, id: MinigameId, next: DeviceRecord): DeviceRecords {
  const game = minigameOf(id);
  if (!game || !beats(game, next, records[id])) return records;
  return { ...records, [id]: next };
}

const percent = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** "14" o, en el 3×3, "8/9 · 6,3 %". */
export function recordText(game: Minigame, record: Pick<DeviceRecord, "score" | "tie">): string {
  if (game.record === "grid") {
    const cells = `${record.score}/9`;
    return record.tie === undefined ? cells : `${cells} · ${percent.format(record.tie)} %`;
  }
  return record.score.toLocaleString("es-ES");
}

/** Lo que se lee al acertar, además del "+1": a la tercera, "¡RACHA!", y después cada cinco. */
export function cheerText(streak: number): string | null {
  if (streak === 3) return "¡Racha!";
  return streak >= 5 && streak % 5 === 0 ? `¡Racha de ${streak}!` : null;
}

// ---------------------------------------------------------------------------------------------------------
// El top de cada juego (Tarea 8B.2)

export type TopPeriod = "semana" | "historico";
export const TOP_PERIODS: readonly { id: TopPeriod; label: string }[] = [
  { id: "semana", label: "Semana" },
  { id: "historico", label: "Histórico" },
];

/** Mejores del top que se ven siempre; después, los de alrededor de tu fila. */
export const TOP_SIZE = 20;
export const TOP_AROUND = 2;

/** El lunes (día del portal, que cambia a las 7:00 de España) de la semana de `day`: el periodo semanal del top. */
export function weekOf(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d, 12));
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}

/**
 * Qué ha pasado con el top al acabar: `saved` (apuntado; `best` = es tu récord histórico, `weekBest` = de la semana),
 * `no-session` (se empezó sin sesión: "Inicia sesión para entrar en el top") o `not-saved` (con sesión, pero no se ha
 * podido apuntar: la partida no llegó a la base de datos o falló).
 */
export type TopStatus = { status: "saved"; best: boolean; weekBest: boolean } | { status: "no-session" } | { status: "not-saved" };

/** Una fila del top: solo alias, imagen y Fundador (nunca ids). */
export type TopRow = {
  pos: number;
  alias: string;
  /** `accounts.avatar` (`a:dibujo`, `p:foto`) o null. */
  avatar: string | null;
  /** Número de Fundador, si lo es. */
  founder: number | null;
  score: number;
  tie: number | null;
  me: boolean;
};

export type TopBoard = {
  game: MinigameId;
  period: TopPeriod;
  /** El lunes de la semana (también en el histórico, para saber cuál es la semana en curso). */
  week: string;
  /** Cuántos hay en el top. */
  total: number;
  rows: TopRow[];
  /** Tu fila (también si ya está en `rows`); null sin sesión o sin récord. */
  me: TopRow | null;
};

const isTopRow = (r: unknown): r is TopRow => {
  const x = r as TopRow | null;
  return (
    !!x &&
    Number.isInteger(x.pos) &&
    x.pos > 0 &&
    typeof x.alias === "string" &&
    (x.avatar === null || typeof x.avatar === "string") &&
    (x.founder === null || Number.isInteger(x.founder)) &&
    Number.isInteger(x.score) &&
    (x.tie === null || typeof x.tie === "number") &&
    typeof x.me === "boolean"
  );
};

/** Lo que llega de `minigame_top` (o de la API), sin fiarse de la forma: null si no se entiende. */
export function parseTop(value: unknown, game: MinigameId, period: TopPeriod, week: string): TopBoard | null {
  const raw = value as { total?: unknown; rows?: unknown; me?: unknown } | null;
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.rows) || !raw.rows.every(isTopRow)) return null;
  const me = raw.me == null ? null : isTopRow(raw.me) ? raw.me : null;
  const total = typeof raw.total === "number" && Number.isInteger(raw.total) ? raw.total : raw.rows.length;
  return { game, period, week, total, rows: raw.rows, me };
}

/** Las filas tal como se pintan: los mejores, "···" donde hay un salto y tu fila en su sitio. */
/** El HIGH SCORE durante la partida: lo mejor entre el primero del top y tu récord. `alias` null = es tuyo. */
export function scoreToBeat(board: Pick<TopBoard, "rows"> | null, mine: Pick<DeviceRecord, "score"> | undefined): { score: number; alias: string | null } | null {
  const first = board?.rows[0];
  if (mine && mine.score > (first?.score ?? 0)) return { score: mine.score, alias: null };
  return first ? { score: first.score, alias: first.alias } : null;
}

export type TopLine = { kind: "row"; row: TopRow } | { kind: "gap" };

export function topLines(board: Pick<TopBoard, "rows" | "me">): TopLine[] {
  const rows = [...board.rows];
  if (board.me && !rows.some((r) => r.pos === board.me!.pos && r.me)) rows.push(board.me);
  rows.sort((a, b) => a.pos - b.pos || Number(b.me) - Number(a.me));
  const lines: TopLine[] = [];
  let last = 0;
  for (const row of rows) {
    if (lines.length > 0 && row.pos > last + 1) lines.push({ kind: "gap" });
    lines.push({ kind: "row", row });
    last = Math.max(last, row.pos);
  }
  return lines;
}

// ---------------------------------------------------------------------------------------------------------
// Perfil público (al tocar un alias del top)

export type MinigameProfile = {
  alias: string;
  avatar: string | null;
  founder: number | null;
  /** Mes de alta ("2026-11"). */
  since: string;
  /** Su récord histórico en cada juego que ha jugado con sesión, en el orden del portal. */
  records: { game: MinigameId; score: number; tie: number | null }[];
  /** Su vitrina (las 3 piezas que enseña) y cuántas tiene. */
  showcase: Piece[];
  pieces: number;
};

/**
 * El texto para compartir un récord: el juego, la cifra y el enlace. Nunca soluciones (ni jugadores, ni respuestas).
 * `url` = la dirección del juego.
 */
export function recordShareText(game: Minigame, record: Pick<DeviceRecord, "score" | "tie">, url: string): string {
  const what =
    game.record === "grid"
      ? `${record.score}/9 casillas${record.tie === undefined ? "" : ` con una rareza del ${percent.format(record.tie)} %`}`
      : scoreText(game, record.score);
  return `Mi récord en ${game.name} de Hoopmeter: ${what}. ¿Lo superas?\n${url}`;
}
