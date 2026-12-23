// Tiro Ciego en el servidor (Tarea 8.11; modo libre con vidas desde la 8B.2; 5 desde el 23-dic): su foto del día, los mapas y las
// partidas. Solo servidor.
//
// La foto del día (`game_days`, "libre:tiro-ciego") lleva a quién se puede decir, quién puede salir (los conocidos con
// muestra suficiente) con sus pistas y la fecha de corte de los mapas: la última jornada empezada al hacerla, así que
// ningún mapa lleva tiros de un partido que se esté jugando o acabe de acabar (igual en los tres niveles). El mapa de
// cada jugador se carga al sacarlo (`tiro_shots`, `backend-data/tiro.sql`) y va dentro de la partida: el cliente solo lo
// ve a él, nunca de quién es.
import { readFile } from "node:fs/promises";
import { challengeDay } from "./games";
import { seasonOf } from "./game-day";
import { createDayStore } from "./game-days";
import { callGameDb, createRunStore, gameSecret } from "./game-runs";
import { radarSeason } from "./adivina";
import { streakFinish, type GameStore } from "./minigame-store";
import { loadGuessData, serverRng, teamInfo, type GuessData } from "./player-guess-data";
import { getLastStartedDay } from "./queries";
import { isStreakOver, pickNext, usedIds } from "./racha";
import {
  buildShotMap,
  guessTiro,
  isTiroPhoto,
  isTiroRun,
  newTiroRun,
  tiroCandidates,
  tiroPhoto,
  viewTiro,
  type ShotTuple,
  type TiroPhoto,
  type TiroRun,
  type TiroTarget,
  type TiroView,
} from "./tiro-ciego";

// ---------------------------------------------------------------------------------------------------------
// Tiros (con la clave del servidor; en local, del JSON de `fetch_shots.py --local`)

type LocalRow = { player_id: number; season_id: string; game_date: string; shots: ShotTuple[] };

/** Para probar en local antes de crear la tabla: `TIRO_LOCAL_SHOTS` apunta al JSON de `fetch_shots.py --local`. */
let localRows: Promise<LocalRow[]> | null = null;
function loadLocal(): Promise<LocalRow[]> | null {
  const path = process.env.TIRO_LOCAL_SHOTS;
  if (!path || process.env.VERCEL) return null;
  localRows ??= readFile(path, "utf8").then((text) => JSON.parse(text) as LocalRow[]);
  return localRows;
}

const inRange = (row: LocalRow, season: string, before: string | null) => row.season_id === season && (before === null || row.game_date < before);

/** Tiros de campo de cada jugador en la temporada, antes de `before` (vacío si no hay ni tabla ni JSON). */
async function shotCounts(season: string, before: string | null): Promise<Map<number, number>> {
  const counts = new Map<number, number>();
  const local = loadLocal();
  if (local) {
    for (const row of await local) if (inRange(row, season, before)) counts.set(row.player_id, (counts.get(row.player_id) ?? 0) + row.shots.length);
    return counts;
  }
  const key = gameSecret();
  if (!key) return counts;
  const raw = (await callGameDb("tiro_counts", { p_secret: key, p_season: season, p_before: before })) as Record<string, unknown> | null;
  for (const [id, n] of Object.entries(raw ?? {})) if (typeof n === "number") counts.set(Number(id), n);
  return counts;
}

/** Los tiros de un jugador en la temporada, antes de `before`. */
async function playerShots(player: number, season: string, before: string | null): Promise<{ shots: ShotTuple[]; games: number; through: string | null }> {
  const local = loadLocal();
  if (local) {
    const rows = (await local).filter((r) => r.player_id === player && inRange(r, season, before));
    return { shots: rows.flatMap((r) => r.shots), games: rows.length, through: rows.reduce<string | null>((max, r) => (max === null || r.game_date > max ? r.game_date : max), null) };
  }
  const raw = (await callGameDb("tiro_shots", { p_secret: gameSecret(), p_player: player, p_season: season, p_before: before })) as {
    shots?: unknown;
    games?: unknown;
    through?: unknown;
  } | null;
  const isShot = (s: unknown): s is ShotTuple => Array.isArray(s) && s.length === 4 && s.every((n) => Number.isInteger(n));
  return {
    shots: Array.isArray(raw?.shots) ? raw.shots.filter(isShot) : [],
    games: typeof raw?.games === "number" ? raw.games : 0,
    through: typeof raw?.through === "string" ? raw.through : null,
  };
}

// ---------------------------------------------------------------------------------------------------------
// Foto del día y mapas

/** Esta temporada (la de los radares), con los tiros de antes de la última jornada empezada si está en curso. */
async function buildPhoto(data: GuessData, day: string): Promise<TiroPhoto | null> {
  const season = radarSeason(data.rows);
  if (!season) return null;
  const before = season === seasonOf(new Date().toISOString()) ? await getLastStartedDay() : null;
  return tiroPhoto(data.rows, teamInfo(data.teams), await shotCounts(season, before), season, before, day);
}

const getPhoto = createDayStore<TiroPhoto, GuessData>("libre:tiro-ciego", {
  isPuzzle: isTiroPhoto,
  repeatDays: 0,
  load: loadGuessData,
  build: (data, day) => buildPhoto(data, day),
});

/** Mapas ya hechos en esta instancia (por foto y jugador): la misma foto da siempre el mismo mapa. */
const maps = new Map<string, Promise<TiroTarget>>();
const MAPS_KEPT = 400;

function targetOf(photo: TiroPhoto, id: number): Promise<TiroTarget> {
  const key = `${photo.day}:${id}`;
  let value = maps.get(key);
  if (!value) {
    value = playerShots(id, photo.season, photo.before).then(({ shots, games, through }) => ({
      id,
      map: buildShotMap(shots, photo.season, photo.before === null ? null : through, games),
    }));
    maps.set(key, value);
    value.catch(() => maps.delete(key));
    while (maps.size > MAPS_KEPT) maps.delete(maps.keys().next().value!);
  }
  return value;
}

const runs = createRunStore<TiroRun>("libre:tiro-ciego", {
  isState: isTiroRun,
  score: (run) => ({ score: run.done.length, totalMs: 0, finished: isStreakOver(run) }),
});

export const tiroGame: GameStore<TiroView> = {
  async start(user) {
    const day = challengeDay(Date.now());
    const photo = await getPhoto(day);
    const first = pickNext(tiroCandidates(photo), new Set(), serverRng);
    if (first === null) throw new Error("[minijuegos/tiro-ciego] nadie puede salir");
    const run = newTiroRun(day, await targetOf(photo, first));
    const { id } = await runs.create(run, user);
    return { id, view: viewTiro(run, photo) };
  },

  async get(id) {
    const run = await runs.get(id);
    if (!run) return null;
    const view = viewTiro(run, await getPhoto(run.day));
    return { view, finish: streakFinish(view, run) };
  },

  async move(id, move) {
    if (!Number.isInteger(move.player)) return { error: "bad-move" };
    const before = await runs.get(id, { fresh: false });
    if (!before) return { error: "not-found" };
    const photo = await getPhoto(before.day);
    // El siguiente mapa solo hace falta si acierta
    const nextId = move.player === before.current?.id ? pickNext(tiroCandidates(photo), usedIds(before), serverRng) : null;
    const next = nextId === null ? null : await targetOf(photo, nextId);
    const result = await runs.play(id, (run) => guessTiro(run, photo, move.index, move.player!, next));
    if ("error" in result) return result;
    const view = result.outcome;
    return { view, finish: streakFinish(view, view.finished ? await runs.get(id, { fresh: false }) : null) };
  },

  list: (day) => getPhoto(day).then((photo) => photo.suspects),

  userOf: (id) => runs.userOf(id),
};
