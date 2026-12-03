// Tests del 3×3 (Tarea 8.10). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { seededRng } from "./adivina.ts";
import {
  ACHIEVEMENTS,
  buildPuzzle,
  canFill,
  cellIndex,
  cellQuestion,
  CELLS,
  FRANCHISES,
  guessRun,
  HIT_POINTS,
  isCuadriculaRun,
  isDayPuzzle,
  isKnown,
  JEWEL_SHARE,
  MAX_JEWELS,
  MAX_POINTS,
  MIN_ANSWERS,
  MIN_KNOWN,
  newRun,
  PRIOR_WEIGHT,
  publicPuzzle,
  runScore,
  shareOf,
  shareRows,
  shareText,
  viewRun,
  withCurrentTeams,
  yearsText,
  type CellCounts,
  type DayPuzzle,
  type Facts,
  type GridPlayer,
  type Header,
} from "./cuadricula.ts";
import { CHALLENGES } from "./games.ts";

const DAY = "2026-12-02";
const LAL = 1610612747;
const BOS = 1610612738;

const facts = (over: Partial<Facts> = {}): Facts => ({
  f: [LAL],
  a: {},
  b: {},
  t: { gp: 100, pts: 1_000, reb: 300, ast: 200, fg3m: 50, seasons: 3 },
  d: [2000, 1, 15],
  c: "USA",
  u: "Duke",
  p: "G",
  ...over,
});

/** Una liga de mentira: 1.500 jugadores con 1-4 franquicias y premios al azar (siempre la misma). */
function league(): GridPlayer[] {
  const rng = seededRng(42);
  const players: GridPlayer[] = [];
  for (let id = 1; id <= 1_500; id++) {
    const teams = new Set<number>();
    const n = 1 + Math.floor(rng() * 4);
    while (teams.size < n) teams.add(FRANCHISES[Math.floor(rng() * FRANCHISES.length)].id);
    const star = rng() < 0.15;
    const pts = Math.floor(rng() * (star ? 30_000 : 9_000));
    const a: Facts["a"] = {};
    if (star) a.as = 1 + Math.floor(rng() * 8);
    if (star && rng() < 0.15) a.mvp = 1;
    if (rng() < 0.12) a.champ = 1;
    if (rng() < 0.1) a.allnba = 2;
    if (rng() < 0.1) a.alldef = 1;
    if (rng() < 0.08) a.allrookie = 1;
    const from = 1950 + Math.floor(rng() * 70);
    players.push({
      id,
      name: `Jugador ${id}`,
      from,
      to: from + 1 + Math.floor(rng() * 15),
      facts: facts({
        f: [...teams].sort((x, y) => x - y),
        a,
        b: { pts: Math.round(rng() * 32 * 10) / 10, reb: Math.round(rng() * 14 * 10) / 10, ast: Math.round(rng() * 11 * 10) / 10, blk: Math.round(rng() * 3 * 10) / 10, stl: Math.round(rng() * 2.6 * 10) / 10 },
        t: { gp: Math.floor(rng() * 1_300), pts, reb: 0, ast: 0, fg3m: Math.floor(rng() * 1_500), seasons: 1 + Math.floor(rng() * 18) },
        d: rng() < 0.15 ? null : [from, 1 + Math.floor(rng() * 2), 1 + Math.floor(rng() * 30)],
        c: rng() < 0.2 ? "Spain" : "USA",
        p: rng() < 0.3 ? "C" : rng() < 0.5 ? "F" : "G",
      }),
    });
  }
  return players;
}

const LEAGUE = league();
const BY_ID = new Map(LEAGUE.map((p) => [p.id, p]));

function fits(header: Header, p: GridPlayer): boolean {
  if (header.kind === "team") return p.facts.f.includes(header.id);
  return ACHIEVEMENTS.find((a) => a.id === header.id)!.test(p.facts);
}

function puzzle(day = DAY, seed = 7): DayPuzzle {
  const p = buildPuzzle(LEAGUE, day, seededRng(seed));
  assert.ok(p, "hay tablero");
  return p;
}

/** Un jugador que vale en la casilla y aún no se ha puesto. */
const answerFor = (p: DayPuzzle, cell: number, used: ReadonlySet<number> = new Set()) => p.cells[cell].ids.find((id) => !used.has(id))!;

/** Uno que existe pero no vale en la casilla. */
const wrongFor = (p: DayPuzzle, cell: number) => LEAGUE.find((x) => !p.cells[cell].ids.includes(x.id))!.id;

function play(p: DayPuzzle, moves: [cell: number, player: number][], counts?: CellCounts) {
  let run = newRun(p);
  for (const [cell, player] of moves) {
    const r = guessRun(run, p, run.answers.length, cell, player, counts);
    assert.ok(!("error" in r), `jugada ${cell}:${player}`);
    run = r.state;
  }
  return run;
}

describe("3×3 · tablero del día", () => {
  it("arriba tres franquicias; cada casilla con sus respuestas, todas correctas y de jugadores que existen", () => {
    const p = puzzle();
    assert.ok(isDayPuzzle(p));
    assert.equal(p.cols.length, 3);
    assert.ok(p.cols.every((h) => h.kind === "team"));
    const headers = [...p.rows, ...p.cols].map((h) => `${h.kind}:${h.id}`);
    assert.equal(new Set(headers).size, 6, "sin cabeceras repetidas");
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const cell = p.cells[cellIndex(r, c)];
        assert.ok(cell.ids.length >= MIN_ANSWERS);
        assert.ok(cell.ids.filter((id) => isKnown(BY_ID.get(id)!.facts)).length >= MIN_KNOWN);
        const expected = LEAGUE.filter((x) => fits(p.rows[r], x) && fits(p.cols[c], x)).map((x) => x.id);
        assert.deepEqual([...cell.ids].sort((a, b) => a - b), expected, "todas y solo las que cumplen las dos");
        assert.ok(Math.abs(cell.prior.reduce((s, w) => s + w, 0) - 1) < 0.001, "lo esperado suma 1");
      }
    }
    assert.ok(canFill(p.cells.map((c) => c.ids)));
    assert.equal(p.players.length, LEAGUE.length);
  });

  it("el mismo día y la misma semilla dan el mismo tablero; otra semilla, otro", () => {
    assert.deepEqual(puzzle(DAY, 7), puzzle(DAY, 7));
    assert.notDeepEqual(puzzle(DAY, 7).rows, puzzle(DAY, 8).rows);
  });

  it("los más conocidos se esperan más (su rareza sale más baja)", () => {
    const p = puzzle();
    for (const cell of p.cells) {
      for (let i = 1; i < cell.prior.length; i++) assert.ok(cell.prior[i - 1] >= cell.prior[i]);
    }
  });

  it("al cliente le llega el tablero y cuántas respuestas tiene cada casilla, nunca cuáles", () => {
    const p = puzzle();
    const pub = publicPuzzle(p);
    assert.deepEqual(Object.keys(pub).sort(), ["cols", "day", "players", "rows", "sizes"]);
    assert.deepEqual(pub.sizes, p.cells.map((c) => c.ids.length));
  });

  it("sin datos no hay tablero", () => {
    assert.equal(buildPuzzle([], DAY, seededRng(1)), null);
  });

  it("canFill: 9 casillas con jugadores distintos", () => {
    const nine = Array.from({ length: 9 }, (_, i) => [i + 1]);
    assert.ok(canFill(nine));
    assert.ok(!canFill([[1], [1], ...nine.slice(2)]), "dos casillas con el mismo único jugador");
    assert.ok(canFill([[1, 2], [1], ...nine.slice(2).map((c) => [c[0] + 10])]), "se recoloca");
  });

  it("la pregunta de cada casilla se entiende sola", () => {
    const lakers: Header = { kind: "team", id: LAL, abbr: "LAL", name: "Lakers", also: null };
    const celtics: Header = { kind: "team", id: BOS, abbr: "BOS", name: "Celtics", also: null };
    const mvp: Header = { kind: "logro", id: "mvp", label: "MVP", hint: "" };
    const heat: Header = { kind: "team", id: 1610612748, abbr: "MIA", name: "Heat", also: null };
    assert.equal(cellQuestion(lakers, celtics), "Jugó en los Lakers y en los Celtics");
    assert.equal(cellQuestion(mvp, lakers), "Jugó en los Lakers y fue MVP");
    assert.equal(cellQuestion(heat, mvp), "Jugó en el Heat y fue MVP");
  });

  it("la franquicia de hoy cuenta aunque aún no haya jugado con ella", () => {
    const p: GridPlayer = { id: 1, name: "X", from: 2020, to: 2027, facts: facts({ f: [LAL] }) };
    assert.deepEqual(withCurrentTeams([p], new Map([[1, BOS]]))[0].facts.f, [BOS, LAL].sort((a, b) => a - b));
    assert.equal(withCurrentTeams([p], new Map([[1, LAL]]))[0], p, "sin cambios, el mismo");
    assert.equal(withCurrentTeams([p], new Map([[1, 99]]))[0], p, "un id que no es una franquicia no cuenta");
  });

  it("logros: la temporada solo cuenta con el mínimo de partidos (eso ya viene en los datos) y el draft", () => {
    const test = (id: string, f: Facts) => ACHIEVEMENTS.find((a) => a.id === id)!.test(f);
    assert.ok(test("pick1", facts({ d: [2003, 1, 1] })));
    assert.ok(!test("pick1", facts({ d: null })));
    assert.ok(test("undrafted", facts({ d: null })));
    assert.ok(test("round2", facts({ d: [1990, 2, 40] })));
    assert.ok(test("ppg25", facts({ b: { pts: 25 } })));
    assert.ok(!test("ppg25", facts({ b: {} })));
    assert.ok(test("intl", facts({ c: "Spain" })));
    assert.ok(!test("intl", facts({ c: null })));
    assert.ok(test("oneteam", facts({ f: [LAL] })));
    assert.ok(!test("oneteam", facts({ f: [LAL, BOS] })));
    assert.ok(test("center", facts({ p: "F-C" })));
  });

  it("yearsText", () => {
    assert.equal(yearsText(1996, 2016), "1996-2016");
    assert.equal(yearsText(2026, 2027), "2026");
  });
});

describe("3×3 · rareza", () => {
  it("sin partidas, la rareza es la esperada; con muchas, la que se ve", () => {
    const answers = { ids: [1, 2], prior: [0.9, 0.1] };
    assert.equal(shareOf(answers, undefined, 1), 0.9);
    assert.equal(shareOf(answers, undefined, 3), 0, "uno que no vale");
    const many = new Map([[1, 1_000], [2, 9_000]]);
    assert.ok(Math.abs(shareOf(answers, many, 2) - 0.9) < 0.01);
    // La respuesta que se está dando también cuenta
    assert.equal(shareOf(answers, undefined, 2, 1), (1 + PRIOR_WEIGHT * 0.1) / (1 + PRIOR_WEIGHT));
  });

  it("shareText", () => {
    assert.equal(shareText(0.341), "34 %");
    assert.equal(shareText(0.004), "<1 %");
  });
});

describe("3×3 · partida", () => {
  it("10 puntos como mucho (Tarea 8.14), como cada reto de las ligas", () => {
    assert.equal(MAX_POINTS, 10);
    assert.equal(CHALLENGES.find((c) => c.id === "3x3")?.maxPoints, MAX_POINTS);
  });

  it("9 intentos, uno por casilla: acertar da 1 punto y fallar gasta la casilla", () => {
    const p = puzzle();
    let run = newRun(p);
    const hit = guessRun(run, p, 0, 0, answerFor(p, 0));
    assert.ok(!("error" in hit) && hit.changed);
    run = hit.state;
    assert.equal(run.answers[0].s !== null, true);
    const miss = guessRun(run, p, 1, 4, wrongFor(p, 4));
    assert.ok(!("error" in miss));
    run = miss.state;
    assert.equal(run.answers[1].s, null);
    assert.equal(runScore(run).hits, 1);
    assert.deepEqual(guessRun(run, p, 2, 4, answerFor(p, 4)), { error: "cell-done" }, "la casilla fallada ya no se juega");
    assert.deepEqual(guessRun(run, p, 2, 1, run.answers[0].p), { error: "repeated" }, "un jugador, una casilla");
    assert.deepEqual(guessRun(run, p, 2, 1, 999_999), { error: "unknown-player" });
    assert.deepEqual(guessRun(run, p, 2, 9, answerFor(p, 1)), { error: "bad-cell" });
    assert.deepEqual(guessRun(run, p, 5, 1, answerFor(p, 1)), { error: "out-of-order" });
    const again = guessRun(run, p, 0, 7, answerFor(p, 7));
    assert.ok(!("error" in again) && !again.changed, "reenviar un intento devuelve lo que contó");
    assert.equal(again.state, run);
  });

  it("acaba con las 9 casillas; puntos = 1 por acierto y 1 más por las 9 (las joyas ya no puntúan)", () => {
    const p = puzzle();
    const used = new Set<number>();
    const moves: [number, number][] = [];
    for (let cell = 0; cell < CELLS; cell++) {
      // Siempre el más conocido que quede: nunca joya
      const id = answerFor(p, cell, used);
      used.add(id);
      moves.push([cell, id]);
    }
    // Muchas partidas con otros: los elegidos son raros (joyas)
    const crowded: CellCounts = new Map(p.cells.map((c, cell) => [cell, new Map([[c.ids.at(-1)!, 0], [c.ids[0], 10_000]])]));
    const plain = play(p, moves);
    const s = runScore(plain);
    assert.equal(s.finished, true);
    assert.equal(s.hits, 9);
    assert.equal(s.points, 9 * HIT_POINTS + 1);
    // Respuestas que nadie pone: todas joyas, y los mismos puntos
    const rareMoves: [number, number][] = [];
    const rareUsed = new Set<number>();
    for (let cell = 0; cell < CELLS; cell++) {
      const id = [...p.cells[cell].ids].reverse().find((x) => !rareUsed.has(x))!;
      rareUsed.add(id);
      rareMoves.push([cell, id]);
    }
    const rare = play(p, rareMoves, crowded);
    assert.ok(rare.answers.filter((a) => a.s !== null && a.s < JEWEL_SHARE).length > MAX_JEWELS);
    assert.equal(runScore(rare).points, MAX_POINTS);
    const view = viewRun(rare, p, crowded);
    assert.equal(view.finished, true);
    assert.equal(view.summary?.points, MAX_POINTS);
    assert.ok(view.top && view.top.every((t) => t.length > 0 && t.length <= 3));
    assert.deepEqual(guessRun(rare, p, 9, 0, 1), { error: "out-of-order" }, "acabada no se juega más");
  });

  it("la rareza se congela al responder: lo que pongan después los demás no cambia los puntos", () => {
    const p = puzzle();
    const id = p.cells[0].ids.at(-1)!;
    const run = play(p, [[0, id]]);
    const frozen = run.answers[0].s;
    const later: CellCounts = new Map([[0, new Map([[id, 50_000]])]]);
    assert.equal(viewRun(run, p, later).cells[0]?.share, frozen);
  });

  it("no se ve nada de la solución hasta acabar", () => {
    const p = puzzle();
    const view = viewRun(play(p, [[0, answerFor(p, 0)]]), p);
    assert.equal(view.top, null);
    assert.equal(view.summary, null);
  });

  it("para compartir, tres filas de aciertos y fallos sin nombres", () => {
    const p = puzzle();
    const run = play(p, [[0, answerFor(p, 0)], [4, wrongFor(p, 4)]]);
    assert.deepEqual(shareRows(run), ["oxx", "xxx", "xxx"]);
  });

  it("isCuadriculaRun no se fía de lo que vuelve de la base de datos", () => {
    assert.ok(isCuadriculaRun({ v: 1, day: DAY, answers: [{ c: 0, p: 1, s: 0.2 }] }));
    assert.ok(!isCuadriculaRun({ v: 1, day: DAY, answers: [{ c: 9, p: 1, s: 0.2 }] }));
    assert.ok(!isCuadriculaRun({ v: 1, day: DAY, answers: [{ c: 0, p: 1, s: 2 }] }));
    assert.ok(!isCuadriculaRun(null));
  });
});
