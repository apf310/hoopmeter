// Las 8 ligas del Reto diario (Tarea 8.13). El Reto se retiró en la Tarea 8B.1, pero las piezas de Cancha ya ganadas
// (`prizes.ts`) y sus dioramas (`components/juegos/liga/LigaArt.tsx`, `public/ligas/`) se siguen viendo en la cuenta: aquí
// queda solo lo que hace falta para pintarlas. Puro y sin dependencias.

export type LigaId = "barrio" | "amateur" | "universidad" | "profesional" | "allstar" | "mvp" | "leyenda" | "goat";

export type Liga = {
  id: LigaId;
  name: string;
  /** Puntos del Reto con los que se entraba. */
  from: number;
  /** Color de la liga (texto y barra sobre fondo oscuro). */
  color: string;
};

export const LIGAS: readonly Liga[] = [
  { id: "barrio", name: "Barrio", from: 0, color: "#cbd5e1" },
  { id: "amateur", name: "Amateur", from: 30, color: "#4ade80" },
  { id: "universidad", name: "Universidad", from: 100, color: "#f87171" },
  { id: "profesional", name: "Profesional", from: 250, color: "#60a5fa" },
  { id: "allstar", name: "All-Star", from: 500, color: "#d8b4fe" },
  { id: "mvp", name: "MVP", from: 1_000, color: "#fbbf24" },
  { id: "leyenda", name: "Leyenda", from: 1_700, color: "#fde68a" },
  { id: "goat", name: "GOAT", from: 3_000, color: "#67e8f9" },
];

const ligaById = new Map(LIGAS.map((l) => [l.id, l]));
export const isLigaId = (value: unknown): value is LigaId => typeof value === "string" && ligaById.has(value as LigaId);
export const ligaWithId = (id: LigaId): Liga => ligaById.get(id)!;

/** "1.700": los puntos como se leen en España. */
export const formatPoints = (n: number): string => Math.round(n).toLocaleString("es-ES");
