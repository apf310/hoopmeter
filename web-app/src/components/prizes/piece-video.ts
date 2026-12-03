// Vídeo vertical de una pieza (Tarea 8.7, motor de la 6.15): a oscuras se enciende el foco, la pieza sube girando, da
// una vuelta entera y aparece debajo qué es y de quién (línea de tiempo en lib/prize-video.ts). La marca de agua la pone
// SocialCardExporter. Solo navegador.
import { DISPLAY, fit, spaced } from "@/components/cards/card-kit";
import type { VideoDraw } from "@/components/share/SocialCardExporter";
import { CARD_SIZE, WATERMARK_HEIGHT } from "@/components/share/SocialCardExporter";
import { pieceLook, PIECES, pieceTitle, pieceWhen, type Piece } from "@/lib/prizes";
import { pieceFrames } from "./prize-stage";

const W = CARD_SIZE["9:16"].width;
const H = CARD_SIZE["9:16"].height - WATERMARK_HEIGHT["9:16"];
const PIECE = { width: 1080, height: 1350, y: 150 };

/** Carga la pieza y devuelve el dibujo de cada instante (contenido de 1080×1808). */
export async function preparePieceVideo(p: Piece): Promise<VideoDraw> {
  const frames = await pieceFrames(p, PIECE.width, PIECE.height);
  const info = { ...PIECES[p.piece], ...pieceLook(p) };
  const kicker = `Premio Hoopmeter · ${info.name}`.toUpperCase();
  const alias = `@${p.alias}`.toUpperCase();
  const subtitle = `${pieceTitle(p)} · ${pieceWhen(p)}`.toUpperCase();

  // Fondo fijo: se pinta una vez y se copia en cada fotograma
  const background = document.createElement("canvas");
  background.width = W;
  background.height = H;
  {
    const ctx = background.getContext("2d")!;
    ctx.fillStyle = "#020617";
    ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(W / 2, PIECE.y + PIECE.height * 0.5, 40, W / 2, PIECE.y + PIECE.height * 0.5, W * 0.8);
    glow.addColorStop(0, info.glow.replace(/[\d.]+\)$/, "0.6)"));
    glow.addColorStop(1, "rgba(2,6,23,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  }

  return (ctx, t) => {
    const { canvas, pose } = frames(t);
    ctx.drawImage(background, 0, 0);
    // A oscuras al principio: el fondo también se enciende
    ctx.fillStyle = `rgba(2,6,23,${0.85 * (1 - pose.light)})`;
    ctx.fillRect(0, 0, W, H);
    ctx.textBaseline = "alphabetic";
    ctx.textAlign = "left";
    ctx.fillStyle = "#fb923c";
    ctx.font = DISPLAY(700, 34);
    ctx.globalAlpha = Math.min(1, pose.light * 1.4);
    spaced(ctx, kicker, W / 2, 110, 8, "center");
    ctx.globalAlpha = 1;
    ctx.drawImage(canvas, (W - PIECE.width) / 2, PIECE.y);

    if (pose.caption > 0) {
      const lift = (1 - pose.caption) * 40;
      ctx.globalAlpha = pose.caption;
      ctx.fillStyle = "#fff";
      const size = fit(ctx, alias, 800, 140, W - 140);
      ctx.font = DISPLAY(800, size);
      ctx.textAlign = "center";
      ctx.fillText(alias, W / 2, 1560 + lift);
      ctx.textAlign = "left";
      ctx.fillStyle = "#cbd5e1";
      const small = fit(ctx, subtitle, 700, 42, W - 120);
      ctx.font = DISPLAY(700, small);
      spaced(ctx, subtitle, W / 2, 1560 + 76 + lift, 4, "center");
      ctx.globalAlpha = 1;
    }
  };
}
