"use client";

import Link from "next/link";
import { useEffect, type ReactNode } from "react";
import { celebrate } from "@/components/juegos/arcade/confetti";
import { useAccount } from "@/lib/account-store";
import { recordText, scoreText, type Minigame, type TopStatus } from "@/lib/minijuegos";
import { useDeviceRecords } from "@/lib/minijuegos-store";
import { PORTAL_PATH } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { RecordShare } from "./RecordShare";
import { signInHref, TopPanel } from "./TopPanel";
import type { RunResult } from "./use-run";
import { pxButton, pxPanel, pxTag, PX_FOCUS } from "./ui";

export type HudItem = { label: string; value: ReactNode; tone?: "gold" | "orange" | "red" };

/**
 * El marco de cada juego del portal (Tarea 8B.2): título, marcador (lo de la partida + tu récord de este dispositivo), el
 * tablero y, al lado (debajo en el móvil), tu récord y el top. `over` = el panel de fin de partida, encima del tablero.
 */
export function GameFrame({
  game,
  hud,
  over,
  failure,
  onRetry,
  saves,
  children,
}: {
  game: Minigame;
  hud: HudItem[];
  over: ReactNode;
  /** No se ha podido empezar o retomar la partida. */
  failure: string | null;
  onRetry: () => void;
  /** Partidas tuyas apuntadas en el top en esta visita: al cambiar, se vuelve a pedir. */
  saves: number;
  children: ReactNode;
}) {
  const records = useDeviceRecords();
  const record = records?.[game.id];
  return (
    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-3.5 md:gap-4">
        <header className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Link href={PORTAL_PATH} className={cn("self-start font-score text-[11px] font-bold tracking-[0.15em] text-px-mute hover:text-px-ink", PX_FOCUS)}>
              ‹ MINIJUEGOS
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="font-pixel text-[26px] font-bold uppercase leading-none text-px-ink [text-shadow:3px_3px_0_#000] md:text-[34px]">{game.name}</h1>
              <span className={pxTag("gold", "px-1.5 py-[3px] text-[10px]")}>{game.tag}</span>
            </div>
            <p className="max-w-2xl text-[13px] leading-snug text-px-mute md:text-sm">{game.pitch}</p>
          </div>
          <dl className="grid shrink-0 auto-cols-fr grid-flow-col gap-2">
            {hud.map((item) => (
              <HudCell key={item.label} {...item} />
            ))}
            <HudCell label="Tu récord" value={record ? recordText(game, record) : records === null ? " " : "—"} />
          </dl>
        </header>

        {failure && (
          <div role="alert" className={pxPanel("flex flex-col items-start gap-3 border-red-500/70 p-4")}>
            <p className="text-[15px]">{failure}</p>
            <button type="button" onClick={onRetry} className={pxButton({ tone: "orange" }, "h-10 px-5 font-pixel text-[13px] font-bold")}>
              REINTENTAR
            </button>
          </div>
        )}
        {over}
        {children}
      </div>

      <aside aria-label="Récords" className="flex flex-col gap-4 lg:sticky lg:top-5 lg:w-[380px] lg:shrink-0">
        <TopPanel game={game} refresh={saves} />
        <p className="text-xs leading-normal text-px-mute">
          Sin límite de partidas. Sin cuenta, tu récord se queda en este dispositivo; con la sesión abierta al empezar, la partida entra en el top.
        </p>
      </aside>
    </div>
  );
}

function HudCell({ label, value, tone }: HudItem) {
  return (
    <div className="flex min-w-[5.5rem] flex-col gap-1 border-2 border-px-line bg-px-panel px-2.5 py-1.5 shadow-[3px_3px_0_#000]">
      <dt className="whitespace-nowrap font-pixel text-[10px] uppercase text-px-mute">{label}</dt>
      <dd
        className={cn(
          "whitespace-nowrap font-score text-lg font-bold leading-none tabular-nums md:text-xl",
          tone === "gold" ? "text-px-gold" : tone === "orange" ? "text-px-orange" : tone === "red" ? "text-red-400" : "text-px-ink"
        )}
      >
        {value}
      </dd>
    </div>
  );
}

/** Corazones pixel: llenos los que quedan. */
export function Lives({ left, total }: { left: number; total: number }) {
  return (
    <span className="inline-flex items-center gap-1" aria-label={`${left} de ${total} vidas`}>
      {Array.from({ length: total }, (_, i) => (
        <svg key={i} viewBox="0 0 7 6" shapeRendering="crispEdges" aria-hidden className={cn("h-[15px] w-[17px]", i < left ? "text-red-500" : "text-px-line")}>
          <path fill="currentColor" d="M1 0h2v1H1zM4 0h2v1H4zM0 1h7v2H0zM1 3h5v1H1zM2 4h3v1H2zM3 5h1v1H3z" />
        </svg>
      ))}
    </span>
  );
}

/**
 * Fin de la partida: la cifra, si es tu récord (con confeti: solo al acabar bien), qué ha pasado con el top, compartir
 * tu récord y otra partida. `children` = lo que se te escapó (el jugador o la pregunta), ya sin nada que esconder.
 */
export function RunOver({
  game,
  result,
  record,
  top,
  starting,
  onAgain,
  children,
}: {
  game: Minigame;
  result: RunResult;
  record: boolean;
  top: TopStatus | null;
  starting: boolean;
  onAgain: () => void;
  children?: ReactNode;
}) {
  const account = useAccount();
  const records = useDeviceRecords();
  const best = records?.[game.id];
  const alias = account.status === "ready" ? account.account.alias : null;
  const topBest = top?.status === "saved" && (top.best || top.weekBest);

  useEffect(() => {
    if (record) void celebrate({ colors: ["#fe6e00", "#fbbf24"] });
  }, [record]);

  return (
    <section aria-labelledby="fin-de-partida" className={pxPanel("flex flex-col gap-3.5 p-4 md:p-5", true)}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 id="fin-de-partida" className="font-pixel text-[13px] font-bold text-px-gold">
          FIN DE LA PARTIDA
        </h2>
        {(record || topBest) && (
          <span className="animate-in zoom-in-50 border-2 border-black bg-px-gold px-2 py-1 font-pixel text-[11px] font-bold text-px-bg shadow-[3px_3px_0_#000] duration-200 motion-reduce:animate-none">
            {record ? "¡NUEVO RÉCORD!" : top?.status === "saved" && top.best ? "¡TU MEJOR MARCA!" : "¡MEJOR DE LA SEMANA!"}
          </span>
        )}
      </div>
      <p className="font-pixel text-[28px] font-bold leading-none md:text-[36px]">
        {game.record === "grid" ? `${result.score}/9 casillas` : scoreText(game, result.score)}
      </p>
      {children}
      <TopLine game={game} top={top} />
      <div className="flex flex-wrap items-center gap-2.5">
        <button type="button" onClick={onAgain} disabled={starting} className={pxButton({ tone: "orange" }, "h-11 px-5 font-pixel text-[14px] font-bold disabled:opacity-60")}>
          {starting ? "PREPARANDO…" : "OTRA PARTIDA"}
        </button>
        {best && best.score > 0 && <RecordShare game={game} record={best} alias={alias} />}
      </div>
    </section>
  );
}

function TopLine({ game, top }: { game: Minigame; top: TopStatus | null }) {
  if (!top) return null;
  if (top.status === "saved") return <p className="text-sm text-emerald-400">Apuntada en el top de {game.name}.</p>;
  if (top.status === "not-saved") return <p className="text-sm text-px-mute">No se ha podido apuntar en el top. Tu récord de este dispositivo sí cuenta.</p>;
  return (
    <p className="text-sm text-px-mute">
      <Link href={signInHref(game)} className={cn("font-bold text-px-orange underline-offset-2 hover:underline", PX_FOCUS)}>
        Inicia sesión
      </Link>{" "}
      para entrar en el top: solo cuentan las partidas empezadas con la sesión abierta.
    </p>
  );
}
