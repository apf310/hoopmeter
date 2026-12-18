// Tests del 3×3 (Tarea 8.10; tablero al azar del modo libre, 8B.2). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { seededRng } from "./adivina.ts";
import {
  ACHIEVEMENTS,
  buildBoard,
  canFill,
  cellAnswersFor,
  cellHeaders,
  cellIndex,
  cellQuestion,
  CELLS,
  FRANCHISES,
  gridScore,
  guessGrid,
  isGridRun,
  isKnown,
  JEWEL_SHARE,
  MIN_ANSWERS,
  MIN_KNOWN,
  newGridRun,
  PAIR_PATTERN,
  pairKey,
  playerList,
  PRIOR_WEIGHT,
  shareOf,
  shareText,
  topAnswers,
  viewGrid,
  withCurrentTeams,
  yearsText,
  type Board,
  type Facts,
  type GridPlayer,
  type GridRun,
  type Header,
} from "./cuadricula.ts";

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

function board(seed = 7): Board {
  const b = buildBoard(LEAGUE, seededRng(seed));
  assert.ok(b, "hay tablero");
  return b;
}

/** Un jugador que vale en la casilla y aún no se ha puesto. */
const answerFor = (b: Board, cell: number, used: ReadonlySet<number> = new Set()) => b.cells[cell].ids.find((id) => !used.has(id))!;

/** Uno que existe pero no vale en la casilla. */
const wrongFor = (b: Board, cell: number) => LEAGUE.find((x) => !b.cells[cell].ids.includes(x.id))!.id;

/** Lo puesto para cada pareja (pareja → jugador → veces). */
type Counts = Map<string, Map<number, number>>;

function guess(run: GridRun, index: number, cell: number, player: number, counts?: Counts) {
  const [row, col] = cellHeaders(run, cell);
  return guessGrid(run, index, cell, BY_ID.get(player) ?? null, () => cellAnswersFor(LEAGUE, row, col), counts?.get(pairKey(row, col)));
}

function play(b: Board, moves: [cell: number, player: number][], counts?: Counts): GridRun {
  let run = newGridRun(DAY, b);
  for (const [cell, player] of moves) {
    const r = guess(run, run.answers.length, cell, player, counts);
    assert.ok(!("error" in r), `jugada ${cell}:${player}`);
    run = r.state;
  }
  return run;
}

describe("3×3 · tablero", () => {
  it("arriba tres franquicias; cada casilla con sus respuestas, todas correctas y de jugadores que existen", () => {
    const p = board();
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
  });

  it("la misma semilla da el mismo tablero; otra semilla, otro", () => {
    assert.deepEqual(board(7), board(7));
    assert.notDeepEqual(board(7).rows, board(8).rows);
  });

  it("las respuestas de una casilla se pueden rehacer al responder: las mismas que al hacer el tablero", () => {
    const p = board();
    const run = newGridRun(DAY, p);
    for (let cell = 0; cell < CELLS; cell++) {
      const [row, col] = cellHeaders(run, cell);
      assert.deepEqual(cellAnswersFor(LEAGUE, row, col), p.cells[cell]);
    }
    assert.deepEqual(run.sizes, p.cells.map((c) => c.ids.length));
  });

  it("la rareza se cuenta por pareja de criterios, sin orden", () => {
    const lal: Header = { kind: "team", id: LAL, abbr: "LAL", name: "Lakers", also: null };
    const bos: Header = { kind: "team", id: BOS, abbr: "BOS", name: "Celtics", also: null };
    const mvp: Header = { kind: "logro", id: "mvp", label: "MVP", hint: "" };
    assert.equal(pairKey(lal, bos), pairKey(bos, lal));
    assert.equal(pairKey(mvp, lal), `l:mvp|t:${LAL}`);
    for (const a of ACHIEVEMENTS) assert.match(pairKey({ kind: "logro", id: a.id, label: "", hint: "" }, lal), PAIR_PATTERN);
  });

  it("los más conocidos se esperan más (su rareza sale más baja)", () => {
    const p = board();
    for (const cell of p.cells) {
      for (let i = 1; i < cell.prior.length; i++) assert.ok(cell.prior[i - 1] >= cell.prior[i]);
    }
  });

  it("al buscador le llegan todos por orden alfabético, solo nombre y años", () => {
    const list = playerList(LEAGUE);
    assert.equal(list.length, LEAGUE.length);
    assert.equal(list[0].length, 4);
  });

  it("sin datos no hay tablero", () => {
    assert.equal(buildBoard([], seededRng(1)), null);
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
  it("9 intentos, uno por casilla: acertar cuenta y fallar gasta la casilla", () => {
    const p = board();
    let run = newGridRun(DAY, p);
    const hit = guess(run, 0, 0, answerFor(p, 0));
    assert.ok(!("error" in hit) && hit.changed);
    run = hit.state;
    assert.equal(run.answers[0].s !== null, true);
    const miss = guess(run, 1, 4, wrongFor(p, 4));
    assert.ok(!("error" in miss));
    run = miss.state;
    assert.equal(run.answers[1].s, null);
    assert.equal(gridScore(run).hits, 1);
    assert.deepEqual(guess(run, 2, 4, answerFor(p, 4)), { error: "cell-done" }, "la casilla fallada ya no se juega");
    assert.deepEqual(guess(run, 2, 1, run.answers[0].p), { error: "repeated" }, "un jugador, una casilla");
    assert.deepEqual(guess(run, 2, 1, 999_999), { error: "unknown-player" });
    assert.deepEqual(guess(run, 2, 9, answerFor(p, 1)), { error: "bad-cell" });
    assert.deepEqual(guess(run, 5, 1, answerFor(p, 1)), { error: "out-of-order" });
    const again = guess(run, 0, 7, answerFor(p, 7));
    assert.ok(!("error" in again) && !again.changed, "reenviar un intento no cambia nada");
    assert.equal(again.state, run);
  });

  it("acaba con las 9 casillas; cuentan los aciertos y, a igualdad, la menor rareza media", () => {
    const p = board();
    const used = new Set<number>();
    const moves: [number, number][] = [];
    for (let cell = 0; cell < CELLS; cell++) {
      // Siempre el más conocido que quede: lo más puesto
      const id = answerFor(p, cell, used);
      used.add(id);
      moves.push([cell, id]);
    }
    const plain = gridScore(play(p, moves));
    assert.equal(plain.finished, true);
    assert.equal(plain.hits, 9);
    // Respuestas que nadie pone, con mucha gente poniendo la más conocida: todas joyas y menos rareza
    const run = newGridRun(DAY, p);
    const crowded: Counts = new Map(
      p.cells.map((c, cell) => {
        const [row, col] = cellHeaders(run, cell);
        return [pairKey(row, col), new Map([[c.ids[0], 10_000]])];
      })
    );
    const rareMoves: [number, number][] = [];
    const rareUsed = new Set<number>();
    for (let cell = 0; cell < CELLS; cell++) {
      const id = [...p.cells[cell].ids].reverse().find((x) => !rareUsed.has(x))!;
      rareUsed.add(id);
      rareMoves.push([cell, id]);
    }
    const rareRun = play(p, rareMoves, crowded);
    const rare = gridScore(rareRun);
    assert.equal(rare.hits, 9);
    assert.ok(rare.jewels > 2);
    assert.ok(rare.rarity !== null && plain.rarity !== null && rare.rarity < plain.rarity, "menos rareza media = mejor");
    assert.ok(rareRun.answers.every((a) => a.s !== null && a.s < JEWEL_SHARE));
    assert.deepEqual(guess(rareRun, 9, 0, 1), { error: "out-of-order" }, "acabada no se juega más");
  });

  it("rareza media en % con un decimal; sin aciertos, null", () => {
    assert.deepEqual(gridScore({ answers: [{ c: 0, p: 1, s: 0.1 }, { c: 1, p: 2, s: 0.0255 }, { c: 2, p: 3, s: null }] }), {
      hits: 2,
      rarity: 6.3,
      jewels: 1,
      finished: false,
    });
    assert.equal(gridScore({ answers: [{ c: 0, p: 1, s: null }] }).rarity, null);
  });

  it("la rareza se congela al responder: lo que pongan después los demás no la cambia", () => {
    const p = board();
    const id = p.cells[0].ids.at(-1)!;
    const run = play(p, [[0, id]]);
    const frozen = run.answers[0].s;
    assert.equal(viewGrid(run, BY_ID).cells[0]?.share, frozen);
  });

  it("no se ve nada de la solución hasta acabar; al acabar, las más puestas de cada casilla", () => {
    const p = board();
    const run = play(p, [[0, answerFor(p, 0)]]);
    const top = p.cells.map((c) => topAnswers(c, undefined, new Map(LEAGUE.map((x) => [x.id, x.name]))));
    assert.equal(viewGrid(run, BY_ID, top).top, null);
    assert.ok(top.every((t) => t.length > 0 && t.length <= 3));
    const used = new Set<number>();
    const full = play(
      p,
      Array.from({ length: CELLS }, (_, cell): [number, number] => {
        const id = answerFor(p, cell, used);
        used.add(id);
        return [cell, id];
      })
    );
    const view = viewGrid(full, BY_ID, top);
    assert.equal(view.finished, true);
    assert.equal(view.score, 9);
    assert.deepEqual(view.top, top);
  });

  it("isGridRun no se fía de lo que vuelve de la base de datos", () => {
    const run = play(board(), [[0, answerFor(board(), 0)]]);
    assert.ok(isGridRun(JSON.parse(JSON.stringify(run))));
    assert.ok(!isGridRun({ ...run, answers: [{ c: 9, p: 1, s: 0.2 }] }));
    assert.ok(!isGridRun({ ...run, answers: [{ c: 0, p: 1, s: 2 }] }));
    assert.ok(!isGridRun({ ...run, rows: run.rows.slice(1) }));
    assert.ok(!isGridRun({ ...run, v: 1 }));
    assert.ok(!isGridRun(null));
  });
});
