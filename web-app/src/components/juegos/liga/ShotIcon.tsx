import type { ShotId } from "@/lib/reto";

/** Desde dónde se tira cada uno (media pista vista desde arriba, aro arriba). */
const SPOT: Record<ShotId, [x: number, y: number]> = { libre: [32, 25], dos: [45, 18], triple: [11, 37] };

/**
 * Lo que valía el Reto como un tiro (Tarea 8.13): tiro libre, de dos o triple, con su trayectoria hasta el aro. Solo se
 * pinta al acabar: antes, lo que vale es secreto.
 */
export function ShotIcon({ shot, className }: { shot: ShotId; className?: string }) {
  const [x, y] = SPOT[shot];
  const cx = (x + 32) / 2 + (shot === "triple" ? -2 : 4);
  return (
    <svg viewBox="0 0 64 48" aria-hidden className={className}>
      <rect x="2" y="2" width="60" height="44" rx="2" fill="#0d1629" stroke="#334155" />
      <rect x="25" y="2" width="14" height="23" fill="rgb(249 115 22 / 0.12)" stroke="#475569" />
      <path d="M7 2V11A25.5 25.5 0 0 0 57 11V2" fill="none" stroke="#475569" />
      <circle cx="32" cy="25" r="6" fill="none" stroke="#475569" />
      <path d="M27 5.5h10" stroke="#94a3b8" strokeWidth="1.2" />
      <circle cx="32" cy="8.2" r="2.3" fill="none" stroke="#f97316" strokeWidth="1.2" />
      <path d={`M${x} ${y}Q${cx} ${Math.min(y, 8) - 8} 32 8.5`} fill="none" stroke="#fdba74" strokeWidth="1.1" strokeDasharray="2 2" />
      <circle cx={x} cy={y} r="3.2" fill="#f97316" />
    </svg>
  );
}
