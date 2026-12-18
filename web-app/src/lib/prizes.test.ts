// Tests de los premios de los Juegos (Tareas 8.7, 8.15, 8.18 y 8B.1). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PRIZE_REST, prizeVideoPose, PRIZE_VIDEO_DURATION, revealPose, REVEAL_SECONDS } from "./prize-video.ts";
import { LIGAS } from "./ligas.ts";
import {
  AWARDED_PIECES,
  bestPiece,
  canchaLiga,
  DAY_MAX,
  dayShares,
  engraving,
  parsePiece,
  parsePieces,
  pieceFacts,
  pieceRank,
  pieceTitle,
  pieceLook,
  pieceWhen,
  seasonForm,
  showcaseOf,
  streakMarks,
  toggleShowcase,
  type Piece,
  type PieceId,
} from "./prizes.ts";

let next = 0;
function piece(piece: PieceId, extra: Partial<Piece> = {}): Piece {
  next += 1;
  return {
    id: `00000000-0000-4000-8000-${String(next).padStart(12, "0")}`,
    piece,
    period: "2026-11-30",
    place: 1,
    alias: "Triple_23",
    league: null,
    points: 98,
    data: {},
    awardedAt: `2026-12-${String(next % 28 + 1).padStart(2, "0")}T08:05:00Z`,
    ...extra,
  };
}

describe("qué se reparte", () => {
  it("Tarea 8.18: el Parqué ya no (era de las ligas privadas); las demás, sí", () => {
    // Tarea 8B.1: solo Fundador; lo demás era del Reto
    assert.deepEqual(AWARDED_PIECES, ["fundador"]);
  });

  it("un Parqué ya ganado se sigue viendo como siempre", () => {
    assert.equal(pieceTitle(piece("parque", { league: "Peña" })), "Campeón de la semana");
  });
});

describe("una pieza de premios.sql", () => {
  it("lee lo grabado y descarta lo que no vale", () => {
    const row = { id: "6f1d7a52-3c1e-4b8a-9d2f-0a1b2c3d4e5f", piece: "parque", period: "2026-11-30", place: 1, alias: "Ana", league: "Peña Basket", points: 412, data: { days: [1] }, awarded_at: "2026-12-07T07:05:00Z", seen: false };
    assert.deepEqual(parsePiece(row), { id: row.id, piece: "parque", period: "2026-11-30", place: 1, alias: "Ana", league: "Peña Basket", points: 412, data: { days: [1] }, awardedAt: row.awarded_at, seen: false });
    assert.equal(parsePiece({ ...row, piece: "copa" }), null);
    // El Pulso y el Prisma ya no existen (Tarea 8.15)
    assert.equal(parsePiece({ ...row, piece: "pulso" }), null);
    assert.equal(parsePiece({ ...row, piece: "prisma" }), null);
    assert.equal(parsePiece({ ...row, id: "1" }), null);
    assert.equal(parsePieces([row, null, { ...row, place: "1" }]).length, 1);
    // Nunca el usuario ni la liga: solo lo grabado
    assert.ok(!("user_id" in parsePiece({ ...row, user_id: "x" })!));
  });
});

describe("textos grabados", () => {
  it("cada pieza dice qué, quién y cuándo", () => {
    assert.deepEqual(engraving(piece("parque", { period: "2026-11-30", league: "Peña Basket" })), ["CAMPEÓN · PEÑA BASKET", "@TRIPLE_23", "SEMANA DEL 30 NOV AL 6 DIC"]);
    assert.deepEqual(engraving(piece("espiral", { period: "2026" })), ["CAMPEÓN DE LA TEMPORADA", "@TRIPLE_23", "2026-27 · ÚNICA EN TODO HOOPMETER"]);
    assert.deepEqual(engraving(piece("espiral", { period: "2026", place: 3 }))[2], "TEMPORADA 2026-27 · 3 DE 3");
    assert.deepEqual(engraving(piece("espiral", { period: "2026", league: "Los del curro" })), ["CAMPEÓN · LOS DEL CURRO", "@TRIPLE_23", "TEMPORADA 2026-27"]);
    assert.deepEqual(engraving(piece("cancha", { period: "2026:mvp", place: 5, data: { liga: "mvp", day: "2027-03-02" } })), ["LIGA MVP", "@TRIPLE_23", "2 MAR 2027 · 2026-27"]);
    assert.deepEqual(engraving(piece("fundador", { period: "fundador", place: 7 })), ["MIEMBRO FUNDADOR", "@TRIPLE_23", "N.º 007 DE 500"]);
    assert.deepEqual(engraving(piece("constancia", { period: "2026:100", data: { target: 100 } })), ["100 DÍAS SEGUIDOS", "@TRIPLE_23", "CONSTANCIA · 2026-27"]);
  });

  it("título y fecha para las listas", () => {
    assert.equal(pieceTitle(piece("parque", { league: "Los del curro" })), "Campeón de la semana");
    assert.equal(pieceTitle(piece("espiral", { place: 2 })), "Subcampeón de la temporada");
    assert.equal(pieceTitle(piece("cancha", { place: 7, data: { liga: "goat" } })), "Liga GOAT");
    assert.equal(pieceWhen(piece("parque", { period: "2026-12-28" })), "Semana del 28 dic al 3 ene");
    assert.equal(pieceWhen(piece("cancha", { period: "2026:amateur", data: { liga: "amateur", day: "2026-12-05" } })), "5 dic 2026");
    assert.equal(pieceWhen(piece("cancha", { period: "2026:amateur", data: {} })), "Temporada 2026-27");
    assert.equal(pieceWhen(piece("fundador", { period: "fundador", place: 12 })), "N.º 12 de 500");
  });

  it("la cancha, con el color de su liga", () => {
    const mvp = piece("cancha", { place: 5, data: { liga: "mvp" } });
    assert.equal(canchaLiga(mvp).id, "mvp");
    assert.equal(pieceLook(mvp).color, LIGAS[5].color);
    // Sin el dato grabado, por el puesto
    assert.equal(canchaLiga(piece("cancha", { place: 2, data: {} })).id, "universidad");
    assert.equal(pieceLook(piece("fundador")).color, "#5eead4");
  });
});

describe("orden: sello y vitrina", () => {
  it("de la Espiral de oro a la Constancia de 30 (el mismo que `private.prize_rank`)", () => {
    const order: Piece[] = [
      piece("espiral", { place: 1 }),
      piece("espiral", { place: 3 }),
      piece("cancha", { place: 7, data: { liga: "goat" } }),
      piece("cancha", { place: 5, data: { liga: "mvp" } }),
      piece("espiral", { league: "Peña" }),
      piece("parque", { league: "Peña" }),
      piece("cancha", { place: 4, data: { liga: "allstar" } }),
      piece("cancha", { place: 1, data: { liga: "amateur" } }),
      piece("constancia", { data: { target: 100 } }),
      piece("fundador"),
      piece("constancia", { data: { target: 30 } }),
    ];
    const ranks = order.map(pieceRank);
    assert.deepEqual([...ranks].sort((a, b) => a - b), ranks);
    assert.deepEqual(ranks, [1, 3, 5, 7, 10, 20, 25, 28, 50, 60, 70]);
    assert.equal(bestPiece([...order].reverse())?.id, order[0].id);
    assert.equal(bestPiece([]), null);
  });

  it("la vitrina: las elegidas o las tres mejores", () => {
    const all = [piece("fundador"), piece("parque", { league: "Peña" }), piece("espiral", { place: 2 }), piece("constancia", { data: { target: 30 } })];
    assert.deepEqual(showcaseOf(all, null).map((p) => p.piece), ["espiral", "parque", "fundador"]);
    assert.deepEqual(showcaseOf(all, [all[3].id, all[0].id]).map((p) => p.piece), ["constancia", "fundador"]);
    // Una elegida que ya no existe no cuenta
    assert.deepEqual(showcaseOf(all, ["nada"]).map((p) => p.piece), ["espiral", "parque", "fundador"]);
  });

  it("elegir y quitar: como mucho tres", () => {
    assert.deepEqual(toggleShowcase([], "a"), ["a"]);
    assert.deepEqual(toggleShowcase(["a", "b", "c"], "d"), ["a", "b", "d"]);
    assert.deepEqual(toggleShowcase(["a", "b"], "a"), ["b"]);
  });
});

describe("el dibujo sale de los resultados", () => {
  it("mismos resultados, misma pieza; distintos, distinta", () => {
    assert.deepEqual(dayShares({ days: [18, 8, 0, 12, 14, 20, 2] }), dayShares(structuredClone({ days: [18, 8, 0, 12, 14, 20, 2] })));
    assert.notDeepEqual(dayShares({ days: [18, 8, 0, 12, 14, 20, 2] }), dayShares({ days: [18, 8, 0, 12, 14, 20, 3] }));
  });

  it("Parqué y Espiral: un valor por día, de 0 a 1 (20 = el máximo de un día)", () => {
    assert.equal(DAY_MAX, 20);
    assert.deepEqual(dayShares({ days: [20, 10, 0, 40, -3] }), [1, 0.5, 0, 1, 0]);
    assert.deepEqual(dayShares({ days: [20] }, 3), [1, 0, 0]);
    assert.deepEqual(dayShares({ days: "x" }, 2), [0, 0]);
  });

  it("Espiral: muesca los días sin jugar y forma de la última semana", () => {
    const form = seasonForm({ days: [20, 20, 0, 10] });
    assert.equal(form[2], 0);
    assert.equal(form[0], 1);
    assert.equal(form[3], (1 + 1 + 0 + 0.5) / 4);
  });

  it("Constancia: retos de cada día, entre 0 y los que hay", () => {
    assert.deepEqual(streakMarks({ days: [1, 3, 0, 7, -1] }), [1, 3, 0, 4, 0]);
  });

  it("los textos cuentan lo que se ve", () => {
    assert.match(pieceFacts(piece("parque", { league: "Peña" }))[2], /Peña/);
    assert.match(pieceFacts(piece("cancha", { place: 5, points: 1004, data: { liga: "mvp" } })).join(" "), /MVP.*1004 puntos/);
    assert.match(pieceFacts(piece("espiral", { league: "Peña" }))[2], /Acero/);
  });
});

describe("entrega y vídeo", () => {
  it("empieza a oscuras y abajo, y acaba encendida y en reposo", () => {
    const start = prizeVideoPose(0);
    assert.equal(start.light, 0);
    assert.equal(start.rise, 0);
    assert.equal(start.caption, 0);
    const end = prizeVideoPose(PRIZE_VIDEO_DURATION);
    assert.equal(end.light, 1);
    assert.equal(end.rise, 1);
    assert.equal(end.caption, 1);
    assert.ok(Math.abs(end.ry - (PRIZE_REST + Math.PI * 2)) < 1e-9, "una vuelta entera y de frente");
  });

  it("la luz nunca se apaga y la entrega acaba en el reposo", () => {
    let last = 0;
    for (let t = 0; t <= PRIZE_VIDEO_DURATION; t += 0.1) {
      const { light } = prizeVideoPose(t);
      assert.ok(light >= last - 1e-12);
      last = light;
    }
    assert.ok(Math.abs(revealPose(REVEAL_SECONDS).ry - PRIZE_REST) < 1e-9);
  });
});
