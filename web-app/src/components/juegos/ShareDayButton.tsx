"use client";

import { useEffect, useState } from "react";
import { Check, Share2 } from "lucide-react";
import { shareText, type ChallengeResult } from "@/lib/games";
import { isNativeApp, shareTextNatively } from "@/lib/native";
import { cn } from "@/lib/utils";
import { arcadeButton } from "./arcade/ui";

/**
 * Comparte el día en emojis (Tarea 8.1): menú de compartir en el móvil y copiar en el escritorio (como el enlace del
 * GM). Solo el icono, con `aria-label` y *tooltip*. Nunca lleva la solución.
 */
export function ShareDayButton(
  props: { day: string; results: ChallengeResult[]; streakDays: number } | { /** El Reto (Tarea 8.13) trae su propio texto. */ text: (url: string) => string }
) {
  const [status, setStatus] = useState<"idle" | "copied" | "error">("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), 2500);
    return () => clearTimeout(timer);
  }, [status]);

  async function share() {
    const url = `${window.location.origin}/juegos`;
    const text = "text" in props ? props.text(url) : shareText({ day: props.day, results: props.results, streakDays: props.streakDays, url });
    try {
      if (isNativeApp()) return await shareTextNatively(text);
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) return await navigator.share({ text });
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch (error) {
      // Cerrar el menú de compartir sin elegir nada no es un fallo
      if (!(error instanceof DOMException && error.name === "AbortError")) setStatus("error");
    }
  }

  return (
    <span className="flex shrink-0 items-center gap-2">
      <span role="status" className={cn("text-xs", status === "error" ? "text-red-300" : "text-emerald-300")}>
        {status === "copied" ? "Copiado" : status === "error" ? "No se pudo copiar" : ""}
      </span>
      <button
        type="button"
        onClick={share}
        aria-label="Compartir resultado"
        title="Compartir resultado"
        className={arcadeButton({ tone: "royal", size: "icon" })}
      >
        {status === "copied" ? <Check strokeWidth={3} /> : <Share2 strokeWidth={2.5} />}
      </button>
    </span>
  );
}
