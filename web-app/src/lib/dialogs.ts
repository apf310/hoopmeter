import { useEffect, useEffectEvent, useState, type MouseEvent, type SyntheticEvent } from "react";

/*
 * Ventanas y páginas escondidas (Tarea 8.16). Con `cacheComponents`, Next 16 no desmonta la página de la que sales: la
 * esconde dentro de un `<Activity>`, que deja su DOM y corre las limpiezas de sus efectos. Un `<dialog>` abierto con
 * `showModal()` seguiría en la capa superior del navegador y dejaría inerte la página nueva (ningún clic funciona). Por eso
 * todas las ventanas se cierran en esas limpiezas (al esconderse la página o desmontarse) y al pulsar un enlace de dentro.
 */

/**
 * Un `<dialog>` nativo modal: se abre al montarse, sin scroll de la página de detrás mientras está abierto. `onClose` llega
 * al cerrarlo de cualquier forma (botón, Escape, tocar fuera, un enlace de dentro o esconderse su página). Uso:
 * `<dialog {...props}>`; para cerrarlo, `dialog?.close()`.
 */
export function useModalDialog(onClose: () => void) {
  // En estado (no en ref): hay ventanas que se abren dentro del `<dialog>` (`PortalContainer`) y lo necesitan al pintarse
  const [dialog, setDialog] = useState<HTMLDialogElement | null>(null);

  useEffect(() => {
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    const root = document.documentElement;
    const previous = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previous;
      // Fuera de la capa superior. Su evento `close` llega después y cierra también el estado; en el doble montaje del
      // modo estricto llega con la ventana abierta otra vez y no hace nada (ver `onClose` abajo).
      dialog.close();
    };
  }, [dialog]);

  return {
    dialog,
    props: {
      ref: setDialog,
      onClose: (event: SyntheticEvent<HTMLDialogElement>) => {
        if (!event.currentTarget.open) onClose();
      },
      onClick: (event: MouseEvent<HTMLDialogElement>) => {
        const box = event.currentTarget;
        // Tocar fuera del panel (el fondo) lo cierra
        if (event.target === box) return box.close();
        if (followsLink(event)) box.close();
      },
    },
  };
}

/**
 * Una ventana con su estado en React (las de Base UI): se cierra al esconderse su página. Base UI quita el bloqueo del
 * scroll en esas limpiezas, pero la ventana seguiría abierta al volver; sin enlaces dentro, no hace falta más.
 */
export function useCloseOnHide(open: boolean, close: () => void) {
  const onHide = useEffectEvent(() => {
    if (open) close();
  });
  useEffect(() => () => onHide(), []);
}

/** Un clic que va a seguir un enlace en esta pestaña (no con Ctrl/⌘, ni a otra ventana, ni una descarga). */
function followsLink(event: MouseEvent): boolean {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
  const link = event.target instanceof Element ? event.target.closest("a[href]") : null;
  if (!link || link.hasAttribute("download")) return false;
  const target = link.getAttribute("target");
  return !target || target === "_self";
}
