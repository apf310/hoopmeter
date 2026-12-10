"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { UserRound } from "lucide-react";
import { useAccount } from "@/lib/account-store";
import { sidebarSection } from "@/lib/nav";
import { cn } from "@/lib/utils";

/** Con la sección activa marcada. usePathname es dato de URL: la Sidebar lo pone dentro de <Suspense>. */
export function ActiveSidebarAccountLink() {
  return <SidebarAccountLink active={sidebarSection(usePathname()) === "/cuenta"} />;
}

/** "Tu cuenta" (o tu alias) en la Sidebar, junto a Qué ver y el aviso (Tarea 8.5). En móvil se llega desde Juegos. */
export function SidebarAccountLink({ active }: { active: boolean }) {
  const account = useAccount();
  const alias = account.status === "ready" ? `@${account.account.alias}` : null;
  return (
    <Link
      href="/cuenta"
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex items-center gap-3 px-6 py-3 font-display text-base font-bold uppercase tracking-wide transition-colors",
        active ? "bg-gradient-to-r from-orange-500/15 to-transparent text-white" : "text-slate-400 hover:bg-slate-900 hover:text-white"
      )}
    >
      <span aria-hidden className={cn("absolute inset-y-0 left-0 w-[3px] bg-orange-500 transition-opacity", active ? "opacity-100" : "opacity-0")} />
      <UserRound aria-hidden className={cn("size-5 shrink-0", (active || alias) && "text-orange-500")} />
      <span className={cn("min-w-0 truncate", alias && "normal-case")}>{alias ?? "Tu cuenta"}</span>
    </Link>
  );
}
