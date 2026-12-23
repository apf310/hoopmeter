// Tests del portal de Minijuegos (Tareas 8B.1 y 8B.2). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  beats,
  cabinetScreen,
  cheerText,
  FEATURED_GAME,
  filterCount,
  gamesOn,
  initials,
  keepPick,
  keepRecord,
  menuGames,
  MINIGAMES,
  minigameOf,
  parseInitials,
  parseRecords,
  parseTop,
  rankText,
  readyGames,
  recordShareText,
  recordText,
  scoreText,
  scoreToBeat,
  serializeRecords,
  stepFilter,
  stepGame,
  stepLetter,
  toLetter,
  topLines,
  weekOf,
  type DeviceRecords,
  type TopRow,
} from "./minijuegos.ts";

const grid = minigameOf("3x3")!;
const mas = minigameOf("mas-o-menos")!;

describe("catálogo", () => {
  it("10 cartuchos con id único: 7 de pizarra y 3 de cancha", () => {
    assert.equal(new Set(MINIGAMES.map((g) => g.id)).size, 10);
    assert.equal(filterCount("todos"), 10);
    assert.equal(filterCount("pizarra"), 7);
    assert.equal(filterCount("cancha"), 3);
    assert.deepEqual(
      gamesOn("cancha").map((g) => g.id),
      ["triples", "ultima-posesion", "2x2"]
    );
  });

  it("nombres propios: nada de nombres de otros juegos ni de 'on fire'", () => {
    const text = MINIGAMES.map((g) => `${g.name} ${g.tag} ${g.pitch} ${g.unit}`).join(" ").toLowerCase();
    for (const banned of ["poeltl", "jam", "on fire", "hoop land", "immaculate", "wordle"]) assert.ok(!text.includes(banned), banned);
  });

  it("solo los juegos con desempate lo declaran, y el de casillas es el 3×3", () => {
    assert.deepEqual(
      MINIGAMES.filter((g) => g.record === "grid").map((g) => g.id),
      ["3x3"]
    );
    assert.equal(grid.tie, "asc");
  });

  it("los cinco de datos ya se pueden jugar (Tarea 8B.2)", () => {
    assert.deepEqual(
      readyGames().map((g) => g.id),
      ["mas-o-menos", "tiro-ciego", "radar", "carrera-oculta", "3x3"]
    );
  });

  it("el destacado existe", () => {
    assert.ok(minigameOf(FEATURED_GAME));
  });
});

describe("récord del dispositivo", () => {
  it("lee lo bueno y descarta lo raro", () => {
    const raw = JSON.stringify({
      v: 1,
      records: {
        "mas-o-menos": { score: 14, at: 1 },
        "3x3": { score: 8, tie: 6.3, at: 2 },
        radar: { score: -1, at: 3 },
        "tiro-ciego": { score: 2.5, at: 3 },
        quinteto: { score: 3, at: 4 },
        "carrera-oculta": { score: 4, tie: 9, at: 5 },
      },
    });
    assert.deepEqual(parseRecords(raw), {
      "mas-o-menos": { score: 14, at: 1 },
      "3x3": { score: 8, tie: 6.3, at: 2 },
      // Carrera no tiene desempate: se queda sin él
      "carrera-oculta": { score: 4, at: 5 },
    });
  });

  it("un 3×3 de más de 9 casillas, otra versión o basura: nada", () => {
    assert.deepEqual(parseRecords(JSON.stringify({ v: 1, records: { "3x3": { score: 10, at: 1 } } })), {});
    assert.deepEqual(parseRecords(JSON.stringify({ v: 2, records: { "mas-o-menos": { score: 3, at: 1 } } })), {});
    for (const raw of [null, "", "{", "null", "[]", "3"]) assert.deepEqual(parseRecords(raw), {}, String(raw));
  });

  it("ida y vuelta", () => {
    const records: DeviceRecords = { "mas-o-menos": { score: 14, at: 10 }, "3x3": { score: 9, tie: 2.1, at: 11 } };
    assert.deepEqual(parseRecords(serializeRecords(records)), records);
  });

  it("solo se supera con más; a igualdad, con el desempate del juego (en el 3×3, menos rareza)", () => {
    assert.equal(beats(mas, { score: 15 }, { score: 14 }), true);
    assert.equal(beats(mas, { score: 14 }, { score: 14 }), false);
    assert.equal(beats(mas, { score: 3 }, undefined), true);
    assert.equal(beats(grid, { score: 8, tie: 4 }, { score: 8, tie: 6.3 }), true);
    assert.equal(beats(grid, { score: 8, tie: 7 }, { score: 8, tie: 6.3 }), false);
    assert.equal(beats(grid, { score: 8, tie: 6.3 }, { score: 8, tie: 6.3 }), false);
    assert.equal(beats(grid, { score: 9, tie: 50 }, { score: 8, tie: 0.5 }), true);
  });

  it("guardar una partida peor no cambia nada", () => {
    const records: DeviceRecords = { "mas-o-menos": { score: 14, at: 10 } };
    assert.equal(keepRecord(records, "mas-o-menos", { score: 9, at: 20 }), records);
    assert.deepEqual(keepRecord(records, "mas-o-menos", { score: 15, at: 20 }), { "mas-o-menos": { score: 15, at: 20 } });
    assert.deepEqual(keepRecord(records, "radar", { score: 1, at: 21 }), { ...records, radar: { score: 1, at: 21 } });
  });

  it("cómo se escribe", () => {
    assert.equal(recordText(mas, { score: 14 }), "14");
    assert.equal(recordText(mas, { score: 12345 }), "12.345");
    assert.equal(recordText(grid, { score: 8, tie: 6.25 }), "8/9 · 6,3 %");
    assert.equal(recordText(grid, { score: 9 }), "9/9");
  });
});

describe("top de cada juego", () => {
  const row = (pos: number, over: Partial<TopRow> = {}): TopRow => ({ pos, alias: `Alias${pos}`, avatar: null, founder: null, score: 100 - pos, tie: null, me: false, ...over });

  it("la semana empieza el lunes (día del portal)", () => {
    assert.equal(weekOf("2026-12-14"), "2026-12-14", "lunes");
    assert.equal(weekOf("2026-12-18"), "2026-12-14", "viernes");
    assert.equal(weekOf("2026-12-20"), "2026-12-14", "domingo");
    assert.equal(weekOf("2027-01-01"), "2026-12-28", "cambio de año");
  });

  it("los mejores, '···' en los saltos y tu fila en su sitio (sin repetirla)", () => {
    const rows = [row(1), row(2), row(3)];
    assert.deepEqual(
      topLines({ rows, me: row(40, { me: true }) }).map((l) => (l.kind === "gap" ? "···" : l.row.pos)),
      [1, 2, 3, "···", 40]
    );
    assert.deepEqual(
      topLines({ rows: [row(1), row(2, { me: true }), row(3)], me: row(2, { me: true }) }).map((l) => (l.kind === "gap" ? "···" : l.row.pos)),
      [1, 2, 3]
    );
    assert.deepEqual(
      topLines({ rows: [row(1), row(2), row(39), row(40, { me: true }), row(41)], me: row(40, { me: true }) }).map((l) => (l.kind === "gap" ? "···" : l.row.pos)),
      [1, 2, "···", 39, 40, 41]
    );
    assert.deepEqual(topLines({ rows: [], me: null }), []);
  });

  it("lo que llega del servidor, sin fiarse de la forma", () => {
    const board = parseTop({ total: 3, rows: [row(1), row(2)], me: null }, "radar", "semana", "2026-12-14");
    assert.equal(board?.rows.length, 2);
    assert.equal(board?.total, 3);
    assert.equal(parseTop({ rows: [{ pos: 1 }] }, "radar", "semana", "2026-12-14"), null);
    assert.equal(parseTop(null, "radar", "semana", "2026-12-14"), null);
    assert.equal(parseTop({ rows: [], me: { bad: 1 } }, "radar", "semana", "2026-12-14")?.me, null);
  });

  it("compartir: el juego, la cifra y el enlace; nunca soluciones", () => {
    assert.equal(scoreText(mas, 1), "1 acierto seguido");
    assert.equal(scoreText(mas, 14), "14 aciertos seguidos");
    assert.equal(
      recordShareText(mas, { score: 14 }, "https://hoopmeter.com/minijuegos/mas-o-menos"),
      "Mi récord en ¿Más o menos? de Hoopmeter: 14 aciertos seguidos. ¿Lo superas?\nhttps://hoopmeter.com/minijuegos/mas-o-menos"
    );
    assert.match(recordShareText(grid, { score: 8, tie: 6.25 }, "u"), /8\/9 casillas con una rareza del 6,3 %/);
  });
});

describe("la recreativa de la portada", () => {
  it("la lista lleva todos los del filtro, con el destacado el primero", () => {
    assert.equal(menuGames("todos").length, MINIGAMES.length);
    assert.equal(menuGames("todos")[0].id, FEATURED_GAME);
    assert.deepEqual(menuGames("cancha"), gamesOn("cancha"));
    assert.deepEqual(new Set(menuGames("pizarra")), new Set(gamesOn("pizarra")));
  });

  it("el cursor empieza en un juego que ya se puede jugar", () => {
    for (const filter of ["todos", "pizarra"] as const) assert.equal(minigameOf(keepPick(filter, null))?.ready, true);
  });

  it("al cambiar de categoría se queda en el juego si sigue a la vista; si no, pasa a uno del filtro", () => {
    assert.equal(keepPick("pizarra", "radar"), "radar");
    assert.equal(keepPick("cancha", "radar"), "triples");
  });

  it("arriba y abajo recorren la lista entera y dan la vuelta", () => {
    for (const filter of ["todos", "pizarra", "cancha"] as const) {
      const games = menuGames(filter);
      let id = games[0].id;
      const seen = games.map(() => (id = stepGame(filter, id, 1)));
      assert.equal(new Set(seen).size, games.length);
      assert.equal(id, games[0].id);
      assert.equal(stepGame(filter, games[0].id, -1), games.at(-1)!.id);
    }
  });

  it("izquierda y derecha cambian de categoría en redondo", () => {
    assert.equal(stepFilter("todos", 1), "pizarra");
    assert.equal(stepFilter("cancha", 1), "todos");
    assert.equal(stepFilter("todos", -1), "cancha");
  });

  it("tres iniciales en mayúsculas, sin guiones bajos", () => {
    assert.equal(initials("alejandro"), "ALE");
    assert.equal(initials("a_l_97"), "AL9");
    assert.equal(initials("ñandu"), "ÑAN");
    assert.equal(initials("a_b"), "AB-");
  });

  it("puestos como en una recreativa", () => {
    assert.deepEqual([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 111, 123].map(rankText), [
      "1ST", "2ND", "3RD", "4TH", "10TH", "11TH", "12TH", "13TH", "21ST", "22ND", "111TH", "123RD",
    ]);
  });
});

describe("dentro de la recreativa", () => {
  it("el cristal enseña el menú y los juegos que ya van dentro; el resto, con su página", () => {
    assert.equal(cabinetScreen("/minijuegos"), "menu");
    assert.equal(cabinetScreen("/minijuegos/mas-o-menos"), mas);
    assert.equal(cabinetScreen("/minijuegos/radar"), minigameOf("radar"));
    assert.equal(cabinetScreen("/minijuegos/carrera-oculta"), minigameOf("carrera-oculta"));
    assert.equal(cabinetScreen("/minijuegos/tiro-ciego"), minigameOf("tiro-ciego"));
    assert.equal(cabinetScreen("/minijuegos/3x3"), null);
    assert.equal(cabinetScreen("/minijuegos/no-existe"), null);
    assert.equal(cabinetScreen("/"), null);
  });

  it("HIGH SCORE durante la partida: lo mejor entre el primero del top y tu récord (a igualdad, el del top)", () => {
    const row = (score: number): TopRow => ({ pos: 1, alias: "pau16", avatar: null, founder: null, score, tie: null, me: false });
    assert.equal(scoreToBeat(null, undefined), null);
    assert.equal(scoreToBeat({ rows: [] }, undefined), null);
    assert.deepEqual(scoreToBeat({ rows: [] }, { score: 9 }), { score: 9, alias: null });
    assert.deepEqual(scoreToBeat({ rows: [row(30)] }, { score: 9 }), { score: 30, alias: "pau16" });
    assert.deepEqual(scoreToBeat({ rows: [row(30)] }, { score: 30 }), { score: 30, alias: "pau16" });
    assert.deepEqual(scoreToBeat({ rows: [row(30)] }, { score: 31 }), { score: 31, alias: null });
  });

  it("'¡Racha!' a la tercera y después cada cinco", () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 10, 14, 15].map(cheerText), [null, null, "¡Racha!", null, "¡Racha de 5!", null, "¡Racha de 10!", null, "¡Racha de 15!"]);
  });

  it("iniciales: las letras dan la vuelta, con Ñ y números", () => {
    assert.equal(stepLetter("A", 1), "B");
    assert.equal(stepLetter("N", 1), "Ñ");
    assert.equal(stepLetter("A", -1), "9");
    assert.equal(stepLetter("9", 1), "A");
  });

  it("iniciales: las teclas valen en minúscula y con tilde; lo demás no", () => {
    assert.deepEqual(["a", "ñ", "Á", "7", " ", "-", "Enter", "ab"].map(toLetter), ["A", "Ñ", "A", "7", null, null, null, null]);
  });

  it("iniciales guardadas: tres letras de las que se pueden elegir o nada", () => {
    assert.equal(parseInitials("ALE"), "ALE");
    assert.equal(parseInitials("ÑU9"), "ÑU9");
    assert.equal(parseInitials("al"), null);
    assert.equal(parseInitials("A-E"), null);
    assert.equal(parseInitials("ale"), null);
    assert.equal(parseInitials(null), null);
  });
});
