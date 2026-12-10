// Tests del Reto y las ligas (Tareas 8.13 y 8.17). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { seededRng, type DayPuzzle as RadarPuzzle, type Suspect } from "./adivina.ts";
import { buildPuzzle as buildCarrera, seasonOf, type DayPuzzle as CarreraPuzzle, type PlayerRow, type SeasonRow } from "./carrera.ts";
import type { DayPuzzle as GridPuzzle, Header } from "./cuadricula.ts";
import type { Question, Side } from "./mas-o-menos.ts";
import {
  entryOfDay,
  GRID_CELLS,
  gridPoints,
  guessPoints,
  LAST_GUESS_POINTS,
  LIGAS,
  ligaChange,
  ligaIndexOf,
  ligaOf,
  LOCK_INDEX,
  MAS_QUESTIONS,
  masPoints,
  MAX_RETO_POINTS,
  MIN_HIT_POINTS,
  MIN_SCORING_HITS,
  minGamesFor,
  puntosOf,
  RETO_GAME_INFO,
  RETO_GAMES,
  RETO_GUESSES,
  retoCandidates,
  retoGameOrder,
  retoSeason,
  retoShareText,
  SCALE_TEXT,
  seasonReset,
  storedPoints,
  type RetoGame,
  type RetoResult,
} from "./reto.ts";
import { isRetoDay, isRetoRun, newRetoRun, playReto, publicReto, resumeReto, viewReto, type RetoDay, type RetoMove, type RetoRun, type RetoView } from "./reto-game.ts";

describe("ligas", () => {
  it("8 ligas en orden, de Barrio a GOAT, con su resta (5, 5, 10, 10, 15, 15, 20, 20) y candado solo en Profesional", () => {
    assert.deepEqual(
      LIGAS.map((l) => l.name),
      ["Barrio", "Amateur", "Universidad", "Profesional", "All-Star", "MVP", "Leyenda", "GOAT"]
    );
    assert.deepEqual(
      LIGAS.map((l) => l.fail),
      [5, 5, 10, 10, 15, 15, 20, 20]
    );
    assert.equal(LIGAS[0].from, 0);
    for (let i = 1; i < LIGAS.length; i++) assert.ok(LIGAS[i].from > LIGAS[i - 1].from);
    assert.deepEqual(
      LIGAS.filter((l) => l.lock).map((l) => l.name),
      ["Profesional"]
    );
    assert.ok(Math.max(...LIGAS.map((l) => l.fail)) <= 20, "nunca resta más de 20 (decidido el 2-dic)");
  });

  it("la barra: mínimo de la liga, el de la siguiente y dónde va el balón", () => {
    assert.deepEqual(ligaOf(0), { liga: LIGAS[0], index: 0, next: LIGAS[1], min: 0, max: 30, progress: 0, toNext: 30 });
    const pro = ligaOf(375);
    assert.equal(pro.liga.name, "Profesional");
    assert.equal(pro.min, 250);
    assert.equal(pro.max, 500);
    assert.equal(pro.progress, 0.5);
    const goat = ligaOf(5_000);
    assert.equal(goat.liga.name, "GOAT");
    assert.equal(goat.max, null);
    assert.equal(goat.progress, 1);
    assert.equal(ligaOf(-10).liga.name, "Barrio");
    let last = 0;
    for (let p = 0; p <= 4_000; p += 7) {
      assert.ok(ligaIndexOf(p) >= last);
      last = ligaIndexOf(p);
    }
  });
});

describe("una escala para los cinco juegos (4-dic)", () => {
  it("adivinar un jugador: +20 a la primera y 2 menos por intento hasta +10; sin acertar, 0", () => {
    assert.deepEqual(
      Array.from({ length: RETO_GUESSES }, (_, i) => guessPoints(i + 1, true)),
      [20, 18, 16, 14, 12, 10]
    );
    assert.equal(guessPoints(RETO_GUESSES, true), LAST_GUESS_POINTS);
    assert.equal(guessPoints(3, false), 0);
    assert.equal(guessPoints(7, true), 0, "no hay 7.º intento");
    assert.equal(guessPoints(0, true), 0);
  });

  it("Carrera con sus equipos a la vista: la mitad (10 a 5), y sigue siendo un acierto", () => {
    assert.deepEqual(
      Array.from({ length: RETO_GUESSES }, (_, i) => guessPoints(i + 1, true, true)),
      [10, 9, 8, 7, 6, 5]
    );
    assert.equal(MIN_HIT_POINTS, 5);
  });

  it("¿Más o menos?: menos de 5 aciertos es fallo; 5 = +10 y 2 más por acierto hasta +20", () => {
    assert.deepEqual(
      Array.from({ length: MAS_QUESTIONS + 1 }, (_, hits) => masPoints(hits)),
      [0, 0, 0, 0, 0, 10, 12, 14, 16, 18, 20]
    );
  });

  it("3×3: menos de 5 casillas es fallo; 5 = +12 y 2 más por casilla hasta +20", () => {
    assert.deepEqual(
      Array.from({ length: GRID_CELLS + 1 }, (_, hits) => gridPoints(hits)),
      [0, 0, 0, 0, 0, 12, 14, 16, 18, 20]
    );
    assert.equal(MIN_SCORING_HITS, 5);
  });

  it("un acierto nunca da 0 ni más de 20; cuanto mejor, más", () => {
    const hits = [
      ...Array.from({ length: RETO_GUESSES }, (_, i) => guessPoints(i + 1, true)),
      ...Array.from({ length: RETO_GUESSES }, (_, i) => guessPoints(i + 1, true, true)),
      ...[5, 6, 7, 8, 9, 10].map(masPoints),
      ...[5, 6, 7, 8, 9].map(gridPoints),
    ];
    for (const p of hits) assert.ok(p >= MIN_HIT_POINTS && p <= MAX_RETO_POINTS && MIN_HIT_POINTS > 0, String(p));
    for (let a = 1; a < RETO_GUESSES; a++) assert.ok(guessPoints(a, true) > guessPoints(a + 1, true));
    for (let h = 5; h < MAS_QUESTIONS; h++) assert.ok(masPoints(h + 1) > masPoints(h));
    for (let h = 5; h < GRID_CELLS; h++) assert.ok(gridPoints(h + 1) > gridPoints(h));
    assert.equal(masPoints(MAS_QUESTIONS), MAX_RETO_POINTS);
    assert.equal(gridPoints(GRID_CELLS), MAX_RETO_POINTS);
  });

  it("la escala de cada juego, a la vista (texto)", () => {
    for (const game of RETO_GAMES) assert.ok(SCALE_TEXT[game].includes("+20"), game);
    assert.ok(SCALE_TEXT.carrera.includes("la mitad"));
  });
});

describe("el juego de cada día", () => {
  it("los cinco, cada uno con su nombre", () => {
    assert.deepEqual([...RETO_GAMES].sort(), ["3x3", "carrera", "mas-o-menos", "radar", "tiro"]);
    for (const game of RETO_GAMES) assert.ok(RETO_GAME_INFO[game].name.length > 0);
  });

  it("al azar, sin repetir el de ayer (va el último, solo por si no hay otro)", () => {
    const firsts = new Map<RetoGame, number>();
    for (let seed = 1; seed <= 400; seed++) {
      for (const previous of [null, ...RETO_GAMES]) {
        const order = retoGameOrder(seededRng(seed), previous);
        assert.deepEqual([...order].sort(), [...RETO_GAMES].sort(), "los cinco, una vez cada uno");
        if (previous) {
          assert.notEqual(order[0], previous);
          assert.equal(order.at(-1), previous);
        } else {
          firsts.set(order[0], (firsts.get(order[0]) ?? 0) + 1);
        }
      }
    }
    // Sin el de ayer, cualquiera puede salir primero (y más o menos lo mismo: 400 / 5 = 80)
    for (const game of RETO_GAMES) assert.ok((firsts.get(game) ?? 0) > 40, `${game}: ${firsts.get(game)}`);
  });

  it("la misma semilla da el mismo orden: todas las instancias eligen lo mismo", () => {
    assert.deepEqual(retoGameOrder(seededRng(9), "tiro"), retoGameOrder(seededRng(9), "tiro"));
  });
});

describe("quién puede salir por su radar o su mapa", () => {
  const rows = [
    { id: 1, media: 92, games: 30, shots: 500 },
    { id: 2, media: 70, games: 30, shots: 300 },
    { id: 3, media: 55, games: 12, shots: 60 },
    { id: 4, media: 50, games: 9, shots: 40 },
    { id: 5, media: null, games: 0, shots: 0 },
    { id: 6, media: 58, games: 25, shots: 20 },
  ];

  it("solo con media y 10 partidos o más; en el mapa, con tiros suficientes", () => {
    assert.deepEqual(retoCandidates(rows, "radar", new Set()).map((r) => r.id), [1, 2, 3, 6], "el de 9 partidos y el que no ha jugado, fuera");
    assert.deepEqual(retoCandidates(rows, "tiro", new Set()).map((r) => r.id), [1, 2, 3]);
  });

  it("sin repetir en 60 días; si ya han salido todos, entre todos", () => {
    assert.deepEqual(retoCandidates(rows, "tiro", new Set([1, 2])).map((r) => r.id), [3]);
    assert.deepEqual(retoCandidates(rows, "tiro", new Set([1, 2, 3])).map((r) => r.id), [1, 2, 3]);
  });

  it("al empezar la temporada, la mitad de los partidos del que más lleva (como mucho 10)", () => {
    assert.equal(minGamesFor(82), 10);
    assert.equal(minGamesFor(8), 4);
    assert.equal(minGamesFor(0), 1);
  });
});

describe("puntos", () => {
  const r = (day: string, points: number, game = "reto"): RetoResult => ({ day, game, points });

  it("acertar suma; fallar resta lo de la liga en la que estabas; nunca por debajo de 0", () => {
    const state = puntosOf([r("2026-12-01", 18), r("2026-12-02", 0), r("2026-12-03", 12), r("2026-12-04", 0), r("2026-12-05", 0)]);
    assert.deepEqual(
      state.entries.map((e) => e.delta),
      [18, -5, 12, -5, -5]
    );
    assert.equal(state.points, 15);
    assert.equal(puntosOf([r("2026-12-01", 0)]).points, 0);
  });

  it("Profesional tiene candado: al llegar, ya no se baja", () => {
    const results = [r("2026-12-01", 0), r("2026-12-02", 0)];
    const start = Array.from({ length: 13 }, (_, i) => r(`2026-11-${String(10 + i).padStart(2, "0")}`, 20)); // 260
    const state = puntosOf([...start, ...results]);
    assert.equal(LIGAS[LOCK_INDEX].name, "Profesional");
    assert.equal(state.points, 250, "260 − 10 = 250; y de ahí no baja");
    assert.equal(state.entries.at(-1)!.delta, 0);
  });

  it("subir y bajar de liga", () => {
    assert.equal(ligaChange({ before: 25, after: 40 }), 1);
    assert.equal(ligaChange({ before: 105, after: 95 }), -1);
    assert.equal(ligaChange({ before: 40, after: 50 }), 0);
  });

  it("solo el Reto, uno por día y nunca más de 20", () => {
    const state = puntosOf([r("2026-12-01", 18), r("2026-12-01", 20), r("2026-12-02", 40, "mas-o-menos"), r("2026-12-03", 45)]);
    assert.equal(state.points, 38);
    assert.equal(entryOfDay(state, "2026-12-02"), null);
  });

  it("cada 1 de octubre, dos ligas menos (al principio de la liga), nunca por debajo de Profesional si se tenía", () => {
    assert.equal(retoSeason("2027-09-30"), 2026);
    assert.equal(retoSeason("2027-10-01"), 2027);
    assert.equal(seasonReset(1_200), LIGAS[3].from, "MVP → Profesional");
    assert.equal(seasonReset(600), LIGAS[3].from, "All-Star → Profesional (no Universidad: candado)");
    assert.equal(seasonReset(120), 0, "Universidad → Barrio");
    assert.equal(seasonReset(3_500), LIGAS[5].from, "GOAT → MVP");
    const state = puntosOf([r("2027-09-30", 20), r("2027-10-01", 20)]);
    assert.equal(state.points, 20, "20 en Barrio → reinicio (Barrio) → +20");
    assert.equal(storedPoints(1_200, 2026, "2027-10-02"), 250);
    assert.equal(storedPoints(1_200, 2026, "2027-05-02"), 1_200);
  });
});

// ---------------------------------------------------------------------------------------------------------
// Las partidas de los cinco juegos

const DAY = "2026-12-07";

const suspect = (id: number, media: number): Suspect => ({ id, name: `Jugador ${id}`, teamId: 1610612747, team: "LAL", conf: "West", pos: "G", age: 25, cm: 196, media });
const radarPuzzle = (target: number): RadarPuzzle => ({
  v: 1,
  day: DAY,
  season: "2026-27",
  target,
  radar: { scoring: 70, shooting: 60, playmaking: 55, defense: 50, rebounding: 45, efficiency: 65 },
  suspects: [suspect(1, 85), suspect(2, 70), suspect(3, 52), suspect(4, 61), suspect(5, 77), suspect(6, 66), suspect(7, 48)],
});
const radarDay: RetoDay = { v: 2, day: DAY, target: 3, game: "radar", radar: radarPuzzle(3) };

function carreraPuzzle(): CarreraPuzzle {
  const player = (id: number, p: Partial<PlayerRow> = {}): PlayerRow => ({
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
  });
  const seasons = (playerId: number, count: number, from: number): SeasonRow[] =>
    Array.from({ length: count }, (_, i) => ({ playerId, season: seasonOf(from + i), teamId: 1, abbr: "OKC", teams: null, age: 20 + i, gp: 70, pts: 20, reb: 7, ast: 5 }));
  const ids = [1, 2, 3, 4, 5, 6, 7];
  const built = buildCarrera(
    { players: ids.map((id) => player(id)), seasons: ids.flatMap((id) => seasons(id, id === 1 ? 7 : 3, 2010)), honours: new Map(), teams: new Map([[1, { abbr: "OKC" }]]) },
    DAY,
    new Set(),
    seededRng(1)
  );
  assert.ok(built && built.target === 1, "solo el 1 tiene 5 temporadas o más");
  return built;
}

/** Un 3×3 hecho a mano: en la casilla `c` vale el jugador `100 + c`. */
function gridPuzzle(): GridPuzzle {
  const team = (id: number): Header => ({ kind: "team", id, abbr: `T${id}`, name: `Equipo ${id}`, also: null });
  return {
    v: 1,
    day: DAY,
    target: 0,
    rows: [team(1), team(2), team(3)],
    cols: [team(4), team(5), team(6)],
    cells: Array.from({ length: GRID_CELLS }, (_, c) => ({ ids: [100 + c], prior: [1] })),
    players: Array.from({ length: 20 }, (_, i) => [100 + i, `Histórico ${i}`, 1990, 2005] as [number, string, number, number]),
  };
}

/** 10 preguntas: en todas, el segundo jugador tiene más ("mas" acierta). */
function masQuestions(): Question[] {
  const side = (id: number, value: number): Side => ({ id, name: `Jugador ${id}`, teamId: 1610612747, team: { abbr: "LAL", color: "#552583", accent: "#fdb927" }, value });
  return Array.from({ length: MAS_QUESTIONS }, (_, i) => ({ category: "puntos", season: "2026-27", level: "media", a: side(i * 2 + 1, 10), b: side(i * 2 + 2, 20) }));
}

const days: Record<RetoGame, () => RetoDay> = {
  radar: () => radarDay,
  tiro: () => radarDay, // (el mapa de tiro juega igual que el radar: se prueba con `tiro-ciego.test.ts`)
  carrera: () => {
    const carrera = carreraPuzzle();
    return { v: 2, day: DAY, target: carrera.target, game: "carrera", carrera };
  },
  "3x3": () => ({ v: 2, day: DAY, target: 0, game: "3x3", grid: gridPuzzle() }),
  "mas-o-menos": () => ({ v: 2, day: DAY, target: 0, game: "mas-o-menos" }),
};

/** Juega una lista de jugadas y devuelve la última vista. */
function playAll(day: RetoDay, moves: RetoMove[], start = 0): { run: RetoRun; view: RetoView } {
  let run = newRetoRun(day, day.game === "mas-o-menos" ? { questions: masQuestions(), now: start } : undefined);
  let view = viewReto(run, day);
  moves.forEach((move, i) => {
    const result = playReto(run, day, i, move, { now: start + (i + 1) * 1_000 });
    assert.ok(!("error" in result), `jugada ${i + 1}: ${"error" in result ? result.error : ""}`);
    run = result.state;
    view = result.outcome;
  });
  return { run, view };
}

const guess = (player: number, cell: number | null = null): RetoMove => ({ kind: "guess", player, cell });
const answer = (choice: "mas" | "menos" | null): RetoMove => ({ kind: "answer", choice });

describe("las partidas del Reto", () => {
  it("radar: acertar a la 2.ª da +18 y los puntos de Adivina no salen", () => {
    const { view } = playAll(radarDay, [guess(1), guess(3)]);
    assert.equal(view.finished, true);
    assert.deepEqual(view.summary && { points: view.summary.points, attempts: view.summary.attempts, rows: view.summary.rows }, { points: 18, attempts: 2, rows: ["xo"] });
    assert.ok(!("summary" in view.board), "sin los puntos de antes");
  });

  it("radar: 6 fallos, 0 puntos (un fallo)", () => {
    const { view } = playAll(radarDay, [1, 2, 4, 5, 6, 7].map((id) => guess(id)));
    assert.equal(view.finished, true);
    assert.equal(view.solved, false);
    assert.equal(view.summary?.points, 0);
  });

  it("Carrera: sin equipos, la escala entera; con los equipos a la vista, la mitad (🟨 al compartir)", () => {
    const day = days.carrera();
    const plain = playAll(day, [guess(2), guess(1)]).view;
    assert.equal(plain.summary?.points, 18);
    const withTeams = playAll(day, [guess(2), { kind: "teams" }, guess(1)]).view;
    assert.equal(withTeams.summary?.points, 9, "acertado a la 2.ª con los equipos: 18 / 2");
    assert.equal(withTeams.summary?.withTeams, true);
    assert.deepEqual(withTeams.summary?.rows, ["xc"]);
  });

  it("3×3: con menos de 5 casillas, fallo; con 5, +12; con las 9, +20", () => {
    const day = days["3x3"]();
    const cells = (good: number) => Array.from({ length: GRID_CELLS }, (_, c) => guess(c < good ? 100 + c : 119 - c, c));
    const four = playAll(day, cells(4)).view;
    assert.deepEqual(four.summary && { points: four.summary.points, solved: four.summary.solved, hits: four.summary.hits }, { points: 0, solved: false, hits: 4 });
    assert.equal(playAll(day, cells(5)).view.summary?.points, 12);
    const all = playAll(day, cells(9)).view;
    assert.equal(all.summary?.points, 20);
    assert.ok(all.game === "3x3" && !("points" in all.board) && !("summary" in all.board), "sin los puntos del 3×3 de las ligas");
  });

  it("¿Más o menos?: 4 aciertos es fallo; 7 dan +14; la cifra escondida solo sale al responder", () => {
    const day = days["mas-o-menos"]();
    const fresh = playAll(day, []).view;
    assert.ok(fresh.game === "mas-o-menos" && fresh.board.question && !("value" in fresh.board.question.b), "sin la cifra del segundo");
    const four = playAll(day, [...Array(4).fill(answer("mas")), ...Array(6).fill(answer("menos"))]).view;
    assert.deepEqual(four.summary && { points: four.summary.points, solved: four.summary.solved }, { points: 0, solved: false });
    const seven = playAll(day, [...Array(7).fill(answer("mas")), ...Array(3).fill(answer(null))]).view;
    assert.equal(seven.summary?.points, 14);
    assert.ok(seven.game === "mas-o-menos" && seven.board.last?.value === 20 && seven.board.last.correct === "mas");
    assert.ok(seven.game === "mas-o-menos" && seven.board.marks === "oooooooxxx", "una marca por pregunta, para la tira de progreso");
  });

  it("¿Más o menos?: al seguir una partida cortada, la pregunta en pantalla cuenta como fallo", () => {
    const day = days["mas-o-menos"]();
    const { run } = playAll(day, [answer("mas"), answer("mas")]);
    const later = resumeReto(run, 60_000);
    assert.equal(later.changed, true);
    const view = viewReto(later.state, day);
    assert.ok(view.game === "mas-o-menos" && view.board.answered === 3 && view.board.hits === 2 && view.board.marks === "oox");
    assert.equal(resumeReto(playAll(radarDay, [guess(1)]).run, 60_000).changed, false, "en los demás, nada");
  });

  it("una jugada de otro juego no vale (ni gasta nada)", () => {
    const run = newRetoRun(radarDay);
    assert.deepEqual(playReto(run, radarDay, 0, answer("mas"), { now: 0 }), { error: "wrong-game" });
    assert.deepEqual(playReto(run, days["3x3"](), 0, guess(100, 0), { now: 0 }), { error: "wrong-game" });
    assert.deepEqual(playReto(newRetoRun(days["3x3"]()), days["3x3"](), 0, guess(100), { now: 0 }), { error: "bad-cell" });
  });

  it("la foto y la partida se comprueban al leerlas de la base de datos", () => {
    for (const game of RETO_GAMES) {
      const day = days[game]();
      assert.ok(isRetoDay(JSON.parse(JSON.stringify(day))), game);
      assert.ok(isRetoRun(JSON.parse(JSON.stringify(playAll(day, []).run))), game);
    }
    assert.ok(!isRetoDay({ ...radarDay, v: 1 }), "las fotos de antes (Tarea 8.13) se rehacen");
    assert.ok(!isRetoDay({ ...radarDay, target: 4 }), "el jugador de la foto es el de su radar");
  });

  it("lo que ve el cliente antes de jugar no dice quién es", () => {
    for (const game of ["radar", "carrera"] as const) {
      const pub = publicReto(days[game]());
      assert.ok(!("target" in pub) && !JSON.stringify(pub).includes('"target"'), game);
    }
    const carrera = publicReto(days.carrera());
    assert.ok(carrera.game === "carrera" && carrera.carrera.seasons.every((s) => !("teams" in s)), "la carrera, sin equipos");
  });
});

describe("compartir: los intentos, nunca los puntos ni el nombre", () => {
  const url = "https://hoopmeter.com/juegos";

  it("adivinar: los cuadros y en cuántos intentos", () => {
    const text = retoShareText({ day: DAY, game: "radar", rows: ["xxo"], solved: true, streakDays: 3, url });
    assert.ok(text.includes("🟥🟥🟩") && text.includes("Acertado en 3 intentos") && text.includes("Adivina el jugador"));
    for (const word of ["puntos", "+16", "Jugador"]) assert.ok(!text.includes(word), word);
    assert.ok(retoShareText({ day: DAY, game: "carrera", rows: ["xc"], solved: true, streakDays: 0, url }).includes("🟥🟨"));
    assert.ok(retoShareText({ day: DAY, game: "tiro", rows: ["xxxxxx"], solved: false, streakDays: 0, url }).includes("Sin acertar en 6"));
  });

  it("¿Más o menos? y 3×3: los cuadros y los aciertos", () => {
    const mas = retoShareText({ day: DAY, game: "mas-o-menos", rows: ["ooxooxooox"], solved: true, streakDays: 0, url });
    assert.ok(mas.includes("7 de 10") && !mas.includes("+14"));
    const grid = retoShareText({ day: DAY, game: "3x3", rows: ["oox", "xoo", "ooo"], solved: true, streakDays: 0, url });
    assert.ok(grid.includes("🟩🟩🟥\n🟥🟩🟩\n🟩🟩🟩") && grid.includes("7 de 9 casillas") && !grid.includes("+16"));
  });
});
