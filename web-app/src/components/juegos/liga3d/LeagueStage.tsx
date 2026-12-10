"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { mountedIslands, slotOf, swipeIntent, type LigaState } from "@/lib/ligas-3d";
import { LIGAS } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { LigaArt } from "../liga/LigaArt";
import type { LeagueStage as Stage } from "./liga-stage";

let stageModule: Promise<typeof import("./liga-stage")> | undefined;
/** Three.js y las islas llegan aparte, la primera vez que hacen falta. */
export const loadLeagueStage = () => (stageModule ??= import("./liga-stage"));

const IDS = LIGAS.map((l) => l.id);

/**
 * Las islas de las ligas (Tarea 8.19). Con WebGL, el escenario 3D (`liga-stage.ts`); mientras llega, o sin WebGL, el
 * mismo carrusel con los dioramas planos (`public/ligas/`), que también se deslizan y se tocan. `index` es la liga que
 * se mira (la pantalla decide; los gestos solo avisan con `onSwipe`). `celebrate`: cada vez que cambia (y no es 0), la
 * de en medio pasa de blanco y negro a color (subir de liga). Decorativo: los nombres y estados van en texto fuera.
 */
export function LeagueStage({
  index,
  states,
  onSwipe,
  onInteract,
  single = false,
  interactive = true,
  celebrate = 0,
  className,
  children,
}: {
  index: number;
  states: readonly LigaState[];
  onSwipe?: (dir: 1 | -1) => void;
  onInteract?: () => void;
  single?: boolean;
  /** false: solo se mira (dentro de un enlace): sin gestos. */
  interactive?: boolean;
  celebrate?: number;
  className?: string;
  children?: ReactNode;
}) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [mode, setMode] = useState<"loading" | "3d" | "flat">("loading");
  // Lo último que ha llegado, para el escenario (se crea una sola vez, después de descargarse)
  const latest = useRef({ index, states, onSwipe, onInteract });
  useEffect(() => {
    latest.current = { index, states, onSwipe, onInteract };
  });

  useEffect(() => {
    let cancelled = false;
    loadLeagueStage()
      .then((mod) => {
        if (cancelled || !host.current) return;
        if (!mod.hasWebGL()) return setMode("flat");
        const now = latest.current;
        stage.current = mod.createLeagueStage(host.current, {
          ids: IDS,
          states: now.states,
          start: now.index,
          single,
          interactive,
          onSwipe: (dir) => latest.current.onSwipe?.(dir),
          onInteract: () => latest.current.onInteract?.(),
        });
        setMode("3d");
      })
      .catch(() => {
        if (!cancelled) setMode("flat");
      });
    return () => {
      cancelled = true;
      stage.current?.destroy();
      stage.current = null;
    };
  }, [single, interactive]);

  useEffect(() => stage.current?.setStates(states), [states, mode]);
  useEffect(() => stage.current?.go(index), [index, mode]);
  useEffect(() => {
    if (celebrate) stage.current?.celebrate();
  }, [celebrate, mode]);

  return (
    <div ref={host} className={cn("relative select-none", className)}>
      {mode !== "3d" && <FlatCarousel index={index} states={states} single={single} onSwipe={mode === "flat" && interactive ? onSwipe : undefined} onInteract={onInteract} />}
      {children}
    </div>
  );
}

/** Sin WebGL (o mientras llega): los dioramas planos en las mismas posiciones; las bloqueadas, en blanco y negro. */
function FlatCarousel({ index, states, single, onSwipe, onInteract }: { index: number; states: readonly LigaState[]; single: boolean; onSwipe?: (dir: 1 | -1) => void; onInteract?: () => void }) {
  const start = useRef<{ x: number; y: number; t: number } | null>(null);
  const shown = single ? [index] : mountedIslands(index);
  return (
    <div
      className="absolute inset-0 touch-pan-y overflow-hidden"
      onPointerDown={(e) => {
        start.current = { x: e.clientX, y: e.clientY, t: performance.now() };
        onInteract?.();
      }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (!s || !onSwipe) return;
        const dir = swipeIntent({ dx: e.clientX - s.x, dy: e.clientY - s.y, ms: performance.now() - s.t });
        if (dir) onSwipe(dir);
      }}
    >
      {shown.map((i) => {
        const slot = slotOf(single ? 0 : i - index);
        const locked = states[i] === "locked";
        return (
          <div
            key={LIGAS[i].id}
            aria-hidden
            className="absolute left-1/2 top-1/2 aspect-square h-[88%] max-w-[78%] transition-[transform,filter] duration-500 ease-[cubic-bezier(0.2,1.25,0.35,1)] motion-reduce:transition-none"
            style={{
              transform: `translate(-50%, -50%) translate(${slot.x * 100}%, ${-slot.y * 100}%) scale(${slot.scale})`,
              filter: locked ? "grayscale(1) brightness(0.5) contrast(1.15)" : "none",
              zIndex: 10 - Math.round(Math.abs(i - index) * 2),
              opacity: slot.visible ? 1 : 0,
            }}
          >
            <LigaArt id={LIGAS[i].id} size={320} priority={i === index} className="size-full drop-shadow-[0_24px_30px_rgb(0_0_0/0.55)]" />
          </div>
        );
      })}
    </div>
  );
}
