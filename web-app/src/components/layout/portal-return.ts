// A dónde vuelve "← Volver a Hoopmeter" del portal de Minijuegos (Tarea 8B.1): la página de la app desde la que se entró
// por el botón-portal, solo en memoria (sin recarga, el portal y la app comparten la página). Abierto desde un enlace o
// recargado, Inicio.

let returnPath: string | null = null;

/** Al pulsar el botón-portal. */
export function rememberAppPath() {
  returnPath = `${window.location.pathname}${window.location.search}`;
}

export function appReturnPath(): string {
  return returnPath ?? "/";
}
