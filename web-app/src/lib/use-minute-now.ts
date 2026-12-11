"use client";

import { useSyncExternalStore } from "react";

// La hora del dispositivo redondeada al minuto, solo después de hidratar (null en el servidor y al hidratar): lo que
// depende de ella no cambia el HTML, que es el mismo a cualquier hora.

const subscribe = (onChange: () => void) => {
  const timer = setInterval(onChange, 30_000);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onChange);
  };
};

const minuteNow = () => Math.floor(Date.now() / 60_000) * 60_000;

export function useMinuteNow(): number | null {
  return useSyncExternalStore(subscribe, minuteNow, () => null);
}
