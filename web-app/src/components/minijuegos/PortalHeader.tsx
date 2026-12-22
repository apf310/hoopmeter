"use client";

import Link from "next/link";
import { UserAvatar } from "@/components/account/UserAvatar";
import { LogoMark } from "@/components/layout/LogoMark";
import { appReturnPath } from "@/components/layout/portal-return";
import { useAccount } from "@/lib/account-store";
import { PORTAL_PATH } from "@/lib/nav";
import { useMyPrizes } from "@/lib/prizes-client";
import { cn } from "@/lib/utils";
import { PixelArrowLeft, PixelCrown, PixelLogo } from "./PixelLogo";
import { pxButton, pxTag, PX_FOCUS } from "./ui";

/** La cuenta se abre desde el portal (en el móvil no tiene pestaña) y vuelve a él. */
export const ACCOUNT_HREF = `/cuenta?volver=${encodeURIComponent(PORTAL_PATH)}`;

/**
 * Cabecera de las páginas de cada juego (Tarea 8B.1): "← Volver a Hoopmeter" con el logo de la app (a la página de la que
 * se vino), el logo pixel con "MINIJUEGOS" (en escritorio) y tu alias con la insignia de Fundador, o "Entrar". El menú y
 * los juegos que ya van dentro de la recreativa no la llevan: tienen la marquesina del mueble (`cabinet/Cabinet.tsx`).
 */
export function PortalHeader() {
  return (
    <header className="flex flex-col gap-4 px-4 pt-[calc(1rem+env(safe-area-inset-top))] md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center md:gap-6 md:px-10 md:pt-7">
      <div className="flex items-center justify-between gap-2 md:contents">
        <Link href={appReturnPath()} className={pxButton({}, "h-[42px] px-3 font-arcade text-[13px] font-bold uppercase tracking-[0.06em] md:h-11 md:justify-self-start md:px-4 md:text-sm")}>
          <PixelArrowLeft className="size-2.5" />
          <LogoMark className="size-[22px] md:size-6" />
          <span className="md:hidden">Hoopmeter</span>
          <span className="hidden md:inline">Volver a Hoopmeter</span>
        </Link>
        <div className="flex items-center gap-3 md:order-3 md:justify-self-end">
          <span className={pxTag("gold", "hidden px-2 py-[5px] text-[11px] lg:inline-block")}>Modo libre</span>
          <AccountChip />
        </div>
      </div>
      <Brand />
    </header>
  );
}

/** Logo pixel, "HOOPMETER //" y "MINIJUEGOS": el enlace a la portada del portal. */
function Brand() {
  return (
    <Link href={PORTAL_PATH} aria-label="Minijuegos: portada del portal" className={cn("hidden items-center gap-[18px] md:order-2 md:flex", PX_FOCUS)}>
      <PixelLogo label={false} className="h-[72px] w-20 drop-shadow-[4px_4px_0_#000]" />
      <span className="flex min-w-0 flex-col gap-2">
        <span className="font-score text-[11px] font-bold tracking-[0.25em] text-px-ink">
          HOOP<span className="text-orange-500">METER</span> <span className="text-px-mute">{"//"}</span>
        </span>
        <span className="font-pixel text-[42px] font-bold leading-none text-px-orange [text-shadow:4px_4px_0_#000]">MINIJUEGOS</span>
      </span>
    </Link>
  );
}

const CHIP = "h-[42px] md:h-11";

/** Tu alias con tu imagen y la insignia de Fundador (si la tienes), o "Entrar". Se abre tu cuenta. */
function AccountChip() {
  const account = useAccount();
  const prizes = useMyPrizes();

  if (account.status === "unknown" || account.status === "loading") {
    // Mismo hueco mientras se sabe si hay sesión: nada salta
    return <span aria-hidden className={cn(CHIP, "w-[118px] rounded-[2px] border-2 border-px-line bg-px-panel")} />;
  }
  if (account.status === "signed-out") {
    return (
      <Link href={ACCOUNT_HREF} className={pxButton({ tone: "orange" }, cn(CHIP, "px-4 font-pixel text-[13px] font-bold"))}>
        ENTRAR
      </Link>
    );
  }
  if (account.status !== "ready") {
    return (
      <Link href={ACCOUNT_HREF} className={pxButton({}, cn(CHIP, "px-3 font-arcade text-[13px] font-bold uppercase tracking-[0.06em]"))}>
        {account.status === "needs-alias" ? "Elige tu alias" : "Tu cuenta"}
      </Link>
    );
  }

  const { alias, avatar } = account.account;
  const founder = prizes?.pieces.find((piece) => piece.piece === "fundador");
  return (
    <Link
      href={ACCOUNT_HREF}
      aria-label={`Tu cuenta: @${alias}${founder ? `, fundador número ${founder.place}` : ""}`}
      className={pxButton({}, cn(CHIP, "justify-start gap-2 pl-[5px] pr-2.5 md:gap-2.5 md:pl-1.5 md:pr-3"))}
    >
      <UserAvatar avatar={avatar} alias={alias} className="size-7 rounded-[2px] md:size-[30px]" />
      <span className="flex min-w-0 flex-col gap-[3px]">
        <span className="max-w-[9rem] truncate text-[13px] font-bold leading-none md:text-sm">@{alias}</span>
        {founder && (
          <span className="flex items-center gap-1 font-score text-[10px] font-bold leading-none text-px-gold">
            <PixelCrown className="h-[7px] w-[9px]" />
            FUNDADOR {String(founder.place).padStart(3, "0")}
          </span>
        )}
      </span>
    </Link>
  );
}
