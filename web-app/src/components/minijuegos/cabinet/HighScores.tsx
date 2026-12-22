"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { useAccount } from "@/lib/account-store";
import { initials, rankText, recordText, TOP_PERIODS, topLines, type Minigame, type TopPeriod, type TopRow } from "@/lib/minijuegos";
import { cn } from "@/lib/utils";
import { ACCOUNT_HREF } from "../PortalHeader";
import { ProfileSheet } from "../TopPanel";
import type { TopBoardState } from "../use-top-board";
import { PixelText } from "./PixelText";

/** Puestos a la vista; con `more`, "VER LOS 20" enseña la tabla entera (y los de tu alrededor). */
const ROWS = 8;
/** Oro, plata y bronce. */
const MEDAL = ["text-cab-yellow", "text-[#dfe6f2]", "text-[#e8894a]"];
const FOCUS = "outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-cab-yellow";

/**
 * HIGH SCORES del juego elegido: el top de la semana o el histórico con tres iniciales, como en el salón recreativo, y tu
 * fila siempre dentro. Al tocar unas iniciales, su perfil. Los puestos libres salen vacíos: nunca marcas inventadas.
 * `more` = se puede ver la tabla entera (al acabar una partida); `foot` = debajo, qué mide y cómo entrar.
 */
export function HighScores({
  game,
  period,
  top,
  onPeriod,
  more = false,
  foot = true,
}: {
  game: Minigame;
  period: TopPeriod;
  top: TopBoardState;
  onPeriod: (period: TopPeriod) => void;
  more?: boolean;
  foot?: boolean;
}) {
  const id = useId();
  const [profile, setProfile] = useState<string | null>(null);
  const [all, setAll] = useState(false);
  const { board, failure, retry } = top;
  const shown = all ? Infinity : ROWS;
  const lines = board ? topLines({ rows: board.rows.slice(0, shown), me: board.me }) : [];
  const empty = Math.max(0, ROWS - lines.length);

  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3 lg:gap-3.5 lg:low:gap-2.5">
      <h2 id={id} className="cab-glow text-center font-press text-[14px] leading-none text-[#ff4d4d] lg:text-[18px]">
        HIGH SCORES<span className="sr-only"> de {game.name}</span>
      </h2>
      <div role="group" aria-label="Periodo" className="grid grid-cols-2 border-2 border-cab-line p-0.5">
        {TOP_PERIODS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={period === p.id}
            onClick={() => onPeriod(p.id)}
            className={cn(
              "h-9 font-press text-[9px] leading-none lg:text-[10px] lg:low:h-7",
              FOCUS,
              period === p.id ? "bg-cab-cyan text-black shadow-[0_0_14px_rgb(45_226_255/0.45)]" : "text-cab-mute hover:text-cab-ink"
            )}
          >
            <PixelText>{p.label}</PixelText>
          </button>
        ))}
      </div>

      {failure ? (
        <div role="alert" className="flex min-h-[260px] flex-col items-center justify-center gap-4 text-center font-crt text-[19px] leading-tight text-cab-ink">
          <p>{failure}</p>
          <button type="button" onClick={retry} className={cn("cab-key h-10 px-4 font-press text-[10px]", FOCUS)}>
            REINTENTAR
          </button>
        </div>
      ) : (
        <table className="w-full table-fixed font-press text-[11px] leading-none lg:text-[12px]">
          <thead>
            <tr className="h-6 text-[9px] text-cab-cyan lg:text-[10px]">
              <th scope="col" className="w-[27%] text-left font-normal">
                RANK
              </th>
              <th scope="col" className="w-[25%] text-left font-normal">
                NAME
              </th>
              <th scope="col" className="text-right font-normal">
                SCORE
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, i) =>
              line.kind === "gap" ? (
                <tr key={`gap-${i}`} aria-hidden className="h-[29px] lg:low:h-[25px] text-center text-cab-mute">
                  <td colSpan={3}>· · ·</td>
                </tr>
              ) : (
                <ScoreRow key={`${line.row.pos}-${line.row.alias}`} game={game} row={line.row} onAlias={setProfile} />
              )
            )}
            {Array.from({ length: empty }, (_, i) => (
              <tr key={`libre-${i}`} aria-hidden className="h-[29px] lg:low:h-[25px] text-[#5a6687]">
                <td>{rankText(lines.length + i + 1)}</td>
                <td>---</td>
                <td className="text-right">----</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {more && !all && board && board.rows.length > ROWS && (
        <button type="button" onClick={() => setAll(true)} className={cn("cab-key h-10 font-press text-[9px] text-cab-ink lg:text-[10px]", FOCUS)}>
          VER LOS {board.rows.length}
        </button>
      )}
      {foot && <Foot game={game} empty={board !== null && board.rows.length === 0} />}
      {profile && <ProfileSheet alias={profile} onClose={() => setProfile(null)} />}
    </section>
  );
}

function ScoreRow({ game, row, onAlias }: { game: Minigame; row: TopRow; onAlias: (alias: string) => void }) {
  const tone = row.me ? "text-cab-orange" : (MEDAL[row.pos - 1] ?? "text-cab-ink");
  // El desempate del 3×3 (la rareza), más pequeño
  const [score, tie] = recordText(game, { score: row.score, tie: row.tie ?? undefined }).split(" · ");
  return (
    <tr aria-current={row.me ? "true" : undefined} className={cn("h-[29px] lg:low:h-[25px]", tone, (row.me || row.pos <= 3) && "cab-glow")}>
      <td>{rankText(row.pos)}</td>
      <td>
        <button
          type="button"
          onClick={() => onAlias(row.alias)}
          title={`@${row.alias}`}
          aria-label={`@${row.alias}${row.me ? ", tú" : ""}: ver su perfil`}
          className={cn("h-[29px] lg:low:h-[25px] hover:text-cab-cyan", row.me && "cab-blink-slow", FOCUS)}
        >
          <PixelText>{initials(row.alias)}</PixelText>
        </button>
      </td>
      <td className="whitespace-nowrap text-right">
        {score}
        {tie && <span className="ml-1.5 font-crt text-[15px] leading-none text-cab-mute">{tie}</span>}
      </td>
    </tr>
  );
}

/** Debajo de la tabla: qué mide y cómo entrar en ella. */
function Foot({ game, empty }: { game: Minigame; empty: boolean }) {
  const account = useAccount();
  const text = "font-crt text-[17px] leading-[1.1] text-cab-mute lg:text-[18px] lg:low:text-[16px]";
  if (!game.ready) return <p className={text}>Cuando salga del taller, aquí estará su top.</p>;
  if (account.status === "signed-out" || account.status === "needs-alias") {
    return (
      <p className={text}>
        {empty && "Aún no hay nadie. "}
        <Link href={ACCOUNT_HREF} className={cn("text-cab-yellow underline underline-offset-4 hover:text-cab-ink", FOCUS)}>
          {account.status === "signed-out" ? "Inicia sesión" : "Elige tu alias"}
        </Link>{" "}
        para poner tus iniciales. Sin cuenta, tu récord se queda en este dispositivo.
      </p>
    );
  }
  return <p className={text}>{empty ? "Aún no hay nadie: el primero se pone líder." : `${game.unit}.`}</p>;
}
