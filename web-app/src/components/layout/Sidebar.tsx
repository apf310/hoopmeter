"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Tv } from "lucide-react";
import { sidebarSection } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { NAV_ITEMS } from "./nav-items";
import { PortalButton } from "./PortalButton";
import { SpoilerModeSelector } from "./SpoilerModeSelector";
import { Wordmark } from "./Wordmark";
import { SearchTrigger } from "@/components/search/SearchCommand";
import { SidebarFavorites } from "@/components/favorites/FavoritesQuickAccess";
import { ActiveSidebarPushLink, SidebarPushLink } from "@/components/push/SidebarPushLink";
import { ActiveSidebarAccountLink, SidebarAccountLink } from "@/components/account/AccountLinks";

export function Sidebar() {
  return (
    // overflow-y-auto: si no cabe todo (favoritos en un portátil de 768 px), la Sidebar entera hace scroll y el
    // botón-portal se queda pegado al pie (sticky), siempre a la vista
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col overflow-y-auto border-r [scrollbar-width:thin] border-slate-800 bg-slate-950 md:flex">
      <div className="flex h-20 items-center border-b border-slate-800 px-6">
        <Wordmark />
      </div>
      <div className="border-b border-slate-800">
        <SpoilerModeSelector withLabel />
      </div>
      <div className="border-b border-slate-800">
        <SearchTrigger variant="sidebar" />
      </div>
      {/* usePathname es dato de URL: en rutas dinámicas debe ir dentro de <Suspense> */}
      <Suspense fallback={<SidebarLinks pathname={null} />}>
        <ActiveSidebarLinks />
      </Suspense>
      {/* Bajo las pestañas, juntos: Qué ver (fuera de la barra desde la Tarea 8.1), el aviso de la mañana y la cuenta (8.5) */}
      <div className="shrink-0 border-t border-slate-800">
        <Suspense fallback={<SidebarWatchLink active={false} />}>
          <ActiveSidebarWatchLink />
        </Suspense>
        <Suspense fallback={<SidebarPushLink active={false} />}>
          <ActiveSidebarPushLink />
        </Suspense>
        <Suspense fallback={<SidebarAccountLink active={false} />}>
          <ActiveSidebarAccountLink />
        </Suspense>
      </div>
      <SidebarFavorites />
      {/* Tarea 8B.1: el botón-portal de Minijuegos, al pie y separado por una línea */}
      <div className="sticky bottom-0 mt-auto shrink-0 border-t border-slate-800 bg-slate-950 p-4 short:p-3">
        <PortalButton variant="sidebar" />
      </div>
    </aside>
  );
}

function ActiveSidebarLinks() {
  return <SidebarLinks pathname={usePathname()} />;
}

function SidebarLinks({ pathname }: { pathname: string | null }) {
  const section = pathname === null ? null : sidebarSection(pathname);
  return (
    <nav aria-label="Navegación principal" className="flex shrink-0 flex-col py-3">
      {NAV_ITEMS.map(({ href, label, sidebarLabel, icon: Icon }) => {
        const active = section === href;
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "relative flex items-center gap-3 px-6 py-3 font-display text-lg font-bold uppercase tracking-wide transition-colors",
              active
                ? "bg-gradient-to-r from-orange-500/15 to-transparent text-white"
                : "text-slate-400 hover:bg-slate-900 hover:text-white"
            )}
          >
            {/* Barra de acento a la izquierda en la sección activa */}
            <span
              aria-hidden
              className={cn("absolute inset-y-0 left-0 w-[3px] bg-orange-500 transition-opacity", active ? "opacity-100" : "opacity-0")}
            />
            <Icon aria-hidden className={cn("size-5", active && "text-orange-500")} />
            {sidebarLabel ?? label}
          </Link>
        );
      })}
    </nav>
  );
}

function ActiveSidebarWatchLink() {
  return <SidebarWatchLink active={sidebarSection(usePathname()) === "/que-ver"} />;
}

/** "Qué ver" en el escritorio, con el mismo aspecto que "Aviso de la mañana" (en el móvil: la línea del nivel). */
function SidebarWatchLink({ active }: { active: boolean }) {
  return (
    <Link
      href="/que-ver"
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center gap-3 px-6 py-3 font-display text-base font-bold uppercase tracking-wide transition-colors",
        active ? "bg-gradient-to-r from-orange-500/15 to-transparent text-white" : "text-slate-400 hover:bg-slate-900 hover:text-white"
      )}
    >
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-[3px] bg-orange-500 transition-opacity", active ? "opacity-100" : "opacity-0")} />
      <Tv aria-hidden className={cn("size-5", active && "text-orange-500")} />
      Qué ver
    </Link>
  );
}
