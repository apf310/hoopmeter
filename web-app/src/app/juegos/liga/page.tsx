import { redirect } from "next/navigation";

/**
 * Tarea 8.18: las ligas privadas y abiertas ya no están en la app (su código vuelve del historial de git cuando toque y
 * sus tablas siguen en la base de datos). Esta dirección (y los enlaces de invitación, `/juegos/liga#CODIGO`) lleva a
 * Juegos (temporal: 307).
 */
export default function RetiredPage() {
  redirect("/juegos");
}
