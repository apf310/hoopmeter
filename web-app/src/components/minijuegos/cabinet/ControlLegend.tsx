import { cn } from "@/lib/utils";
import { PixelArrow } from "./icons";
import { PixelText } from "./PixelText";

/** Una tecla (o varias) y para qué sirve: `{ keys: ["up"], label: "Más" }` se lee [↑] MÁS. */
export type Control = { keys: readonly string[]; label: string };

const ARROWS = ["up", "down", "left", "right"] as const;
const isArrow = (key: string): key is (typeof ARROWS)[number] => (ARROWS as readonly string[]).includes(key);

/** La barra de mandos de abajo: las teclas del momento o, en una pantalla táctil, qué tocar (`touch`; sin él, no sale). */
export function ControlLegend({ controls, touch }: { controls: readonly Control[]; touch?: string }) {
  return (
    <div
      className={cn(
        "border-t-2 border-cab-line bg-black/45 px-3 py-2.5 font-press text-[9px] leading-none text-cab-ink lg:px-6 lg:py-3 lg:text-[10px] lg:low:py-2",
        !touch && "pointer-coarse:hidden"
      )}
    >
      {touch && (
        <p className="hidden justify-center text-cab-ink pointer-coarse:flex">
          <PixelText>{touch}</PixelText>
        </p>
      )}
      <ul className="flex flex-wrap items-center justify-center gap-x-8 gap-y-2.5 pointer-coarse:hidden">
        {controls.map(({ keys, label }) => (
          <li key={label} className="flex items-center gap-2.5">
            <kbd className="flex h-6 items-center gap-1.5 border border-cab-mute bg-cab-line px-1.5 font-press text-[9px] text-cab-yellow shadow-[0_2px_0_#000] lg:text-[10px]">
              {keys.map((key) => (isArrow(key) ? <PixelArrow key={key} to={key} className="size-[7px] lg:size-[14px]" /> : <span key={key}>{key}</span>))}
            </kbd>
            <span>
              <PixelText>{label}</PixelText>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
