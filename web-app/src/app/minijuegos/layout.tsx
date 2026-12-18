import type { ReactNode } from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { PortalHeader } from "@/components/minijuegos/PortalHeader";
import { PIXEL_FONTS } from "@/components/minijuegos/pixel-fonts";

/**
 * Portal de Minijuegos (Tarea 8B.1): otro sitio con otro estilo (arcade pixel), sin la barra de la app ni el selector de
 * nivel. Comparte el layout raíz con la app (nivel de spoilers, cuenta): entrar y salir no recarga la página. Nada de
 * aquí depende del último partido.
 */
export default function MinijuegosLayout({ children }: { children: ReactNode }) {
  return (
    <div
      className={`${PIXEL_FONTS} flex min-h-screen flex-col bg-px-bg font-arcade text-px-ink`}
    >
      <PortalHeader />
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-7 pt-4 md:px-10 md:pb-10 md:pt-5">{children}</main>
      <SiteFooter />
    </div>
  );
}
