// Notas de Hoopmeter de los partidos de tu pasaporte (Tarea 8.12): `?ids=0022600001,0022600002` → {scores: {id: nota|null}}.
// Solo la pide el pasaporte en Nivel 2 o 3 (es la nota: Nivel 2). Lista blanca: id y nota, nunca marcador, estado ni
// ganador. Los ids son los del dispositivo de cada uno: no pasa por la CDN.
import { connection } from "next/server";
import { readScoreIds } from "@/lib/pasaporte";
import { getExcitementScores } from "@/lib/queries";

export async function GET(request: Request) {
  await connection();
  const ids = readScoreIds(new URL(request.url).searchParams.get("ids"));
  if (!ids) return Response.json({ error: "Parámetro: ids=<hasta 200 partidos separados por comas>" }, { status: 400 });

  let found: Map<string, number>;
  try {
    found = await getExcitementScores(ids);
  } catch (error) {
    console.error("[api/pasaporte/notas]", error instanceof Error ? error.message : error);
    return Response.json({ error: "Notas no disponibles" }, { status: 502 });
  }
  const scores = Object.fromEntries(ids.map((id) => [id, found.get(id) ?? null]));
  return Response.json({ scores }, { headers: { "Cache-Control": "private, max-age=60" } });
}
