"use client";

import { useEffect, useRef, useState } from "react";
import { Flame, X } from "lucide-react";
import { DIVISIONS } from "@/lib/games";
import { PERIODS, rankText, sinceText, type Profile } from "@/lib/ranking";
import { loadProfile, RankingError } from "@/lib/ranking-client";
import { cn } from "@/lib/utils";
import { DIVISION_COLORS, DivisionEmblem } from "./DivisionEmblem";
import { formatElo } from "./EloChange";

/**
 * El perfil de un alias al tocarlo en el ranking (Tarea 8.6): su división y su ELO, su racha, desde cuándo juega y su
 * puesto en cada periodo del general. Hoja inferior en el móvil, panel lateral en el escritorio. Solo lo público: nunca
 * nada de Google. (Su vitrina con las piezas llegará con los premios, Tarea 8.7.)
 */
export function ProfileSheet({ alias, onClose }: { alias: string; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [loaded, setLoaded] = useState<{ alias: string; profile: Profile | null; failure: string | null } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadProfile(alias).then(
      (profile) => !cancelled && setLoaded({ alias, profile, failure: null }),
      (error) => !cancelled && setLoaded({ alias, profile: null, failure: error instanceof RankingError ? error.message : "No se ha podido conectar." })
    );
    return () => {
      cancelled = true;
    };
  }, [alias]);

  const current = loaded?.alias === alias ? loaded : null;
  const profile = current?.profile ?? null;
  const index = profile ? DIVISIONS.findIndex((d) => d.id === profile.division) : -1;
  const division = index >= 0 ? DIVISIONS[index] : null;
  const color = DIVISION_COLORS[profile?.division ?? "rookie"];

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="profile-sheet-title"
      onClose={onClose}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      className="fixed inset-0 m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain border-0 border-t border-slate-700 bg-slate-950 p-0 text-slate-100 backdrop:bg-slate-950/75 backdrop:backdrop-blur-sm md:my-0 md:ml-auto md:mr-0 md:h-dvh md:max-h-none md:w-[28rem] md:border-l md:border-t-0"
    >
      <header className="relative overflow-hidden border-b border-slate-800">
        <div aria-hidden className="pointer-events-none absolute -left-12 -top-16 size-60 rounded-full opacity-30 blur-3xl" style={{ background: profile ? color.dark : "transparent" }} />
        <button
          type="button"
          onClick={() => dialogRef.current?.close()}
          aria-label="Cerrar"
          className="absolute right-2 top-2 z-10 p-2 text-white/80 outline-none transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          <X className="size-6" />
        </button>
        <div className="relative flex items-center gap-4 px-5 pb-4 pt-6">
          <div className="w-20 shrink-0">
            {profile && division ? (
              <DivisionEmblem id={division.id} rank={index + 1} className="w-full drop-shadow-[0_6px_18px_rgb(0_0_0/0.6)]" />
            ) : (
              <div className="aspect-[100/112] w-full animate-pulse bg-slate-900/60" />
            )}
          </div>
          <div className="min-w-0">
            <h2 id="profile-sheet-title" className="truncate text-2xl font-bold text-white">
              @{profile?.alias ?? alias}
            </h2>
            <p className={cn("mt-0.5 min-h-[1lh] font-display text-base font-bold uppercase tracking-[0.15em]", profile ? color.text : "text-slate-500")}>
              {profile && division ? `${division.name} · ${formatElo(profile.elo)} ELO` : ""}
            </p>
            <p className="mt-1 flex min-h-[1lh] items-center gap-1.5 text-sm text-slate-300">
              {profile && (
                <>
                  <Flame aria-hidden className={cn("size-4", profile.streak > 0 ? "text-orange-400" : "text-slate-600")} />
                  {profile.streak > 0 ? `Racha de ${profile.streak} ${profile.streak === 1 ? "día" : "días"}` : "Sin racha ahora"}
                </>
              )}
            </p>
          </div>
        </div>
      </header>

      {current?.failure ? (
        <p className="px-5 py-6 text-sm text-red-300">{current.failure}</p>
      ) : (
        <>
          <dl className="grid grid-cols-2 border-b border-slate-800">
            {PERIODS.map((p, i) => {
              const place = profile?.places[p.id];
              return (
                <div key={p.id} className={cn("px-5 py-4", i % 2 === 1 && "border-l border-slate-800", i >= 2 && "border-t border-slate-800")}>
                  <dt className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">{p.label}</dt>
                  <dd className="mt-1 min-h-[2lh]">
                    {place ? (
                      place.rank ? (
                        <>
                          <span className="font-display text-3xl font-extrabold text-white tabular-nums">{rankText(place.rank)}</span>
                          <span className="block text-xs text-slate-400">
                            de {place.total.toLocaleString("es-ES")} · {place.points.toLocaleString("es-ES")} puntos
                          </span>
                        </>
                      ) : (
                        <span className="text-sm text-slate-500">Sin puntuar</span>
                      )
                    ) : (
                      <span aria-hidden className="block h-8 w-16 animate-pulse bg-slate-900" />
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
          <p className="min-h-[1lh] px-5 py-4 text-sm text-slate-400">{profile ? sinceText(profile.since) : ""}</p>
        </>
      )}
    </dialog>
  );
}
