"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft, Users } from "lucide-react";
import { useSpoilerLevel } from "@/context/SpoilerContext";
import { useAccount } from "@/lib/account-store";
import { LEAGUE_GAMES, type LeagueGame } from "@/lib/liga-retos";
import { leaguePath, parseLeagueCode, type MyLeague } from "@/lib/ranking";
import { cachedLeagues, loadMyLeagues } from "@/lib/ranking-client";
import { cn } from "@/lib/utils";
import { arcadeButton } from "../arcade/ui";

type Back = { href: string; label: string; done: string };

const FROM_HUB: Back = { href: "/juegos", label: "Juegos", done: "Volver a Juegos" };

const GameBackContext = createContext<Back>(FROM_HUB);

/** A dónde vuelve un reto (su cabecera y el botón del final): a la liga desde la que se abrió. */
export const useGameBack = () => useContext(GameBackContext);

// El código va detrás de "#" (`leagueGamePath`): el navegador nunca lo manda al servidor
const subscribeHash = (listener: () => void) => {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
};
const readHash = () => window.location.hash;

/**
 * Los retos de las ligas privadas (Tarea 8.14) solo se juegan desde una liga: fuera de ellas no hay más juegos que el
 * Reto. La página del reto lleva el código de la liga detrás de "#"; sin él, dice dónde se juega. Lo que se juega cuenta
 * en todas tus ligas que tengan ese reto hoy (el tablero es el mismo).
 */
export function LeagueGate({ game, children }: { game: LeagueGame; children: ReactNode }) {
  const hash = useSyncExternalStore(subscribeHash, readHash, () => null);
  const level = useSpoilerLevel();
  const signedIn = useAccount().status === "ready";
  const [loaded, setLoaded] = useState<MyLeague[] | null>(null);
  const code = hash === null ? null : parseLeagueCode(hash);
  const cached = signedIn ? cachedLeagues(level) : null;
  // Qué toca hoy en esta liga, con la lista al día (la guardada puede ser de antes de las 7:00: solo da el nombre)
  useEffect(() => {
    if (!code || !signedIn) return;
    let alive = true;
    loadMyLeagues(level).then(
      (list) => {
        if (alive) setLoaded(list);
      },
      () => {}
    );
    return () => {
      alive = false;
    };
  }, [code, signedIn, level]);
  if (hash === null) return <div aria-hidden className="min-h-[60vh]" />;
  if (!code) return <NotInLeague game={game} />;
  const league = loaded?.find((l) => l.code === code) ?? null;
  const name = league?.name ?? cached?.find((l) => l.code === code)?.name ?? null;
  const back: Back = { href: leaguePath(code), label: name ?? "Tu liga", done: "Volver a la liga" };
  // Un enlace de otro día: hoy este reto no cuenta en esta liga
  if (league?.slots && league.slots.rapido !== game && league.slots.noche !== game) return <NotToday game={game} league={league} back={back} />;
  return <GameBackContext.Provider value={back}>{children}</GameBackContext.Provider>;
}

function NotToday({ game, league, back }: { game: LeagueGame; league: MyLeague; back: Back }) {
  const [rapido, noche] = league.slots ? [LEAGUE_GAMES[league.slots.rapido].name, LEAGUE_GAMES[league.slots.noche].name] : ["", ""];
  return (
    <>
      <header className="px-4 pb-3 pt-4 md:px-6 md:pb-5 md:pt-8">
        <Link
          href={back.href}
          className="mb-2 inline-flex h-8 max-w-full items-center gap-1 rounded-full border border-white/10 bg-slate-900/80 pl-2 pr-3 font-display text-xs font-extrabold uppercase tracking-[0.15em] text-slate-200 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] outline-none transition-colors hover:border-orange-400/60 hover:text-white focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          <ArrowLeft aria-hidden className="size-3.5 shrink-0 text-orange-400" strokeWidth={3} />
          {back.label}
        </Link>
        <h1 className="arcade-title font-display text-5xl font-extrabold uppercase leading-[0.92] text-white md:text-7xl">{LEAGUE_GAMES[game].name}</h1>
      </header>
      <section className="arcade-panel arcade-panel-slate mx-3 mt-3 rounded-2xl md:mx-6 px-4 py-6 md:px-5">
        <p className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-white">
          <Users aria-hidden className="size-5 text-orange-400" />
          Hoy no toca en esta liga
        </p>
        <p className="mt-1 max-w-xl text-slate-300">
          Hoy en «{league.name}» se juegan {rapido} y {noche}. Los retos cambian a las 7:00.
        </p>
        <Link
          href={back.href}
          className={cn(arcadeButton({ tone: "gold", size: "md" }), "mt-4")}
        >
          Ir a la liga
        </Link>
      </section>
    </>
  );
}

function NotInLeague({ game }: { game: LeagueGame }) {
  return (
    <>
      <header className="px-4 pb-3 pt-4 md:px-6 md:pb-5 md:pt-8">
        <Link
          href="/juegos"
          className="mb-2 inline-flex h-8 max-w-full items-center gap-1 rounded-full border border-white/10 bg-slate-900/80 pl-2 pr-3 font-display text-xs font-extrabold uppercase tracking-[0.15em] text-slate-200 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)] outline-none transition-colors hover:border-orange-400/60 hover:text-white focus-visible:ring-2 focus-visible:ring-orange-400"
        >
          <ArrowLeft aria-hidden className="size-3.5 shrink-0 text-orange-400" strokeWidth={3} />
          Juegos
        </Link>
        <h1 className="arcade-title font-display text-5xl font-extrabold uppercase leading-[0.92] text-white md:text-7xl">{LEAGUE_GAMES[game].name}</h1>
      </header>
      <section className="arcade-panel arcade-panel-slate mx-3 mt-3 rounded-2xl md:mx-6 px-4 py-6 md:px-5">
        <p className="flex items-center gap-2 font-display text-lg font-bold uppercase tracking-wide text-white">
          <Users aria-hidden className="size-5 text-orange-400" />
          Se juega en tus ligas
        </p>
        <p className="mt-1 max-w-xl text-slate-300">
          Cada liga privada tiene 2 retos al día y este es uno de ellos. Entra en una liga con amigos o en una liga abierta y
          juégalo desde allí.
        </p>
        <Link
          href="/juegos"
          className={cn(arcadeButton({ tone: "gold", size: "md" }), "mt-4")}
        >
          Ir a Juegos
        </Link>
      </section>
    </>
  );
}
