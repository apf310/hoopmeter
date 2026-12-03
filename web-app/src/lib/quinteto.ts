// El Quinteto de 160 M$ (Tarea 8.9): cinco jugadores que juegan esa noche con sus salarios reales, sin pasar de 160 M$.
// Puro y sin dependencias de React (tests con `node --test`); la base de datos está en `backend-data/quinteto.sql`, que
// valida cada quinteto y suma los mismos puntos para el ranking.
//
// Decidido el 1-dic:
//   - Posiciones: 2 exteriores, 2 aleros y 1 pívot. Los de doble posición de la NBA (G-F, F-C) valen para las dos.
//   - Puntos: la valoración de los cinco (PTS + REB + AST + ROB + TAP − tiros de campo y libres fallados − pérdidas), y en el
//     ranking 1 punto por cada 5 de valoración (un buen quinteto, 110-180: unos 25-35 puntos).
//   - Cambio automático: un sexto hombre de hasta 15 M$, fuera del tope, que entra por el primero de los cinco que no juegue.
//   - Cierre: el quinteto entero, con el primer salto inicial de la jornada (con la hora de la base de datos).
//   - Como la Porra (Tarea 8.8): con cuenta, sin puntos del Reto ni racha, la regla "antes de la jornada" en los Niveles 1 y 2 y los
//     premios 48 h después. Solo se fichan contratos con cifra: los `pending` no tienen salario.
import { formatMoney } from "./trade-rules.ts";

/** El color del Quinteto (su tarjeta en /juegos). */
export const QUINTETO_COLOR = "#fbbf24";

export const CAP = 160_000_000;
export const SIXTH_MAX = 15_000_000;
/** Valoración por cada punto del ranking. */
export const VALUATION_PER_POINT = 5;

export type Role = "ext" | "ale" | "piv";

export const ROLES: Record<Role, { label: string; short: string }> = {
  ext: { label: "Exterior", short: "EXT" },
  ale: { label: "Alero", short: "ALE" },
  piv: { label: "Pívot", short: "PÍV" },
};

/** Los cinco huecos (0-4) y el sexto hombre (5). */
export const SLOTS: readonly Role[] = ["ext", "ext", "ale", "ale", "piv"];
export const SIXTH = 5;
export const LINEUP_SIZE = SLOTS.length + 1;

/** Un quinteto: seis huecos (los cinco y el sexto), con el id del jugador o null. */
export type Lineup = (number | null)[];

export const emptyLineup = (): Lineup => Array.from({ length: LINEUP_SIZE }, () => null);

const ROLE_OF: Record<string, Role> = { G: "ext", GUARD: "ext", F: "ale", FORWARD: "ale", C: "piv", CENTER: "piv" };

/** Para qué huecos vale una posición de la NBA ("G", "F-C", "Guard-Forward"…). Sin posición, solo de sexto hombre. */
export function rolesOf(position: string | null | undefined): Role[] {
  const roles = new Set<Role>();
  for (const part of (position ?? "").toUpperCase().split("-")) {
    const role = ROLE_OF[part.trim()];
    if (role) roles.add(role);
  }
  return (["ext", "ale", "piv"] as const).filter((r) => roles.has(r));
}

/** Si un jugador con esos roles vale para el hueco (el sexto hombre, cualquiera). */
export const fitsSlot = (roles: readonly Role[], slot: number): boolean => slot === SIXTH || (slot >= 0 && slot < SIXTH && roles.includes(SLOTS[slot]));

export const slotLabel = (slot: number): string => (slot === SIXTH ? "Sexto hombre" : ROLES[SLOTS[slot]].label);

// ---------------------------------------------------------------------------------------------------------
// Fichajes y presupuesto

/** Lo que hace falta de cada jugador para montar un quinteto. */
export type Signable = { roles: readonly Role[]; salary: number };

/** Lo que suman los cinco (el sexto va aparte). */
export function lineupSalary(lineup: Lineup, players: ReadonlyMap<number, Pick<Signable, "salary">>): number {
  let total = 0;
  for (let slot = 0; slot < SIXTH; slot++) {
    const id = lineup[slot];
    if (id !== null && id !== undefined) total += players.get(id)?.salary ?? 0;
  }
  return total;
}

export type SlotProblem = "position" | "cap" | "sixth-cap" | "repeated" | "unknown";

/**
 * Si un jugador cabe en un hueco: su posición, que no esté ya en otro hueco y el presupuesto (lo que suman los cinco con
 * él en lugar del que hubiera; el sexto, hasta 15 M$). null = cabe.
 */
export function slotProblem(lineup: Lineup, slot: number, id: number, players: ReadonlyMap<number, Signable>): SlotProblem | null {
  const player = players.get(id);
  if (!player || !Number.isFinite(player.salary) || player.salary <= 0) return "unknown";
  if (!fitsSlot(player.roles, slot)) return "position";
  if (lineup.some((other, i) => i !== slot && other === id)) return "repeated";
  if (slot === SIXTH) return player.salary > SIXTH_MAX ? "sixth-cap" : null;
  const next = lineup.slice();
  next[slot] = id;
  return lineupSalary(next, players) > CAP ? "cap" : null;
}

export const SLOT_PROBLEM_TEXT: Record<SlotProblem, string> = {
  position: "No juega en esa posición",
  cap: "Te pasas de los 160 M$",
  "sixth-cap": "El sexto hombre, hasta 15 M$",
  repeated: "Ya está en tu quinteto",
  unknown: "Sin contrato con cifra",
};

/** Lo que falla de un quinteto entero (vacío = vale). Los huecos vacíos valen: se puede guardar a medias. */
export function lineupProblems(lineup: Lineup, players: ReadonlyMap<number, Signable>): SlotProblem[] {
  if (!Array.isArray(lineup) || lineup.length !== LINEUP_SIZE) return ["unknown"];
  const problems = new Set<SlotProblem>();
  const seen = new Set<number>();
  for (let slot = 0; slot < LINEUP_SIZE; slot++) {
    const id = lineup[slot];
    if (id === null) continue;
    const player = players.get(id);
    if (!player || !Number.isFinite(player.salary) || player.salary <= 0) problems.add("unknown");
    else if (!fitsSlot(player.roles, slot)) problems.add("position");
    else if (slot === SIXTH && player.salary > SIXTH_MAX) problems.add("sixth-cap");
    if (seen.has(id)) problems.add("repeated");
    seen.add(id);
  }
  if (lineupSalary(lineup, players) > CAP) problems.add("cap");
  return [...problems];
}

/** Cuántos de los cinco están elegidos. */
export const filledStarters = (lineup: Lineup): number => lineup.slice(0, SIXTH).filter((id) => id !== null).length;

/** "54,1 M$". */
export const formatSalary = (value: number): string => formatMoney(value);

// ---------------------------------------------------------------------------------------------------------
// Valoración y puntos

/** Lo que hizo un jugador en su partido (de `player_game_stats`). */
export type StatLine = {
  pts: number;
  reb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  fgm: number;
  fga: number;
  ftm: number;
  fta: number;
};

/** Valoración: PTS + REB + AST + ROB + TAP − tiros de campo fallados − libres fallados − pérdidas. */
export function valuation(s: StatLine): number {
  return s.pts + s.reb + s.ast + s.stl + s.blk - (s.fga - s.fgm) - (s.fta - s.ftm) - s.tov;
}

/** Los puntos del ranking de una valoración: 1 por cada 5 (nunca negativos). Los mismos que `quinteto_days`. */
export const rankingPoints = (value: number): number => Math.floor(Math.max(0, value) / VALUATION_PER_POINT);

/**
 * Cómo le fue a cada jugador: `played` con su línea; `dnp` = su partido acabó (o se aplazó a otra noche) y no jugó;
 * `pending` = aún no se sabe.
 */
export type PlayerLine = { status: "played"; line: StatLine; seconds: number } | { status: "dnp" } | { status: "pending" };

export type NightScore = {
  /** Valoración que cuenta (los cinco que jugaron y, si entra, el sexto). */
  value: number;
  points: number;
  /** El sexto hombre entra por el hueco de ese que no jugó. */
  sub: { slot: number; in: number; out: number } | null;
  /** Ya no queda nadie por jugar (los cinco y, si hace falta, el sexto). */
  settled: boolean;
};

/**
 * La noche de un quinteto. El sexto entra por el primero de los cinco que no juegue (en el orden de los huecos), y solo si
 * él sí jugó; si nadie falla, no cuenta. Lo mismo que `private.quinteto_days`.
 */
export function nightScore(lineup: Lineup, lines: ReadonlyMap<number, PlayerLine>): NightScore {
  let value = 0;
  let hole: { slot: number; out: number } | null = null;
  let pending = false;
  for (let slot = 0; slot < SIXTH; slot++) {
    const id = lineup[slot];
    if (id === null || id === undefined) continue;
    const line = lines.get(id) ?? { status: "pending" };
    if (line.status === "played") value += valuation(line.line);
    else if (line.status === "dnp") hole ??= { slot, out: id };
    else pending = true;
  }
  const sixthId = lineup[SIXTH] ?? null;
  const sixth = sixthId === null ? null : (lines.get(sixthId) ?? { status: "pending" as const });
  let sub: NightScore["sub"] = null;
  if (hole && sixthId !== null && sixth?.status === "played") {
    value += valuation(sixth.line);
    sub = { slot: hole.slot, in: sixthId, out: hole.out };
  }
  // Si alguien falló y el sexto aún no ha jugado, queda pendiente; si nadie ha fallado todavía, el sexto aún puede hacer falta
  const sixthPending = sixthId !== null && sixth?.status === "pending" && (hole !== null || pending);
  return { value, points: rankingPoints(value), sub, settled: !pending && !sixthPending };
}

// ---------------------------------------------------------------------------------------------------------
// Una jornada

/** Un jugador elegido, tal como lo guardó el servidor (salario de cuando se fichó). */
export type QuintetoPick = { slot: number; id: number; name: string; team: number; position: string | null; salary: number };

export type QuintetoDay = {
  /** La jornada (fecha de Nueva York). */
  day: string;
  /** El primer salto inicial: cierra el quinteto (null sin partidos). */
  lockAt: string | null;
  /** Cerrado según el servidor. */
  closed: boolean;
  /** Cuántos quintetos hay esa jornada. */
  players: number;
  picks: QuintetoPick[];
  /** Cómo le fue a cada elegido (solo si el nivel puede verlo). */
  lines: Record<number, PlayerLine> | null;
  /** Se pueden enseñar los resultados (Nivel 3 o jornada anterior a la última empezada). */
  outcomes: boolean;
};

/** Un jugador que se puede fichar esa noche (todo del job diario: igual en los tres niveles). */
export type PoolPlayer = {
  id: number;
  name: string;
  team: number;
  position: string | null;
  roles: Role[];
  salary: number;
  /** Valoración media de la temporada (null sin partidos). */
  val: number | null;
  gp: number;
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const int = (value: unknown, min = 0) => (Number.isInteger(value) && (value as number) >= min ? (value as number) : null);
const STAT_KEYS = ["pts", "reb", "ast", "stl", "blk", "tov", "fgm", "fga", "ftm", "fta"] as const;

function lineOf(raw: unknown): PlayerLine | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (r.status === "dnp" || r.status === "pending") return { status: r.status };
  if (r.status !== "played") return null;
  const line = {} as StatLine;
  for (const key of STAT_KEYS) {
    const v = int(r[key]);
    if (v === null) return null;
    line[key] = v;
  }
  const seconds = typeof r.sec === "number" && Number.isFinite(r.sec) && r.sec >= 0 ? r.sec : 0;
  return { status: "played", line, seconds };
}

/**
 * La jornada tal como la devuelve `quinteto_day`, sin fiarse. Sin `outcomes`, nunca lleva cómo les fue (aunque llegara):
 * es lo que viaja a los Niveles 1 y 2.
 */
export function toQuintetoDay(raw: unknown, day: string, outcomes: boolean): QuintetoDay {
  const data = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const seen = new Set<number>();
  const picks = (Array.isArray(data.picks) ? data.picks : []).flatMap((p: Record<string, unknown>): QuintetoPick[] => {
    const slot = int(p?.slot);
    const id = int(p?.id, 1);
    const team = int(p?.team, 1);
    const salary = int(p?.salary, 1);
    if (slot === null || slot >= LINEUP_SIZE || id === null || team === null || salary === null || seen.has(slot)) return [];
    seen.add(slot);
    return [{ slot, id, team, salary, name: typeof p.name === "string" ? p.name : "", position: typeof p.position === "string" ? p.position : null }];
  });
  picks.sort((a, b) => a.slot - b.slot);
  let lines: Record<number, PlayerLine> | null = null;
  if (outcomes && data.lines && typeof data.lines === "object") {
    lines = {};
    for (const [key, value] of Object.entries(data.lines as Record<string, unknown>)) {
      const id = Number(key);
      const line = lineOf(value);
      if (Number.isInteger(id) && line && picks.some((p) => p.id === id)) lines[id] = line;
    }
  }
  const lockAt = typeof data.lock_at === "string" && !Number.isNaN(Date.parse(data.lock_at)) ? new Date(data.lock_at).toISOString() : null;
  return { day, lockAt, closed: data.closed === true, players: int(data.players) ?? 0, picks, lines, outcomes };
}

/** El quinteto (seis huecos) de lo guardado. */
export function lineupOf(picks: readonly Pick<QuintetoPick, "slot" | "id">[]): Lineup {
  const lineup = emptyLineup();
  for (const p of picks) if (p.slot >= 0 && p.slot < LINEUP_SIZE) lineup[p.slot] = p.id;
  return lineup;
}

/** Cómo le fue a cada uno, como mapa (vacío si no se puede ver). */
export const linesMap = (day: Pick<QuintetoDay, "lines">): Map<number, PlayerLine> =>
  new Map(Object.entries(day.lines ?? {}).map(([id, line]) => [Number(id), line]));

/** Cerrado según el servidor o porque ya pasó el primer salto inicial (el reloj del dispositivo solo sirve para pintar). */
export const isLocked = (day: Pick<QuintetoDay, "closed" | "lockAt">, now: number): boolean =>
  day.closed || day.lockAt === null || now >= Date.parse(day.lockAt);

// ---------------------------------------------------------------------------------------------------------
// El buscador

/** Valoración media con un decimal ("23,4"); "–" sin partidos. */
export const formatValuation = (value: number | null): string =>
  value === null ? "–" : value.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Los que valen para un hueco, buscando por nombre (sin tildes), de más a menos valoración media. */
export function candidatesFor(pool: readonly PoolPlayer[], slot: number, query = ""): PoolPlayer[] {
  const q = fold(query.trim());
  return pool
    .filter((p) => fitsSlot(p.roles, slot) && (slot !== SIXTH || p.salary <= SIXTH_MAX) && (!q || fold(p.name).includes(q)))
    .sort((a, b) => (b.val ?? -99) - (a.val ?? -99) || b.salary - a.salary || a.id - b.id);
}

/** Valoración media de la temporada desde los totales del job diario (null sin partidos). */
export function seasonValuation(totals: Record<string, unknown> | null | undefined): { val: number | null; gp: number } {
  const gp = int(totals?.gp) ?? 0;
  if (!totals || gp === 0) return { val: null, gp };
  const line = {} as StatLine;
  for (const key of STAT_KEYS) {
    const v = totals[key];
    if (typeof v !== "number" || !Number.isFinite(v)) return { val: null, gp };
    line[key] = v;
  }
  return { val: Math.round((valuation(line) / gp) * 10) / 10, gp };
}

// ---------------------------------------------------------------------------------------------------------
// Lo que manda la app

/** Un quinteto tal como llega a la API (sin fiarse): jornada y seis huecos con id o null. */
export function parseLineupRequest(body: unknown): { day: string; lineup: Lineup } | null {
  if (!body || typeof body !== "object") return null;
  const { day, lineup } = body as Record<string, unknown>;
  if (typeof day !== "string" || !DAY.test(day) || !Array.isArray(lineup) || lineup.length !== LINEUP_SIZE) return null;
  const ids: Lineup = [];
  for (const id of lineup) {
    if (id === null) ids.push(null);
    else if (Number.isInteger(id) && (id as number) > 0 && (id as number) < 2 ** 31) ids.push(id as number);
    else return null;
  }
  const chosen = ids.filter((id) => id !== null);
  if (new Set(chosen).size !== chosen.length) return null;
  return { day, lineup: ids };
}
