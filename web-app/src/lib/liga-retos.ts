// Los retos de las ligas privadas (Tarea 8.14). Puro y sin dependencias de React (tests con `node --test`).
//
// Cada liga tiene 2 retos al día, que cambian a las 7:00 con el Reto:
//   - Uno rápido, que va rotando por días entre ¿Más o menos?, el 3×3 y Carrera oculta. Cada liga empieza la rotación en
//     un sitio distinto (`rot`, que sale de su código), así que la mayoría de los días dos ligas no tienen el mismo. Si
//     dos de tus ligas coinciden, el tablero es el mismo y juegas una vez: cuenta en las dos (nunca se repite sabiendo la
//     respuesta). ¿Más o menos? da preguntas distintas a cada persona: ahí no hay nada que copiar.
//   - Uno de noche, el mismo en todas las ligas (la Porra o el Quinteto, un día cada uno): lo eliges una vez y cuenta en
//     todas, porque nadie sabe cómo acabará la noche. Los días sin NBA, otro rápido (el siguiente de la rotación).
// Cada reto da de 0 a 10. Los rápidos ya puntúan así; la Porra y el Quinteto se pasan a 0-10 (`porraTo10`,
// `quintetoTo10`). La clasificación la calcula `ligas.sql` con las mismas reglas: si cambia algo aquí, allí también
// (`private.league_slots`, `private.league_day_points`); los tests de `liga-retos.test.ts` fijan los casos.
// Spoilers: los rápidos no dependen de partidos; la Porra y el Quinteto, "antes de la jornada" en los Niveles 1 y 2.

export type RapidoGame = "mas-o-menos" | "3x3" | "carrera";
export type NocheGame = "porra" | "quinteto";
export type LeagueGame = RapidoGame | NocheGame;

/** Orden de la rotación de los rápidos (el mismo en `ligas.sql`). */
export const RAPIDOS: readonly RapidoGame[] = ["mas-o-menos", "3x3", "carrera"];
/** Los de noche, un día cada uno (el mismo en todas las ligas). */
export const NOCHES: readonly NocheGame[] = ["porra", "quinteto"];

export const isRapido = (game: LeagueGame): game is RapidoGame => (RAPIDOS as readonly string[]).includes(game);
export const isLeagueGame = (value: unknown): value is LeagueGame => typeof value === "string" && ([...RAPIDOS, ...NOCHES] as string[]).includes(value);

/** Día 0 de la rotación (un lunes). */
export const ROTATION_EPOCH = "2026-01-05";

/** Días desde `ROTATION_EPOCH` (negativo antes). */
export function rotationIndex(day: string): number {
  const ms = Date.parse(`${day}T12:00:00Z`) - Date.parse(`${ROTATION_EPOCH}T12:00:00Z`);
  return Math.round(ms / 86_400_000);
}

const mod = (n: number, m: number) => ((n % m) + m) % m;

export type LeagueSlots = { rapido: RapidoGame; noche: LeagueGame };

/** Los 2 retos de una liga un día. `rot` = su sitio en la rotación (0, 1 o 2); `nba` = hay partidos esa noche. */
export function leagueSlots(rot: number, day: string, nba: boolean): LeagueSlots {
  const i = rotationIndex(day);
  const rapido = RAPIDOS[mod(i + rot, RAPIDOS.length)];
  const noche = nba ? NOCHES[mod(i, NOCHES.length)] : RAPIDOS[mod(i + rot + 1, RAPIDOS.length)];
  return { rapido, noche };
}

// ---------------------------------------------------------------------------------------------------------
// De 0 a 10

export const MAX_SLOT_POINTS = 10;

/** La Porra en 0-10: lo que acertaste de lo que había en juego esa noche (3 por partido acabado). */
export function porraTo10(points: number, finishedGames: number): number {
  if (finishedGames <= 0 || points <= 0) return 0;
  return Math.min(MAX_SLOT_POINTS, Math.round((MAX_SLOT_POINTS * points) / (3 * finishedGames)));
}

/** El Quinteto en 0-10: sus puntos de siempre son la valoración ÷ 5; en la liga, la valoración ÷ 12 (como mucho 10). */
export function quintetoTo10(points: number): number {
  if (points <= 0) return 0;
  return Math.min(MAX_SLOT_POINTS, Math.round((points * 5) / 12));
}

// ---------------------------------------------------------------------------------------------------------
// Cómo se ve cada reto

export type GameInfo = { name: string; short: string; href: string; slot: "rapido" | "noche" };

export const LEAGUE_GAMES: Readonly<Record<LeagueGame, GameInfo>> = {
  "mas-o-menos": { name: "¿Más o menos?", short: "10 preguntas contrarreloj", href: "/juegos/mas-o-menos", slot: "rapido" },
  "3x3": { name: "3×3", short: "Una franquicia y un logro en cada casilla", href: "/juegos/3x3", slot: "rapido" },
  carrera: { name: "Carrera oculta", short: "¿Quién es? Por sus temporadas", href: "/juegos/carrera-oculta", slot: "rapido" },
  porra: { name: "La Porra", short: "Ganador y nota de cada partido de esta noche", href: "/juegos/porra", slot: "noche" },
  quinteto: { name: "El Quinteto", short: "Cinco de esta noche con salarios reales", href: "/juegos/quinteto", slot: "noche" },
};

/** El enlace a un reto desde una liga: el código va detrás de "#" (nunca llega al servidor ni a los registros). */
export const leagueGamePath = (game: LeagueGame, code: string): string => `${LEAGUE_GAMES[game].href}#${code}`;

// ---------------------------------------------------------------------------------------------------------
// Clasificación y liga abierta

export type LeagueKind = "amigos" | "abierta";

/** Las de amigos: la temporada y la semana. Las abiertas empiezan cada mes: el mes y la semana. */
export const leaguePeriods = (kind: LeagueKind) => (kind === "abierta" ? (["mes", "semana"] as const) : (["temporada", "semana"] as const));

/** Las abiertas: 20 de la misma liga del Reto (si no hay bastantes, con las de al lado). */
export const OPEN_LEAGUE_SIZE = 20;

/** Mes de una liga abierta ("2026-12") a partir del día del reto. */
export const openLeagueMonth = (day: string): string => day.slice(0, 7);

/** El nombre de una abierta: "Abierta · Profesional" (lo ve todo el que entra; 24 letras como mucho). */
export const openLeagueName = (ligaName: string): string => `Abierta · ${ligaName}`.slice(0, 24);

export type TodayMarks = { rapido: boolean; noche: boolean };

/**
 * Hasta que juegas el rápido de hoy, de los demás solo se ve quién lo ha jugado (sus puntos de hoy, después): lo que
 * sacó la gente diría lo difícil que es. La base de datos los quita del total mientras tanto (`p_hide_today`).
 */
export const hidesTodayFor = (mine: TodayMarks): boolean => !mine.rapido;
