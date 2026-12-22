// Carrera oculta (Tarea 8.4; racha del modo libre desde la 8B.2): adivinar jugadores por sus temporadas. Puro y sin
// dependencias (tests con `node --test`).
//
// Se ve la carrera de un jugador temporada a temporada (edad, partidos, puntos, rebotes y asistencias), sin nombre ni
// equipos, y hay 6 jugadas: cada fallo destapa una pista (posición y altura, país, draft, palmarés e iniciales) y ver
// su primer y su último equipo gasta una (23-dic: antes, todos; era demasiado fácil). Acertar suma 1 a la racha y trae otro (mitad leyendas y mitad figuras en activo, siempre con
// cinco temporadas o más); quedarse sin jugadas acaba la partida. El jugador en curso, su carrera y sus pistas viven en
// el servidor (`carrera-store.ts`).
//
// Todo sale del job diario (temporadas guardadas), con la lista de quién se puede decir congelada en la foto del día:
// nada depende del último partido, igual en los tres niveles de spoilers.
import { parseHeight, positionKey, STAR_SALARY, type Rng } from "./adivina.ts";
import { LEGEND_AWARDS } from "./player-card.ts";
import { applyMove, currentMoves, indexCheck, isPlayerStreak, isStreakOver, newPlayerStreak, pickNext, type PlayerStreak } from "./racha.ts";
import { countryLabel } from "./places.ts";

// ---------------------------------------------------------------------------------------------------------
// Datos de la base de datos

/** Una temporada regular de `player_season_stats` (promedios por partido). */
export type SeasonRow = {
  playerId: number;
  /** "2003-04". */
  season: string;
  teamId: number | null;
  /** Abreviatura de entonces ("SEA", "NJN"); "TOT" en las temporadas con traspaso. */
  abbr: string | null;
  /** Desglose por equipo, solo en las temporadas con traspaso. */
  teams: { team_id: number | null; team_abbreviation: string | null; gp?: number | null }[] | null;
  age: number | null;
  gp: number | null;
  pts: number | null;
  reb: number | null;
  ast: number | null;
};

/** Lo que hace falta de cada jugador (`players`, su contrato y si tiene la carrera completa). */
export type PlayerRow = {
  id: number;
  name: string;
  active: boolean;
  teamId: number | null;
  position: string | null;
  height: string | null;
  country: string | null;
  draftYear: number | null;
  draftNumber: number | null;
  /** Salario de esta temporada (para saber quién es una figura); null sin contrato o sin cifra. */
  salary: number | null;
  /** Tiene su fila "Career": el historial está completo (un veterano sin él parecería un novato). */
  hasCareer: boolean;
};

/** Anillos, MVP y All-Star (los premios que reconoce todo el mundo). */
export type Honours = { champion: number; mvp: number; allstar: number };

export const HONOUR_AWARDS: Readonly<Record<keyof Honours, string>> = {
  champion: LEGEND_AWARDS.champion,
  mvp: LEGEND_AWARDS.mvp,
  allstar: LEGEND_AWARDS.allstar,
};

/** De `player_awards` ({player_id, award_name}) a cuántos tiene cada uno. */
export function honoursOf(awards: readonly { player_id: number; award_name: string }[]): Map<number, Honours> {
  const keyOf = new Map(Object.entries(HONOUR_AWARDS).map(([key, name]) => [name, key as keyof Honours]));
  const out = new Map<number, Honours>();
  for (const { player_id, award_name } of awards) {
    const key = keyOf.get(award_name);
    if (!key) continue;
    const own = out.get(player_id) ?? { champion: 0, mvp: 0, allstar: 0 };
    own[key] += 1;
    out.set(player_id, own);
  }
  return out;
}

/** Abreviatura de hoy de cada equipo (nunca la clasificación que lleva). */
export type TeamInfo = { abbr: string };

// ---------------------------------------------------------------------------------------------------------
// Carrera

export type CareerTeam = { id: number; abbr: string; /** Partidos con ese equipo (solo en las temporadas con traspaso). */ gp: number | null };

export type CareerSeason = {
  season: string;
  age: number | null;
  gp: number | null;
  pts: number | null;
  reb: number | null;
  ast: number | null;
  /** En el orden en que jugó en ellos; vacío si no se sabe. Nunca sale del servidor hasta destaparlos. */
  teams: CareerTeam[];
};

export type PublicSeason = Omit<CareerSeason, "teams">;

const SEASON = /^(\d{4})-(\d{2})$/;

/** "2003-04" → 2003; null si no es una temporada. */
export const seasonStart = (season: string): number | null => {
  const m = SEASON.exec(season);
  return m ? Number(m[1]) : null;
};

/** 1999 → "1999-00". */
export const seasonOf = (start: number): string => `${start}-${String((start + 1) % 100).padStart(2, "0")}`;

/** Los equipos de una temporada: el suyo o, con traspaso, los de su desglose (sin "TOT"). */
export function seasonTeams(row: SeasonRow, teams: ReadonlyMap<number, TeamInfo>): CareerTeam[] {
  const abbrOf = (id: number, abbr: string | null | undefined) => (abbr && abbr !== "TOT" ? abbr : (teams.get(id)?.abbr ?? null));
  const split = (row.teams ?? []).flatMap((t): CareerTeam[] => {
    const abbr = t.team_id ? abbrOf(t.team_id, t.team_abbreviation) : null;
    return t.team_id && abbr && t.team_abbreviation !== "TOT" ? [{ id: t.team_id, abbr, gp: typeof t.gp === "number" ? t.gp : null }] : [];
  });
  if (split.length > 0) return split;
  const abbr = row.teamId ? abbrOf(row.teamId, row.abbr) : null;
  return row.teamId && abbr ? [{ id: row.teamId, abbr, gp: null }] : [];
}

const round1 = (n: number | null): number | null => (typeof n === "number" && Number.isFinite(n) ? Math.round(n * 10) / 10 : null);

/** Sus temporadas regulares, de la primera a la última. */
export function careerOf(rows: readonly SeasonRow[], teams: ReadonlyMap<number, TeamInfo>): CareerSeason[] {
  return rows
    .filter((r) => seasonStart(r.season) !== null)
    .sort((a, b) => a.season.localeCompare(b.season))
    .map((r) => ({
      season: r.season,
      age: typeof r.age === "number" ? Math.round(r.age) : null,
      gp: typeof r.gp === "number" ? Math.round(r.gp) : null,
      pts: round1(r.pts),
      reb: round1(r.reb),
      ast: round1(r.ast),
      teams: seasonTeams(r, teams),
    }));
}

/** Cada fila de la carrera: una temporada (su posición en la lista) o un hueco sin jugar entre dos ("no jugó"). */
export type TimelineEntry = { kind: "season"; index: number } | { kind: "gap"; from: string; to: string; count: number };

/** La carrera con sus huecos: los años sin jugar entre la primera temporada y la última (la retirada de Jordan). */
export function careerTimeline(seasons: readonly Pick<CareerSeason, "season">[]): TimelineEntry[] {
  const out: TimelineEntry[] = [];
  seasons.forEach((s, index) => {
    const start = seasonStart(s.season)!;
    const prev = index > 0 ? seasonStart(seasons[index - 1].season)! : null;
    if (prev !== null && start - prev > 1) out.push({ kind: "gap", from: seasonOf(prev + 1), to: seasonOf(start - 1), count: start - prev - 1 });
    out.push({ kind: "season", index });
  });
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Quién se puede decir y quién puede salir

/** Lo que viaja al buscador: nombre y equipo de hoy (null si está retirado o sin equipo). */
export type CareerSuspect = { id: number; name: string; teamId: number | null; team: string | null; retired: boolean };

/** Para entrar en el buscador: dos temporadas guardadas o más (con una no hay carrera que adivinar). */
export const GUESSABLE_MIN_SEASONS = 2;
/** Para salir: cinco o más, con forma de carrera. */
export const TARGET_MIN_SEASONS = 5;
/** Figura en activo por su contrato: el mismo corte que Adivina el jugador. */
export { STAR_SALARY };

/** Todos los que se pueden decir (retirados o en activo con dos temporadas o más), por orden alfabético. */
export function buildSuspects(players: readonly PlayerRow[], seasonCount: ReadonlyMap<number, number>, teams: ReadonlyMap<number, TeamInfo>): CareerSuspect[] {
  return players
    .flatMap((p): CareerSuspect[] => {
      if ((seasonCount.get(p.id) ?? 0) < GUESSABLE_MIN_SEASONS) return [];
      const team = p.active && p.teamId !== null ? teams.get(p.teamId) : undefined;
      return [{ id: p.id, name: p.name, teamId: team ? p.teamId : null, team: team?.abbr ?? null, retired: !p.active }];
    })
    .sort((a, b) => a.name.localeCompare(b.name, "es") || a.id - b.id);
}

/**
 * Los que pueden salir: las leyendas (todas son figuras) y, en activo, las figuras con la carrera completa: por
 * su contrato (25 M$+) o por haber sido All-Star (un veterano con contrato mínimo sigue siendo LeBron).
 */
export function targetCandidates(
  players: readonly PlayerRow[],
  seasonCount: ReadonlyMap<number, number>,
  honours: ReadonlyMap<number, Honours>
): { legends: PlayerRow[]; active: PlayerRow[] } {
  const enough = (p: PlayerRow) => (seasonCount.get(p.id) ?? 0) >= TARGET_MIN_SEASONS;
  const byId = (a: PlayerRow, b: PlayerRow) => a.id - b.id;
  return {
    legends: players.filter((p) => !p.active && enough(p)).sort(byId),
    active: players
      .filter((p) => p.active && p.teamId !== null && p.hasCareer && enough(p) && ((p.salary ?? 0) >= STAR_SALARY || (honours.get(p.id)?.allstar ?? 0) > 0))
      .sort(byId),
  };
}

/** Lo que dicen las pistas de cada jugador. */
export type Profile = {
  pos: string | null;
  cm: number | null;
  country: string | null;
  draftYear: number | null;
  draftNumber: number | null;
  honours: Honours;
  initials: string;
};

const SUFFIX = /^(jr\.?|sr\.?|i{1,3}|iv|v)$/i;

/** "LeBron James" → "L. J."; "Shai Gilgeous-Alexander" → "S. G.-A."; "Jimmy Butler III" → "J. B.". */
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .filter((word, i) => i === 0 || !SUFFIX.test(word))
    .map((word) =>
      word
        .split("-")
        .filter(Boolean)
        .map((part) => `${(/\p{L}/u.exec(part)?.[0] ?? part.charAt(0)).toUpperCase()}.`)
        .join("-")
    )
    .join(" ");
}

export type PuzzleData = {
  players: readonly PlayerRow[];
  seasons: readonly SeasonRow[];
  honours: ReadonlyMap<number, Honours>;
  teams: ReadonlyMap<number, TeamInfo>;
};

/** Temporadas de cada jugador y la más reciente guardada (la de la liga). */
function seasonsByPlayer(rows: readonly SeasonRow[]): { byPlayer: Map<number, SeasonRow[]>; current: string | null } {
  const byPlayer = new Map<number, SeasonRow[]>();
  let current: string | null = null;
  for (const row of rows) {
    if (seasonStart(row.season) === null) continue;
    (byPlayer.get(row.playerId) ?? byPlayer.set(row.playerId, []).get(row.playerId)!).push(row);
    if (current === null || row.season > current) current = row.season;
  }
  return { byPlayer, current };
}

/** La foto del día: a quién se puede decir y quién puede salir (leyendas y figuras en activo, por separado). */
export type CarreraPhoto = {
  v: 2;
  day: string;
  target: 0;
  /** La temporada en curso de la liga: si es la última de un jugador, se marca "en curso". */
  current: string;
  suspects: CareerSuspect[];
  legends: number[];
  active: number[];
};

/** null si no hay nadie que pueda salir. */
export function carreraPhoto(data: PuzzleData, day: string): CarreraPhoto | null {
  const { byPlayer, current } = seasonsByPlayer(data.seasons);
  if (!current) return null;
  const seasonCount = new Map([...byPlayer].map(([id, rows]) => [id, rows.length]));
  const { legends, active } = targetCandidates(data.players, seasonCount, data.honours);
  if (legends.length + active.length === 0) return null;
  return {
    v: 2,
    day,
    target: 0,
    current,
    suspects: buildSuspects(data.players, seasonCount, data.teams),
    legends: legends.map((p) => p.id),
    active: active.map((p) => p.id),
  };
}

/** El siguiente: mitad y mitad entre leyendas y en activo, al azar entre los que no han salido en la partida. */
export function pickCarrera(photo: Pick<CarreraPhoto, "legends" | "active">, used: ReadonlySet<number>, rng: Rng): number | null {
  const groups = [photo.legends, photo.active].filter((g) => g.some((id) => !used.has(id)));
  if (groups.length === 0) return null;
  return pickNext(groups.length === 1 ? groups[0] : groups[rng() < 0.5 ? 0 : 1], used, rng);
}

/** El jugador en curso con su carrera (con equipos) y sus pistas: lo carga el servidor al sacarlo. */
export type CarreraTarget = { id: number; seasons: CareerSeason[]; profile: Profile };

/** Los datos de un jugador para jugarlo (`data` puede traer solo los suyos); null si no está o no tiene temporadas. */
export function carreraTarget(data: PuzzleData, id: number): CarreraTarget | null {
  const player = data.players.find((p) => p.id === id);
  const seasons = careerOf(
    data.seasons.filter((row) => row.playerId === id && seasonStart(row.season) !== null),
    data.teams
  );
  if (!player || seasons.length === 0) return null;
  return {
    id,
    seasons,
    profile: {
      pos: positionKey(player.position),
      cm: parseHeight(player.height),
      country: player.country,
      draftYear: player.draftYear,
      draftNumber: player.draftNumber,
      honours: data.honours.get(id) ?? { champion: 0, mvp: 0, allstar: 0 },
      initials: initialsOf(player.name),
    },
  };
}

const isNumOrNull = (v: unknown) => v === null || (typeof v === "number" && Number.isFinite(v));

const isSeason = (s: unknown): s is CareerSeason => {
  const x = s as CareerSeason | null;
  return (
    !!x &&
    typeof x.season === "string" &&
    SEASON.test(x.season) &&
    [x.age, x.gp, x.pts, x.reb, x.ast].every(isNumOrNull) &&
    Array.isArray(x.teams) &&
    x.teams.every((t) => !!t && Number.isInteger(t.id) && typeof t.abbr === "string")
  );
};

const isSuspect = (s: unknown): s is CareerSuspect => {
  const x = s as CareerSuspect | null;
  return !!x && Number.isInteger(x.id) && typeof x.name === "string" && (x.teamId === null || Number.isInteger(x.teamId)) && typeof x.retired === "boolean";
};

const isIds = (ids: unknown): ids is number[] => Array.isArray(ids) && ids.every((id) => Number.isInteger(id));

/** Lo que vuelve de la base de datos, sin fiarse de la forma. */
export function isCarreraPhoto(value: unknown): value is CarreraPhoto {
  const p = value as CarreraPhoto | null;
  return (
    !!p &&
    p.v === 2 &&
    typeof p.day === "string" &&
    p.target === 0 &&
    typeof p.current === "string" &&
    Array.isArray(p.suspects) &&
    p.suspects.every(isSuspect) &&
    isIds(p.legends) &&
    isIds(p.active) &&
    p.legends.length + p.active.length > 0
  );
}

export function isCarreraTarget(value: unknown): value is CarreraTarget {
  const t = value as CarreraTarget | null;
  const h = t?.profile?.honours;
  return (
    !!t &&
    Number.isInteger(t.id) &&
    Array.isArray(t.seasons) &&
    t.seasons.length > 0 &&
    t.seasons.every(isSeason) &&
    !!h &&
    [h.champion, h.mvp, h.allstar].every((n) => Number.isInteger(n)) &&
    typeof t.profile.initials === "string"
  );
}

// ---------------------------------------------------------------------------------------------------------
// Pistas: una más con cada fallo, de la más floja a la más fuerte

export type ClueKey = "body" | "country" | "draft" | "honours" | "initials";
export const CLUE_ORDER: readonly ClueKey[] = ["body", "country", "draft", "honours", "initials"];
export const CLUE_LABEL: Record<ClueKey, string> = { body: "Posición y altura", country: "País", draft: "Draft", honours: "Palmarés", initials: "Iniciales" };

const POSITION_WORD: Record<string, string> = { G: "exterior", F: "alero", C: "pívot" };
const METERS = new Intl.NumberFormat("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** "F-C" → "Alero-pívot". */
export function positionName(key: string | null): string | null {
  if (!key) return null;
  const words = key.split("-").map((p) => POSITION_WORD[p] ?? p);
  const text = words.join("-");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Cada pista tal como se lee: "Alero · 2,06 m", "EE. UU.", "N.º 1 del draft de 2003", "4 anillos · 4 MVP · 21 veces All-Star", "L. J.". */
export function clueText(key: ClueKey, profile: Profile): string {
  switch (key) {
    case "body":
      return [positionName(profile.pos), profile.cm === null ? null : `${METERS.format(profile.cm / 100)} m`].filter(Boolean).join(" · ") || "–";
    case "country":
      return countryLabel(profile.country) ?? "–";
    case "draft":
      if (profile.draftYear === null) return "No salió elegido en el draft";
      return profile.draftNumber === null ? `Draft de ${profile.draftYear}` : `N.º ${profile.draftNumber} del draft de ${profile.draftYear}`;
    case "honours": {
      const { champion, mvp, allstar } = profile.honours;
      const parts = [
        champion > 0 ? plural(champion, "anillo", "anillos") : null,
        mvp > 0 ? `${mvp} MVP` : null,
        allstar > 0 ? `${allstar} ${allstar === 1 ? "vez" : "veces"} All-Star` : null,
      ].filter(Boolean);
      return parts.length > 0 ? parts.join(" · ") : "Sin anillos, MVP ni All-Star";
    }
    case "initials":
      return profile.initials || "–";
  }
}

/** Los equipos de cada temporada; null = aún oculto. */
export type SeasonTeamsView = (CareerTeam[] | null)[];

/**
 * Lo que se ve al gastar una jugada en sus equipos: solo con el que empezó (el primero de su primera temporada) y con el
 * que acabó o sigue (el último de la última), cada uno en su temporada; las demás, ocultas. Si en una punta no se sabe el
 * equipo, la temporada más cercana que lo tenga.
 */
export function teamEnds(seasons: readonly Pick<CareerSeason, "teams">[]): SeasonTeamsView {
  const out: SeasonTeamsView = seasons.map(() => null);
  const first = seasons.findIndex((s) => s.teams.length > 0);
  if (first < 0) return out;
  const last = seasons.findLastIndex((s) => s.teams.length > 0);
  const start = seasons[first].teams[0];
  const end = seasons[last].teams.at(-1)!;
  out[first] = [start];
  out[last] = first === last && start.id !== end.id ? [start, end] : [end];
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Partida: racha de jugadores (`racha.ts`)

/** Jugadas con cada jugador: decir uno o ver su primer y su último equipo (que gasta una). */
export const MAX_MOVES = 6;

/** La jugada de ver su primer y su último equipo (las demás son el id del jugador que se dice). */
export const TEAMS_MOVE = "teams";
export type Move = number | typeof TEAMS_MOVE;

/** La partida en el servidor (nunca sale tal cual): las jugadas en orden y el jugador en curso con su carrera. */
export type CarreraRun = PlayerStreak<Move, CarreraTarget>;

export const newCarreraRun = (day: string, first: CarreraTarget): CarreraRun => newPlayerStreak(day, first);

const isGuess = (move: Move): move is number => typeof move === "number";

/** Un intento ya contestado. */
export type GuessRow = CareerSuspect & { hit: boolean };

export type RevealedClue = { key: ClueKey; text: string };

export type CarreraView = {
  day: string;
  current: string;
  /** La carrera del jugador en curso, sin equipos; null si ya no quedan. */
  seasons: PublicSeason[] | null;
  /**
   * Sus equipos, temporada a temporada (en el orden de la carrera; null = oculta): al gastar la jugada, solo el primero
   * y el último (`teamEnds`); al perder, todos.
   */
  teams: SeasonTeamsView | null;
  /** Las pistas destapadas del jugador en curso: una por fallo (todas al perder). */
  clues: RevealedClue[];
  /** Los intentos con el jugador en curso. */
  guesses: GuessRow[];
  /** Jugadas que quedan con este jugador. */
  left: number;
  /** Jugadas de toda la partida: el número de la siguiente. */
  moves: number;
  /** Ha visto el primer y el último equipo del jugador en curso. */
  withTeams: boolean;
  /** Jugadores acertados: la racha. */
  score: number;
  finished: boolean;
  /** El que se ha escapado, solo al perder. */
  answer: CareerSuspect | null;
  /** El último acertado (para el "¡Era él!"). */
  previous: CareerSuspect | null;
};

export function viewCarrera(run: CarreraRun, photo: CarreraPhoto): CarreraView {
  const byId = new Map(photo.suspects.map((s) => [s.id, s]));
  const current = run.current;
  const moves = current ? currentMoves(run) : [];
  const guesses = moves.filter(isGuess).flatMap((id): GuessRow[] => {
    const s = byId.get(id);
    return s ? [{ ...s, hit: id === current?.id }] : [];
  });
  const misses = guesses.filter((g) => !g.hit).length;
  const withTeams = moves.includes(TEAMS_MOVE);
  const shown = run.over ? CLUE_ORDER.length : Math.min(misses, CLUE_ORDER.length);
  const last = run.done.at(-1);
  return {
    day: run.day,
    current: photo.current,
    seasons: current ? current.seasons.map(({ season, age, gp, pts, reb, ast }) => ({ season, age, gp, pts, reb, ast })) : null,
    teams: !current ? null : run.over ? current.seasons.map((s) => s.teams) : withTeams ? teamEnds(current.seasons) : null,
    clues: current ? CLUE_ORDER.slice(0, shown).map((key) => ({ key, text: clueText(key, current.profile) })) : [],
    guesses,
    left: Math.max(0, MAX_MOVES - moves.length),
    moves: run.answers.length,
    withTeams,
    score: run.done.length,
    finished: isStreakOver(run),
    answer: run.over && current ? (byId.get(current.id) ?? null) : null,
    previous: last === undefined ? null : (byId.get(last) ?? null),
  };
}

export type MoveError = "out-of-order" | "unknown-player" | "repeated" | "last-move";

/**
 * Jugada `index`: decir un jugador (`move` = su id) o ver su primer y su último equipo (`TEAMS_MOVE`). Lo decide el servidor: una jugada
 * ya hecha devuelve lo que hay (`changed` false); ni un jugador que no está en la lista, ni uno ya dicho con este jugador,
 * ni ver los equipos dos veces (o con la última jugada) gastan nada. `next` = el siguiente si acierta (null = no quedan).
 */
export function playCarrera(
  run: CarreraRun,
  photo: CarreraPhoto,
  index: number,
  move: Move,
  next: CarreraTarget | null
): { state: CarreraRun; outcome: CarreraView; changed: boolean } | { error: MoveError } {
  const check = indexCheck(run, index);
  if (check === "replay") return { state: run, outcome: viewCarrera(run, photo), changed: false };
  if (check === "out-of-order" || !run.current) return { error: "out-of-order" };
  const moves = currentMoves(run);
  if (move === TEAMS_MOVE) {
    if (moves.includes(TEAMS_MOVE)) return { error: "repeated" };
    if (moves.length + 1 >= MAX_MOVES) return { error: "last-move" };
  } else {
    if (!photo.suspects.some((s) => s.id === move)) return { error: "unknown-player" };
    if (moves.includes(move)) return { error: "repeated" };
  }
  const hit = move === run.current.id;
  const lost = !hit && moves.length + 1 >= MAX_MOVES;
  const state = applyMove(run, move, { hit, lost }, next);
  return { state, outcome: viewCarrera(state, photo), changed: true };
}

export const isCarreraRun = (value: unknown): value is CarreraRun =>
  isPlayerStreak(value, (m) => m === TEAMS_MOVE || Number.isInteger(m), isCarreraTarget);
