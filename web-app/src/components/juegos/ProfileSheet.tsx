"use client";

import { useEffect, useState } from "react";
import { Flag, Flame, X } from "lucide-react";
import { UserAvatar } from "@/components/account/UserAvatar";
import { PrizeShowcase } from "@/components/prizes/PrizeShowcase";
import { PortalContainer } from "@/components/ui/portal-container";
import { aliasKey } from "@/lib/alias";
import { reportPhoto, useAccount } from "@/lib/account-store";
import { useModalDialog } from "@/lib/dialogs";
import { rankText, sinceText, type Profile } from "@/lib/ranking";
import { loadProfile, RankingError } from "@/lib/ranking-client";
import { cn } from "@/lib/utils";
import { formatPoints, LIGAS } from "@/lib/reto";
import { BallIcon, LigaArt } from "./liga/LigaArt";

/**
 * El perfil de un alias al tocarlo en el ranking (Tarea 8.6): su liga y sus puntos del Reto (Tarea 8.13), su racha, desde
 * cuándo juega, su puesto en el general y su vitrina con tres piezas (Tarea 8.7). Hoja inferior en el móvil, panel lateral
 * en el escritorio. Solo lo público: nunca nada de Google. Igual en los tres niveles de spoilers. Su imagen (Tarea 8.22),
 * y si es una foto, "Denunciar foto" para quien tiene cuenta (con 3 denuncias se quita: `account_photo_report`).
 */
export function ProfileSheet({ alias, onClose }: { alias: string; onClose: () => void }) {
  // Las ventanas que se abren desde la vitrina se abren dentro (`PortalContainer`)
  const { dialog, props } = useModalDialog(onClose);
  const [loaded, setLoaded] = useState<{ alias: string; profile: Profile | null; failure: string | null } | null>(null);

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
  const liga = profile ? (LIGAS.find((l) => l.id === profile.liga) ?? null) : null;

  return (
    <dialog
      {...props}
      aria-labelledby="profile-sheet-title"
      // Escape cierra primero la pieza abierta encima (o su ventana de compartir), no el perfil
      onCancel={(event) => event.currentTarget.querySelector('[role="dialog"]') && event.preventDefault()}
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
          <div className="relative w-20 shrink-0">
            {profile && liga ? (
              <>
                <UserAvatar avatar={profile.avatar} alias={profile.alias} className="size-20 shadow-[0_8px_16px_rgb(0_0_0/0.6)] ring-3 ring-white/15" />
                <LigaArt id={liga.id} size={48} className="absolute -bottom-2 -right-3 size-10 drop-shadow-[0_3px_4px_rgb(0_0_0/0.8)]" />
              </>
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
          {profile?.avatar?.startsWith("p:") && <ReportPhoto key={profile.alias} alias={profile.alias} />}
        </>
      )}
    </dialog>
  );
}

/**
 * "Denunciar foto" (Tarea 8.22): solo con cuenta y nunca en tu propio perfil. Pide un segundo toque para que un roce no
 * denuncie a nadie; el servidor cuenta una denuncia por cuenta y foto.
 */
function ReportPhoto({ alias }: { alias: string }) {
  const account = useAccount();
  const [step, setStep] = useState<"idle" | "confirm" | "sending" | "done">("idle");
  const [message, setMessage] = useState<string | null>(null);
  if (account.status !== "ready" || aliasKey(account.account.alias) === aliasKey(alias)) return null;

  const send = async () => {
    setStep("sending");
    const result = await reportPhoto(alias);
    setMessage(result.message);
    setStep(result.ok ? "done" : "idle");
  };

  return (
    <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 border-t border-slate-800 px-5 py-3 text-sm">
      {step === "done" ? (
        <p role="status" className="text-slate-300">
          {message}
        </p>
      ) : step === "idle" ? (
        <>
          <button
            type="button"
            onClick={() => setStep("confirm")}
            className="inline-flex items-center gap-1.5 text-slate-400 outline-none transition-colors hover:text-red-300 focus-visible:text-red-300 focus-visible:underline"
          >
            <Flag aria-hidden className="size-4" />
            Denunciar foto
          </button>
          {message && <p className="text-red-300">{message}</p>}
        </>
      ) : (
        <>
          <span className="text-slate-300">¿Denunciar la foto de @{alias}?</span>
          <button
            type="button"
            disabled={step === "sending"}
            onClick={send}
            className="font-semibold text-red-300 outline-none hover:text-red-200 focus-visible:underline disabled:opacity-60"
          >
            {step === "sending" ? "Enviando…" : "Sí, denunciar"}
          </button>
          <button
            type="button"
            disabled={step === "sending"}
            onClick={() => setStep("idle")}
            className="text-slate-400 outline-none hover:text-white focus-visible:underline disabled:opacity-60"
          >
            Cancelar
          </button>
        </>
      )}
    </div>
  );
}
