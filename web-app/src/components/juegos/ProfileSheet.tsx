"use client";

import { useEffect, useState } from "react";
import { Flame, X } from "lucide-react";
import { PrizeShowcase } from "@/components/prizes/PrizeShowcase";
import { PortalContainer } from "@/components/ui/portal-container";
import { useSpoilerLevel } from "@/context/SpoilerContext";
import { rankText, sinceText, type Profile } from "@/lib/ranking";
import { loadProfile, RankingError } from "@/lib/ranking-client";
import { cn } from "@/lib/utils";
import { formatPoints, LIGAS } from "@/lib/reto";
import { BallIcon, LigaArt } from "./liga/LigaArt";

/**
 * El perfil de un alias al tocarlo en el ranking (Tarea 8.6): su liga y sus puntos del Reto (Tarea 8.13), su racha, desde
 * cuándo juega, su puesto en el general y su vitrina con tres piezas (Tarea 8.7). Hoja inferior en el móvil, panel lateral
 * en el escritorio. Solo lo público: nunca nada de Google.
 */
export function ProfileSheet({ alias, onClose }: { alias: string; onClose: () => void }) {
  // En estado (no en ref): las ventanas que se abren desde la vitrina se abren dentro (`PortalContainer`)
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);
  // Con el nivel: sus puestos llevan la Porra (Tarea 8.8), al día solo en el Nivel 3
  const level = useSpoilerLevel();
  const key = `${alias}|${level}`;
  const [loaded, setLoaded] = useState<{ key: string; profile: Profile | null; failure: string | null } | null>(null);

  useEffect(() => {
    if (dialog && !dialog.open) dialog.showModal();
  }, [dialog]);

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadProfile(alias, level).then(
      (profile) => !cancelled && setLoaded({ key, profile, failure: null }),
      (error) => !cancelled && setLoaded({ key, profile: null, failure: error instanceof RankingError ? error.message : "No se ha podido conectar." })
    );
    return () => {
      cancelled = true;
    };
  }, [alias, level, key]);

  const current = loaded?.key === key ? loaded : null;
  const profile = current?.profile ?? null;
  const liga = profile ? (LIGAS.find((l) => l.id === profile.liga) ?? null) : null;

  return (
    <dialog
      ref={setDialog}
      aria-labelledby="profile-sheet-title"
      onClose={onClose}
      // Escape cierra primero la pieza abierta encima (o su ventana de compartir), no el perfil
      onCancel={(event) => event.currentTarget.querySelector('[role="dialog"]') && event.preventDefault()}
      onClick={(event) => event.target === event.currentTarget && event.currentTarget.close()}
      className="fixed inset-0 m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain border-0 border-t border-slate-700 bg-slate-950 p-0 text-slate-100 backdrop:bg-slate-950/75 backdrop:backdrop-blur-sm md:my-0 md:ml-auto md:mr-0 md:h-dvh md:max-h-none md:w-[28rem] md:border-l md:border-t-0"
    >
      <header className="relative overflow-hidden border-b border-slate-800">
        <div aria-hidden className="pointer-events-none absolute -left-12 -top-16 size-60 rounded-full opacity-30 blur-3xl" style={{ background: liga?.color ?? "transparent" }} />
        <button
          type="button"
          onClick={() => dialog?.close()}
          aria-label="Cerrar"
          className="absolute right-2 top-2 z-10 p-2 text-white/80 outline-none transition-colors hover:text-white focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          <X className="size-6" />
        </button>
        <div className="relative flex items-center gap-4 px-5 pb-4 pt-6">
          <div className="w-20 shrink-0">
            {liga ? (
              <LigaArt id={liga.id} size={96} className="w-full drop-shadow-[0_8px_16px_rgb(0_0_0/0.6)]" />
            ) : (
              <div className="aspect-square w-full animate-pulse rounded-full bg-slate-900/60" />
            )}
          </div>
          <div className="min-w-0">
            <h2 id="profile-sheet-title" className="truncate text-2xl font-bold text-white">
              @{profile?.alias ?? alias}
            </h2>
            <p className="mt-0.5 flex min-h-[1lh] items-center gap-1.5 font-display text-base font-bold uppercase tracking-[0.15em]" style={{ color: liga?.color }}>
              {profile && liga && (
                <>
                  {liga.name} ·<BallIcon className="size-4" /> {formatPoints(profile.points)} puntos
                </>
              )}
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
          <dl className="border-b border-slate-800 px-5 py-4">
            <dt className="font-display text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">Ranking general · esta temporada</dt>
            <dd className="mt-1 min-h-[2lh]">
              {profile ? (
                profile.place.rank ? (
                  <>
                    <span className="font-display text-3xl font-extrabold text-white tabular-nums">{rankText(profile.place.rank)}</span>
                    <span className="block text-xs text-slate-400">de {profile.place.total.toLocaleString("es-ES")}</span>
                  </>
                ) : (
                  <span className="text-sm text-slate-500">Aún no ha jugado el Reto esta temporada</span>
                )
              ) : (
                <span aria-hidden className="block h-8 w-16 animate-pulse bg-slate-900" />
              )}
            </dd>
          </dl>
          <section aria-labelledby="profile-sheet-showcase" className="border-b border-slate-800">
            <h3 id="profile-sheet-showcase" className="px-5 pt-4 font-display text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">
              Vitrina
            </h3>
            {profile ? (
              <PortalContainer.Provider value={dialog}>
                <PrizeShowcase pieces={profile.showcase} total={profile.pieces} empty="Aún sin premios." />
              </PortalContainer.Provider>
            ) : (
              <div aria-hidden className="grid grid-cols-3 gap-2 px-3 pb-3 pt-2">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="aspect-[4/5] animate-pulse bg-slate-900/60" />
                ))}
              </div>
            )}
          </section>
          <p className="min-h-[1lh] px-5 py-4 text-sm text-slate-400">{profile ? sinceText(profile.since) : ""}</p>
        </>
      )}
    </dialog>
  );
}
