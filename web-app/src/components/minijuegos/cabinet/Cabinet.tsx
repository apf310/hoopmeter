"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import { notePlainNavigation } from "@/components/layout/SharedLink";
import { cabinetScreen, minigamePath, type MinigameId } from "@/lib/minijuegos";
import { playSound } from "@/lib/minijuegos-sound";
import { PORTAL_PATH } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { PortalHeader } from "../PortalHeader";
import { CabinetContext, type CabinetControls } from "./cabinet-context";
import { Marquee } from "./Marquee";
import { dialogOpen, isTyping } from "./use-arcade-keys";
import "./cabinet.css";

/** Lo que tarda la imagen en apagarse y en encenderse (los mismos tiempos que en `cabinet.css`). */
const OFF_MS = 110;
const ON_MS = 170;
/** Si la página nueva no llega, la imagen vuelve. */
const GIVE_UP_MS = 6_000;

type Switch = "off" | "on" | null;

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * El mueble de la recreativa: marquesina, bisel y cristal CRT. Vive en el layout del portal, así que no se vuelve a montar
 * al pasar del menú a un juego: solo cambia lo que hay dentro del cristal, con un apagado y encendido de televisor (~300
 * ms) y sin recargar. Cada pantalla se pinta con `ArcadeScreen`. Los juegos que aún no están dentro (`CABINET_GAMES`) se
 * ven con su página de antes; el árbol es el mismo en los dos casos para que el menú conserve lo elegido.
 */
export function Cabinet({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const screen = cabinetScreen(path);
  const [shown, setShown] = useState(path);
  const [phase, setPhase] = useState<Switch>(null);
  const launched = useRef<MinigameId | null>(null);

  // Ha cambiado la pantalla (también con "atrás"): se enciende la nueva
  if (path !== shown) {
    setShown(path);
    setPhase(screen && cabinetScreen(shown) ? "on" : null);
  }

  useEffect(() => {
    if (!phase) return;
    const timer = window.setTimeout(() => setPhase(null), phase === "on" ? ON_MS : GIVE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const controls = useMemo<CabinetControls>(() => {
    const switchTo = (navigate: () => void) => {
      if (still()) return navigate();
      setPhase("off");
      window.setTimeout(navigate, OFF_MS);
    };
    return {
      switching: phase !== null,
      launch: (id) => {
        if (phase) return;
        playSound("start");
        launched.current = id;
        const to = minigamePath(id);
        switchTo(() => {
          notePlainNavigation(to);
          router.push(to);
        });
      },
      exit: () => {
        if (phase) return;
        playSound("back");
        switchTo(() => {
          notePlainNavigation(PORTAL_PATH);
          // Si se vino del menú, hacia atrás: el historial no crece con cada partida
          if (previousPath() === PORTAL_PATH) router.back();
          else router.push(PORTAL_PATH);
        });
      },
      takeLaunch: (id) => {
        const yes = launched.current === id;
        launched.current = null;
        return yes;
      },
    };
  }, [phase, router]);

  // ESC sale de cualquier juego. En la fase de captura: una ventana abierta aún está ahí y la tecla es para cerrarla
  const inGame = screen !== null && screen !== "menu";
  const onEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || !inGame || isTyping(event) || dialogOpen()) return;
    event.preventDefault();
    controls.exit();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => onEscape(event);
    window.addEventListener("keydown", listener, { capture: true });
    return () => window.removeEventListener("keydown", listener, { capture: true });
  }, []);

  return (
    <CabinetContext value={controls}>
      {screen ? null : <PortalHeader />}
      <main className={cn("mx-auto w-full max-w-[1440px] flex-1", screen ? "md:px-4 md:pb-10 md:pt-5 flat:p-0!" : "px-4 pb-7 pt-4 md:px-10 md:pb-10 md:pt-5")}>
        <div data-game={inGame ? "" : undefined} className={screen ? "cab font-press text-cab-ink" : undefined}>
          {screen ? <Marquee game={screen === "menu" ? null : screen} /> : null}
          <div className={screen ? "cab-bezel" : undefined}>
            <div className={screen ? "cab-glass" : undefined}>
              {children}
              {screen && phase ? (
                <div aria-hidden data-phase={phase} className="cab-switch">
                  <span className="cab-switch-tube">
                    <span className="cab-switch-beam" />
                  </span>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </main>
    </CabinetContext>
  );
}

/** La página anterior del historial (los navegadores sin Navigation API no lo dicen). */
function previousPath(): string | null {
  try {
    const { navigation } = window as unknown as { navigation?: { currentEntry: { index: number } | null; entries: () => { url: string | null }[] } };
    const url = navigation?.currentEntry && navigation.entries()[navigation.currentEntry.index - 1]?.url;
    return url ? new URL(url).pathname : null;
  } catch {
    return null;
  }
}
