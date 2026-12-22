import type { ReactNode } from "react";
import { SiteFooter } from "@/components/layout/SiteFooter";
import { Cabinet } from "@/components/minijuegos/cabinet/Cabinet";
import { CABINET_FONTS } from "@/components/minijuegos/cabinet/fonts";
import { PIXEL_FONTS } from "@/components/minijuegos/pixel-fonts";

/**
 * Portal de Minijuegos (Tarea 8B.1): otro sitio con otro estilo (arcade pixel), sin la barra de la app ni el selector de
 * nivel. Comparte el layout raíz con la app (nivel de spoilers, cuenta): entrar y salir no recarga la página. El mueble
 * de la recreativa vive aquí (`Cabinet`): al pasar del menú a un juego no se vuelve a montar. Nada de aquí depende del
 * último partido.
 */
export default function MinijuegosLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${PIXEL_FONTS} ${CABINET_FONTS} flex min-h-screen flex-col bg-px-bg font-arcade text-px-ink`}>
      <Cabinet>{children}</Cabinet>
      <SiteFooter />
    </div>
  );
}
