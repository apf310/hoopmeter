import { useEffect, useEffectEvent } from "react";
import { useCabinet } from "./cabinet-context";

/** Las flechas, Enter o Espacio ("enter"), Retroceso ("back") y los caracteres sueltos en mayúscula ("1", "A"). */
export type ArcadeKey = "up" | "down" | "left" | "right" | "enter" | "back" | (string & {});

const NAMED: Record<string, ArcadeKey> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "enter", " ": "enter", Backspace: "back" };

/** Con una ventana abierta (un perfil, compartir), el teclado es suyo. */
export const dialogOpen = () => document.querySelector('dialog[open], [role="dialog"], [role="alertdialog"]') !== null;

/** Si se está escribiendo (el buscador de jugadores). */
export const isTyping = (event: KeyboardEvent) => event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]") !== null;

/**
 * El teclado de la recreativa, en toda la página: sin tener que tocar antes nada. `onKey` devuelve true si ha usado la
 * tecla. El tabulador no se toca (sigue pasando de un control a otro, como en cualquier web), Enter y Espacio encima de
 * otro botón o enlace hacen lo suyo y, con una ventana abierta o durante la transición, no hace nada.
 */
export function useArcadeKeys(onKey: (key: ArcadeKey) => boolean) {
  const { switching } = useCabinet();
  const handle = useEffectEvent((event: KeyboardEvent) => {
    if (switching || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || isTyping(event) || dialogOpen()) return;
    const key = NAMED[event.key] ?? (event.key.length === 1 ? event.key.toUpperCase() : null);
    if (key === null) return;
    if (key === "enter") {
      if (event.repeat) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("a, button, summary") && !target.closest('[role="listbox"]')) return;
    }
    if (onKey(key)) event.preventDefault();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handle(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
