"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { celebrate } from "@/components/juegos/arcade/confetti";
import { useAccount } from "@/lib/account-store";
import { initials, scoreText, type Minigame, type TopPeriod, type TopStatus } from "@/lib/minijuegos";
import { playSound } from "@/lib/minijuegos-sound";
import { saveDeviceInitials, useDeviceInitials, useDeviceRecords } from "@/lib/minijuegos-store";
import { cn } from "@/lib/utils";
import { RecordShare } from "../RecordShare";
import { signInHref } from "../TopPanel";
import type { TopBoardState } from "../use-top-board";
import type { RunResult } from "../use-run";
import { useCabinet } from "./cabinet-context";
import { HighScores } from "./HighScores";
import { PixelCursor } from "./icons";
import { InitialsEntry } from "./InitialsEntry";
import { PixelText } from "./PixelText";
import { useArcadeKeys } from "./use-arcade-keys";

const FOCUS = "outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cab-cyan";
const TEXT = "font-crt text-[20px] leading-[1.1] lg:text-[22px]";

/**
 * GAME OVER dentro del cristal, igual en todos los juegos: la cifra, si es tu récord (con confeti y tus tres iniciales: las
 * de tu alias con la sesión abierta, si no las pones aquí y se quedan en el dispositivo), qué ha pasado con el top, INSERT
 * COIN / REINTENTAR y VOLVER AL MENÚ (con las flechas y Enter o tocando), compartir tu récord y, al lado, los HIGH SCORES.
 * `children` = lo que se te escapó, ya sin nada que esconder.
 */
export function GameOver({
  game,
  result,
  record,
  top,
  starting,
  onAgain,
  board,
  period,
  onPeriod,
  children,
}: {
  game: Minigame;
  result: RunResult;
  record: boolean;
  top: TopStatus | null;
  starting: boolean;
  onAgain: () => void;
  board: TopBoardState;
  period: TopPeriod;
  onPeriod: (period: TopPeriod) => void;
  children?: ReactNode;
}) {
  const { exit } = useCabinet();
  const account = useAccount();
  const saved = useDeviceInitials();
  const records = useDeviceRecords();
  const best = records?.[game.id];
  const [choice, setChoice] = useState<0 | 1>(0);
  const [editing, setEditing] = useState(false);
  const known = account.status !== "unknown" && account.status !== "loading";
  const alias = account.status === "ready" ? account.account.alias : null;
  // Sin cuenta y con récord nuevo: las iniciales (la primera vez, o si quieres cambiarlas)
  const naming = record && known && !alias && (saved === null || editing);
  const name = alias ? initials(alias) : saved;
  const topBest = top?.status === "saved" && (top.best || top.weekBest);

  // Una vez por partida: el componente se queda montado (oculto) al salir y vuelve tal cual
  const celebrated = useRef(false);
  useEffect(() => {
    if (celebrated.current) return;
    celebrated.current = true;
    playSound(record ? "record" : "over");
    if (record) void celebrate({ colors: ["#ff6b00", "#ffcc00", "#39ff14", "#2de2ff"] });
  }, [record]);

  const options = [
    { label: "Insert coin", detail: starting ? "Preparando…" : "Reintentar", run: onAgain },
    { label: "Volver al menú", detail: null, run: exit },
  ] as const;

  useArcadeKeys((key) => {
    if (naming) return false;
    if (key === "up" || key === "down" || key === "left" || key === "right") {
      playSound("move");
      setChoice(choice === 0 ? 1 : 0);
    } else if (key === "enter") {
      if (!starting) options[choice].run();
    } else return false;
    return true;
  });

  return (
    <div className="grid flex-1 gap-x-10 gap-y-7 flat:grid-cols-[minmax(0,1fr)_minmax(0,300px)] flat:gap-x-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
      <section aria-labelledby="game-over" className="flex min-w-0 flex-col items-start gap-4 lg:items-center lg:gap-5 lg:text-center lg:low:gap-4">
        <h2 id="game-over" aria-label="Game over" className="cab-gameover font-press text-[32px] leading-none text-cab-red lg:text-[52px] lg:low:text-[44px]">
          {[..."GAME OVER"].map((letter, i) => (
            <span key={i} aria-hidden style={{ "--i": i } as CSSProperties}>
              {letter}
            </span>
          ))}
        </h2>

        <div className="flex flex-col gap-2.5 leading-none lg:items-center">
          <span className="text-[9px] text-cab-mute lg:text-[11px]">
            <PixelText>Puntuación</PixelText>
          </span>
          <p className="flex items-baseline gap-3">
            <span className="cab-glow text-[40px] text-white lg:text-[56px] lg:low:text-[48px]">{game.record === "grid" ? `${result.score}/9` : result.score}</span>
            <span className={cn(TEXT, "text-cab-ink")}>{game.record === "grid" ? "casillas" : scoreText(game, result.score).replace(/^[\d.]+\s/, "")}</span>
          </p>
        </div>

        {(record || topBest) && (
          <p className="cab-blink border-2 border-black bg-cab-green px-2.5 pb-1.5 pt-2 text-[11px] leading-none text-black shadow-[0_0_18px_rgb(57_255_20/0.55)] lg:text-[13px]">
            <PixelText>{record ? "¡Nuevo récord!" : top?.status === "saved" && top.best ? "¡Tu mejor marca!" : "¡Mejor de la semana!"}</PixelText>
          </p>
        )}

        {naming ? (
          <InitialsEntry
            start={saved ?? "AAA"}
            onSave={(next) => {
              saveDeviceInitials(next);
              setEditing(false);
            }}
          />
        ) : (
          record &&
          name && (
            <p className={cn(TEXT, "flex flex-wrap items-center gap-x-3 text-cab-ink")}>
              <span>
                Guardado como <span className="font-press text-[16px] text-cab-yellow">{name}</span>
              </span>
              {!alias && (
                <button type="button" onClick={() => setEditing(true)} className={cn("text-cab-cyan underline underline-offset-4 hover:text-white", FOCUS)}>
                  Cambiar
                </button>
              )}
            </p>
          )
        )}

        <ul className="flex w-full max-w-md flex-col gap-3">
          {options.map((option, i) => (
            <li key={option.label}>
              <button
                type="button"
                disabled={i === 0 && starting}
                onClick={option.run}
                onPointerEnter={(event) => event.pointerType === "mouse" && setChoice(i as 0 | 1)}
                data-on={choice === i && !naming ? "" : undefined}
                className={cn("cab-option flex min-h-12 w-full items-center gap-3 px-3 text-left lg:min-h-14", FOCUS)}
              >
                <PixelCursor className="cab-option-cursor h-[14px] w-2" />
                <span className="text-[13px] leading-none lg:text-[16px]">
                  <PixelText>{option.label}</PixelText>
                </span>
                {option.detail && (
                  <span className="ml-auto text-[9px] leading-none opacity-80 lg:text-[10px]">
                    <PixelText>{option.detail}</PixelText>
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>

        <TopNote game={game} top={top} />
        {children}
        {best && best.score > 0 && <RecordShare game={game} record={best} alias={alias} tone="cab" />}
      </section>

      <HighScores game={game} period={period} top={board} onPeriod={onPeriod} more foot={false} />
    </div>
  );
}

/** Qué ha pasado con el top: apuntada, sin sesión (cómo entrar) o sin poder apuntarla. */
function TopNote({ game, top }: { game: Minigame; top: TopStatus | null }) {
  if (!top) return null;
  if (top.status === "saved") return <p className={cn(TEXT, "text-cab-green")}>Apuntada en el top de {game.name}.</p>;
  if (top.status === "not-saved") return <p className={cn(TEXT, "text-cab-mute")}>No se ha podido apuntar en el top. Tu récord de este dispositivo sí cuenta.</p>;
  return (
    <p className={cn(TEXT, "text-cab-mute")}>
      <Link href={signInHref(game)} className={cn("text-cab-yellow underline underline-offset-4 hover:text-white", FOCUS)}>
        Inicia sesión
      </Link>{" "}
      para entrar en el top: solo cuentan las partidas empezadas con la sesión abierta.
    </p>
  );
}
