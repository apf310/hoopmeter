"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";
import { UserAvatar } from "@/components/account/UserAvatar";
import { PrizeShowcase } from "@/components/prizes/PrizeShowcase";
import { PortalContainer } from "@/components/ui/portal-container";
import { aliasKey } from "@/lib/alias";
import { reportPhoto, useAccount, type AccountState } from "@/lib/account-store";
import { useModalDialog } from "@/lib/dialogs";
import {
  minigameOf,
  minigamePath,
  recordText,
  TOP_PERIODS,
  topLines,
  type Minigame,
  type MinigameProfile,
  type TopBoard,
  type TopPeriod,
  type TopRow,
} from "@/lib/minijuegos";
import { cn } from "@/lib/utils";
import { errorText, loadProfile, loadTop } from "./game-api";
import { PixelCrown } from "./PixelLogo";
import { pxButton, pxPanel, PX_FOCUS } from "./ui";

/** Con sesión en este dispositivo (aunque aún no haya llegado la cuenta): el top lleva tu fila. */
const hasSession = (account: AccountState) => account.status !== "unknown" && account.status !== "signed-out";

export const signInHref = (game: Minigame) => `/cuenta?volver=${encodeURIComponent(minigamePath(game.id))}`;

const founderText = (n: number) => `FUNDADOR ${String(n).padStart(3, "0")}`;

/**
 * El top de un juego (Tarea 8B.2): semana en curso o histórico, los 20 mejores y tu fila siempre a la vista (pegada arriba
 * o abajo de la pantalla mientras el top se ve: su panel lleva `overflow-clip`, nunca `hidden`). Solo alias, imagen y
 * Fundador; al tocar un alias, su perfil. `refresh` cambia al apuntar una partida tuya. Nada depende de partidos.
 */
export function TopPanel({ game, refresh }: { game: Minigame; refresh: number }) {
  const account = useAccount();
  const known = account.status !== "unknown" && account.status !== "loading";
  const signedIn = hasSession(account);
  const [period, setPeriod] = useState<TopPeriod>("semana");
  const [profile, setProfile] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = `${game.id}|${period}|${signedIn}|${refresh}|${attempt}`;
  const [loaded, setLoaded] = useState<{ key: string; board: TopBoard | null; failure: string | null }>({ key: "", board: null, failure: null });

  useEffect(() => {
    if (!known) return;
    let cancelled = false;
    loadTop(game.id, period, signedIn).then(
      (board) => !cancelled && setLoaded({ key, board, failure: null }),
      (error) => !cancelled && setLoaded({ key, board: null, failure: errorText(error) })
    );
    return () => {
      cancelled = true;
    };
  }, [game.id, key, known, period, signedIn]);

  // Mientras llega el nuevo, el de antes (mismo periodo): nada salta
  const board = loaded.board && loaded.board.period === period && loaded.board.game === game.id ? loaded.board : null;
  const failure = loaded.key === key ? loaded.failure : null;
  const mine = account.status === "ready" ? account.account : null;

  return (
    <section aria-labelledby={`top-${game.id}`} className={pxPanel("overflow-clip")}>
      <div className="flex flex-col gap-3 p-3.5 pb-3 lg:p-4 lg:pb-3">
        <div className="flex items-baseline justify-between gap-3">
          <h2 id={`top-${game.id}`} className="font-pixel text-[13px] font-bold text-px-gold">
            TOP
          </h2>
          <p className="font-score text-[11px] text-px-mute">{board ? `${board.total.toLocaleString("es-ES")} en el top` : " "}</p>
        </div>
        <div role="group" aria-label="Periodo del top" className="grid grid-cols-2 gap-2.5">
          {TOP_PERIODS.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={period === p.id}
              onClick={() => setPeriod(p.id)}
              className={pxButton({ active: period === p.id }, "h-10 font-arcade text-[13px] font-bold uppercase tracking-[0.06em]")}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {failure ? (
        <div className="flex flex-col items-start gap-2 border-t-2 border-px-line px-3.5 py-3 lg:px-4">
          <p className="text-sm text-px-mute">{failure}</p>
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className={pxButton({}, "h-9 px-3 font-pixel text-[11px]")}>
            REINTENTAR
          </button>
        </div>
      ) : !board ? (
        <ol aria-hidden className="border-t-2 border-px-line">
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} className="h-12 border-b-2 border-px-bg bg-px-panel last:border-b-0">
              <span className="m-3 block h-5 w-2/3 animate-pulse bg-px-row" />
            </li>
          ))}
        </ol>
      ) : board.rows.length === 0 ? (
        <p className="border-t-2 border-px-line px-3.5 py-4 text-sm leading-snug text-px-mute lg:px-4">
          {period === "semana" ? "Aún no hay nadie esta semana: el primero se pone líder." : "Aún no hay nadie: el primero se pone líder."}
        </p>
      ) : (
        <ol className="border-t-2 border-px-line">
          {topLines(board).map((line, i) =>
            line.kind === "gap" ? (
              <li key={`gap-${i}`} aria-hidden className="h-7 border-b-2 border-px-bg text-center font-score text-xs leading-7 text-px-mute">
                ···
              </li>
            ) : (
              <TopLine key={`${line.row.pos}-${line.row.alias}`} game={game} row={line.row} avatar={line.row.me && mine ? mine.avatar : line.row.avatar} onAlias={setProfile} />
            )
          )}
        </ol>
      )}

      <TopFoot game={game} account={account} board={board} />
      {profile && <ProfileSheet alias={profile} onClose={() => setProfile(null)} />}
    </section>
  );
}

/** Tu fila, opaca: se queda a la vista (arriba o abajo de la pantalla) mientras el top está en pantalla. */
const MINE_STYLE: CSSProperties = { background: "linear-gradient(rgb(254 110 0 / 0.16), rgb(254 110 0 / 0.16)), #111622" };

function TopLine({ game, row, avatar, onAlias }: { game: Minigame; row: TopRow; avatar: string | null; onAlias: (alias: string) => void }) {
  return (
    <li
      aria-current={row.me ? "true" : undefined}
      style={row.me ? MINE_STYLE : undefined}
      className={cn(
        "relative grid h-12 grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center border-b-2 border-px-bg pr-3.5 last:border-b-0 lg:pr-4",
        row.me && "sticky bottom-0 top-0 z-10 shadow-[0_-4px_0_#000,0_4px_0_#000]"
      )}
    >
      {row.me && <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-px-orange" />}
      <span className={cn("pl-3.5 font-score text-[15px] font-bold tabular-nums lg:pl-4", row.pos <= 3 ? "text-px-gold" : row.me ? "text-px-ink" : "text-px-mute")}>
        {row.pos}
      </span>
      <button type="button" onClick={() => onAlias(row.alias)} className={cn("flex min-w-0 items-center gap-2 self-stretch text-left", PX_FOCUS)}>
        <UserAvatar avatar={avatar} alias={row.alias} className="size-7 rounded-[2px]" />
        <span className="flex min-w-0 flex-col gap-[3px]">
          <span className="truncate text-sm font-bold leading-none text-px-ink">
            @{row.alias}
            {row.me && <span className="ml-1.5 font-pixel text-[10px] font-normal text-px-orange">TÚ</span>}
          </span>
          {row.founder !== null && (
            <span className="flex items-center gap-1 font-score text-[10px] font-bold leading-none text-px-gold">
              <PixelCrown className="h-[7px] w-[9px]" />
              {founderText(row.founder)}
            </span>
          )}
        </span>
      </button>
      <span className="pl-2 text-right font-score text-[15px] font-bold tabular-nums text-px-ink">{recordText(game, { score: row.score, tie: row.tie ?? undefined })}</span>
    </li>
  );
}

/** Debajo del top: sin sesión, cómo entrar; con ella y sin récord, que aún no estás. */
function TopFoot({ game, account, board }: { game: Minigame; account: AccountState; board: TopBoard | null }) {
  if (account.status === "unknown" || account.status === "loading") return null;
  if (account.status === "signed-out") {
    return (
      <div className="flex items-center justify-between gap-3 border-t-2 border-px-line px-3.5 py-3 lg:px-4">
        <p className="text-[13px] leading-snug text-px-mute">Inicia sesión para entrar en el top.</p>
        <Link href={signInHref(game)} className={pxButton({ tone: "orange" }, "h-9 shrink-0 px-3 font-pixel text-[12px] font-bold")}>
          ENTRAR
        </Link>
      </div>
    );
  }
  if (account.status === "needs-alias") {
    return (
      <div className="flex items-center justify-between gap-3 border-t-2 border-px-line px-3.5 py-3 lg:px-4">
        <p className="text-[13px] leading-snug text-px-mute">Elige tu alias para entrar en el top.</p>
        <Link href={signInHref(game)} className={pxButton({}, "h-9 shrink-0 px-3 font-pixel text-[11px]")}>
          ALIAS
        </Link>
      </div>
    );
  }
  if (board && !board.me && board.rows.length > 0) {
    return <p className="border-t-2 border-px-line px-3.5 py-3 text-[13px] text-px-mute lg:px-4">Aún no estás: tu primera partida con la sesión abierta te mete.</p>;
  }
  return null;
}

// ---------------------------------------------------------------------------------------------------------
// Perfil

const MONTH = new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" });

/** "Juega desde noviembre de 2026". */
function sinceText(since: string): string {
  const [y, m] = since.split("-").map(Number);
  if (!y || !m) return "";
  return `Juega desde ${MONTH.format(new Date(Date.UTC(y, m - 1, 15)))}`;
}

/**
 * El perfil de un alias al tocarlo en el top: su imagen, Fundador, desde cuándo juega, su récord en cada juego y su
 * vitrina. Hoja inferior en el móvil, panel lateral en el escritorio. Solo lo público: nunca nada de Google. Si su
 * imagen es una foto, "Denunciar foto" para quien tiene cuenta (con 3 denuncias se quita: `account_photo_report`).
 */
function ProfileSheet({ alias, onClose }: { alias: string; onClose: () => void }) {
  // Las ventanas que se abren desde la vitrina se abren dentro (`PortalContainer`)
  const { dialog, props } = useModalDialog(onClose);
  const [loaded, setLoaded] = useState<{ alias: string; profile: MinigameProfile | null; failure: string | null } | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadProfile(alias).then(
      (profile) => !cancelled && setLoaded({ alias, profile, failure: null }),
      (error) => !cancelled && setLoaded({ alias, profile: null, failure: errorText(error) })
    );
    return () => {
      cancelled = true;
    };
  }, [alias]);

  const current = loaded?.alias === alias ? loaded : null;
  const profile = current?.profile ?? null;

  return (
    <dialog
      {...props}
      aria-labelledby="minigame-profile-title"
      // Escape cierra primero la pieza abierta encima (o su ventana de compartir), no el perfil
      onCancel={(event) => event.currentTarget.querySelector('[role="dialog"]') && event.preventDefault()}
      className="fixed inset-0 m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-y-auto overscroll-contain border-0 border-t-2 border-px-line bg-px-bg p-0 font-arcade text-px-ink backdrop:bg-black/75 md:my-0 md:ml-auto md:mr-0 md:h-dvh md:max-h-none md:w-[28rem] md:border-l-2 md:border-t-0"
    >
      <header className="relative border-b-2 border-px-line">
        <button
          type="button"
          onClick={() => dialog?.close()}
          aria-label="Cerrar"
          className={cn("absolute right-2 top-2 z-10 grid size-10 place-items-center font-pixel text-xl text-px-mute hover:text-px-ink", PX_FOCUS)}
        >
          ×
        </button>
        <div className="flex items-center gap-4 px-5 pb-4 pt-6">
          {profile ? (
            <UserAvatar avatar={profile.avatar} alias={profile.alias} className="size-18 rounded-[2px] shadow-[4px_4px_0_#000]" />
          ) : (
            <span aria-hidden className="size-18 shrink-0 animate-pulse bg-px-row" />
          )}
          <div className="min-w-0">
            <h2 id="minigame-profile-title" className="truncate text-2xl font-bold">
              @{profile?.alias ?? alias}
            </h2>
            <p className="mt-1 flex min-h-[1lh] items-center gap-1.5 font-score text-xs font-bold text-px-gold">
              {profile?.founder != null && (
                <>
                  <PixelCrown className="h-[8px] w-[10px]" />
                  {founderText(profile.founder)}
                </>
              )}
            </p>
            <p className="min-h-[1lh] text-sm text-px-mute">{profile ? sinceText(profile.since) : ""}</p>
          </div>
        </div>
      </header>

      {current?.failure ? (
        <p className="px-5 py-6 text-sm text-red-300">{current.failure}</p>
      ) : (
        <>
          <section aria-labelledby="minigame-profile-records" className="border-b-2 border-px-line px-5 py-4">
            <h3 id="minigame-profile-records" className="font-pixel text-[12px] text-px-gold">
              RÉCORDS
            </h3>
            {profile ? (
              profile.records.length > 0 ? (
                <ul className="mt-2 flex flex-col gap-1.5">
                  {profile.records.map((r) => {
                    const game = minigameOf(r.game);
                    if (!game) return null;
                    return (
                      <li key={r.game} className="flex items-center justify-between gap-3 border-2 border-px-line bg-px-panel px-2.5 py-2">
                        <span className="truncate text-sm font-bold">{game.name}</span>
                        <span className="font-score text-sm font-bold text-px-orange">{recordText(game, { score: r.score, tie: r.tie ?? undefined })}</span>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-px-mute">Aún no tiene récords.</p>
              )
            ) : (
              <span aria-hidden className="mt-2 block h-20 animate-pulse bg-px-panel" />
            )}
          </section>
          <section aria-labelledby="minigame-profile-showcase" className="border-b-2 border-px-line">
            <h3 id="minigame-profile-showcase" className="px-5 pt-4 font-pixel text-[12px] text-px-gold">
              VITRINA
            </h3>
            {profile ? (
              <PortalContainer.Provider value={dialog}>
                <PrizeShowcase pieces={profile.showcase} total={profile.pieces} empty="Aún sin premios." />
              </PortalContainer.Provider>
            ) : (
              <div aria-hidden className="grid grid-cols-3 gap-2 px-3 pb-3 pt-2">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="aspect-[4/5] animate-pulse bg-px-panel" />
                ))}
              </div>
            )}
          </section>
          {profile?.avatar?.startsWith("p:") && <ReportPhoto key={profile.alias} alias={profile.alias} />}
        </>
      )}
    </dialog>
  );
}

/**
 * "Denunciar foto" (Tarea 8.22): solo con cuenta y nunca en tu propio perfil. Pide un segundo toque para que un roce no
 * denuncie a nadie; el servidor cuenta una denuncia por cuenta y foto.
 */
function ReportPhoto({ alias }: { alias: string }) {
  const account = useAccount();
  const [step, setStep] = useState<"idle" | "confirm" | "sending" | "done">("idle");
  const [message, setMessage] = useState<string | null>(null);
  if (account.status !== "ready" || aliasKey(account.account.alias) === aliasKey(alias)) return null;

  const send = async () => {
    setStep("sending");
    const result = await reportPhoto(alias);
    setMessage(result.message);
    setStep(result.ok ? "done" : "idle");
  };

  const link = cn("underline-offset-2 hover:underline", PX_FOCUS);
  return (
    <div className="flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 px-5 py-3 text-sm">
      {step === "done" ? (
        <p role="status" className="text-px-mute">
          {message}
        </p>
      ) : step === "idle" ? (
        <>
          <button type="button" onClick={() => setStep("confirm")} className={cn(link, "text-px-mute hover:text-red-300")}>
            Denunciar foto
          </button>
          {message && <p className="text-red-300">{message}</p>}
        </>
      ) : (
        <>
          <span>¿Denunciar la foto de @{alias}?</span>
          <button type="button" disabled={step === "sending"} onClick={send} className={cn(link, "font-bold text-red-300 disabled:opacity-60")}>
            {step === "sending" ? "Enviando…" : "Sí, denunciar"}
          </button>
          <button type="button" disabled={step === "sending"} onClick={() => setStep("idle")} className={cn(link, "text-px-mute disabled:opacity-60")}>
            Cancelar
          </button>
        </>
      )}
    </div>
  );
}
