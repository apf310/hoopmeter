import { redirect } from "next/navigation";

/**
 * Tarea 8.18: el Quinteto ya no está en la app (su código vuelve del historial de git cuando toque y sus tablas siguen en la
 * base de datos). Esta dirección lleva a Juegos (temporal: 307).
 */
export default function RetiredPage() {
  redirect("/juegos");
}
