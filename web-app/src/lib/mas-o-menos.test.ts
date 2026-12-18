// Tests de ¿Más o menos? (Tarea 8.2; racha del modo libre, 8B.2). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  ANSWER_MS,
  answerStreak,
  buildPool,
  correctChoice,
  formatSeconds,
  formatValue,
  GRACE_MS,
  hitsOf,
  isFinished,
  isStreakRun,
  levelOf,
  newStreak,
  questionText,
  resumeStreak,
  REVEAL_MS,
  seededRng,
  streakQuestion,
  streakSlot,
  viewStreak,
  type Category,
  type PoolRow,
  type StreakRun,
  type TeamTag,
} from "./mas-o-menos.ts";

const TEAM: TeamTag = { abbr: "LAL", color: "#552583", accent: "#fdb927" };
const TEAMS = new Map([[1, TEAM]]);

/** Jugador de rotación con cifras repartidas (como una liga de verdad, de suplente a estrella). */
function row(i: number, overrides: Partial<PoolRow> = {}): PoolRow {
  const gp = 18;
  const k = (i * 37) % 200; // orden revuelto
  return {
    id: 1000 + i,
    name: `Jugador ${i}`,
    teamId: 1,
    salary: 2_000_000 + k * 280_000,
    salaryStatus: "confirmed",
    overall: 50 + (k % 45),
    totals: { gp, min: gp * (18 + (k % 18)), pts: gp * (4 + (k % 26)), reb: gp * (1.5 + (k % 10)), ast: gp * (0.8 + (k % 8)) },
    ...overrides,
  };
}

const ROWS = Array.from({ length: 200 }, (_, i) => row(i));
const POOL = buildPool(ROWS, TEAMS, "2026-27");

describe("levelOf · diferencias mínimas y dificultad", () => {
  it("salarios: por proporción; más cerca de 1,25 veces no se pregunta", () => {
    assert.equal(levelOf("salario", 10e6, 12e6), null);
    assert.equal(levelOf("salario", 13e6, 10e6), "dificil");
    assert.equal(levelOf("salario", 10e6, 20e6), "media");
    assert.equal(levelOf("salario", 31e6, 10e6), "facil");
  });

  it("media y promedios: por diferencia", () => {
    assert.equal(levelOf("media", 70, 72), null);
    assert.equal(levelOf("media", 70, 74), "dificil");
    assert.equal(levelOf("media", 80, 70), "media");
    assert.equal(levelOf("media", 70, 85), "facil");
    assert.equal(levelOf("puntos", 12.1, 13.9), null);
    assert.equal(levelOf("puntos", 12.1, 14.1), "dificil");
    assert.equal(levelOf("rebotes", 4.3, 5.2), null);
    assert.equal(levelOf("asistencias", 2.1, 6.1), "facil");
  });

  it("sin errores de coma flotante en el límite", () => {
    assert.equal(levelOf("rebotes", 0.1 + 0.2, 1.3), "dificil");
  });
});

describe("buildPool · solo la rotación y solo cifras exactas", () => {
  it("fuera los que no tienen equipo, los de pocos minutos y los de pocos partidos", () => {
    const pool = buildPool(
      [row(1), row(2, { teamId: null }), row(3, { totals: { gp: 18, min: 18 * 12, pts: 50, reb: 20, ast: 10 } }), row(4, { totals: { gp: 2, min: 70, pts: 40, reb: 10, ast: 5 } })],
      TEAMS,
      "2026-27"
    );
    assert.deepEqual(pool.players.map((p) => p.id), [1001]);
  });

  it("salario solo de contratos confirmados con cifra (ni pendientes ni aproximados)", () => {
    const pool = buildPool([row(1), row(2, { salaryStatus: "approx" }), row(3, { salaryStatus: "pending", salary: null }), row(5, { salary: null })], TEAMS, "2026-27");
    assert.deepEqual(
      pool.players.map((p) => p.values.salario !== undefined),
      [true, false, false, false]
    );
  });

  it("promedios por partido con un decimal y media entera", () => {
    const [p] = buildPool([row(0, { overall: 71.6, totals: { gp: 3, min: 90, pts: 50, reb: 20, ast: 10 } })], TEAMS, "2026-27").players;
    assert.deepEqual(p.values, { salario: 2_000_000, media: 72, puntos: 16.7, rebotes: 6.7, asistencias: 3.3 });
  });

  it("al empezar la temporada basta con menos partidos", () => {
    const early = [row(1, { totals: { gp: 2, min: 60, pts: 30, reb: 10, ast: 4 } }), row(2, { totals: { gp: 1, min: 25, pts: 10, reb: 5, ast: 1 } })];
    assert.equal(buildPool(early, TEAMS, "2026-27").players.length, 2);
  });
});

describe("streakQuestion · igual de difícil para todos", () => {
  /** Una racha entera de preguntas, como las va haciendo el servidor. */
  function questions(seed: number, n = 14) {
    const rng = seededRng(seed);
    const used = new Set<number>();
    return Array.from({ length: n }, (_, i) => {
      const q = streakQuestion(POOL, i, used, rng)!;
      used.add(q.a.id);
      used.add(q.b.id);
      return q;
    });
  }

  it("3 fáciles, 7 medias y después difíciles, con las categorías en el mismo orden", () => {
    assert.deepEqual(
      Array.from({ length: 12 }, (_, i) => streakSlot(i).level),
      ["facil", "facil", "facil", "media", "media", "media", "media", "media", "media", "media", "dificil", "dificil"]
    );
    questions(7).forEach((q, i) => {
      assert.equal(q.category, streakSlot(i).category);
      assert.equal(q.level, streakSlot(i).level);
      assert.equal(levelOf(q.category, q.a.value, q.b.value), q.level);
    });
    assert.equal(streakSlot(0).category, streakSlot(10).category, "la rotación se repite cada diez");
  });

  it("ningún jugador se repite en una partida mientras queden", () => {
    const ids = questions(7).flatMap((q) => [q.a.id, q.b.id]);
    assert.equal(new Set(ids).size, ids.length);
  });

  it("preguntas distintas en cada partida; la misma semilla da las mismas", () => {
    assert.deepEqual(questions(7), questions(7));
    assert.notDeepEqual(questions(8).map((q) => [q.a.id, q.b.id]), questions(7).map((q) => [q.a.id, q.b.id]));
  });

  it("«más» y «menos» salen parecido: contestar siempre lo mismo no sirve", () => {
    let mas = 0;
    let total = 0;
    for (let seed = 1; seed <= 40; seed++) {
      for (const q of questions(seed, 10)) {
        total++;
        if (correctChoice(q) === "mas") mas++;
      }
    }
    assert.ok(mas / total > 0.4 && mas / total < 0.6, `${mas} de ${total}`);
  });

  it("si una categoría no da (sin salarios), otra con la misma dificultad", () => {
    const pool = buildPool(ROWS.map((r) => ({ ...r, salaryStatus: "pending" as const, salary: null })), TEAMS, "2026-27");
    const q = streakQuestion(pool, 0, new Set(), seededRng(3))!;
    assert.notEqual(q.category, "salario");
    assert.equal(q.level, "facil");
  });

  it("sin jugadores suficientes, ninguna (nunca preguntas injustas)", () => {
    assert.equal(streakQuestion(buildPool(ROWS.slice(0, 1), TEAMS, "2026-27"), 0, new Set(), seededRng(1)), null);
  });
});

describe("answerStreak · racha hasta el primer fallo, todo en el servidor", () => {
  const T0 = Date.parse("2026-12-18T19:00:00Z");
  const rng = seededRng(11);
  const next = (run: StreakRun) => streakQuestion(POOL, run.answers.length + 1, new Set(run.used), rng);
  const start = newStreak(streakQuestion(POOL, 0, new Set(), seededRng(5))!, "2026-12-18", T0);
  const right = (run: StreakRun) => correctChoice(run.current!);
  const wrong = (run: StreakRun) => (right(run) === "mas" ? "menos" : "mas");

  it("la pregunta que llega al cliente no lleva la cifra del segundo", () => {
    const asked = viewStreak(start).question!;
    assert.equal(asked.index, 0);
    assert.equal("value" in asked.b, false);
    assert.equal(typeof asked.a.value, "number");
    assert.equal(JSON.stringify(viewStreak(start)).includes(String(start.current!.b.value)), start.current!.a.value === start.current!.b.value);
  });

  it("acertar trae la siguiente, cuyo reloj empieza tras enseñar la cifra; fallar acaba la racha", () => {
    const first = answerStreak(start, 0, right(start), T0 + 2_000, next(start))!;
    assert.equal(first.outcome.last?.hit, true);
    assert.equal(first.outcome.last?.value, start.current!.b.value);
    assert.equal(first.outcome.question?.index, 1);
    assert.equal(first.outcome.hits, 1);
    assert.equal(first.state.askedAt, T0 + 2_000 + REVEAL_MS);
    const second = answerStreak(first.state, 1, wrong(first.state), first.state.askedAt + 4_000, next(first.state))!;
    assert.equal(second.outcome.last?.hit, false);
    assert.equal(second.outcome.finished, true);
    assert.equal(second.outcome.question, null);
    assert.equal(second.outcome.hits, 1);
    assert.equal(second.outcome.ms, 2_000 + 4_000);
    assert.equal(answerStreak(second.state, 2, "mas", T0 + 60_000, null), null, "acabada, no hay más preguntas");
  });

  it("fuera de tiempo es fallo aunque acierte; sin respuesta (null), fallo", () => {
    const late = answerStreak(start, 0, right(start), T0 + ANSWER_MS + GRACE_MS + 1, next(start))!;
    assert.equal(late.outcome.last?.late, true);
    assert.equal(late.outcome.finished, true);
    assert.equal(late.state.answers[0].ms, ANSWER_MS);
    assert.equal(answerStreak(start, 0, right(start), T0 + ANSWER_MS + GRACE_MS, next(start))!.outcome.finished, false);
    assert.equal(answerStreak(start, 0, null, T0 + ANSWER_MS, next(start))!.outcome.finished, true);
  });

  it("una pregunta ya contestada no se puede repetir ni cambiar", () => {
    const first = answerStreak(start, 0, wrong(start), T0 + 1_000, next(start))!;
    const retry = answerStreak(first.state, 0, right(start), T0 + 1_500, next(start))!;
    assert.equal(retry.changed, false);
    assert.equal(retry.state, first.state);
    assert.equal(retry.outcome.last?.hit, false);
    assert.equal(retry.outcome.last?.choice, wrong(start));
  });

  it("no se puede saltar a una pregunta que no ha llegado", () => {
    assert.equal(answerStreak(start, 1, "mas", T0 + 1_000, null), null);
    assert.equal(answerStreak(start, -1, "mas", T0 + 1_000, null), null);
    assert.equal(answerStreak(start, 0.5, "mas", T0 + 1_000, null), null);
  });

  it("sin pregunta siguiente (no quedan jugadores) acaba con el acierto contado", () => {
    const done = answerStreak(start, 0, right(start), T0 + 1_000, null)!;
    assert.equal(done.outcome.finished, true);
    assert.equal(done.outcome.hits, 1);
  });

  it("racha larga: dificultad de la tabla y sin repetir jugadores", () => {
    let run = start;
    for (let i = 0; i < 12; i++) run = answerStreak(run, i, right(run), run.askedAt + 1_000, next(run))!.state;
    assert.equal(hitsOf(run), 12);
    assert.equal(run.current?.level, "dificil");
    assert.equal(new Set(run.used).size, run.used.length);
  });

  it("seguir una partida cortada: la pregunta que estaba en pantalla es fallo y acaba la racha", () => {
    const first = answerStreak(start, 0, right(start), T0 + 2_000, next(start))!.state;
    const back = first.askedAt + 5 * 60_000;
    const resumed = resumeStreak(first, back);
    assert.equal(resumed.changed, true);
    assert.equal(isFinished(resumed.state), true);
    assert.equal(hitsOf(resumed.state), 1);
    // Aunque vuelva al momento: verla, salir y volver nunca da otra oportunidad
    assert.equal(isFinished(resumeStreak(first, first.askedAt + 1).state), true);
    // En la pausa entre preguntas (aún no se veía), nada cambia; acabada, tampoco
    assert.equal(resumeStreak(first, first.askedAt - 100).changed, false);
    assert.equal(resumeStreak(resumed.state, back + 60_000).changed, false);
  });
});

describe("isStreakRun", () => {
  it("acepta una partida y rechaza lo que no lo es", () => {
    const run = newStreak(streakQuestion(POOL, 0, new Set(), seededRng(2))!, "2026-12-18", 0);
    assert.equal(isStreakRun(JSON.parse(JSON.stringify(run))), true);
    assert.equal(isStreakRun(null), false);
    assert.equal(isStreakRun({ ...run, v: 1 }), false);
    assert.equal(isStreakRun({ ...run, current: { ...run.current, category: "triples" } }), false);
    assert.equal(isStreakRun({ ...run, used: ["x"] }), false);
  });
});

describe("formatos", () => {
  it("salario en millones, media entera, promedios con un decimal", () => {
    const cases: [Category, number, string][] = [
      ["salario", 18_400_000, "18,4 M$"],
      ["salario", 2_296_274, "2,3 M$"],
      ["media", 84, "84"],
      ["puntos", 24.6, "24,6"],
      ["rebotes", 5, "5,0"],
    ];
    for (const [category, value, text] of cases) assert.equal(formatValue(category, value), text);
    assert.equal(formatSeconds(52_430), "52,4 s");
  });

  it("la pregunta, con apellidos (y nombres enteros si se apellidan igual)", () => {
    const aldama = { name: "Santi Aldama" };
    assert.equal(questionText("salario", aldama, { name: "Austin Reaves" }), "¿Reaves cobra más o menos que Aldama?");
    assert.equal(questionText("puntos", aldama, { name: "Michael Porter Jr." }), "¿Porter Jr. promedia más o menos puntos que Aldama?");
    assert.equal(questionText("media", { name: "Jalen Williams" }, { name: "Jaylin Williams" }), "¿Jaylin Williams tiene más o menos media que Jalen Williams?");
    assert.equal(questionText("rebotes", aldama, { name: "Nenê" }), "¿Nenê promedia más o menos rebotes que Aldama?");
  });
});
