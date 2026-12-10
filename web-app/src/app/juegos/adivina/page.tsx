import { redirect } from "next/navigation";

/**
 * Tarea 8.17: cada juego se juega solo como el Reto del día, que cada día es uno de los cinco (`/juegos/reto`). Esta
 * dirección lleva allí (temporal: 307).
 */
export default function OldChallengePage() {
  redirect("/juegos/reto");
}
