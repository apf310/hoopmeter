"use client";

import Link from "next/link";
import { PORTAL_PATH } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { rememberAppPath } from "./portal-return";

/** Mando en pixel (16×12) del botón-portal, en el naranja del portal. */
function PixelPad({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 12" shapeRendering="crispEdges" aria-hidden className={className}>
      <g fill="#fe6e00">
        <rect x="3" y="1" width="10" height="1" />
        <rect x="2" y="2" width="12" height="1" />
        <rect x="1" y="3" width="14" height="6" />
        <rect x="1" y="9" width="4" height="2" />
        <rect x="11" y="9" width="4" height="2" />
      </g>
      <g fill="#111622">
        <rect x="3" y="5" width="3" height="1" />
        <rect x="4" y="4" width="1" height="3" />
        <rect x="11" y="4" width="1" height="1" />
        <rect x="12" y="6" width="1" height="1" />
      </g>
    </svg>
  );
}

/** Flecha de "sales a otro sitio" en la esquina. */
function PixelExit({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 7 7" shapeRendering="crispEdges" aria-hidden className={cn("absolute", className)}>
      <g fill="#fe6e00">
        <rect x="2" y="0" width="5" height="1" />
        <rect x="6" y="1" width="1" height="4" />
        <rect x="5" y="1" width="1" height="1" />
        <rect x="4" y="2" width="1" height="1" />
        <rect x="3" y="3" width="1" height="1" />
        <rect x="2" y="4" width="1" height="1" />
        <rect x="1" y="5" width="1" height="1" />
        <rect x="0" y="6" width="1" height="1" />
      </g>
    </svg>
  );
}

// Estilo del portal (esquinas rectas, borde de 2 px y sombra dura) en la app: al pulsarlo se hunde sin mover nada más
const PORTAL_BUTTON =
  "relative flex border-2 border-[#fe6e00] bg-[#111622] text-white transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-400";

/**
 * Botón-portal de Minijuegos (Tarea 8B.1, prototipo del 17-dic): no es una pestaña, lleva a otro sitio con otro estilo.
 * En el móvil, a la derecha de la barra de 4 pestañas y separado por una línea; en el escritorio, al pie de la Sidebar.
 */
export function PortalButton({ variant }: { variant: "bar" | "sidebar" }) {
  if (variant === "bar") {
    return (
      <Link
        href={PORTAL_PATH}
        onClick={rememberAppPath}
        aria-label="Minijuegos: abrir el portal arcade"
        className={cn(
          PORTAL_BUTTON,
          "h-[44px] w-full flex-col items-center justify-center gap-1 rounded-[2px] shadow-[3px_3px_0_#7c2d12] active:shadow-[1px_1px_0_#7c2d12]"
        )}
      >
        <PixelPad className="h-[18px] w-6" />
        <span className="font-display text-[12px] font-extrabold uppercase leading-none tracking-[0.04em]">Minijuegos</span>
        <PixelExit className="right-[3px] top-[3px] size-[7px]" />
      </Link>
    );
  }
  return (
    <Link
      href={PORTAL_PATH}
      onClick={rememberAppPath}
      aria-label="Minijuegos: abrir el portal arcade"
      className={cn(
        PORTAL_BUTTON,
        // En pantallas bajas (≤ 720 px), más compacto: deja sitio a los favoritos de la Sidebar
        "h-[84px] items-center gap-3.5 rounded-[2px] px-4 shadow-[4px_4px_0_#7c2d12] active:shadow-[1px_1px_0_#7c2d12] short:h-[56px]"
      )}
    >
      <PixelPad className="h-[30px] w-10 shrink-0 short:h-6 short:w-8" />
      <span className="flex flex-col gap-1.5">
        <span className="font-display text-[22px] font-extrabold uppercase leading-none tracking-[0.03em] short:text-[19px]">Minijuegos</span>
        <span className="text-balance text-xs leading-tight text-slate-400 short:hidden">Portal arcade · modo libre</span>
      </span>
      <PixelExit className="right-1.5 top-1.5 size-[9px]" />
    </Link>
  );
}
