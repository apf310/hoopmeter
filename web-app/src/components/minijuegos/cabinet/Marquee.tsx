"use client";

import Link from "next/link";
import type { MouseEvent } from "react";
import { UserAvatar } from "@/components/account/UserAvatar";
import { LogoMark } from "@/components/layout/LogoMark";
import { appReturnPath } from "@/components/layout/portal-return";
import { useAccount } from "@/lib/account-store";
import type { Minigame } from "@/lib/minijuegos";
import { playSound, setSoundMuted, useSoundMuted } from "@/lib/minijuegos-sound";
import { PORTAL_PATH } from "@/lib/nav";
import { useMyPrizes } from "@/lib/prizes-client";
import { cn } from "@/lib/utils";
import { PixelCrown, PixelLogo } from "../PixelLogo";
import { ACCOUNT_HREF } from "../PortalHeader";
import { useCabinet } from "./cabinet-context";
import { PixelArrow, PixelSpeaker } from "./icons";

const FOCUS = "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cab-yellow";
const KEY = cn("cab-key inline-flex h-11.5 items-center justify-center gap-2 font-press text-[9px] leading-none text-cab-ink lg:h-11 lg:text-[10px]", FOCUS);

/**
 * La marquesina iluminada, igual en el menú y en los juegos: a la izquierda, volver a la app (en el menú) o al menú (en
 * un juego: es el ESC del móvil); el logo con el título y, a la derecha, el sonido y tu cuenta. En un juego el título no
 * es el `h1` de la página (lo es el del juego) y en el móvil la marquesina adelgaza para dejar sitio al tablero.
 */
export function Marquee({ game }: { game: Minigame | null }) {
  const Title = game ? "p" : "h1";
  return (
    <header className="cab-marquee">
      <span aria-hidden className="cab-bulbs top-1.5" />
      <span aria-hidden className="cab-bulbs bottom-1.5" />
      <div className={cn("relative grid grid-cols-[1fr_auto_1fr] items-center gap-1.5 px-2 lg:gap-4 lg:px-5 lg:py-5 lg:low:py-3.5", game ? "py-2.5 flat:py-1.5" : "py-4")}>
        {game ? (
          <MenuKey />
        ) : (
          <Link href={appReturnPath()} aria-label="Volver a Hoopmeter" className={cn(KEY, "justify-self-start px-2 lg:px-3.5")}>
            <PixelArrow to="left" className="size-[14px] text-cab-orange" />
            <LogoMark className="size-5 lg:size-6" />
            <span className="hidden xl:inline">VOLVER A HOOPMETER</span>
          </Link>
        )}
        <div className="flex items-center gap-2.5 lg:gap-5">
          <PixelLogo
            label={false}
            className={cn("hidden h-[36px] w-[40px] lg:block lg:h-[54px] lg:w-[60px] lg:low:h-[45px] lg:low:w-[50px]", !game && "min-[400px]:block")}
          />
          <Title className={cn("flex flex-col whitespace-nowrap font-press leading-none text-[#ffe9c2] lg:gap-2.5 lg:low:gap-1.5", game ? "gap-1" : "gap-1.5")}>
            <span className="text-[8px] tracking-[0.12em] [text-shadow:0_2px_0_rgb(0_0_0/0.8)] lg:text-[12px]">
              HOOP<span className="text-[#ff9a45]">METER</span> <span className="text-cab-cyan">{"// "}</span>
            </span>
            <span className={cn("cab-neon lg:text-[32px] lg:low:text-[28px]", game ? "text-[13px]" : "text-[16px]")}>MINIJUEGOS</span>
          </Title>
        </div>
        <div className="flex items-center gap-1.5 justify-self-end lg:gap-2.5">
          <SoundKey />
          <AccountKey />
        </div>
      </div>
    </header>
  );
}

/** En un juego: salir al menú (lo mismo que ESC). Es un enlace de verdad, para abrir el menú en otra pestaña. */
function MenuKey() {
  const { exit } = useCabinet();
  const onClick = (event: MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    exit();
  };
  return (
    <Link href={PORTAL_PATH} onClick={onClick} aria-label="Salir al menú de los minijuegos" aria-keyshortcuts="Escape" className={cn(KEY, "justify-self-start px-2.5 lg:px-3.5")}>
      <PixelArrow to="left" className="size-[14px] text-cab-orange" />
      <span>
        MEN<span className="cab-acute">U</span>
      </span>
      <span className="hidden text-cab-mute lg:inline">ESC</span>
    </Link>
  );
}

function SoundKey() {
  const muted = useSoundMuted();
  return (
    <button
      type="button"
      aria-pressed={muted}
      aria-label="Silenciar los sonidos"
      title={muted ? "Activar el sonido" : "Silenciar"}
      onClick={() => {
        setSoundMuted(!muted);
        if (muted) playSound("move");
      }}
      className={cn(KEY, "w-10 lg:w-11", muted ? "text-cab-mute" : "text-cab-cyan")}
    >
      <PixelSpeaker muted={muted} className="h-[17px] w-5" />
    </button>
  );
}

/** Tu alias con tu imagen y la corona de Fundador, o "ENTRAR". Se abre tu cuenta. */
function AccountKey() {
  const account = useAccount();
  const prizes = useMyPrizes();

  // Mismo hueco mientras se sabe si hay sesión: nada salta
  if (account.status === "unknown" || account.status === "loading") {
    return <span aria-hidden className={cn(KEY, "pointer-events-none w-16 opacity-50 lg:w-32")} />;
  }
  if (account.status !== "ready") {
    return (
      <Link href={ACCOUNT_HREF} className={cn(KEY, "px-2 text-cab-yellow lg:px-3")}>
        {account.status === "signed-out" ? "ENTRAR" : account.status === "needs-alias" ? "TU ALIAS" : "CUENTA"}
      </Link>
    );
  }
  const { alias, avatar } = account.account;
  const founder = prizes?.pieces.find((piece) => piece.piece === "fundador");
  return (
    <Link href={ACCOUNT_HREF} aria-label={`Tu cuenta: @${alias}${founder ? `, fundador número ${founder.place}` : ""}`} className={cn(KEY, "px-1.5 lg:pr-3")}>
      <UserAvatar avatar={avatar} alias={alias} className="size-7 rounded-[2px]" />
      <span className="hidden min-w-0 flex-col items-start gap-1.5 lg:flex">
        <span className="max-w-[7rem] truncate xl:max-w-[9.5rem] py-px">@{alias}</span>
        {founder && (
          <span className="flex items-center gap-1 text-[8px] text-cab-yellow">
            <PixelCrown className="h-[7px] w-[9px]" />
            FUNDADOR {String(founder.place).padStart(3, "0")}
          </span>
        )}
      </span>
    </Link>
  );
}
