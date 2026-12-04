// Pasaporte (Tarea 8.12): los partidos que has visto ("Lo he visto", sin desbloquear nada), tu nota de cada uno (del 1 al
// 10, de medio en medio), los sellos de las 30 franquicias, las insignias y el resumen de la temporada.
// Puro y sin dependencias de React (tests con `node --test`); el almacén está en `pasaporte-store.ts` y la cuenta lo
// sincroniza con `pasaporte.sql`.
//
// Regla de spoilers: nada de aquí lleva la nota de Hoopmeter, el marcador ni el estado de un partido. Marcar un partido
// como visto solo guarda el partido (calendario), tu nota y cuándo lo cambiaste. La única insignia que depende de la nota
// de Hoopmeter, "Testigo" (9,5 o más), solo se concede con la nota ya a la vista: en Nivel 2 o 3 y fuera del diferido
// (`grantWitness` no hace nada en Nivel 1). Lo que ya se ganó se queda: quien lo ganó ya vio esa nota.
import { gameDayOf, isGameDay, isGameId } from "./game-day.ts";
import type { SpoilerLevel } from "./spoilers.ts";

/** En el dispositivo (localStorage): los partidos vistos y lo que falta por subir a la cuenta. */
export const PASSPORT_STORAGE_KEY = "hoopmeter:pasaporte";

export const RATING_MIN = 1;
export const RATING_MAX = 10;
export const RATING_STEP = 0.5;
/** "Testigo": un partido con un 9,5 o más de Hoopmeter. */
export const WITNESS_MIN = 9.5;
/** Tope del pasaporte (una temporada entera son ~1.300 partidos): nunca crece sin control. */
export const MAX_ENTRIES = 3000;
/** Cambios que se suben a la cuenta en cada llamada. */
export const SYNC_BATCH = 500;

/** Lo que se sabe de un partido sin mirar cómo fue: solo calendario (Nivel 1). */
export type PassportGame = {
  id: string;
  /** Jornada (fecha de Nueva York). */
  day: string;
  /** Hora del salto inicial (ISO, UTC). */
  utc: string;
  away: number;
  home: number;
};

export type PassportEntry = PassportGame & {
  /** Tu nota, del 1 al 10 de medio en medio; null = sin nota. */
  rating: number | null;
  /** Insignia "Testigo": un 9,5+ con la nota ya a la vista (Nivel 2 o 3). */
  witness: boolean;
  /** Cuándo cambió (ms): con la cuenta, gana el cambio más reciente de cada partido. */
  at: number;
  /** Desmarcado: se guarda para que tus otros dispositivos también lo quiten. */
  removed?: true;
  /** Solo en el dispositivo: cambio aún sin subir a la cuenta. */
  pending?: true;
};

/** Ordenado por la hora del partido. */
export type Passport = { entries: PassportEntry[] };

export const EMPTY_PASSPORT: Passport = Object.freeze({ entries: [] }) as unknown as Passport;

const isId = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0;
const isAt = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;
const isUtc = (value: unknown): value is string => typeof value === "string" && value.length <= 40 && !Number.isNaN(Date.parse(value));

/** Del 1 al 10, de medio en medio. */
export function isRating(value: unknown): value is number {
  return typeof value === "number" && value >= RATING_MIN && value <= RATING_MAX && Number.isInteger(value / RATING_STEP);
}

/** La nota más cercana que vale (la barra deslizante da cualquier número). */
export function roundRating(value: number): number {
  const rounded = Math.round(value / RATING_STEP) * RATING_STEP;
  return Math.min(RATING_MAX, Math.max(RATING_MIN, rounded));
}

/** "7.5", "8.0": igual que la nota de Hoopmeter (`formatExcitementScore`). */
export function formatRating(value: number): string {
  return value.toFixed(1);
}

const byKickoff = (a: PassportEntry, b: PassportEntry) => (a.utc === b.utc ? (a.id < b.id ? -1 : 1) : Date.parse(a.utc) - Date.parse(b.utc));

function readEntry(value: unknown): PassportEntry | null {
  if (!value || typeof value !== "object") return null;
  const { id, day, utc, away, home, rating, witness, at, removed, pending } = value as Record<string, unknown>;
  if (!isGameId(id) || !isGameDay(day) || !isUtc(utc) || !isId(away) || !isId(home) || away === home || !isAt(at)) return null;
  const gone = removed === true;
  return {
    id,
    day,
    utc,
    away,
    home,
    rating: !gone && isRating(rating) ? rating : null,
    witness: !gone && witness === true,
    at,
    ...(gone ? { removed: true as const } : {}),
    ...(pending === true ? { pending: true as const } : {}),
  };
}

/** Uno por partido (el cambio más reciente), en orden y con el tope: lo más reciente se queda. */
function normalize(entries: readonly PassportEntry[]): PassportEntry[] {
  const byId = new Map<string, PassportEntry>();
  for (const entry of entries) {
    const prev = byId.get(entry.id);
    if (!prev || entry.at > prev.at) byId.set(entry.id, entry);
  }
  return [...byId.values()].sort(byKickoff).slice(-MAX_ENTRIES);
}

/** Lee lo guardado. Cualquier dato roto o inesperado se descarta: nunca rompe la app. */
export function parsePassport(raw: string | null): Passport {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? "null");
  } catch {
    return EMPTY_PASSPORT;
  }
  const list = (parsed as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(list)) return EMPTY_PASSPORT;
  const entries = normalize(list.flatMap((item) => readEntry(item) ?? []));
  return entries.length === 0 ? EMPTY_PASSPORT : { entries };
}

export function serializePassport(passport: Passport): string {
  return JSON.stringify({ entries: passport.entries });
}

/** El partido en tu pasaporte (sin contar los desmarcados). */
export function seenEntry(passport: Passport, id: string): PassportEntry | undefined {
  const entry = passport.entries.find((e) => e.id === id);
  return entry && !entry.removed ? entry : undefined;
}

/** Hora del cambio: la del reloj, pero siempre después del cambio anterior de ese partido. */
const changeAt = (prev: PassportEntry | undefined, now: number) => Math.max(now, (prev?.at ?? 0) + 1);

function replace(passport: Passport, entry: PassportEntry): Passport {
  return { entries: normalize([...passport.entries.filter((e) => e.id !== entry.id), entry]) };
}

/** "Lo he visto". Solo el partido del calendario: nada de cómo fue. */
export function markSeen(passport: Passport, game: PassportGame, now: number): Passport {
  const prev = passport.entries.find((e) => e.id === game.id);
  if (prev && !prev.removed) return passport;
  const { id, day, utc, away, home } = game;
  return replace(passport, { id, day, utc, away, home, rating: null, witness: false, at: changeAt(prev, now), pending: true });
}

/** Quitarlo del pasaporte (con su nota). */
export function unmarkSeen(passport: Passport, id: string, now: number): Passport {
  const prev = seenEntry(passport, id);
  if (!prev) return passport;
  return replace(passport, { ...prev, rating: null, witness: false, removed: true, at: changeAt(prev, now), pending: true });
}

/** Tu nota de un partido visto (null = quitarla). */
export function rateSeen(passport: Passport, id: string, rating: number | null, now: number): Passport {
  const prev = seenEntry(passport, id);
  const next = rating === null ? null : roundRating(rating);
  if (!prev || prev.rating === next) return passport;
  return replace(passport, { ...prev, rating: next, at: changeAt(prev, now), pending: true });
}

/**
 * "Testigo": los partidos vistos con un 9,5 o más de Hoopmeter. Solo con la nota a la vista (Nivel 2 o 3, fuera del
 * diferido: quien llama lo sabe); en Nivel 1 no cambia nada, así que el pasaporte nunca delata una nota.
 * `scores` = la nota de cada partido (solo los que se ven en ese nivel).
 */
export function grantWitness(
  passport: Passport,
  scores: ReadonlyMap<string, number | null>,
  level: SpoilerLevel,
  now: number
): { passport: Passport; granted: string[] } {
  if (level < 2) return { passport, granted: [] };
  let next = passport;
  const granted: string[] = [];
  for (const entry of passport.entries) {
    const score = scores.get(entry.id);
    if (entry.removed || entry.witness || typeof score !== "number" || score < WITNESS_MIN) continue;
    next = replace(next, { ...entry, witness: true, at: changeAt(entry, now), pending: true });
    granted.push(entry.id);
  }
  return { passport: next, granted };
}

// ---------------------------------------------------------------------------------------------------------
// Cuenta (Tarea 8.5): cada partido por separado, gana su cambio más reciente (también al desmarcarlo)

/** Lo que se sube: el partido y tus cambios. Jornada, hora y equipos los pone el servidor con el calendario. */
export type PassportChange = { game: string; rating: number | null; witness: boolean; removed: boolean; at: number };

/** Cambios del dispositivo aún sin subir, los más antiguos primero. */
export function pendingChanges(passport: Passport, limit = SYNC_BATCH): PassportChange[] {
  return passport.entries
    .filter((e) => e.pending)
    .sort((a, b) => a.at - b.at)
    .slice(0, limit)
    .map((e) => ({ game: e.id, rating: e.rating, witness: e.witness, removed: e.removed === true, at: e.at }));
}

/** Cambios que llegan a `/api/cuenta`, sin fiarse: lo que no cuadra, fuera. */
export function readChanges(value: unknown, limit = SYNC_BATCH): PassportChange[] | null {
  if (!Array.isArray(value) || value.length > limit) return null;
  return value.flatMap((item): PassportChange[] => {
    const { game, rating, witness, removed, at } = (item ?? {}) as Record<string, unknown>;
    if (!isGameId(game) || !isAt(at)) return [];
    const gone = removed === true;
    return [{ game, rating: !gone && isRating(rating) ? rating : null, witness: !gone && witness === true, removed: gone, at }];
  });
}

/**
 * Las filas de `passport_sync` (`pasaporte.sql`, con `game`) como entradas del pasaporte. También lee las entradas ya
 * leídas (con `id`), que es lo que `/api/cuenta` devuelve al dispositivo.
 */
export function entriesFromRows(rows: unknown): PassportEntry[] {
  if (!Array.isArray(rows)) return [];
  return rows.flatMap((row) => {
    const { game, id, day, utc, away, home, rating, witness, removed, at } = (row ?? {}) as Record<string, unknown>;
    const entry = readEntry({ id: game ?? id, day, utc, away, home, rating: typeof rating === "string" ? Number(rating) : rating, witness, at, removed });
    return entry ? [entry] : [];
  });
}

/**
 * Lo del dispositivo con lo que tiene la cuenta. Para cada partido, el cambio más reciente; un cambio del dispositivo que
 * ya se ha subido (`sent`, con su hora) deja de estar pendiente aunque la cuenta no lo haya aceptado (un partido que no
 * existe): así no se manda una y otra vez. Devuelve el mismo objeto si no cambia nada.
 */
export function mergePassport(device: Passport, account: readonly PassportEntry[], sent: ReadonlyMap<string, number> = new Map()): Passport {
  const fromAccount = new Map(account.map((e) => [e.id, e]));
  const merged: PassportEntry[] = [];
  for (const entry of device.entries) {
    const remote = fromAccount.get(entry.id);
    fromAccount.delete(entry.id);
    const wasSent = entry.pending && sent.get(entry.id) === entry.at;
    const local: PassportEntry = wasSent ? withoutPending(entry) : entry;
    merged.push(remote && remote.at >= entry.at ? withoutPending(remote) : local);
  }
  for (const remote of fromAccount.values()) merged.push(withoutPending(remote));
  const next = normalize(merged);
  return JSON.stringify(next) === JSON.stringify(device.entries) ? device : { entries: next };
}

function withoutPending(entry: PassportEntry): PassportEntry {
  if (!entry.pending) return entry;
  const rest = { ...entry };
  delete rest.pending;
  return rest;
}

// ---------------------------------------------------------------------------------------------------------
// Temporadas

/** Temporada de una jornada ("2026-27"): como `seasonOf`, empieza a contar en agosto. */
export function seasonOfDay(day: string): string {
  const [year, month] = day.split("-").map(Number);
  const start = month >= 8 ? year : year - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
}

/** Partidos vistos de una temporada, el más reciente primero. */
export function seenIn(passport: Passport, season: string): PassportEntry[] {
  return passport.entries.filter((e) => !e.removed && seasonOfDay(e.day) === season).reverse();
}

/** Temporadas con algún partido visto, la más reciente primero; siempre con la de ahora. */
export function passportSeasons(passport: Passport, now: number): string[] {
  const seasons = new Set([seasonOfDay(gameDayOf(new Date(now)))]);
  for (const e of passport.entries) if (!e.removed) seasons.add(seasonOfDay(e.day));
  return [...seasons].sort().reverse();
}

// ---------------------------------------------------------------------------------------------------------
// Sellos de las 30 franquicias

/** Lo justo de cada equipo para pintar su sello (nunca un `Team`: lleva la clasificación al día). */
export type StampTeam = { id: number; name: string; abbreviation: string; conference: "East" | "West" | null; accent: string };

/** `first` = jornada del primer partido visto de ese equipo en la temporada (null = sin sellar). */
export type Stamp = { team: StampTeam; count: number; first: string | null };

/** Un sello por equipo, en el orden de `teams`. */
export function stampsOf(seen: readonly PassportEntry[], teams: readonly StampTeam[]): Stamp[] {
  return teams.map((team) => {
    const games = seen.filter((e) => e.away === team.id || e.home === team.id);
    const first = games.reduce<string | null>((min, e) => (min === null || e.day < min ? e.day : min), null);
    return { team, count: games.length, first };
  });
}

// ---------------------------------------------------------------------------------------------------------
// Insignias (dibujo propio: nunca fotos ni logos de la NBA)

export type BadgeId =
  | "primer-sello"
  | "abonado"
  | "socio"
  | "palco"
  | "cien-noches"
  | "media-liga"
  | "pasaporte-completo"
  | "doble-sesion"
  | "trasnochador"
  | "incondicional"
  | "critico"
  | "testigo";

/** El metal del marco de cada insignia en el Pasaporte (rediseño arcade): por lo que cuesta conseguirla. */
export type BadgeTier = "bronce" | "plata" | "oro";

export type Badge = { id: BadgeId; name: string; rule: string; target: number; tier: BadgeTier };

/** Hora de España a partir de la que un partido cuenta para "Trasnochador" (y hasta las 7:00). */
export const NIGHT_OWL_FROM = 3;
const NIGHT_OWL_TO = 7;

export const BADGES: readonly Badge[] = [
  { id: "primer-sello", name: "Primer sello", rule: "Tu primer partido visto de la temporada", target: 1, tier: "bronce" },
  { id: "abonado", name: "Abonado", rule: "10 partidos vistos", target: 10, tier: "bronce" },
  { id: "socio", name: "Socio", rule: "25 partidos vistos", target: 25, tier: "plata" },
  { id: "palco", name: "Palco", rule: "50 partidos vistos", target: 50, tier: "oro" },
  { id: "cien-noches", name: "Cien noches", rule: "100 partidos vistos", target: 100, tier: "oro" },
  { id: "media-liga", name: "Media liga", rule: "15 franquicias selladas", target: 15, tier: "plata" },
  { id: "pasaporte-completo", name: "Pasaporte completo", rule: "Las 30 franquicias selladas", target: 30, tier: "oro" },
  { id: "doble-sesion", name: "Doble sesión", rule: "Dos partidos de la misma jornada", target: 2, tier: "bronce" },
  { id: "trasnochador", name: "Trasnochador", rule: `5 partidos que empiezan de madrugada (${NIGHT_OWL_FROM}:00-${NIGHT_OWL_TO}:00)`, target: 5, tier: "bronce" },
  { id: "incondicional", name: "Incondicional", rule: "10 partidos de un mismo equipo", target: 10, tier: "plata" },
  { id: "critico", name: "Crítico", rule: "25 partidos con tu nota", target: 25, tier: "plata" },
  { id: "testigo", name: "Testigo", rule: "Ver un 9.5 o más (llega con la nota a la vista)", target: 1, tier: "oro" },
];

export type BadgeState = Badge & {
  /** Hasta `target` (para la barra). */
  progress: number;
  earned: boolean;
  /** Cuántas veces (solo Testigo). */
  count: number;
};

const madridHour = new Intl.DateTimeFormat("es-ES", { hour: "numeric", hourCycle: "h23", timeZone: "Europe/Madrid" });

/** Hora de España (0-23) a la que empieza un partido. */
export function madridKickoffHour(utc: string): number {
  return Number(madridHour.format(new Date(utc)));
}

function maxPer<K>(seen: readonly PassportEntry[], keys: (e: PassportEntry) => K[]): number {
  const counts = new Map<K, number>();
  let max = 0;
  for (const e of seen) {
    for (const key of keys(e)) {
      const n = (counts.get(key) ?? 0) + 1;
      counts.set(key, n);
      max = Math.max(max, n);
    }
  }
  return max;
}

/** Las insignias de una temporada con lo que llevas de cada una. */
export function badgesOf(seen: readonly PassportEntry[]): BadgeState[] {
  const franchises = new Set(seen.flatMap((e) => [e.away, e.home])).size;
  const witness = seen.filter((e) => e.witness).length;
  const values: Record<BadgeId, number> = {
    "primer-sello": seen.length,
    abonado: seen.length,
    socio: seen.length,
    palco: seen.length,
    "cien-noches": seen.length,
    "media-liga": franchises,
    "pasaporte-completo": franchises,
    "doble-sesion": maxPer(seen, (e) => [e.day]),
    trasnochador: seen.filter((e) => {
      const hour = madridKickoffHour(e.utc);
      return hour >= NIGHT_OWL_FROM && hour < NIGHT_OWL_TO;
    }).length,
    incondicional: maxPer(seen, (e) => [e.away, e.home]),
    critico: seen.filter((e) => e.rating !== null).length,
    testigo: witness,
  };
  return BADGES.map((badge) => {
    const value = values[badge.id];
    return { ...badge, progress: Math.min(value, badge.target), earned: value >= badge.target, count: badge.id === "testigo" ? witness : 0 };
  });
}

// ---------------------------------------------------------------------------------------------------------
// Resumen de la temporada (para compartir)

export type SeasonSummary = {
  season: string;
  seen: number;
  franchises: number;
  rated: number;
  /** Tu nota media (null sin notas). */
  average: number | null;
  /** El equipo que más has visto (el primero en `teams` si empatan). */
  topTeam: { team: StampTeam; count: number } | null;
  /** Tu partido mejor puntuado (el más reciente si empatan). */
  best: { entry: PassportEntry; rating: number } | null;
  badges: number;
  witness: number;
  /** Nota media de Hoopmeter de lo que viste: solo si se pasan las notas (Nivel 2 o 3). */
  hoopmeterAverage: number | null;
};

const mean = (values: number[]) => (values.length === 0 ? null : Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10);

/** `seen` = `seenIn(passport, season)`; `scores` solo en Nivel 2 o 3 (en Nivel 1, null: el resumen no lleva notas de Hoopmeter). */
export function seasonSummary(
  season: string,
  seen: readonly PassportEntry[],
  teams: readonly StampTeam[],
  scores: ReadonlyMap<string, number | null> | null
): SeasonSummary {
  const stamps = stampsOf(seen, teams);
  const top = stamps.reduce<Stamp | null>((best, s) => (s.count > (best?.count ?? 0) ? s : best), null);
  const rated = seen.filter((e): e is PassportEntry & { rating: number } => e.rating !== null);
  // `seen` va del más reciente al más antiguo: con empate gana el primero (el más reciente)
  const best = rated.reduce<(PassportEntry & { rating: number }) | null>((b, e) => (b === null || e.rating > b.rating ? e : b), null);
  const hoopmeter = scores ? seen.flatMap((e) => { const s = scores.get(e.id); return typeof s === "number" ? [s] : []; }) : [];
  return {
    season,
    seen: seen.length,
    franchises: stamps.filter((s) => s.count > 0).length,
    rated: rated.length,
    average: mean(rated.map((e) => e.rating)),
    topTeam: top ? { team: top.team, count: top.count } : null,
    best: best ? { entry: best, rating: best.rating } : null,
    badges: badgesOf(seen).filter((b) => b.earned).length,
    witness: seen.filter((e) => e.witness).length,
    hoopmeterAverage: scores ? mean(hoopmeter) : null,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Notas de Hoopmeter de los partidos vistos (solo Nivel 2 o 3: `/api/pasaporte/notas`)

/** Tope de partidos por petición de notas. */
export const MAX_SCORE_IDS = 200;

/** La respuesta de `/api/pasaporte/notas` ({scores: {id: nota|null}}), sin fiarse. */
export function readScores(value: unknown): Map<string, number | null> {
  const scores = (value as { scores?: unknown } | null)?.scores;
  const map = new Map<string, number | null>();
  if (!scores || typeof scores !== "object") return map;
  for (const [id, score] of Object.entries(scores)) {
    if (isGameId(id)) map.set(id, typeof score === "number" && Number.isFinite(score) ? score : null);
  }
  return map;
}

/** Los ids de `?ids=` (separados por comas), sin repetir y con el tope; null si alguno no vale. */
export function readScoreIds(raw: string | null): string[] | null {
  if (!raw) return null;
  const ids = [...new Set(raw.split(","))];
  if (ids.length === 0 || ids.length > MAX_SCORE_IDS || !ids.every(isGameId)) return null;
  return ids;
}
