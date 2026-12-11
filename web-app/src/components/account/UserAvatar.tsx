"use client";

import { useState, type ComponentType, type SVGProps } from "react";
import {
  Bird,
  Bot,
  Cat,
  Crown,
  Dog,
  Fish,
  Flame,
  Gamepad2,
  Gem,
  Ghost,
  Glasses,
  Headphones,
  Moon,
  Mountain,
  Pizza,
  Rabbit,
  Rocket,
  Smile,
  Star,
  Sun,
  Target,
  Turtle,
  Zap,
} from "lucide-react";
import { avatarView, letterView, type AvatarId, type AvatarView } from "@/lib/avatars";
import { cn } from "@/lib/utils";

type Icon = ComponentType<SVGProps<SVGSVGElement> & { strokeWidth?: number }>;

/** Balón de baloncesto en trazo, como los iconos de lucide (que no lo tiene). */
function Basketball(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" {...props}>
      <circle cx="12" cy="12" r="10" />
      <path d="M12 2v20M2 12h20M5.2 4.7c2.9 2.1 4.3 4.6 4.3 7.3s-1.4 5.2-4.3 7.3M18.8 4.7c-2.9 2.1-4.3 4.6-4.3 7.3s1.4 5.2 4.3 7.3" />
    </svg>
  );
}

export const AVATAR_ICONS: Record<AvatarId, Icon> = {
  balon: Basketball,
  llama: Flame,
  rayo: Zap,
  corona: Crown,
  cohete: Rocket,
  estrella: Star,
  diana: Target,
  gema: Gem,
  fantasma: Ghost,
  gato: Cat,
  perro: Dog,
  pajaro: Bird,
  conejo: Rabbit,
  tortuga: Turtle,
  pez: Fish,
  robot: Bot,
  sonrisa: Smile,
  gafas: Glasses,
  sol: Sun,
  luna: Moon,
  montana: Mountain,
  mando: Gamepad2,
  cascos: Headphones,
  pizza: Pizza,
};

/**
 * La imagen de perfil de una cuenta (Tarea 8.22): su foto, su avatar de dibujo o la inicial del alias. Redonda; el tamaño
 * lo da `className` (`size-8`…) y todo lo de dentro se mide con él. Decorativa: el alias va siempre al lado en texto.
 * Si la foto no carga (quitada por denuncias, sin conexión), la inicial.
 */
export function UserAvatar({ avatar, alias, className }: { avatar: string | null | undefined; alias: string; className?: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  const view = avatarView(avatar, alias);
  const shown: AvatarView = view.kind === "photo" && failed === view.id ? letterView(alias) : view;
  return (
    <span aria-hidden className={cn("relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full [container-type:size]", className)}>
      <AvatarFace view={shown} onPhotoError={(id) => setFailed(id)} />
    </span>
  );
}

function AvatarFace({ view, onPhotoError }: { view: AvatarView; onPhotoError: (id: string) => void }) {
  if (view.kind === "photo") {
    // eslint-disable-next-line @next/next/no-img-element -- foto propia de /api/avatar, ya de 192 px: nada que optimizar
    return <img src={view.src} alt="" loading="lazy" decoding="async" draggable={false} onError={() => onPhotoError(view.id)} className="size-full bg-slate-800 object-cover" />;
  }
  if (view.kind === "drawn") {
    const Icon = AVATAR_ICONS[view.id];
    return (
      <span className="grid size-full place-items-center" style={{ background: `radial-gradient(circle at 32% 25%, ${view.from}, ${view.to} 78%)` }}>
        <span className="absolute inset-x-[16%] top-[7%] h-[30%] rounded-[50%] bg-gradient-to-b from-white/35 to-transparent" />
        <Icon className="relative size-[56%] text-white drop-shadow-[0_2px_2px_rgb(0_0_0/0.35)]" strokeWidth={2.4} />
      </span>
    );
  }
  return (
    <span
      className="grid size-full place-items-center font-display text-[52cqw] font-extrabold uppercase leading-none text-white [text-shadow:0_2px_3px_rgb(0_0_0/0.35)]"
      style={{ background: `radial-gradient(circle at 32% 25%, hsl(${view.hue} 70% 58%), hsl(${view.hue} 62% 30%) 80%)` }}
    >
      {view.letter}
    </span>
  );
}
