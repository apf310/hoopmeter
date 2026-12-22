const PLAIN: Record<string, string> = { Á: "A", É: "E", Í: "I", Ó: "O", Ú: "U", Ñ: "N" };

/**
 * Texto en mayúsculas con la fuente de la recreativa. Press Start 2P encoge las mayúsculas con tilde para que quepan en su
 * casilla de 8×8 y parecen minúsculas ("MáS"): aquí van a su tamaño y la tilde se dibuja encima, píxel a píxel
 * (`.cab-acute`, `.cab-tilde`). Los lectores de pantalla y Google leen el texto tal cual.
 */
export function PixelText({ children }: { children: string }) {
  const parts = children.toUpperCase().split(/([ÁÉÍÓÚÑ])/);
  if (parts.length === 1) return parts[0];
  return (
    <>
      <span className="sr-only">{children}</span>
      <span aria-hidden>
        {parts.map((part, i) =>
          part in PLAIN ? (
            <span key={i} className={part === "Ñ" ? "cab-tilde" : "cab-acute"}>
              {PLAIN[part]}
            </span>
          ) : (
            part
          )
        )}
      </span>
    </>
  );
}
