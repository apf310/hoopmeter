"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { navSection } from "@/lib/nav";
import { NAV_ITEMS } from "./nav-items";
import { PortalButton } from "./PortalButton";

export function BottomNav() {
  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-800 bg-slate-950 pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="flex items-stretch">
        {/* usePathname es dato de URL: en rutas dinámicas debe ir dentro de <Suspense> */}
        <Suspense fallback={<BottomNavItems pathname={null} />}>
          <ActiveBottomNavItems />
        </Suspense>
        {/* Tarea 8B.1: el botón-portal, separado por una línea (no es una pestaña: lleva a otro sitio) */}
        <div aria-hidden className="my-2.5 w-px shrink-0 bg-slate-700" />
        <div className="flex w-[94px] shrink-0 items-center justify-center pl-2 pr-2.5">
          <PortalButton variant="bar" />
        </div>
      </div>
    </nav>
  );
}

function ActiveBottomNavItems() {
  return <BottomNavItems pathname={usePathname()} />;
}

function BottomNavItems({ pathname }: { pathname: string | null }) {
  const section = pathname === null ? null : navSection(pathname);
  return (
    <ul className="flex min-w-0 flex-1 items-stretch justify-around">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
        const active = section === href;
        return (
          <li key={href} className="flex-1">
            <Link
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                // Cuatro pestañas y el botón-portal (Tarea 8B.1): a 360 px caben a 13 px y con 50 px de alto para el dedo
                "relative flex min-h-[50px] flex-col items-center justify-center gap-1 pb-2 pt-2.5 font-display text-[13px] font-bold uppercase leading-none tracking-wide transition-colors",
                active ? "text-white" : "text-slate-400 hover:text-white"
              )}
            >
              {/* Barra de acento superior en la sección activa */}
              <span
                aria-hidden
                className={cn(
                  "absolute inset-x-3 -top-px h-[3px] bg-orange-500 transition-opacity",
                  active ? "opacity-100" : "opacity-0"
                )}
              />
              <Icon aria-hidden className={cn("size-[22px]", active && "text-orange-500")} />
              {label}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
