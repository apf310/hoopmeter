"use client";

import { useEffect, useState } from "react";
import { useAccount, type AccountState } from "@/lib/account-store";
import type { MinigameId, TopBoard, TopPeriod } from "@/lib/minijuegos";
import { errorText, loadTop } from "./game-api";

/** Con sesión en este dispositivo (aunque aún no haya llegado la cuenta): el top lleva tu fila. */
const hasSession = (account: AccountState) => account.status !== "unknown" && account.status !== "signed-out";

type Slot = { board: TopBoard | null; failure: string | null };

export type TopBoardState = Slot & { retry: () => void };

/**
 * El top de un juego y un periodo. Lo ya pedido se enseña al instante mientras llega el nuevo: nada salta. `game` null =
 * no se pide (aún en el taller); `refresh` cambia al apuntar una partida tuya; `delay` (ms) espera antes de pedirlo, para
 * no lanzar una petición por cada juego al recorrer la lista con las flechas.
 */
export function useTopBoard(game: MinigameId | null, period: TopPeriod, { refresh = 0, delay = 0 }: { refresh?: number; delay?: number } = {}): TopBoardState {
  const account = useAccount();
  const known = account.status !== "unknown" && account.status !== "loading";
  const signedIn = hasSession(account);
  // Con tu fila dentro, cada cuenta tiene el suyo
  const who = account.status === "ready" ? account.account.alias : signedIn ? "?" : "";
  const [slots, setSlots] = useState<Record<string, Slot | undefined>>({});
  const [attempt, setAttempt] = useState(0);
  const key = `${game}|${period}|${who}`;

  useEffect(() => {
    if (!known || !game) return;
    let cancelled = false;
    const keep = (slot: Slot) => !cancelled && setSlots((all) => ({ ...all, [key]: slot }));
    const timer = window.setTimeout(() => {
      loadTop(game, period, signedIn).then(
        (board) => keep({ board, failure: null }),
        (error) => keep({ board: null, failure: errorText(error) })
      );
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [attempt, delay, game, key, known, period, refresh, signedIn]);

  const slot = known ? slots[key] : undefined;
  return {
    board: slot?.board ?? null,
    failure: slot?.failure ?? null,
    retry: () => {
      setSlots((all) => ({ ...all, [key]: undefined }));
      setAttempt((n) => n + 1);
    },
  };
}
