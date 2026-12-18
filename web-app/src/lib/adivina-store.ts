// El Radar en el servidor (Tarea 8.3; racha del modo libre desde la 8B.2): su foto del día y las partidas. Solo servidor.
//
// La foto del día (`game_days`, "libre:radar") lleva a quién se puede decir y el radar de los que pueden salir, tal como
// estaban al primer jugador del día: el job diario no cambia nada a media partida. Cada partida saca sus jugadores al
// azar (sin repetir en la partida) y solo los conoce el servidor: al cliente le llegan el radar y los intentos.
import { challengeDay } from "./games";
import { createDayStore } from "./game-days";
import { createRunStore } from "./game-runs";
import { guessRadar, isRadarPhoto, isRadarRun, newRadarRun, radarCandidates, radarPhoto, viewRadar, type RadarPhoto, type RadarRun, type RadarView } from "./adivina";
import { streakFinish, type GameStore } from "./minigame-store";
import { loadGuessData, serverRng, teamInfo, type GuessData } from "./player-guess-data";
import { isStreakOver, pickNext, usedIds } from "./racha";

const getPhoto = createDayStore<RadarPhoto, GuessData>("libre:radar", {
  isPuzzle: isRadarPhoto,
  repeatDays: 0,
  load: loadGuessData,
  build: (data, day) => radarPhoto(data.rows, teamInfo(data.teams), day),
});

const runs = createRunStore<RadarRun>("libre:radar", {
  isState: isRadarRun,
  score: (run) => ({ score: run.done.length, totalMs: 0, finished: isStreakOver(run) }),
});

export const radarGame: GameStore<RadarView> = {
  async start(user) {
    const day = challengeDay(Date.now());
    const photo = await getPhoto(day);
    const first = pickNext(radarCandidates(photo), new Set(), serverRng);
    if (first === null) throw new Error("[minijuegos/radar] nadie puede salir");
    const run = newRadarRun(day, first);
    const { id } = await runs.create(run, user);
    return { id, view: viewRadar(run, photo) };
  },

  async get(id) {
    const run = await runs.get(id);
    if (!run) return null;
    const view = viewRadar(run, await getPhoto(run.day));
    return { view, finish: streakFinish(view, run) };
  },

  async move(id, move) {
    if (!Number.isInteger(move.player)) return { error: "bad-move" };
    const before = await runs.get(id, { fresh: false });
    if (!before) return { error: "not-found" };
    const photo = await getPhoto(before.day);
    const result = await runs.play(id, (run) =>
      guessRadar(run, photo, move.index, move.player!, pickNext(radarCandidates(photo), usedIds(run), serverRng))
    );
    if ("error" in result) return result;
    const view = result.outcome;
    return { view, finish: streakFinish(view, view.finished ? await runs.get(id, { fresh: false }) : null) };
  },

  list: (day) => getPhoto(day).then((photo) => photo.suspects.map(({ id, name, teamId, team }) => ({ id, name, teamId, team }))),

  userOf: (id) => runs.userOf(id),
};
