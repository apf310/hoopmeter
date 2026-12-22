"use client";

import Image from "next/image";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { findSuspects } from "@/lib/adivina";
import { teamLogoUrl } from "@/lib/nba-cdn";
import { cn } from "@/lib/utils";
import { PixelText } from "./cabinet/PixelText";
import { useArcadeKeys } from "./cabinet/use-arcade-keys";

/** El aspecto: el del portal (paneles pixel) o el de dentro de la recreativa (fósforo sobre negro, Tarea 8B.2c). */
export type SearchLook = "portal" | "cab";

const LOOKS = {
  portal: {
    label: "font-pixel text-[13px] font-bold uppercase text-px-gold",
    glyph: "text-px-gold",
    input:
      "h-12 rounded-[2px] border-px-line bg-px-bg font-arcade text-base font-semibold text-px-ink shadow-[inset_3px_3px_0_#000] placeholder:text-px-mute focus:border-px-gold",
    clear: "font-pixel text-base text-px-mute hover:text-px-ink",
    list: "rounded-[2px] border-px-line bg-px-panel shadow-[4px_4px_0_#000]",
    option: "border-px-bg px-2.5 py-2",
    optionOn: "bg-px-row",
    name: "text-[15px] font-semibold",
    nameOn: "text-px-ink",
    nameOff: "text-[#d6d3cb]",
    team: "font-score text-xs font-bold text-px-mute",
    teamOn: "",
    hint: "text-[13px]",
    hintNotice: "text-px-gold",
    hintIdle: "text-px-mute",
  },
  cab: {
    label: "font-press text-[10px] leading-none text-cab-yellow lg:text-[12px]",
    glyph: "text-cab-yellow",
    input:
      "h-12 border-cab-line bg-black font-crt text-[24px] text-cab-ink shadow-[inset_0_0_0_2px_#000] placeholder:text-cab-mute focus:border-cab-yellow lg:h-14 lg:text-[28px] lg:low:h-12",
    clear: "font-press text-[14px] text-cab-mute hover:text-white",
    list: "border-cab-line bg-[#0d111b] shadow-[0_0_0_2px_#000,6px_6px_0_#000]",
    option: "border-black/60 px-2.5 py-1.5",
    optionOn: "bg-cab-orange",
    name: "font-crt text-[22px] leading-none lg:text-[24px]",
    nameOn: "text-black",
    nameOff: "text-cab-ink",
    team: "font-press text-[9px] text-cab-mute",
    teamOn: "text-black",
    hint: "font-crt text-[18px] leading-tight lg:text-[20px]",
    hintNotice: "text-cab-yellow",
    hintIdle: "text-cab-mute",
  },
} as const;

/** Quien se puede decir: con equipo (escudo y abreviatura), sin él (retirado o libre) o con sus años (3×3). */
export type GuessOption = { id: number; name: string; teamId: number | null; team: string | null; retired?: boolean };

/**
 * Buscador de los juegos de adivinar (Radar, Tiro Ciego, Carrera oculta y 3×3), en el estilo del portal: sugerencias como
 * el buscador de la app (apellido, iniciales, sin tildes) y sin los ya dichos. En el móvil se abren hacia arriba: el
 * teclado las taparía.
 */
export function PlayerSearch<T extends GuessOption>({
  options,
  said,
  pending,
  disabled = false,
  onPick,
  notice,
  placeholder,
  hint,
  nothing,
  label = "¿Quién es?",
  marks = true,
  look = "portal",
  onEscape,
}: {
  options: readonly T[] | null;
  said: ReadonlySet<number>;
  pending: boolean;
  /** Sin nada que decir ahora (partida acabada o casilla sin elegir). */
  disabled?: boolean;
  onPick: (option: T) => void;
  notice: string | null;
  placeholder: string;
  /** Lo que se lee debajo mientras no hay aviso. */
  hint: string;
  /** Si lo escrito no da con nadie. */
  nothing: string;
  label?: string;
  /** Escudo del equipo en cada sugerencia (el 3×3 enseña los años, sin escudo). */
  marks?: boolean;
  /**
   * En la recreativa: con ratón y teclado el cursor ya está en el buscador (y vuelve después de cada intento), escribir
   * en cualquier parte de la pantalla escribe aquí y ESC, con las sugerencias cerradas, llama a `onEscape` (salir).
   */
  look?: SearchLook;
  onEscape?: () => void;
}) {
  const ui = LOOKS[look];
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const results = useMemo(() => (options && query.trim() ? findSuspects(options, query, said) : []), [options, query, said]);
  const shown = open && results.length > 0;
  const none = open && query.trim().length >= 2 && options !== null && results.length === 0;
  const ready = options !== null && !pending && !disabled;

  // En la recreativa, con ratón: el cursor en el buscador al empezar y después de cada intento (en el móvil no: el
  // teclado taparía la pantalla)
  useEffect(() => {
    if (look === "cab" && ready && window.matchMedia("(pointer: fine)").matches) input.current?.focus({ preventScroll: true });
  }, [look, ready]);

  // Y una letra en cualquier parte de la pantalla va al buscador (la tecla no se para: se escribe en él)
  useArcadeKeys((key) => {
    if (look === "cab" && ready && /^\p{L}$/u.test(key)) input.current?.focus({ preventScroll: true });
    return false;
  });

  function pick(option: T) {
    setQuery("");
    setOpen(false);
    setActive(0);
    // En el móvil, fuera el teclado: se ve lo que ha pasado
    if (look === "portal" || !window.matchMedia("(pointer: fine)").matches) input.current?.blur();
    onPick(option);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!results.length) return;
      event.preventDefault();
      setOpen(true);
      setActive((i) => (i + (event.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
    } else if (event.key === "Enter") {
      const option = results[Math.min(active, results.length - 1)];
      if (shown && option) {
        event.preventDefault();
        pick(option);
      }
    } else if (event.key === "Escape") {
      if (shown) setOpen(false);
      else if (onEscape) onEscape();
      else input.current?.blur();
    }
  }

  return (
    <div>
      <label htmlFor={`${listId}-input`} className={cn("block", ui.label)}>
        {look === "cab" ? <PixelText>{label}</PixelText> : label}
      </label>
      <div className={cn("relative", look === "cab" ? "mt-2" : "mt-1.5")}>
        <SearchGlyph className={cn("pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2", ui.glyph)} />
        <input
          ref={input}
          id={`${listId}-input`}
          type="text"
          role="combobox"
          aria-expanded={shown}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={shown ? `${listId}-${active}` : undefined}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          disabled={!options || pending || disabled}
          placeholder={!options ? "Cargando jugadores…" : pending ? "Comprobando…" : placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className={cn("w-full border-2 pl-10 pr-10 outline-none disabled:opacity-60", ui.input)}
        />
        {query && (
          <button
            type="button"
            aria-label="Borrar"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setQuery("");
              input.current?.focus();
            }}
            className={cn("absolute right-1 top-1/2 inline-flex size-10 -translate-y-1/2 items-center justify-center outline-none", ui.clear)}
          >
            ×
          </button>
        )}
        {/*
          En el móvil la lista se abre hacia arriba, con la mejor junto al buscador: el teclado ocupa la mitad de abajo de
          la pantalla y la taparía. En el escritorio, hacia abajo.
        */}
        {shown && (
          <ul
            id={listId}
            role="listbox"
            className={cn(
              "absolute inset-x-0 bottom-full z-20 mb-1.5 flex flex-col-reverse overflow-hidden border-2 md:bottom-auto md:top-full md:mb-0 md:mt-1.5 md:flex-col",
              ui.list
            )}
          >
            {results.map((option, i) => (
              <li
                key={option.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                // Sin perder el foco antes del clic (el onBlur cerraría la lista)
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(option)}
                onMouseEnter={() => setActive(i)}
                className={cn("flex cursor-pointer items-center gap-2.5 border-t-2 first:border-t-0", ui.option, i === active && ui.optionOn)}
              >
                {marks && <TeamMark teamId={option.teamId} look={look} />}
                <span className={cn("min-w-0 flex-1 truncate", ui.name, i === active ? ui.nameOn : ui.nameOff)}>{option.name}</span>
                <span className={cn("shrink-0", ui.team, i === active && ui.teamOn)}>{teamText(option)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p aria-live="polite" className={cn("mt-1.5 min-h-[1lh]", ui.hint, notice ? ui.hintNotice : ui.hintIdle)}>
        {notice ?? (none ? nothing : hint)}
      </p>
    </div>
  );
}

/** "LAL", "Retirado", "Sin equipo" o, en el 3×3, sus años. */
export const teamText = (option: GuessOption) => option.team ?? (option.retired ? "Retirado" : "Sin equipo");

/** El escudo de su equipo o, sin equipo, un hueco del mismo tamaño. */
export function TeamMark({ teamId, size = 28, look = "portal" }: { teamId: number | null; size?: 24 | 28; look?: SearchLook }) {
  const box = size === 24 ? "size-6" : "size-7";
  return teamId !== null ? (
    <Image src={teamLogoUrl(teamId)} alt="" width={size} height={size} unoptimized className={cn(box, "shrink-0")} />
  ) : (
    <span aria-hidden className={cn(box, "shrink-0 border-2", look === "cab" ? "border-cab-line bg-black" : "border-px-line bg-px-bg")} />
  );
}

/** Lupa pixel (cuadrados de 2 px). */
function SearchGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 8 8" aria-hidden className={className} shapeRendering="crispEdges" fill="currentColor">
      <path d="M2 0h3v1H2zM1 1h1v1H1zM5 1h1v1H5zM0 2h1v3H0zM6 2h1v3H6zM1 5h1v1H1zM5 5h1v1H5zM2 6h3v-1H2zM6 6h1v1H6zM7 7h1v1H7z" />
    </svg>
  );
}
