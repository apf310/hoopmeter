import type { ReactNode } from "react";
import { PortalFade } from "@/components/minijuegos/cabinet/PortalFade";

/** Se monta de nuevo en cada cambio de pantalla: fundido corto (Tarea 7.4), salvo dentro de la recreativa. */
export default function Template({ children }: { children: ReactNode }) {
  return <PortalFade>{children}</PortalFade>;
}
