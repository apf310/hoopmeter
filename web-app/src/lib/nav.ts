// Secciones de la navegación (Tareas 8.1 y 8B.1): barra de 4 pestañas en el móvil y Sidebar en el escritorio, más el
// botón-portal de Minijuegos (no es una pestaña: lleva al portal, que va sin la barra).
// Puro (lo usan los tests con `node --test`); los iconos y textos están en `components/layout/nav-items.ts`.

/** Las cuatro pestañas: Inicio · Liga · Jugadores · GM. */
export type NavSection = "/" | "/standings" | "/players" | "/gm-simulator";

/** Enlaces del escritorio fuera de las pestañas, juntos bajo ellas en la Sidebar. */
export type SidebarExtra = "/que-ver" | "/avisos" | "/cuenta";

/** El portal de Minijuegos (Tarea 8B.1): fuera de la app, con su propio layout. */
export const PORTAL_PATH = "/minijuegos";

const under = (pathname: string, base: string) => pathname === base || pathname.startsWith(`${base}/`);

/**
 * Pestaña de cada pantalla. Inicio lleva también las fichas de partido, Qué ver y los avisos (se llega a ellos
 * desde la portada); Liga, la clasificación y los equipos; Jugadores, las fichas y el comparador. La cuenta (y su
 * pasaporte) no marca ninguna: en el móvil se llega desde el portal y desde "Pasaporte ›" de la ficha del partido.
 */
export function navSection(pathname: string): NavSection | null {
  if (pathname === "/" || under(pathname, "/games") || under(pathname, "/que-ver") || under(pathname, "/avisos")) return "/";
  if (under(pathname, "/standings") || under(pathname, "/teams")) return "/standings";
  if (under(pathname, "/players") || under(pathname, "/compare")) return "/players";
  if (under(pathname, "/gm-simulator")) return "/gm-simulator";
  return null;
}

/** En la Sidebar, Qué ver, el aviso de la mañana y la cuenta tienen enlace propio: entonces se marca ese. */
export function sidebarSection(pathname: string): NavSection | SidebarExtra | null {
  if (under(pathname, "/que-ver")) return "/que-ver";
  if (under(pathname, "/avisos")) return "/avisos";
  if (under(pathname, "/cuenta")) return "/cuenta";
  return navSection(pathname);
}

/** Si una dirección es del portal de Minijuegos (para el botón atrás de Android y el botón-portal). */
export function isPortalPath(pathname: string): boolean {
  return under(pathname, PORTAL_PATH);
}
