// Tests de Carrera oculta (Tarea 8.4; racha del modo libre, 8B.2). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { seededRng } from "./adivina.ts";
import {
  buildSuspects,
  careerOf,
  careerTimeline,
  carreraPhoto,
  carreraTarget,
  CLUE_ORDER,
  clueText,
  GUESSABLE_MIN_SEASONS,
  honoursOf,
  initialsOf,
  isCarreraPhoto,
  isCarreraRun,
  isCarreraTarget,
  MAX_MOVES,
  newCarreraRun,
  pickCarrera,
  playCarrera,
  positionName,
  seasonOf,
  seasonTeams,
  STAR_SALARY,
  TARGET_MIN_SEASONS,
  targetCandidates,
  teamEnds,
  TEAMS_MOVE,
  viewCarrera,
  type CarreraPhoto,
  type CarreraRun,
  type Honours,
  type Move,
  type PlayerRow,
  type PuzzleData,
  type SeasonRow,
  type TeamInfo,
} from "./carrera.ts";

const DAY = "2026-11-27";

const TEAMS = new Map<number, TeamInfo>([
  [1, { abbr: "OKC" }],
  [2, { abbr: "GSW" }],
  [3, { abbr: "PHX" }],
]);

const NONE: Honours = { champion: 0, mvp: 0, allstar: 0 };

function player(id: number, p: Partial<PlayerRow> = {}): PlayerRow {
  return {
    id,
    name: `Jugador ${id}`,
    active: true,
    teamId: 1,
    position: "Forward",
    height: "2.11 m",
    country: "USA",
    draftYear: 2007,
    draftNumber: 2,
    salary: 30_000_000,
    hasCareer: true,
    ...p,
  };
}

/** `count` temporadas seguidas desde `from`, en el equipo `teamId`. */
function seasons(playerId: number, count: number, from = 2010, teamId = 1): SeasonRow[] {
  return Array.from({ length: count }, (_, i) => ({
    playerId,
    season: seasonOf(from + i),
    teamId,
    abbr: TEAMS.get(teamId)?.abbr ?? null,
    teams: null,
    age: 20 + i,
    gp: 70,
    pts: 20 + i / 3,
    reb: 7.04,
    ast: 4.96,
  }));
}

function data(players: PlayerRow[], rows: SeasonRow[], honours = new Map<number, Honours>()): PuzzleData {
  return { players, seasons: rows, honours, teams: TEAMS };
}

/** Pueden salir 1 (7 temporadas, en activo), 2 (leyenda, 12) y 3 (en activo, 6); del 4 al 8, solo se pueden decir. */
function sample(): PuzzleData {
  const extras = [4, 5, 6, 7, 8];
  const players = [player(1), player(2, { active: false, teamId: null, salary: null }), player(3), ...extras.map((id) => player(id, { salary: 1 }))];
  const rows = [...seasons(1, 7), ...seasons(2, 12, 1990, 2), ...seasons(3, 6, 2015, 3), ...extras.flatMap((id) => seasons(id, 3))];
  return data(players, rows);
}

function photo(): CarreraPhoto {
  const built = carreraPhoto(sample(), DAY);
  assert.ok(built);
  return built;
}

const target = (id: number) => carreraTarget(sample(), id)!;

/** Juega las jugadas en orden desde el jugador 1; con cada acierto entra el siguiente de `nexts`. */
function play(moves: Move[], nexts: (number | null)[] = [2, 3, null]): CarreraRun {
  const p = photo();
  let run = newCarreraRun(DAY, target(1));
  let n = 0;
  for (const [index, move] of moves.entries()) {
    const hit = move === run.current?.id;
    const next = nexts[n];
    const result = playCarrera(run, p, index, move, next == null ? null : target(next));
    assert.ok(!("error" in result), JSON.stringify(result));
    if (hit) n++;
    run = result.state;
  }
  return run;
}

describe("carrera", () => {
  it("temporadas: de 1999 a \"1999-00\", con huecos y los equipos de un traspaso", () => {
    assert.equal(seasonOf(1999), "1999-00");
    assert.equal(seasonOf(2003), "2003-04");
    const jordan = ["1992-93", "1994-95", "1997-98", "2001-02", "2002-03"].map((season) => ({ season }));
    assert.deepEqual(careerTimeline(jordan), [
      { kind: "season", index: 0 },
      { kind: "gap", from: "1993-94", to: "1993-94", count: 1 },
      { kind: "season", index: 1 },
      { kind: "gap", from: "1995-96", to: "1996-97", count: 2 },
      { kind: "season", index: 2 },
      { kind: "gap", from: "1998-99", to: "2000-01", count: 3 },
      { kind: "season", index: 3 },
      { kind: "season", index: 4 },
    ]);

    const traded: SeasonRow = {
      playerId: 1,
      season: "2022-23",
      teamId: 3,
      abbr: "TOT",
      teams: [
        { team_id: 1, team_abbreviation: "BKN", gp: 39 },
        { team_id: 3, team_abbreviation: "PHX", gp: 8 },
        { team_id: null, team_abbreviation: "TOT", gp: 47 },
      ],
      age: 34,
      gp: 47,
      pts: 29.1,
      reb: 6.7,
      ast: 5,
    };
    assert.deepEqual(seasonTeams(traded, TEAMS), [
      { id: 1, abbr: "BKN", gp: 39 },
      { id: 3, abbr: "PHX", gp: 8 },
    ]);
    // La abreviatura de entonces (SEA), no la de hoy; sin ella, la de hoy
    assert.deepEqual(seasonTeams({ ...traded, teams: null, teamId: 1, abbr: "SEA" }, TEAMS), [{ id: 1, abbr: "SEA", gp: null }]);
    assert.deepEqual(seasonTeams({ ...traded, teams: null, teamId: 1, abbr: "TOT" }, TEAMS), [{ id: 1, abbr: "OKC", gp: null }]);
    assert.deepEqual(seasonTeams({ ...traded, teams: null, teamId: null, abbr: null }, TEAMS), []);

    // En orden y con un decimal
    const career = careerOf([...seasons(1, 2, 2011), ...seasons(1, 1, 2010)], TEAMS);
    assert.deepEqual(career.map((s) => s.season), ["2010-11", "2011-12", "2012-13"]);
    assert.equal(career[0].reb, 7);
    assert.equal(career[0].ast, 5);
  });

  it("quién se puede decir: dos temporadas o más, con el equipo de hoy si sigue en activo", () => {
    const players = [player(1, { name: "Zeta" }), player(2, { name: "Álvaro", active: false, teamId: null }), player(3, { name: "Beta" }), player(4, { name: "Libre", teamId: null })];
    const count = new Map([
      [1, 5],
      [2, GUESSABLE_MIN_SEASONS],
      [3, 1],
      [4, 3],
    ]);
    assert.deepEqual(buildSuspects(players, count, TEAMS), [
      { id: 2, name: "Álvaro", teamId: null, team: null, retired: true },
      { id: 4, name: "Libre", teamId: null, team: null, retired: false },
      { id: 1, name: "Zeta", teamId: 1, team: "OKC", retired: false },
    ]);
  });

  it("candidatos: leyendas y figuras en activo (contrato o All-Star) con la carrera completa y cinco temporadas", () => {
    const players = [
      player(1),
      player(2, { salary: STAR_SALARY - 1 }),
      player(3, { salary: 1_000_000 }), // All-Star con contrato mínimo
      player(4, { hasCareer: false }),
      player(5, { active: false, teamId: null, salary: null }),
      player(6),
      player(7, { teamId: null }),
    ];
    const count = new Map(players.map((p) => [p.id, p.id === 6 ? TARGET_MIN_SEASONS - 1 : TARGET_MIN_SEASONS]));
    const honours = new Map([[3, { ...NONE, allstar: 1 }]]);
    const { legends, active } = targetCandidates(players, count, honours);
    assert.deepEqual(legends.map((p) => p.id), [5]);
    assert.deepEqual(active.map((p) => p.id), [1, 3]);
  });

  it("foto del día: a quién se puede decir y quién puede salir, leyendas y en activo por separado", () => {
    const players = [player(1), player(2), player(3, { active: false, teamId: null }), player(4, { active: false, teamId: null }), player(5, { salary: 1 })];
    const rows = [...seasons(1, 6, 2021), ...seasons(2, 6), ...seasons(3, 10, 1985), ...seasons(4, 10, 1990), ...seasons(5, 8)];
    const p = carreraPhoto(data(players, rows), DAY)!;
    assert.equal(p.current, "2026-27");
    assert.deepEqual(p.legends, [3, 4]);
    assert.deepEqual(p.active, [1, 2]);
    assert.deepEqual(p.suspects.map((s) => s.id).sort(), [1, 2, 3, 4, 5]);
    assert.ok(isCarreraPhoto(p));
    assert.ok(isCarreraPhoto(JSON.parse(JSON.stringify(p))));
    assert.equal(isCarreraPhoto({ ...p, legends: [], active: [] }), false);
    assert.equal(isCarreraPhoto({ ...p, target: 1 }), false);
    assert.equal(carreraPhoto(data([player(9)], seasons(9, 3)), DAY), null);
    assert.equal(carreraPhoto(data(players, []), DAY), null);
  });

  it("el siguiente: mitad leyendas y mitad en activo, sin repetir en la partida", () => {
    const groups = { legends: [3, 4], active: [1, 2] };
    let legends = 0;
    for (let seed = 0; seed < 400; seed++) if ([3, 4].includes(pickCarrera(groups, new Set(), seededRng(seed))!)) legends++;
    assert.ok(legends > 150 && legends < 250, `leyendas ${legends} de 400`);
    for (let seed = 0; seed < 50; seed++) assert.equal(pickCarrera(groups, new Set([1, 2, 3]), seededRng(seed)), 4);
    assert.equal(pickCarrera(groups, new Set([1, 2, 3, 4]), seededRng(1)), null);
  });

  it("el jugador en curso: su carrera con equipos y sus pistas (solo en el servidor)", () => {
    const t = target(1);
    assert.equal(t.seasons.length, 7);
    assert.equal(t.profile.initials, "J. 1.");
    assert.ok(isCarreraTarget(t));
    assert.ok(isCarreraTarget(JSON.parse(JSON.stringify(t))));
    assert.equal(carreraTarget(sample(), 99), null);
    assert.equal(isCarreraTarget({ ...t, seasons: [] }), false);
    assert.equal(isCarreraTarget({ ...t, seasons: [{ ...t.seasons[0], season: "Career" }] }), false);
    assert.equal(isCarreraTarget({ ...t, profile: { ...t.profile, honours: undefined } }), false);
  });

  it("pistas: posición y altura, país, draft, palmarés e iniciales", () => {
    const profile = { pos: "F-C", cm: 211, country: "USA", draftYear: 2003, draftNumber: 1, honours: { champion: 4, mvp: 4, allstar: 21 }, initials: "L. J." };
    assert.deepEqual(CLUE_ORDER, ["body", "country", "draft", "honours", "initials"]);
    assert.equal(clueText("body", profile), "Alero-pívot · 2,11 m");
    assert.equal(clueText("country", profile), "EE. UU.");
    assert.equal(clueText("draft", profile), "N.º 1 del draft de 2003");
    assert.equal(clueText("honours", profile), "4 anillos · 4 MVP · 21 veces All-Star");
    assert.equal(clueText("initials", profile), "L. J.");
    assert.equal(clueText("draft", { ...profile, draftNumber: null }), "Draft de 2003");
    assert.equal(clueText("draft", { ...profile, draftYear: null, draftNumber: null }), "No salió elegido en el draft");
    assert.equal(clueText("honours", { ...profile, honours: { champion: 1, mvp: 0, allstar: 1 } }), "1 anillo · 1 vez All-Star");
    assert.equal(clueText("honours", { ...profile, honours: NONE }), "Sin anillos, MVP ni All-Star");
    assert.equal(clueText("body", { ...profile, pos: null, cm: null }), "–");
    assert.equal(positionName("G"), "Exterior");
    assert.equal(positionName("G-F"), "Exterior-alero");
    assert.equal(positionName(null), null);

    assert.equal(initialsOf("LeBron James"), "L. J.");
    assert.equal(initialsOf("Shai Gilgeous-Alexander"), "S. G.-A.");
    assert.equal(initialsOf("Jimmy Butler III"), "J. B.");
    assert.equal(initialsOf("Jaren Jackson Jr."), "J. J.");
    assert.equal(initialsOf("Shaquille O'Neal"), "S. O.");
    assert.equal(initialsOf("Nikola Jokić"), "N. J.");
    assert.equal(initialsOf("Ángel  Delgado"), "Á. D.");
  });

  it("palmarés desde player_awards: solo anillos, MVP y All-Star", () => {
    const honours = honoursOf([
      { player_id: 1, award_name: "NBA Champion" },
      { player_id: 1, award_name: "NBA Champion" },
      { player_id: 1, award_name: "NBA Most Valuable Player" },
      { player_id: 1, award_name: "NBA All-Star" },
      { player_id: 1, award_name: "All-NBA 1st Team" },
      { player_id: 2, award_name: "NBA Finals Most Valuable Player" },
    ]);
    assert.deepEqual(honours.get(1), { champion: 2, mvp: 1, allstar: 1 });
    assert.equal(honours.get(2), undefined);
  });

  it("partida: lo que sale del servidor no lleva equipos, pistas ni nombre mientras se juega", () => {
    const view = viewCarrera(play([]), photo());
    assert.equal(view.seasons?.length, 7);
    assert.deepEqual(Object.keys(view.seasons![0]).sort(), ["age", "ast", "gp", "pts", "reb", "season"]);
    assert.equal(view.teams, null);
    assert.deepEqual(view.clues, []);
    assert.equal(view.left, MAX_MOVES);
    assert.equal(view.answer, null);
    assert.ok(!JSON.stringify(view).includes("Jugador 1\""));
  });

  it("cada fallo destapa una pista; acertar suma 1 y trae al siguiente sin pistas ni equipos", () => {
    const two = viewCarrera(play([2, 3]), photo());
    assert.deepEqual(two.clues.map((c) => c.key), ["body", "country"]);
    assert.equal(two.left, MAX_MOVES - 2);
    const next = viewCarrera(play([2, 1]), photo());
    assert.equal(next.score, 1);
    assert.equal(next.previous?.id, 1);
    assert.equal(next.seasons?.length, 12);
    assert.deepEqual(next.clues, []);
    assert.deepEqual(next.guesses, []);
    assert.equal(next.teams, null);
    assert.equal(next.left, MAX_MOVES);
  });

  it("ver los equipos gasta una jugada, una vez por jugador y nunca la última; solo el primero y el último", () => {
    const run = play([TEAMS_MOVE]);
    const view = viewCarrera(run, photo());
    assert.equal(view.withTeams, true);
    assert.equal(view.left, MAX_MOVES - 1);
    assert.equal(view.teams?.length, 7);
    assert.deepEqual(view.teams?.[0], [{ id: 1, abbr: "OKC", gp: null }]);
    assert.deepEqual(view.teams?.[6], [{ id: 1, abbr: "OKC", gp: null }]);
    assert.deepEqual(view.teams?.slice(1, 6), [null, null, null, null, null], "las temporadas de en medio siguen ocultas");
    assert.deepEqual(view.clues, [], "ver los equipos no destapa pistas");
    assert.deepEqual(playCarrera(run, photo(), 1, TEAMS_MOVE, null), { error: "repeated" });
    assert.deepEqual(playCarrera(play([2, 3, 4, 5, 6]), photo(), 5, TEAMS_MOVE, null), { error: "last-move" });
    // Con el siguiente jugador, otra vez sin equipos
    assert.equal(viewCarrera(play([TEAMS_MOVE, 1]), photo()).teams, null);
  });

  it("seis jugadas sin acertar acaban la partida: el jugador, sus equipos y todas las pistas", () => {
    const view = viewCarrera(play([TEAMS_MOVE, 2, 3, 4, 5, 6]), photo());
    assert.equal(view.finished, true);
    assert.equal(view.score, 0);
    assert.equal(view.answer?.id, 1);
    assert.equal(view.clues.length, CLUE_ORDER.length);
    assert.equal(view.teams?.length, 7);
    assert.ok(view.teams?.every((t) => t !== null && t.length > 0), "al perder, todos");
  });

  it("primer y último equipo: el primero de su primera temporada y el último de la última, nada de en medio", () => {
    const sea = { id: 9, abbr: "SEA", gp: 70 };
    const okc = { id: 1, abbr: "OKC", gp: null };
    const gsw = { id: 2, abbr: "GSW", gp: 20 };
    const phx = { id: 3, abbr: "PHX", gp: 30 };
    const hou = { id: 4, abbr: "HOU", gp: null };
    // Empieza en SEA y le traspasan en su primera temporada; acaba en HOU tras un traspaso en la última
    assert.deepEqual(teamEnds([{ teams: [sea, okc] }, { teams: [gsw] }, { teams: [phx, hou] }]), [[sea], null, [hou]]);
    // Sin equipo conocido en las puntas: la temporada más cercana que lo tenga
    assert.deepEqual(teamEnds([{ teams: [] }, { teams: [okc] }, { teams: [gsw] }, { teams: [] }]), [null, [okc], [gsw], null]);
    // Toda la carrera en un equipo: el mismo en las dos puntas
    assert.deepEqual(teamEnds([{ teams: [okc] }, { teams: [okc] }]), [[okc], [okc]]);
    // Una sola temporada con datos y traspaso: los dos
    assert.deepEqual(teamEnds([{ teams: [] }, { teams: [gsw, phx] }]), [null, [gsw, phx]]);
    assert.deepEqual(teamEnds([{ teams: [] }]), [null]);
  });

  it("sin más jugadores que sacar, se acaba con la racha entera", () => {
    const view = viewCarrera(play([1, 2, 3]), photo());
    assert.equal(view.finished, true);
    assert.equal(view.score, 3);
    assert.equal(view.seasons, null);
    assert.equal(view.answer, null);
  });

  it("el servidor manda: reenviar devuelve lo que contó, y ni repetidos ni desconocidos gastan jugada", () => {
    const p = photo();
    const run = play([2]);
    const again = playCarrera(run, p, 0, 3, null);
    assert.ok(!("error" in again) && !again.changed && again.state.answers[0] === 2);
    assert.deepEqual(playCarrera(run, p, 1, 2, null), { error: "repeated" });
    assert.deepEqual(playCarrera(run, p, 1, 999, null), { error: "unknown-player" });
    assert.deepEqual(playCarrera(run, p, 3, 3, null), { error: "out-of-order" });
    assert.deepEqual(playCarrera(play([1, 2, 3]), p, 3, 3, null), { error: "out-of-order" }, "acabada");
  });

  it("partida guardada: se valida su forma", () => {
    assert.ok(isCarreraRun(JSON.parse(JSON.stringify(play([TEAMS_MOVE, 2, 1])))));
    assert.equal(isCarreraRun({ ...play([]), answers: ["x"] }), false);
    assert.equal(isCarreraRun({ ...play([]), current: { id: 1 } }), false);
    assert.equal(isCarreraRun(null), false);
  });
});
