"use client";

/* eslint-disable @next/next/no-img-element -- html-to-image necesita <img> planas del mismo origen */
import type { ReactNode } from "react";
import { BadgeMedal } from "@/components/pasaporte/BadgeMedal";
import { CARD_SIZE, SocialCardExporter, WATERMARK_HEIGHT, type CardFormat } from "@/components/share/SocialCardExporter";
import { formatDayMonth } from "@/lib/game-day";
import { sameOrigin, teamLogoUrl } from "@/lib/nba-cdn";
import { BADGES, formatRating, type BadgeState, type SeasonSummary, type Stamp } from "@/lib/pasaporte";
import { cn } from "@/lib/utils";

type Props = { summary: SeasonSummary; badges: BadgeState[]; stamps: Stamp[]; withScores: boolean };

/**
 * Resumen de la temporada del Pasaporte (Tarea 8.12) para compartir. Lleva lo tuyo (partidos vistos, sellos, tu nota
 * media y tu mejor partido según tu nota) y, solo si las notas se ven (Nivel 2 o 3), la nota media de Hoopmeter de lo
 * que viste. Nunca marcadores ni ganadores, ni qué partido fue un 9,5.
 */
export function PassportCardExport({ className, ...props }: Props & { className?: string }) {
  const { summary, withScores } = props;
  return (
    <SocialCardExporter
      className={className}
      fileName={`pasaporte-${summary.season}`}
      caption={`Pasaporte · Temporada ${summary.season}`}
      title={`Tu pasaporte de la temporada ${summary.season}`}
      includes={[
        "Partidos vistos, franquicias selladas e insignias",
        "Tu nota media y tu partido mejor puntuado (con tu nota)",
        withScores ? "La nota media de Hoopmeter de lo que has visto" : "Sin notas de Hoopmeter",
        "Sin marcadores ni ganadores",
      ]}
      renderCard={(format) => <PassportShareCard format={format} {...props} />}
    />
  );
}

function PassportShareCard({ format, summary, badges, stamps, withScores }: Props & { format: CardFormat }) {
  const vertical = format === "9:16";
  const contentHeight = CARD_SIZE[format].height - WATERMARK_HEIGHT[format];
  const earned = badges.filter((b) => b.earned);
  const stats = [
    { label: "Partidos vistos", value: String(summary.seen) },
    { label: "Franquicias", value: `${summary.franchises}/30` },
    { label: "Mi nota media", value: summary.average === null ? "–" : formatRating(summary.average) },
    { label: "Insignias", value: `${summary.badges}/${BADGES.length}` },
  ];
  const stampSize = vertical ? 104 : 84;
  const order = [...stamps].sort((a, b) => (a.team.conference === b.team.conference ? 0 : a.team.conference === "East" ? -1 : 1));

  return (
    <div className="absolute inset-0 overflow-hidden bg-[radial-gradient(ellipse_at_top,#1e293b_0%,#020617_65%)]">
      <div className="flex flex-col" style={{ height: contentHeight }}>
        <header className={cn("shrink-0 border-b-4 border-orange-500", vertical ? "px-16 pb-8 pt-20" : "px-20 pb-7 pt-12")}>
          <p className="font-display text-3xl font-semibold uppercase tracking-[0.3em] text-orange-400">Pasaporte · Temporada {summary.season}</p>
          <p className={cn("mt-3 font-display font-extrabold uppercase leading-none text-white", vertical ? "text-8xl" : "text-7xl")}>Mi temporada NBA</p>
        </header>

        <div className={cn("grid shrink-0 border-b border-white/10", vertical ? "grid-cols-2 gap-y-6 px-16 py-8" : "grid-cols-4 px-20 py-7")}>
          {stats.map((s) => (
            <div key={s.label}>
              <p className="font-display text-2xl font-semibold uppercase tracking-[0.2em] text-slate-400">{s.label}</p>
              <p className="font-display text-8xl font-extrabold leading-none tabular-nums text-white">{s.value}</p>
            </div>
          ))}
        </div>

        <div className={cn("flex min-h-0 flex-1 flex-col", vertical ? "gap-10 px-16 pt-10" : "gap-8 px-20 pt-8")}>
          {/* Los 30 sellos: de color los que ya tiene */}
          <div className={cn("grid", vertical ? "grid-cols-6 gap-x-8 gap-y-3" : "grid-cols-15 gap-3")}>
            {order.map((s) => (
              <div
                key={s.team.id}
                className={cn("grid place-items-center rounded-full border-[3px]", s.count === 0 && "border-dashed border-white/15")}
                style={{ width: stampSize, height: stampSize, ...(s.count > 0 ? { borderColor: s.team.accent, background: `${s.team.accent}1f` } : {}) }}
              >
                <img
                  src={sameOrigin(teamLogoUrl(s.team.id))}
                  alt=""
                  style={{ width: stampSize * 0.58, height: stampSize * 0.58, opacity: s.count > 0 ? 1 : 0.14, filter: s.count > 0 ? undefined : "grayscale(1)" }}
                />
              </div>
            ))}
          </div>

          <div className={cn("grid", vertical ? "grid-cols-2 gap-x-10 gap-y-8" : "grid-cols-[1fr_1fr_1.1fr] gap-10")}>
            {summary.topTeam && (
              <Fact label="El equipo que más he visto">
                <img src={sameOrigin(teamLogoUrl(summary.topTeam.team.id))} alt="" style={{ width: 72, height: 72 }} />
                <span>{summary.topTeam.team.abbreviation}</span>
                <span className="text-slate-400">×{summary.topTeam.count}</span>
              </Fact>
            )}
            {summary.best && (
              <Fact
                label="Mi partido mejor puntuado"
                detail={`${abbreviationOf(stamps, summary.best.entry.away)} @ ${abbreviationOf(stamps, summary.best.entry.home)} · ${formatDayMonth(summary.best.entry.day, "short")}`}
              >
                <span className="text-orange-300">{formatRating(summary.best.rating)}</span>
                <span className="text-3xl text-slate-400">mi nota</span>
              </Fact>
            )}
            {withScores && summary.hoopmeterAverage !== null && (
              <Fact label="Nota media de Hoopmeter de lo que vi">
                <span>{formatRating(summary.hoopmeterAverage)}</span>
              </Fact>
            )}
          </div>

          {earned.length > 0 && (
            <div className="flex flex-wrap items-center gap-4">
              {earned.map((b) => (
                <BadgeMedal key={b.id} id={b.id} earned className={vertical ? "size-28" : "size-20"} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const abbreviationOf = (stamps: Stamp[], id: number) => stamps.find((s) => s.team.id === id)?.team.abbreviation ?? "?";

function Fact({ label, children, detail }: { label: string; children: ReactNode; detail?: ReactNode }) {
  return (
    <div>
      <p className="font-display text-2xl font-semibold uppercase tracking-[0.2em] text-slate-400">{label}</p>
      <p className="mt-2 flex items-center gap-4 font-display text-6xl font-extrabold uppercase leading-none text-white">{children}</p>
      {detail && <p className="mt-2 font-display text-3xl font-bold uppercase text-slate-300">{detail}</p>}
    </div>
  );
}
