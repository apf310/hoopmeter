// Tests de La Porra (Tarea 8.8). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  applyPick,
  bandOf,
  closesText,
  isClosed,
  nextClose,
  nightSummary,
  outcomesVisible,
  parsePickRequest,
  percentages,
  pickPoints,
  porraCutoff,
  shares,
  toPorraDay,
  type PorraGame,
} from "./porra.ts";
import { getExcitementTone } from "./spoilers.ts";

const HOME = 1610612738;
const AWAY = 1610612752;

const game = (over: Partial<PorraGame> = {}): PorraGame => ({
  id: "0022600300",
  utc: "2026-12-01T00:30:00.000Z",
  home: HOME,
  away: AWAY,
  closed: false,
  mine: null,
  counts: null,
  outcome: null,
  ...over,
});

describe("franjas de la nota", () => {
  it("usa los mismos cortes que el color de la nota", () => {
    const tone = { alta: "high", media: "mid", baja: "low" } as const;
    for (const score of [1, 4.9, 5, 6.3, 7.9, 8, 9.4, 10]) assert.equal(tone[bandOf(score)!], getExcitementTone(score), String(score));
    assert.equal(bandOf(null), null);
    assert.equal(bandOf(Number.NaN), null);
  });
});

describe("puntos", () => {
  it("2 por el ganador y 1 por la franja, sin tope", () => {
    assert.deepEqual(pickPoints({ winner: HOME, band: "alta" }, { winner: HOME, band: "alta" }), { winner: true, band: true, points: 3 });
    assert.deepEqual(pickPoints({ winner: AWAY, band: "alta" }, { winner: HOME, band: "alta" }), { winner: false, band: true, points: 1 });
    assert.deepEqual(pickPoints({ winner: HOME, band: "baja" }, { winner: HOME, band: "media" }), { winner: true, band: false, points: 2 });
    // Una noche de 15 partidos acertados del todo vale 45
    const night = Array.from({ length: 15 }, (_, i) =>
      game({ id: `00226003${String(i).padStart(2, "0")}`, mine: { winner: HOME, band: "media" }, outcome: { winner: HOME, band: "media" } })
    );
    assert.equal(nightSummary(night).points, 45);
  });

  it("lo que no eligió o aún no se sabe no da ni quita", () => {
    assert.deepEqual(pickPoints({ winner: null, band: "media" }, { winner: HOME, band: "media" }), { winner: null, band: true, points: 1 });
    assert.deepEqual(pickPoints({ winner: HOME, band: "media" }, { winner: HOME, band: null }), { winner: true, band: null, points: 2 });
    assert.deepEqual(pickPoints({ winner: HOME, band: "media" }, null), { winner: null, band: null, points: 0 });
    assert.deepEqual(pickPoints(null, { winner: HOME, band: "media" }), { winner: null, band: null, points: 0 });
  });

  it("resume la noche: elegidos, sabidos y aciertos", () => {
    const summary = nightSummary([
      game({ mine: { winner: HOME, band: "alta" }, outcome: { winner: HOME, band: "alta" } }),
      game({ mine: { winner: HOME, band: "alta" }, outcome: { winner: AWAY, band: null } }),
      game({ mine: { winner: AWAY, band: null }, outcome: null }),
      game(),
    ]);
    assert.deepEqual(summary, { points: 3, winners: 1, bands: 1, picked: 3, settled: 1, games: 4 });
  });
});

describe("cierre", () => {
  const at = Date.parse("2026-12-01T00:30:00Z");
  it("cierra a su hora o cuando lo dice el servidor", () => {
    assert.equal(isClosed(game(), at - 1), false);
    assert.equal(isClosed(game(), at), true);
    assert.equal(isClosed(game({ closed: true }), at - 3_600_000), true);
    assert.equal(closesText(game(), at - (3 * 60 + 12) * 60_000), "Cierra en 3 h 12 min");
    assert.equal(closesText(game(), at + 1), "Cerrado");
  });

  it("el siguiente cierre es el del primer partido abierto", () => {
    const games = [game({ utc: "2026-12-01T00:00:00Z", closed: true }), game({ utc: "2026-12-01T03:00:00Z" }), game()];
    assert.equal(nextClose(games, at - 60_000), at);
    assert.equal(nextClose([game({ closed: true })], at - 60_000), null);
  });
});

describe("porcentajes", () => {
  it("enteros que suman 100", () => {
    assert.deepEqual(percentages([1, 1, 1]), [34, 33, 33]);
    assert.deepEqual(percentages([2, 1]), [67, 33]);
    assert.deepEqual(percentages([0, 0]), [0, 0]);
    for (const values of [[7, 13, 3], [1, 0, 0], [995, 3, 2]]) assert.equal(percentages(values).reduce((a, b) => a + b, 0), 100);
  });

  it("equipos y franjas por separado", () => {
    assert.deepEqual(shares({ n: 4, home: 3, away: 1, alta: 0, media: 2, baja: 0 }), { home: 75, away: 25, bands: { alta: 0, media: 100, baja: 0 } });
  });

  it("una elección cambia los totales al momento", () => {
    const counts = { n: 2, home: 1, away: 1, alta: 1, media: 1, baja: 0 };
    assert.deepEqual(applyPick(counts, null, { winner: HOME, band: "baja" }, game()), { n: 3, home: 2, away: 1, alta: 1, media: 1, baja: 1 });
    assert.deepEqual(applyPick(counts, { winner: AWAY, band: "media" }, { winner: HOME, band: "media" }, game()), { n: 2, home: 2, away: 0, alta: 1, media: 1, baja: 0 });
    assert.deepEqual(applyPick(counts, { winner: AWAY, band: "media" }, null, game()), { n: 1, home: 1, away: 0, alta: 1, media: 0, baja: 0 });
  });
});

describe("spoilers", () => {
  it("en los Niveles 1 y 2, solo las jornadas antes de la última empezada", () => {
    assert.equal(porraCutoff(1, "2026-11-30", "2026-11-30"), "2026-11-30");
    assert.equal(porraCutoff(2, "2026-11-29", "2026-11-30"), "2026-11-29");
    assert.equal(porraCutoff(3, "2026-11-30", "2026-11-30"), null);
    // Sin saber cuál es (o una fecha rara), la de hoy: ante la duda, se oculta
    assert.equal(porraCutoff(1, null, "2026-11-30"), "2026-11-30");
    assert.equal(porraCutoff(1, "2026-12-05", "2026-11-30"), "2026-11-30");

    assert.equal(outcomesVisible(1, "2026-11-29", "2026-11-30"), true);
    assert.equal(outcomesVisible(1, "2026-11-30", "2026-11-30"), false);
    assert.equal(outcomesVisible(2, "2026-11-30", "2026-11-30"), false);
    assert.equal(outcomesVisible(3, "2026-11-30", null), true);
  });

  it("sin permiso, nunca viaja cómo acabó un partido (aunque llegue)", () => {
    const raw = {
      players: 12,
      games: [
        { id: "0022600300", utc: "2026-12-01T00:30:00+00:00", home: HOME, away: AWAY, closed: true, mine: { winner: HOME, band: "alta" }, counts: { n: 3 }, outcome: { winner: HOME, band: "alta" } },
      ],
    };
    const hidden = toPorraDay(raw, "2026-11-30", false);
    assert.equal(hidden.games[0].outcome, null);
    assert.equal(hidden.outcomes, false);
    assert.deepEqual(toPorraDay(raw, "2026-11-30", true).games[0].outcome, { winner: HOME, band: "alta" });
  });

  it("no se fía de lo que llega", () => {
    const day = toPorraDay(
      {
        players: -3,
        games: [
          { id: "x", utc: "2026-12-01T00:30:00Z", home: HOME, away: AWAY },
          { id: "0022600301", utc: "mañana", home: HOME, away: AWAY },
          { id: "0022600302", utc: "2026-12-01T00:30:00Z", home: HOME, away: AWAY, mine: { winner: 5, band: "rara" }, outcome: { winner: 5 } },
        ],
      },
      "2026-11-30",
      true
    );
    assert.equal(day.players, 0);
    assert.equal(day.games.length, 1);
    assert.equal(day.games[0].mine, null);
    assert.equal(day.games[0].outcome, null);
  });
});

describe("lo que manda la app", () => {
  it("partido, ganador y franja (o null)", () => {
    assert.deepEqual(parsePickRequest({ game: "0022600300", winner: HOME, band: "media" }), { game: "0022600300", winner: HOME, band: "media" });
    assert.deepEqual(parsePickRequest({ game: "0022600300", winner: null, band: null }), { game: "0022600300", winner: null, band: null });
    assert.equal(parsePickRequest({ game: "22600300", winner: HOME, band: "media" }), null);
    assert.equal(parsePickRequest({ game: "0022600300", winner: "1610612738", band: null }), null);
    assert.equal(parsePickRequest({ game: "0022600300", winner: null, band: "8+" }), null);
    assert.equal(parsePickRequest({ game: "0022600300", band: "alta" }), null);
  });
});
