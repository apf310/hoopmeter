import type { ReactNode } from "react";
import { AppShell } from "@/components/layout/AppShell";

/**
 * La app de resultados (Tarea 8B.1): todas sus páginas, con Sidebar, cabecera, barra de 4 pestañas y pie. El grupo no
 * cambia las direcciones. `<html>`, el nivel de spoilers y la cuenta están en el layout raíz, compartido con el portal de
 * Minijuegos: ir de uno a otro no recarga la página.
 */
export default function AppLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
