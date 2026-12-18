import type { ReactNode } from "react";
import { BottomNav } from "./BottomNav";
import { Sidebar } from "./Sidebar";
import { SiteFooter } from "./SiteFooter";
import { SpoilerModeSelector } from "./SpoilerModeSelector";
import { Wordmark } from "./Wordmark";
import { SearchProvider, SearchTrigger } from "@/components/search/SearchCommand";

/**
 * El marco de la app de resultados (Tarea 8B.1): Sidebar en el escritorio, cabecera y barra de 4 pestañas en el móvil y el
 * pie legal. Lo usan `(app)/layout.tsx` y la 404 (que se pinta fuera de ese grupo). El portal de Minijuegos va sin él.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <SearchProvider>
      <Sidebar />
      <div className="flex min-h-screen flex-col pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0 md:pl-60">
        {/* Barra superior móvil: el selector de spoilers siempre a un toque */}
        {/* Opaca: con transparencia, lo que pasa por debajo se ve cortado a media letra (Tarea 6.20) */}
        <header className="sticky top-0 z-20 border-b border-slate-800 bg-slate-950 pt-[env(safe-area-inset-top)] md:hidden">
          <div className="flex h-14 items-center justify-between gap-3 px-4">
            <Wordmark />

            <div className="flex items-center gap-1">
              <SearchTrigger variant="icon" />
              <SpoilerModeSelector />
            </div>
          </div>
        </header>
        <main className="flex-1 p-4 md:p-8">{children}</main>
        <SiteFooter />
      </div>
      <BottomNav />
    </SearchProvider>
  );
}
