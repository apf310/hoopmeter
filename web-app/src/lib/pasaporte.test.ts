// Tests del Pasaporte (Tarea 8.12). Se lanzan con `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  BADGES,
  EMPTY_PASSPORT,
  MAX_ENTRIES,
  badgesOf,
  entriesFromRows,
  formatRating,
  grantWitness,
  isRating,
  madridKickoffHour,
  markSeen,
  mergePassport,
  parsePassport,
  passportSeasons,
  pendingChanges,
  rateSeen,
  readChanges,
  readScoreIds,
  readScores,
  roundRating,
  seasonOfDay,
  seasonSummary,
  seenEntry,
  seenIn,
  serializePassport,
  stampsOf,
  unmarkSeen,
  type Passport,
  type PassportGame,
  type StampTeam,
} from "./pasaporte.ts";

const LAL = 1610612747;
const BOS = 1610612738;
const DEN = 1610612743;
const NYK = 1610612752;
const NOW = Date.parse("2026-12-02T10:00:00Z");

const TEAMS: StampTeam[] = [
  { id: BOS, name: "Boston Celtics", abbreviation: "BOS", conference: "East", accent: "#16a34a" },
  { id: NYK, name: "New York Knicks", abbreviation: "NYK", conference: "East", accent: "#f97316" },
  { id: DEN, name: "Denver Nuggets", abbreviation: "DEN", conference: "West", accent: "#facc15" },
  { id: LAL, name: "Los Angeles Lakers", abbreviation: "LAL", conference: "West", accent: "#a855f7" },
];

/** Un partido del calendario: id de 10 cifras, jornada y hora de inicio (UTC). */
const game = (n: number, day: string, utc: string, away: number, home: number): PassportGame => ({
  id: `00226${String(n).padStart(5, "0")}`,
  day,
  utc,
  away,
  home,
});

const g1 = game(1, "2026-11-16", "2026-11-17T00:30:00Z", LAL, BOS); // 1:30 en España
const g2 = game(2, "2026-11-16", "2026-11-17T03:00:00Z", DEN, LAL); // 4:00 en España
const g3 = game(3, "2026-11-20", "2026-11-21T01:00:00Z", NYK, BOS); // 2:00 en España

function seen(...games: PassportGame[]): Passport {
  return games.reduce((p, g, i) => markSeen(p, g, NOW + i), EMPTY_PASSPORT);
}

describe("parsePassport", () => {
  it("vacío, roto o con otra forma: pasaporte vacío y sin romper", () => {
    for (const raw of [null, "", "{", "[]", '{"entries":5}', '{"entries":[{"id":"x"}]}']) assert.equal(parsePassport(raw), EMPTY_PASSPORT);
  });

  it("se lee lo que se guarda, en orden de partido y uno por partido (el cambio más reciente)", () => {
    const p = rateSeen(seen(g3, g1), g1.id, 7.5, NOW + 10);
    const raw = JSON.parse(serializePassport(p)) as { entries: unknown[] };
    raw.entries.push({ ...(raw.entries[0] as object), at: 1, rating: 2 });
    const back = parsePassport(JSON.stringify(raw));
    assert.deepEqual(back.entries.map((e) => e.id), [g1.id, g3.id]);
    assert.equal(seenEntry(back, g1.id)?.rating, 7.5);
  });

  it("descarta notas que no valen y no pasa del tope", () => {
    const bad = { ...g1, rating: 7.3, witness: "sí", at: NOW };
    assert.equal(parsePassport(JSON.stringify({ entries: [bad] })).entries[0].rating, null);
    assert.equal(parsePassport(JSON.stringify({ entries: [bad] })).entries[0].witness, false);
    const many = Array.from({ length: MAX_ENTRIES + 5 }, (_, i) => ({
      ...game(i + 1, "2026-11-16", new Date(Date.parse("2026-11-17T00:00:00Z") + i * 60_000).toISOString(), LAL, BOS),
      rating: null,
      witness: false,
      at: NOW,
    }));
    const parsed = parsePassport(JSON.stringify({ entries: many }));
    assert.equal(parsed.entries.length, MAX_ENTRIES);
    assert.equal(parsed.entries.at(-1)?.id, many.at(-1)?.id, "se quedan los más recientes");
  });
});

describe("tu nota", () => {
  it("del 1 al 10, de medio en medio", () => {
    assert.ok(isRating(1) && isRating(7.5) && isRating(10));
    assert.ok(!isRating(0.5) && !isRating(7.3) && !isRating(10.5) && !isRating("8"));
    assert.equal(roundRating(7.26), 7.5);
    assert.equal(roundRating(0), 1);
    assert.equal(roundRating(12), 10);
    assert.equal(formatRating(8), "8.0");
  });

  it("solo en partidos vistos; quitarla la deja sin nota", () => {
    assert.equal(rateSeen(EMPTY_PASSPORT, g1.id, 8, NOW), EMPTY_PASSPORT);
    const p = rateSeen(seen(g1), g1.id, 8.4, NOW + 5);
    assert.equal(seenEntry(p, g1.id)?.rating, 8.5);
    assert.equal(rateSeen(p, g1.id, 8.5, NOW + 6), p, "la misma nota no cambia nada");
    assert.equal(seenEntry(rateSeen(p, g1.id, null, NOW + 7), g1.id)?.rating, null);
  });
});

describe("Lo he visto", () => {
  it("marcar dos veces no cambia nada; desmarcar quita la nota y se recuerda para la cuenta", () => {
    const p = seen(g1);
    assert.equal(markSeen(p, g1, NOW + 50), p);
    const rated = rateSeen(p, g1.id, 9, NOW + 1);
    const gone = unmarkSeen(rated, g1.id, NOW + 2);
    assert.equal(seenEntry(gone, g1.id), undefined);
    const tomb = gone.entries.find((e) => e.id === g1.id);
    assert.equal(tomb?.removed, true);
    assert.equal(tomb?.rating, null);
    assert.equal(tomb?.pending, true);
    const again = markSeen(gone, g1, NOW + 3);
    assert.equal(seenEntry(again, g1.id)?.rating, null, "volver a marcarlo empieza sin nota");
  });

  it("cada cambio va después del anterior aunque el reloj vaya hacia atrás", () => {
    const p = rateSeen(seen(g1), g1.id, 6, NOW + 100);
    const back = rateSeen(p, g1.id, 7, NOW - 1_000_000);
    assert.ok(seenEntry(back, g1.id)!.at > seenEntry(p, g1.id)!.at);
  });

  it("solo guarda calendario y tus cambios: nunca la nota de Hoopmeter, el marcador ni el estado", () => {
    const p = rateSeen(seen(g1), g1.id, 7, NOW);
    const keys = new Set(p.entries.flatMap((e) => Object.keys(e)));
    for (const key of keys) assert.ok(["id", "day", "utc", "away", "home", "rating", "witness", "at", "removed", "pending"].includes(key), key);
  });
});

describe("Testigo (spoilers)", () => {
  const scores = new Map<string, number | null>([
    [g1.id, 9.8],
    [g2.id, 6.0],
  ]);

  it("marcar en Nivel 1 un 9,8 y un 6,0 da el mismo pasaporte: en Nivel 1 nunca se concede", () => {
    const a = seen(g1);
    const b = seen({ ...g2, id: g1.id });
    const levelOne = grantWitness(a, scores, 1, NOW);
    assert.equal(levelOne.passport, a);
    assert.deepEqual(levelOne.granted, []);
    // Mismas insignias y mismo resumen sin notas, sea un partidazo o no
    assert.deepEqual(badgesOf(seenIn(a, "2026-27")).map((x) => x.earned), badgesOf(seenIn(b, "2026-27")).map((x) => x.earned));
    assert.equal(seasonSummary("2026-27", seenIn(a, "2026-27"), TEAMS, null).witness, 0);
  });

  it("en Nivel 2 o 3 se concede a los vistos con 9,5 o más, una sola vez", () => {
    const p = seen(g1, g2);
    const two = grantWitness(p, scores, 2, NOW + 10);
    assert.deepEqual(two.granted, [g1.id]);
    assert.equal(seenEntry(two.passport, g1.id)?.witness, true);
    assert.equal(seenEntry(two.passport, g2.id)?.witness, false);
    assert.equal(grantWitness(two.passport, scores, 3, NOW + 20).passport, two.passport);
  });

  it("sin nota todavía, o en un partido no visto, no se concede", () => {
    const p = seen(g2);
    assert.deepEqual(grantWitness(p, new Map([[g2.id, null]]), 2, NOW).granted, []);
    assert.deepEqual(grantWitness(p, scores, 2, NOW).granted, []);
    assert.deepEqual(grantWitness(unmarkSeen(seen(g1), g1.id, NOW + 1), scores, 2, NOW + 2).granted, []);
  });
});

describe("cuenta", () => {
  it("sube solo lo pendiente; lo que llega a la API se comprueba", () => {
    const p = seen(g1, g2);
    assert.deepEqual(pendingChanges(p).map((c) => c.game), [g1.id, g2.id]);
    assert.deepEqual(readChanges([{ game: g1.id, rating: 7.3, witness: true, removed: false, at: NOW }, { game: "x", at: NOW }]), [
      { game: g1.id, rating: null, witness: true, removed: false, at: NOW },
    ]);
    assert.equal(readChanges("no"), null);
    assert.equal(readChanges(Array.from({ length: 501 }, () => ({}))), null);
  });

  it("gana el cambio más reciente de cada partido, también al desmarcarlo", () => {
    const device = rateSeen(seen(g1, g2), g1.id, 9, NOW + 100);
    const account = entriesFromRows([
      { game: g1.id, day: g1.day, utc: g1.utc, away: g1.away, home: g1.home, rating: 5, witness: false, removed: false, at: NOW + 50 },
      { game: g2.id, day: g2.day, utc: g2.utc, away: g2.away, home: g2.home, rating: null, witness: false, removed: true, at: NOW + 200 },
      { game: g3.id, day: g3.day, utc: g3.utc, away: g3.away, home: g3.home, rating: "6.5", witness: false, removed: false, at: NOW + 1 },
    ]);
    const merged = mergePassport(device, account);
    assert.equal(seenEntry(merged, g1.id)?.rating, 9, "el dispositivo lo cambió después");
    assert.equal(seenEntry(merged, g1.id)?.pending, true, "y sigue pendiente de subir");
    assert.equal(seenEntry(merged, g2.id), undefined, "otro dispositivo lo quitó después");
    assert.equal(seenEntry(merged, g3.id)?.rating, 6.5, "lo que solo tiene la cuenta baja");
    assert.equal(mergePassport(merged, account), merged, "sin cambios, el mismo objeto");
  });

  it("lo que la API devuelve (ya leído, con id) se vuelve a leer igual en el dispositivo", () => {
    const rows = [
      { game: g1.id, day: g1.day, utc: "2026-12-03T03:30:00+00:00", away: g1.away, home: g1.home, rating: 10, witness: false, removed: false, at: NOW },
      { game: g2.id, day: g2.day, utc: g2.utc, away: g2.away, home: g2.home, rating: null, witness: false, removed: true, at: NOW + 1 },
    ];
    const server = entriesFromRows(rows);
    assert.equal(server.length, 2);
    const device = entriesFromRows(JSON.parse(JSON.stringify(server)));
    assert.deepEqual(device, server, "un dispositivo nuevo recibe el pasaporte de la cuenta");
    assert.equal(seenEntry(mergePassport(parsePassport(null), device), g1.id)?.rating, 10);
  });

  it("lo ya subido deja de estar pendiente aunque la cuenta no lo devuelva", () => {
    const device = seen(g1);
    const sent = new Map(pendingChanges(device).map((c) => [c.game, c.at]));
    const merged = mergePassport(device, [], sent);
    assert.equal(seenEntry(merged, g1.id)?.pending, undefined);
    assert.equal(pendingChanges(merged).length, 0);
    // Cambiado otra vez mientras se subía: sigue pendiente
    const edited = rateSeen(device, g1.id, 8, NOW + 500);
    assert.equal(seenEntry(mergePassport(edited, [], sent), g1.id)?.pending, true);
  });
});

describe("temporadas, sellos e insignias", () => {
  it("la temporada empieza a contar en agosto y siempre está la de ahora", () => {
    assert.equal(seasonOfDay("2026-10-21"), "2026-27");
    assert.equal(seasonOfDay("2027-06-10"), "2026-27");
    assert.equal(seasonOfDay("2027-08-01"), "2027-28");
    const p = seen(g1, game(9, "2026-03-01", "2026-03-02T01:00:00Z", LAL, BOS));
    assert.deepEqual(passportSeasons(p, NOW), ["2026-27", "2025-26"]);
    assert.deepEqual(passportSeasons(EMPTY_PASSPORT, NOW), ["2026-27"]);
  });

  it("un sello por franquicia con cuántos y la jornada del primero", () => {
    const stamps = stampsOf(seenIn(seen(g1, g2, g3), "2026-27"), TEAMS);
    const by = Object.fromEntries(stamps.map((s) => [s.team.abbreviation, s]));
    assert.equal(by.LAL.count, 2);
    assert.equal(by.LAL.first, "2026-11-16");
    assert.equal(by.BOS.first, "2026-11-16");
    assert.equal(by.NYK.first, "2026-11-20");
    assert.equal(stamps.length, TEAMS.length);
  });

  it("hora de España del salto inicial (horario de invierno y de verano)", () => {
    assert.equal(madridKickoffHour("2026-11-17T03:00:00Z"), 4);
    assert.equal(madridKickoffHour("2027-04-10T01:00:00Z"), 3);
  });

  it("insignias: vistos, franquicias, doble sesión, trasnochador, incondicional, crítico y testigo", () => {
    const owl = (n: number) => game(100 + n, `2026-12-0${n}`, `2026-12-0${n + 1}T02:30:00Z`, LAL, DEN); // 3:30 en España
    let p = seen(g1, g2, g3, owl(1), owl(2), owl(3), owl(4));
    p = rateSeen(p, g1.id, 8, NOW + 100);
    p = grantWitness(p, new Map([[g1.id, 9.6]]), 2, NOW + 200).passport;
    const badges = Object.fromEntries(badgesOf(seenIn(p, "2026-27")).map((b) => [b.id, b]));
    assert.equal(badges["primer-sello"].earned, true);
    assert.equal(badges.abonado.progress, 7);
    assert.equal(badges["doble-sesion"].earned, true);
    assert.equal(badges.trasnochador.progress, 5, "las cuatro de las 3:30 y la de las 4:00");
    assert.equal(badges.trasnochador.earned, true);
    assert.equal(badges.incondicional.progress, 6, "seis de los Lakers");
    assert.equal(badges.critico.progress, 1);
    assert.equal(badges.testigo.earned, true);
    assert.equal(badges.testigo.count, 1);
    assert.equal(badges["media-liga"].progress, 4);
    assert.equal(BADGES.length, new Set(BADGES.map((b) => b.id)).size);
  });

  it("insignias: cuatro de cada metal, y dentro de cada serie el metal nunca baja al subir el objetivo", () => {
    const count = (tier: string) => BADGES.filter((b) => b.tier === tier).length;
    assert.deepEqual([count("bronce"), count("plata"), count("oro")], [4, 4, 4]);
    const rank = { bronce: 0, plata: 1, oro: 2 } as const;
    const series = [
      ["primer-sello", "abonado", "socio", "palco", "cien-noches"],
      ["media-liga", "pasaporte-completo"],
    ];
    for (const ids of series) {
      const tiers = ids.map((id) => rank[BADGES.find((b) => b.id === id)!.tier]);
      assert.deepEqual(tiers, [...tiers].sort((x, y) => x - y), ids.join(" → "));
    }
  });

  it("resumen: tu media, tu mejor partido y el equipo que más has visto; la media de Hoopmeter solo con notas", () => {
    let p = seen(g1, g2, g3);
    p = rateSeen(p, g1.id, 9, NOW + 10);
    p = rateSeen(p, g3.id, 6.5, NOW + 11);
    const list = seenIn(p, "2026-27");
    const levelOne = seasonSummary("2026-27", list, TEAMS, null);
    assert.equal(levelOne.seen, 3);
    assert.equal(levelOne.franchises, 4);
    assert.equal(levelOne.average, 7.8);
    assert.equal(levelOne.best?.entry.id, g1.id);
    assert.equal(levelOne.topTeam?.team.abbreviation, "BOS", "empate a dos: el primero de la lista");
    assert.equal(levelOne.hoopmeterAverage, null);
    const levelTwo = seasonSummary("2026-27", list, TEAMS, new Map([[g1.id, 8.1], [g2.id, 6.2], [g3.id, null]]));
    assert.equal(levelTwo.hoopmeterAverage, 7.2);
  });
});

describe("notas de Hoopmeter (Nivel 2 o 3)", () => {
  it("ids válidos, sin repetir y con tope", () => {
    assert.deepEqual(readScoreIds(`${g1.id},${g2.id},${g1.id}`), [g1.id, g2.id]);
    assert.equal(readScoreIds("abc"), null);
    assert.equal(readScoreIds(null), null);
    assert.equal(readScoreIds(Array.from({ length: 201 }, (_, i) => game(i + 1, "2026-11-16", g1.utc, LAL, BOS).id).join(",")), null);
  });

  it("la respuesta se lee sin fiarse", () => {
    const scores = readScores({ scores: { [g1.id]: 8.2, [g2.id]: null, malo: 3, [g3.id]: "9" } });
    assert.deepEqual([...scores], [
      [g1.id, 8.2],
      [g2.id, null],
      [g3.id, null],
    ]);
  });
});
