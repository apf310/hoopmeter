"use client";

import { useMemo, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Crown, Lock, MoveHorizontal } from "lucide-react";
import { useGamesProgress } from "@/lib/games-store";
import { clampLiga, LIGA_SKY, ligaViews, type LigaView } from "@/lib/ligas-3d";
import { formatPoints, gridPoints, LAST_GUESS_POINTS, LIGAS, ligaOf, masPoints, MAX_RETO_POINTS, MIN_SCORING_HITS, puntosOf } from "@/lib/reto";
import { cn } from "@/lib/utils";
import { ArcadeChip, ArcadeHeader } from "../arcade/ArcadeHeader";
import { BallIcon } from "../liga/LigaArt";
import { LeagueStage } from "./LeagueStage";

/**
 * Las ligas en 3D (Tarea 8.19, `/juegos/ligas`): la isla de tu liga, que se gira arrastrando, con "Tú estás aquí" y tus
 * puntos; deslizando (o con las flechas y el camino de abajo) llegan las demás girando: las superadas en color con su
 * sello, las que te quedan en blanco y negro con candado y lo que te falta. Debajo, la barra de tu liga y cómo se sube.
 * Todo sale de tus resultados del Reto en el dispositivo (igual en los tres niveles de spoilers); el HTML es el mismo
 * para todos y lo tuyo se pinta al hidratar.
 */
export function LeaguesScreen() {
  const progress = useGamesProgress();
  const points = progress ? puntosOf(progress.results).points : null;
  const views = useMemo(() => ligaViews(points), [points]);
  const states = useMemo(() => views.map((v) => v.state), [views]);
  const mine = points === null ? null : ligaOf(points);
  const [picked, setPicked] = useState<number | null>(null);
  const [touched, setTouched] = useState(false);
  const index = picked ?? mine?.index ?? 0;
  const view = views[index];

  const go = (next: number) => setPicked(clampLiga(next));

  return (
    <div
      className="relative isolate"
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") go(index + 1);
        if (event.key === "ArrowLeft") go(index - 1);
      }}
    >
      <Sky index={index} locked={view.state === "locked"} />
      <ArcadeHeader
        back={{ href: "/juegos", label: "Juegos" }}
        kicker="El Reto · temporada"
        title="Las ligas"
        aside={
          <ArcadeChip title="Tus puntos del Reto" className="mb-1 border-orange-400/40">
            <BallIcon className="size-5" />
            {points === null ? "–" : formatPoints(points)}
          </ArcadeChip>
        }
      />

      {/* La liga que se mira: número, nombre y cómo estás en ella */}
      <section aria-live="polite" className="px-4 text-center">
        <p className="font-display text-xs font-extrabold uppercase tracking-[0.25em] text-slate-300">
          Liga {index + 1} de {LIGAS.length}
        </p>
        <h2
          key={view.liga.id}
          className="arcade-title flex items-center justify-center gap-2 font-display text-5xl font-extrabold uppercase leading-none animate-in fade-in zoom-in-90 duration-300 motion-reduce:animate-none md:text-6xl"
          style={{ color: view.state === "locked" ? "#94a3b8" : view.liga.color }}
        >
          {view.liga.name}
          {view.liga.lock && <Lock aria-label="con candado: al llegar, ya no bajas" className="size-6 text-slate-200" strokeWidth={3} />}
        </h2>
        <p className="mt-1 min-h-[2lh] text-sm leading-snug text-slate-300">{points === null ? "" : <Status view={view} />}</p>
      </section>

      <LeagueStage
        index={index}
        states={states}
        onSwipe={(dir) => go(index + dir)}
        onInteract={() => setTouched(true)}
        className="mt-1 h-[clamp(17rem,46dvh,30rem)] w-full"
      >
        {points !== null && <Badge key={`${view.liga.id}-${view.state}`} view={view} points={points} />}
        <NavButton dir={-1} disabled={index === 0} onClick={() => go(index - 1)} />
        <NavButton dir={1} disabled={index === LIGAS.length - 1} onClick={() => go(index + 1)} />
        <p
          aria-hidden
          className={cn(
            "pointer-events-none absolute inset-x-0 bottom-1 flex items-center justify-center gap-1.5 text-xs font-medium text-slate-300 transition-opacity duration-500",
            touched && "opacity-0"
          )}
        >
          <MoveHorizontal className="size-4 animate-pulse text-orange-300" />
          Arrastra para girar · desliza para cambiar de liga
        </p>
      </LeagueStage>

      <Road index={index} current={mine?.index ?? null} onPick={go} />
      <MyBar points={points} />
      <Rules />
    </div>
  );
}

/** El cielo de la liga que se mira, detrás de todo (las bloqueadas, apagado). */
function Sky({ index, locked }: { index: number; locked: boolean }) {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[46rem] overflow-hidden">
      {LIGAS.map((liga, i) => {
        const [a, b] = LIGA_SKY[liga.id];
        return (
          <div
            key={liga.id}
            className="absolute inset-0 transition-opacity duration-700 motion-reduce:transition-none"
            style={{
              opacity: i === index ? 1 : 0,
              background: `radial-gradient(ellipse 75% 55% at 50% 48%, ${a} 0%, ${b} 55%, transparent 100%)`,
              filter: i === index && locked ? "grayscale(1) brightness(0.7)" : undefined,
            }}
          />
        );
      })}
    </div>
  );
}

/** Cómo estás en la liga que se mira y, debajo, su tramo de puntos y lo que resta fallar en ella. */
function Status({ view }: { view: LigaView }) {
  return (
    <>
      <span className="flex items-center justify-center gap-1">
        {view.state === "current" ? (
          <strong className="font-semibold text-white">Tu liga</strong>
        ) : view.state === "passed" ? (
          <>
            <Check aria-hidden className="size-4 text-emerald-400" strokeWidth={3} />
            <strong className="font-semibold text-emerald-300">Superada</strong>
          </>
        ) : (
          <>
            <Lock aria-hidden className="size-3.5 text-slate-300" strokeWidth={3} />
            <strong className="font-semibold text-white">Te faltan {formatPoints(view.missing)} puntos</strong>
          </>
        )}
      </span>
      <span className="block text-slate-400">
        {view.range} · fallar resta {view.liga.fail}
      </span>
    </>
  );
}

/** Sobre la isla: "Tú estás aquí" con tus puntos, el sello de superada o el candado con lo que falta. */
function Badge({ view, points }: { view: LigaView; points: number }) {
  const pop = "animate-in fade-in zoom-in-75 slide-in-from-bottom-2 duration-500 motion-reduce:animate-none";
  if (view.state === "current")
    return (
      <div className={cn("pointer-events-none absolute left-1/2 top-1 -translate-x-1/2", pop)}>
        <div className="flex items-center gap-2 rounded-full border-2 border-[#7c3a06] bg-[linear-gradient(180deg,#fff3b0,#fcd34d_46%,#f59e0b_54%,#d97706)] py-1 pl-1 pr-3.5 shadow-[0_4px_0_#7c3a06,0_10px_18px_rgb(0_0_0/0.5)] motion-safe:animate-[league-pulse_2s_infinite]">
          <span className="grid size-8 place-items-center rounded-full bg-slate-900">
            <BallIcon className="size-7" />
          </span>
          <span className="font-display text-2xl font-black leading-none tabular-nums text-[#3b1d02]">{formatPoints(points)}</span>
          <span className="font-display text-xs font-extrabold uppercase tracking-[0.14em] text-[#5b2a04]">Tú estás aquí</span>
        </div>
        <div className="mx-auto h-7 w-[3px] bg-gradient-to-b from-amber-500 to-transparent" />
      </div>
    );
  if (view.state === "passed")
    return (
      <div className={cn("pointer-events-none absolute left-1/2 top-2 flex -translate-x-1/2 items-center gap-2", pop)}>
        <span className="grid size-10 place-items-center rounded-full border-2 border-emerald-950 bg-[linear-gradient(180deg,#6ee7b7,#10b981_55%,#047857)] shadow-[0_4px_0_#064e3b,0_10px_18px_rgb(0_0_0/0.5)]">
          <Check aria-hidden className="size-6 text-white" strokeWidth={3.5} />
        </span>
        <span className="arcade-text font-display text-2xl font-black uppercase tracking-[0.08em] text-emerald-100">Superada</span>
      </div>
    );
  return (
    <div className={cn("pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 text-center", pop)}>
      <div className="mx-auto grid size-20 place-items-center rounded-3xl border-3 border-slate-400 bg-gradient-to-b from-slate-600 to-slate-800 shadow-[0_6px_0_#0f172a,0_18px_30px_rgb(0_0_0/0.6)]">
        <Lock aria-hidden className="size-11 text-slate-200" strokeWidth={2.5} />
      </div>
      <p className="arcade-text mt-3 whitespace-nowrap font-display text-xl font-black uppercase tracking-[0.06em] text-slate-100">Desde {formatPoints(view.liga.from)} puntos</p>
    </div>
  );
}

function NavButton({ dir, disabled, onClick }: { dir: -1 | 1; disabled: boolean; onClick: () => void }) {
  const Icon = dir < 0 ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={dir < 0 ? "Liga anterior" : "Liga siguiente"}
      className={cn(
        "absolute top-1/2 z-10 grid size-11.5 -translate-y-1/2 place-items-center rounded-full bg-slate-900/60 text-slate-100 outline-none transition-opacity hover:bg-slate-800/90 focus-visible:ring-3 focus-visible:ring-white disabled:pointer-events-none disabled:opacity-0",
        dir < 0 ? "left-1.5 md:left-4" : "right-1.5 md:right-4"
      )}
    >
      <Icon className="size-6" strokeWidth={2.5} />
    </button>
  );
}

/** El camino: las 8 ligas como puntos unidos, encendidos hasta la tuya; tocar uno lleva a esa liga. */
function Road({ index, current, onPick }: { index: number; current: number | null; onPick: (i: number) => void }) {
  const last = LIGAS.length - 1;
  return (
    <nav aria-label="De Barrio a GOAT" className="relative mx-5 mt-2 h-14 md:mx-auto md:max-w-xl">
      <div className="absolute inset-x-4 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-slate-800" />
      <div
        className="absolute left-4 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-gradient-to-r from-orange-500 to-amber-300 shadow-[0_0_10px_rgb(251_191_36/0.6)] transition-[width] duration-700"
        style={{ width: current === null ? 0 : `calc((100% - 2rem) * ${current / last})` }}
      />
      <ol className="relative flex h-full items-center justify-between">
        {LIGAS.map((liga, i) => {
          const done = current !== null && i < current;
          const here = current !== null && i === current;
          const seen = i === index;
          return (
            <li key={liga.id}>
              <button
                type="button"
                onClick={() => onPick(i)}
                aria-label={`Ver ${liga.name}`}
                aria-current={seen ? "true" : undefined}
                className={cn(
                  "grid size-8 place-items-center rounded-full border-2 outline-none transition-transform duration-300 focus-visible:ring-3 focus-visible:ring-white",
                  seen && "scale-125",
                  here ? "border-amber-200 bg-slate-950" : done ? "border-transparent" : "border-slate-700 bg-slate-900"
                )}
                style={done ? { background: liga.color, boxShadow: `0 0 10px ${liga.color}` } : here ? { boxShadow: `0 0 0 3px ${liga.color}` } : undefined}
              >
                {here ? (
                  <BallIcon className="size-6" />
                ) : done ? (
                  <Check aria-hidden className="size-4 text-slate-950" strokeWidth={3.5} />
                ) : (
                  <Lock aria-hidden className="size-3.5 text-slate-500" strokeWidth={2.5} />
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** La barra de tu liga: de lo que da entrada a la tuya a lo que da entrada a la siguiente, con el balón donde estás. */
function MyBar({ points }: { points: number | null }) {
  const s = points === null ? null : ligaOf(points);
  return (
    <section aria-label="Tu liga" className="mx-6 mt-2 min-h-24 md:mx-auto md:max-w-xl">
      {s && (
        <>
          <div className="flex justify-between font-display text-base font-extrabold uppercase tabular-nums tracking-wide text-slate-300">
            <span>
              {s.liga.name} · {formatPoints(s.liga.from)}
            </span>
            {s.next ? (
              <span>
                {s.next.name} · {formatPoints(s.next.from)}
              </span>
            ) : (
              <Crown aria-hidden className="size-5 text-amber-300" />
            )}
          </div>
          <div className="arcade-well relative mt-1.5 h-4 rounded-full border-2 border-[#040815]">
            <div
              className="h-full rounded-full transition-[width] duration-700"
              style={{
                width: `${s.progress * 100}%`,
                background: `linear-gradient(180deg, color-mix(in srgb, ${s.liga.color} 55%, #fff) 0%, ${s.liga.color} 45%, color-mix(in srgb, ${s.liga.color} 60%, #000) 100%)`,
                boxShadow: `0 0 10px ${s.liga.color}`,
              }}
            />
            <span className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-700" style={{ left: `${s.progress * 100}%` }}>
              <BallIcon className="block size-7 drop-shadow-[0_3px_4px_rgb(0_0_0/0.7)]" />
            </span>
          </div>
          <p className="mt-2.5 text-center text-sm text-slate-200">
            {s.next ? (
              <>
                Te faltan <strong className="font-bold text-white">{formatPoints(s.toNext)} puntos</strong> para {s.next.name}
              </>
            ) : (
              "Estás en lo más alto"
            )}
          </p>
        </>
      )}
    </section>
  );
}

function Rules() {
  return (
    <div className="mx-4 mt-4 grid gap-2 border-t border-slate-800 pt-4 text-sm leading-relaxed text-slate-300 md:mx-auto md:max-w-xl">
      <p>
        <strong className="font-semibold text-white">Acertar</strong> suma de +{LAST_GUESS_POINTS} a +{MAX_RETO_POINTS}. ¿Quién es? (radar, mapa de tiro y Carrera
        oculta): +{MAX_RETO_POINTS} a la primera y 2 menos por intento. ¿Más o menos?: con {MIN_SCORING_HITS} aciertos, +{masPoints(MIN_SCORING_HITS)}, y 2 más por
        acierto. 3×3: con {MIN_SCORING_HITS} casillas, +{gridPoints(MIN_SCORING_HITS)}, y 2 más por casilla. Con menos, es fallo.
      </p>
      <p>
        <strong className="font-semibold text-white">Fallar</strong> resta lo que marque tu liga. Profesional tiene candado y cada 1 de octubre empieza
        temporada: bajas dos ligas.
      </p>
    </div>
  );
}
