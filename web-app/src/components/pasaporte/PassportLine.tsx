"use client";

import { useMemo } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { BadgeMedal } from "@/components/pasaporte/BadgeMedal";
import { gameDayOf } from "@/lib/game-day";
import { useChallengeClock } from "@/lib/games-store";
import { seasonOfDay, seenIn } from "@/lib/pasaporte";
import { usePassport } from "@/lib/pasaporte-store";
import { cn } from "@/lib/utils";

/**
 * La línea del Pasaporte en `/juegos` (Tarea 8.12): cuántos partidos has visto esta temporada y cuántas franquicias
 * llevas selladas. Mismo alto en cualquier estado (lo del dispositivo se pinta al hidratar).
 */
export function PassportLine() {
  const passport = usePassport();
  const clock = useChallengeClock();
  const now = clock?.now ?? null;
  const line = useMemo(() => {
    if (!passport || now === null) return null;
    const seen = seenIn(passport, seasonOfDay(gameDayOf(new Date(now))));
    if (seen.length === 0) return "Apunta los partidos que ves y ponles tu nota";
    const franchises = new Set(seen.flatMap((e) => [e.away, e.home])).size;
    return `${seen.length} ${seen.length === 1 ? "partido visto" : "partidos vistos"} · ${franchises}/30 franquicias`;
  }, [passport, now]);
  return (
    <Link
      href="/juegos/pasaporte"
      className="flex min-h-14 items-center gap-3 border-b border-slate-800 px-4 py-2.5 outline-none transition-colors hover:bg-slate-900/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-orange-400 md:px-8"
    >
      <BadgeMedal id="pasaporte-completo" earned className="size-9" />
      <span className="min-w-0 flex-1">
        <strong className="block font-display text-base font-bold uppercase tracking-wide text-white">Pasaporte</strong>
        <span className={cn("block truncate text-sm", line ? "text-slate-400" : "text-transparent")}>{line ?? "·"}</span>
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-slate-500" />
    </Link>
  );
}
