import Link from "next/link";
import type { ReactNode } from "react";
import { Check, ChevronLeft } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Cabecera de las pantallas de Juegos (rediseño arcade): "‹ Juegos" como pastilla, antetítulo, título con contorno y
 * sombra, y a la derecha lo que haga falta (compartir, racha…).
 */
export function ArcadeHeader({
  back,
  kicker,
  title,
  sub,
  aside,
  className,
}: {
  back?: { href: string; label: ReactNode };
  kicker?: ReactNode;
  title: ReactNode;
  sub?: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex items-end justify-between gap-3 px-4 pb-3 pt-4 md:px-6 md:pb-5 md:pt-8", className)}>
      <div className="min-w-0">
        {back && (
          <Link
            href={back.href}
            className="mb-2 inline-flex h-8 items-center gap-0.5 rounded-full border border-white/10 bg-slate-900/80 pl-1.5 pr-3 font-display text-xs font-extrabold uppercase tracking-[0.18em] text-slate-200 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] outline-none transition-colors hover:border-orange-400/60 hover:text-white focus-visible:ring-2 focus-visible:ring-orange-400"
          >
            <ChevronLeft aria-hidden className="size-4 text-orange-400" strokeWidth={3} />
            {back.label}
          </Link>
        )}
        {kicker && <p className="truncate font-display text-xs font-bold uppercase tracking-[0.2em] text-orange-300 sm:tracking-[0.28em]">{kicker}</p>}
        <h1 className="arcade-title font-display text-5xl font-extrabold uppercase leading-[0.92] text-white md:text-7xl">{title}</h1>
        {sub && <div className="mt-1.5 min-h-[1lh] text-sm text-slate-300">{sub}</div>}
      </div>
      {aside}
    </header>
  );
}

/** Título de sección: el texto entre dos filos que se apagan hacia fuera. */
export function ArcadeSectionTitle({ id, children, detail, className }: { id?: string; children: ReactNode; detail?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-center gap-3 px-4 pb-2.5 pt-6 md:px-6", className)}>
      <span aria-hidden className="h-0.5 w-5 shrink-0 rounded-full bg-gradient-to-r from-transparent to-orange-400/80" />
      <h2 id={id} className="arcade-text shrink-0 font-display text-lg font-extrabold uppercase tracking-[0.18em] text-white md:text-xl">
        {children}
      </h2>
      <span aria-hidden className="h-0.5 min-w-4 flex-1 rounded-full bg-gradient-to-r from-orange-400/50 via-slate-700/60 to-transparent" />
      {detail != null && <span className="shrink-0 font-display text-sm font-bold uppercase tracking-wider text-slate-400">{detail}</span>}
    </div>
  );
}

/** Pastilla de dato (racha, intentos…): cápsula oscura con borde fino. */
export function ArcadeChip({ children, className, title }: { children: ReactNode; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 bg-slate-950/70 px-3 font-display text-lg font-extrabold uppercase tabular-nums text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.08),0_4px_10px_-4px_rgb(0_0_0/0.8)]",
        className
      )}
    >
      {children}
    </span>
  );
}

/** La gema con el ✓ de un reto hecho (verde si se acertó). */
export function CheckGem({ solved, className = "size-10" }: { solved: boolean; /** El tamaño (por defecto, size-10). */ className?: string }) {
  return (
    <span
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border-2 shadow-[inset_0_2px_0_rgb(255_255_255/0.45),0_3px_0_rgb(0_0_0/0.5)]",
        solved ? "border-emerald-900 bg-gradient-to-b from-emerald-300 to-emerald-600 text-white" : "border-slate-950 bg-gradient-to-b from-slate-500 to-slate-700 text-slate-100",
        className
      )}
    >
      <Check aria-hidden className="size-6 drop-shadow-[0_2px_0_rgb(0_0_0/0.4)]" strokeWidth={3.5} />
    </span>
  );
}
