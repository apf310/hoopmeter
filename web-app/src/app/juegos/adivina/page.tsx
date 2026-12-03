import { redirect } from "next/navigation";

/**
 * Tarea 8.13: fuera de las ligas privadas no se juega a nada más que al Reto del día (`/juegos`). Este reto vuelve como
 * reto de las ligas en la Tarea 8.14; mientras, su dirección lleva a Juegos (temporal: 307).
 */
export default function OldChallengePage() {
  redirect("/juegos");
}
