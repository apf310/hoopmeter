import { cn } from "@/lib/utils";

// Piezas del estilo del portal de Minijuegos (Tarea 8B.1, prototipo del 17-dic): esquinas rectas de 0-2 px, bordes de
// 2 px, sombras duras sin difuminar y botones que se hunden al pulsar (la sombra encoge: no mueve lo de alrededor).
// Solo dentro de `/minijuegos`; la app de resultados sigue con su grafismo de TV.

/** Se hunde 2 px al pulsar. */
export const PX_PRESS = "transition-transform duration-75 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0_#000]";

/** Foco visible en todo lo que se toca. */
export const PX_FOCUS = "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-px-gold";

type Tone = "orange" | "panel";

/** Botón del portal: naranja (la acción) o del color de los paneles. El alto y la letra, con `className`. */
export function pxButton({ tone = "panel", active = false }: { tone?: Tone; active?: boolean } = {}, className?: string) {
  const on = tone === "orange" || active;
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-[2px] border-2 shadow-[3px_3px_0_#000]",
    PX_PRESS,
    PX_FOCUS,
    on ? "border-black bg-px-orange text-px-bg" : "border-px-line bg-px-panel text-px-ink hover:border-[#3b4a63]",
    className
  );
}

/** Panel tipo cartucho: fondo, borde de 2 px y sombra dura. */
export function pxPanel(className?: string, selected = false) {
  return cn("rounded-[2px] border-2 bg-px-panel shadow-[4px_4px_0_#000]", selected ? "border-px-orange" : "border-px-line", className);
}

/** Etiqueta con borde (Modo libre, Racha, 3 vidas…). */
export function pxTag(color: "gold" | "sky" | "mute", className?: string) {
  return cn(
    "inline-block border-2 font-arcade font-bold uppercase leading-none tracking-[0.08em]",
    color === "gold" ? "border-px-gold text-px-gold" : color === "sky" ? "border-px-sky text-px-sky" : "border-px-line text-px-mute",
    className
  );
}
