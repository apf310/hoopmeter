"use client";

import { useEffect, useState, type PointerEvent } from "react";
import { AnimatePresence, m } from "framer-motion";
import { Check, Lock, X } from "lucide-react";
import type { BadgeState, BadgeTier } from "@/lib/pasaporte";
import { cn } from "@/lib/utils";
import { BADGE_COLORS, BadgeMedal } from "./BadgeMedal";

/** Marco metálico de cada metal. */
const METAL: Record<BadgeTier, string> = {
  bronce: "linear-gradient(135deg, #ffd8b0 0%, #c47a45 20%, #6b3518 44%, #e7a873 60%, #7d4322 80%, #f6c294 100%)",
  plata: "linear-gradient(135deg, #ffffff 0%, #bcc6d3 20%, #5f6b7c 44%, #eef2f7 60%, #7c8798 80%, #f8fafc 100%)",
  oro: "linear-gradient(135deg, #fff7cf 0%, #f3c34f 20%, #9a6a0c 44%, #ffe48f 60%, #b4820a 80%, #fff2b3 100%)",
};

/** El mismo metal apagado, para las que aún no tienes. */
const METAL_LOCKED: Record<BadgeTier, string> = {
  bronce: "linear-gradient(135deg, #5c3d29 0%, #24160d 50%, #4a3020 100%)",
  plata: "linear-gradient(135deg, #4b5565 0%, #1b2230 50%, #3d4757 100%)",
  oro: "linear-gradient(135deg, #6a5419 0%, #261d07 50%, #5a4714 100%)",
};

const TIER_NAME: Record<BadgeTier, string> = { bronce: "Bronce", plata: "Plata", oro: "Oro" };

/** El texto del metal, del color del metal. */
const TIER_TEXT: Record<BadgeTier, string> = { bronce: "text-orange-200", plata: "text-slate-100", oro: "text-amber-200" };

/**
 * Las insignias del Pasaporte como cartas coleccionables (rediseño arcade): conseguidas, con marco de bronce, plata u oro y
 * brillo holográfico que sigue al ratón o al dedo; sin conseguir, una silueta oscura con candado y lo que llevas en una
 * barra. Al tocar una, se abre en grande en el centro de la pantalla (y vuelve a su sitio al cerrarla).
 */
export function BadgeCards({ badges }: { badges: BadgeState[] | null }) {
  const [open, setOpen] = useState<BadgeState | null>(null);
  return (
    <>
      <ul className="grid grid-cols-3 gap-2.5 px-3 pb-6 sm:grid-cols-4 md:px-6 lg:grid-cols-6">
        {(badges ?? []).map((badge) => (
          <li key={badge.id}>
            <m.button
              type="button"
              layoutId={`insignia-${badge.id}`}
              onClick={() => setOpen(badge)}
              aria-label={`${badge.name}: ${badge.earned ? "conseguida" : `${badge.progress} de ${badge.target}`}. Ver en grande`}
              className="block w-full rounded-2xl text-left outline-none focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white/80"
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.95 }}
              transition={{ type: "spring", stiffness: 400, damping: 22 }}
            >
              <BadgeFace badge={badge} />
            </m.button>
          </li>
        ))}
      </ul>
      <AnimatePresence>{open && <BadgeDialog key={open.id} badge={open} onClose={() => setOpen(null)} />}</AnimatePresence>
    </>
  );
}

/** Mueve el brillo holográfico (y la inclinación) al sitio del puntero, sin pasar por React. */
function followPointer(event: PointerEvent<HTMLElement>, tilt: number) {
  const el = event.currentTarget;
  const box = el.getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width;
  const y = (event.clientY - box.top) / box.height;
  el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
  el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
  el.style.setProperty("--rx", `${((0.5 - y) * tilt).toFixed(2)}deg`);
  el.style.setProperty("--ry", `${((x - 0.5) * tilt).toFixed(2)}deg`);
}

function resetPointer(event: PointerEvent<HTMLElement>) {
  const el = event.currentTarget;
  el.style.setProperty("--rx", "0deg");
  el.style.setProperty("--ry", "0deg");
  delete el.dataset.pressed;
}

/** La carta: marco metálico, la insignia (o su silueta) y su nombre; sin conseguir, la barra de lo que llevas. */
function BadgeFace({ badge, big = false }: { badge: BadgeState; big?: boolean }) {
  const { earned, tier } = badge;
  const color = BADGE_COLORS[badge.id];
  const tilt = big ? 16 : 10;
  return (
    <div
      className="group/card relative aspect-[5/7] w-full [perspective:800px]"
      onPointerMove={(event) => followPointer(event, tilt)}
      onPointerDown={(event) => {
        followPointer(event, tilt);
        event.currentTarget.dataset.pressed = "";
      }}
      onPointerUp={(event) => delete event.currentTarget.dataset.pressed}
      onPointerLeave={resetPointer}
      onPointerCancel={resetPointer}
    >
      <div
        className={cn(
          "relative size-full transition-transform duration-200 ease-out [transform:rotateX(var(--rx,0deg))_rotateY(var(--ry,0deg))] [transform-style:preserve-3d] motion-reduce:[transform:none]",
          big ? "rounded-3xl p-1.5" : "rounded-2xl p-[3px]"
        )}
        style={{
          background: earned ? METAL[tier] : METAL_LOCKED[tier],
          boxShadow: earned
            ? `0 10px 22px -10px rgb(0 0 0 / 0.9), 0 0 ${big ? 40 : 16}px -6px ${color}`
            : "0 10px 22px -12px rgb(0 0 0 / 0.9)",
        }}
      >
        <div
          className={cn("relative flex size-full flex-col items-center overflow-hidden text-center", big ? "rounded-[1.1rem] px-4 pb-4 pt-3" : "rounded-[13px] px-1.5 pb-2 pt-1.5")}
          style={{
            background: earned
              ? `radial-gradient(120% 75% at 50% 30%, color-mix(in srgb, ${color} 30%, #13203d) 0%, #0a1226 62%, #050913 100%)`
              : "radial-gradient(120% 75% at 50% 30%, #172033 0%, #0a0f1c 70%, #05080f 100%)",
          }}
        >
          {/* El metal, arriba */}
          <span
            className={cn(
              "arcade-text rounded-full border border-black/40 font-display font-extrabold uppercase tracking-[0.2em]",
              big ? "px-3 py-0.5 text-sm" : "px-1.5 text-[0.6rem]",
              earned ? TIER_TEXT[tier] : "text-slate-500"
            )}
            style={{ background: earned ? "rgb(0 0 0 / 0.35)" : "rgb(0 0 0 / 0.25)" }}
          >
            {TIER_NAME[tier]}
          </span>

          {/* La insignia; sin conseguir, su silueta con candado */}
          <div className={cn("relative my-1 min-h-0 flex-1", big ? "w-4/5" : "w-full")}>
            {earned && <span aria-hidden className="absolute inset-[18%] rounded-full blur-xl" style={{ background: `${color}55` }} />}
            {/* Encaja en el hueco que quede (la carta tiene siempre la misma proporción) */}
            <BadgeMedal
              id={badge.id}
              earned={earned}
              className={cn("absolute inset-0 m-auto size-full", earned ? "drop-shadow-[0_6px_10px_rgb(0_0_0/0.6)]" : "opacity-90 [filter:brightness(0)_invert(0.2)]")}
            />
            {!earned && (
              <span
                className={cn(
                  "absolute left-1/2 top-1/2 grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-slate-950 bg-gradient-to-b from-slate-500 to-slate-700 shadow-[inset_0_2px_0_rgb(255_255_255/0.3),0_3px_0_rgb(0_0_0/0.6)]",
                  big ? "size-14" : "size-7"
                )}
              >
                <Lock aria-hidden className={cn("text-slate-100 drop-shadow-[0_1px_0_rgb(0_0_0/0.6)]", big ? "size-7" : "size-3.5")} strokeWidth={3} />
              </span>
            )}
          </div>

          <p
            className={cn(
              "arcade-text w-full font-display font-extrabold uppercase leading-[1.05]",
              big ? "text-4xl" : "line-clamp-2 text-[0.8rem] md:text-sm",
              earned ? "text-white" : "text-slate-400"
            )}
          >
            {badge.name}
            {badge.id === "testigo" && badge.count > 1 && <span className="text-amber-300"> ×{badge.count}</span>}
          </p>
          {big && <p className="mt-1 text-sm text-slate-300">{badge.rule}</p>}

          {earned ? (
            <p className={cn("flex items-center gap-1 font-display font-extrabold uppercase tracking-wide text-emerald-300", big ? "mt-3 text-lg" : "mt-1 text-[0.65rem]")}>
              <Check aria-hidden className={big ? "size-5" : "size-3"} strokeWidth={4} />
              Conseguida
            </p>
          ) : (
            <div className={cn("flex w-full items-center gap-1.5", big ? "mt-3" : "mt-1")}>
              <span className={cn("arcade-well flex-1 overflow-hidden rounded-full", big ? "h-3" : "h-1.5")}>
                <span
                  className="block h-full rounded-full bg-gradient-to-r from-slate-500 to-slate-300"
                  style={{ width: `${(badge.progress / badge.target) * 100}%` }}
                />
              </span>
              <span className={cn("font-display font-extrabold tabular-nums text-slate-300", big ? "text-base" : "text-[0.65rem]")}>
                {badge.progress}/{badge.target}
              </span>
            </div>
          )}

          {/* Brillo holográfico: al pasar el ratón o pulsar (en grande, siempre un poco) */}
          {earned && (
            <span
              aria-hidden
              className={cn(
                "arcade-holo pointer-events-none absolute inset-0 transition-opacity duration-300",
                big ? "opacity-45 group-hover/card:opacity-75" : "opacity-0 group-hover/card:opacity-60 group-data-[pressed]/card:opacity-75"
              )}
            />
          )}
          {/* Reflejo fijo del metal en el borde de arriba */}
          <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1/3 bg-gradient-to-b from-white/10 to-transparent" />
        </div>
      </div>
    </div>
  );
}

/**
 * Una insignia en grande, en el centro: la misma carta que vuela desde la cuadrícula (`layoutId`), con su regla y lo
 * que llevas. Se cierra con la ×, Escape o tocando fuera.
 */
function BadgeDialog({ badge, onClose }: { badge: BadgeState; onClose: () => void }) {
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);

  useEffect(() => {
    if (dialog && !dialog.open) dialog.showModal();
  }, [dialog]);

  const missing = badge.target - badge.progress;
  return (
    <dialog
      ref={setDialog}
      aria-label={badge.name}
      onCancel={(event) => {
        // Escape: se cierra con la animación de vuelta, no de golpe
        event.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-white backdrop:bg-transparent"
    >
      <m.div
        aria-hidden
        className="absolute inset-0 bg-slate-950/85"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
      />
      <div className="pointer-events-none relative flex h-full flex-col items-center justify-center gap-4 px-6">
        <m.div layoutId={`insignia-${badge.id}`} className="pointer-events-auto w-[min(72vw,19rem)]" transition={{ type: "spring", stiffness: 260, damping: 26 }}>
          <BadgeFace badge={badge} big />
        </m.div>
        <m.p
          className="arcade-text max-w-xs text-center font-display text-lg font-bold uppercase tracking-wide text-slate-200"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0, transition: { delay: 0.18 } }}
          exit={{ opacity: 0, transition: { duration: 0.1 } }}
        >
          {badge.earned ? "¡Ya es tuya esta temporada!" : missing === 1 ? "Te falta 1" : `Te faltan ${missing}`}
        </m.p>
        <m.button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="pointer-events-auto absolute right-4 top-4 grid size-11 place-items-center rounded-full border-2 border-slate-950 bg-gradient-to-b from-slate-500 to-slate-700 text-white shadow-[inset_0_2px_0_rgb(255_255_255/0.3),0_3px_0_rgb(0_0_0/0.6)] outline-none focus-visible:outline-4 focus-visible:outline-white/80"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.6 }}
        >
          <X aria-hidden className="size-6" strokeWidth={3} />
        </m.button>
      </div>
    </dialog>
  );
}
