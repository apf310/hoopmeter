"use client";

import { useState, type CSSProperties } from "react";
import { stepLetter, toLetter } from "@/lib/minijuegos";
import { playSound } from "@/lib/minijuegos-sound";
import { cn } from "@/lib/utils";
import { PixelArrow } from "./icons";
import { PixelText } from "./PixelText";
import { useArcadeKeys } from "./use-arcade-keys";

const FOCUS = "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cab-yellow";

/**
 * Tus tres iniciales, como en el salón recreativo: ↑↓ cambian la letra, ←→ pasan de casilla y Enter sigue (en la última,
 * guarda). También se escriben con el teclado. En el móvil, ▲ y ▼ en cada casilla y OK.
 */
export function InitialsEntry({ start, onSave }: { start: string; onSave: (initials: string) => void }) {
  const [letters, setLetters] = useState(() => [...start]);
  const [slot, setSlot] = useState(0);

  const change = (at: number, delta: 1 | -1) => {
    playSound("move");
    setSlot(at);
    setLetters((current) => current.map((letter, i) => (i === at ? stepLetter(letter, delta) : letter)));
  };
  const save = () => {
    playSound("start");
    onSave(letters.join(""));
  };
  const next = () => {
    if (slot === 2) return save();
    playSound("filter");
    setSlot(slot + 1);
  };

  useArcadeKeys((key) => {
    if (key === "up" || key === "down") change(slot, key === "up" ? 1 : -1);
    else if (key === "left" || key === "back") setSlot(Math.max(0, slot - 1));
    else if (key === "right") setSlot(Math.min(2, slot + 1));
    else if (key === "enter") next();
    else {
      const letter = toLetter(key);
      if (!letter) return false;
      playSound("move");
      setLetters((current) => current.map((l, i) => (i === slot ? letter : l)));
      setSlot(Math.min(2, slot + 1));
    }
    return true;
  });

  return (
    <div role="group" aria-label="Tus tres iniciales" className="flex flex-col gap-3">
      <p className="cab-glow text-[10px] leading-none text-cab-cyan lg:text-[12px]">
        <PixelText>Pon tus iniciales</PixelText>
      </p>
      <div className="flex items-end gap-2.5">
        {letters.map((letter, i) => (
          <div key={i} className="flex w-12 flex-col items-center gap-1.5 lg:w-14">
            <button type="button" aria-label={`Letra ${i + 1}: siguiente`} onClick={() => change(i, 1)} className={cn("cab-key grid h-11.5 w-full place-items-center lg:h-10", FOCUS)}>
              <PixelArrow to="up" className="size-[14px] text-cab-yellow" />
            </button>
            <button
              type="button"
              aria-label={`Letra ${i + 1}: ${letter}`}
              aria-pressed={slot === i}
              onClick={() => setSlot(i)}
              className={cn(
                "grid h-14 w-full place-items-center border-2 bg-black font-press text-[26px] leading-none lg:h-16 lg:text-[30px]",
                FOCUS,
                slot === i ? "cab-glow border-cab-yellow text-cab-yellow" : "border-cab-line text-white"
              )}
            >
              <span className={cn(slot === i && "cab-blink")}>
                <PixelText>{letter}</PixelText>
              </span>
            </button>
            <button type="button" aria-label={`Letra ${i + 1}: anterior`} onClick={() => change(i, -1)} className={cn("cab-key grid h-11.5 w-full place-items-center lg:h-10", FOCUS)}>
              <PixelArrow to="down" className="size-[14px] text-cab-yellow" />
            </button>
          </div>
        ))}
        <button type="button" onClick={save} className={cn("cab-btn ml-1 h-14 px-4 text-[14px] lg:h-16 lg:text-[16px]", FOCUS)} style={{ "--btn": "var(--color-cab-green)" } as CSSProperties}>
          OK
        </button>
      </div>
    </div>
  );
}
