import { cva, type VariantProps } from "class-variance-authority";

/**
 * Botón 3D de Juegos: degradado brillante, borde grueso y reborde inferior sólido que se hunde al pulsar (estilos
 * `.arcade-btn` de `globals.css`). `follow`: se hunde también al pulsar en cualquier sitio de su `group` (una tarjeta
 * entera que es un enlace).
 */
export const arcadeButton = cva(
  "arcade-btn arcade-text inline-flex shrink-0 select-none items-center justify-center gap-1.5 rounded-xl border-2 font-display font-extrabold uppercase leading-none tracking-wide text-white outline-none focus-visible:outline-4 focus-visible:outline-offset-2 focus-visible:outline-white/80 disabled:cursor-not-allowed [&_svg]:shrink-0 [&_svg]:drop-shadow-[0_2px_0_rgb(2_6_23/0.6)]",
  {
    variants: {
      tone: {
        gold: "arcade-btn-gold",
        royal: "arcade-btn-royal",
        emerald: "arcade-btn-emerald",
        ruby: "arcade-btn-ruby",
        violet: "arcade-btn-violet",
        slate: "arcade-btn-slate",
      },
      size: {
        sm: "h-10 px-3.5 text-base [&_svg]:size-4.5",
        md: "h-12 px-5 text-xl [&_svg]:size-5",
        lg: "h-15 px-8 text-3xl [&_svg]:size-7",
        icon: "size-11.5 md:size-11 [&_svg]:size-5",
      },
      follow: { true: "arcade-btn-follow", false: "" },
      /** Apagado al estar desactivado (false: lo pinta quien lo usa, p. ej. la respuesta elegida mientras se comprueba). */
      dim: { true: "disabled:opacity-55 disabled:saturate-50", false: "" },
    },
    defaultVariants: { tone: "gold", size: "md", follow: false, dim: true },
  }
);

export type ArcadeButtonProps = VariantProps<typeof arcadeButton>;

export type ArcadeTone = "gold" | "royal" | "emerald" | "ruby" | "violet" | "slate";

/**
 * Panel tipo carta (marco iluminado del color `tone`; con `style={{ "--tone": color }}`, de cualquier color). `clip: false`
 * deja salir lo de dentro (las sugerencias de un buscador).
 */
export const arcadePanel = cva("arcade-panel", {
  variants: {
    tone: {
      gold: "arcade-panel-gold",
      royal: "arcade-panel-royal",
      emerald: "arcade-panel-emerald",
      ruby: "arcade-panel-ruby",
      slate: "arcade-panel-slate",
      custom: "",
    },
    shape: { card: "rounded-2xl", tight: "rounded-xl" },
    clip: { true: "overflow-hidden", false: "" },
  },
  defaultVariants: { tone: "royal", shape: "card", clip: true },
});

/** El estilo de la variable `--tone` (para los paneles del color de una liga o un equipo). */
export const toneStyle = (color: string) => ({ ["--tone" as string]: color });

/** Antetítulo de sección de Juegos: cinta con el texto en mayúsculas espaciadas. */
export const arcadeKicker = "font-display text-xs font-extrabold uppercase tracking-[0.25em]";
