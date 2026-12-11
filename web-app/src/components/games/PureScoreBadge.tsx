import { EyeOff, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  EXCITEMENT_TONE_CLASSES,
  formatExcitementScore,
  getExcitementTone,
} from "@/lib/spoilers";

type PureScoreBadgeProps = {
  /** Solo recibe la nota, nunca el partido: así es imposible filtrar otro dato. */
  score: number | null;
  className?: string;
};

/** Nivel 2 — Solo nota: únicamente el número 1.0 – 10.0 y su color. */
export function PureScoreBadge({ score, className }: PureScoreBadgeProps) {
  const tone = getExcitementTone(score);
  const formatted = formatExcitementScore(score);

  return (
    <span
      aria-label={tone === "pending" ? "Nota pendiente" : `Nota del partido: ${formatted} sobre 10`}
      className={cn(
        "inline-flex min-w-12 items-center justify-center rounded-lg px-2 py-1 font-mono text-lg font-bold tabular-nums ring-1",
        EXCITEMENT_TONE_CLASSES[tone],
        className
      )}
    >
      {formatted}
    </span>
  );
}

/**
 * Nivel 1 (Tarea 8.21): en el hueco de la nota, un aviso apagado de que hay una nota oculta. Sin número ni color, y no
 * recibe nada del partido (quien lo enseña lo decide solo con la hora: `showsHiddenScoreHint`). Se ve con "Nota" arriba.
 */
export function HiddenScoreBadge({ className }: { className?: string }) {
  return (
    <span
      title="Nota oculta: toca Nota arriba para verla"
      className={cn(
        "inline-flex h-9 min-w-12 items-center justify-center gap-0.5 rounded-lg border border-dashed border-slate-700 px-2 text-slate-500",
        className
      )}
    >
      <Star aria-hidden className="size-3.5" strokeWidth={2.25} />
      <EyeOff aria-hidden className="size-3.5" strokeWidth={2.25} />
      <span className="sr-only">Nota oculta</span>
    </span>
  );
}
