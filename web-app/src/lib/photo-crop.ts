"use client";

// Foto de perfil en el dispositivo (Tarea 8.22): la imagen que elige el usuario se recorta en cuadrado y se reduce a
// 192 px antes de mandarla (WebP o, si el navegador no sabe hacerlo, JPEG). Al servidor nunca llega la original: ni su
// tamaño, ni sus datos de la cámara (EXIF, posición), que se pierden al pintarla en el lienzo.
import { PHOTO_MAX_BYTES, PHOTO_SIZE, type PhotoMime } from "./avatars.ts";

export type CroppedPhoto = { base64: string; mime: PhotoMime; url: string };

/** El recorte: en las fotos en vertical, más cerca de arriba (donde suele estar la cara). */
export function squareCrop(width: number, height: number): { x: number; y: number; side: number } {
  const side = Math.min(width, height);
  return { x: Math.round((width - side) / 2), y: Math.round((height - side) * 0.3), side };
}

const ENCODINGS: [PhotoMime, number][] = [
  ["image/webp", 0.86],
  ["image/webp", 0.7],
  ["image/jpeg", 0.86],
  ["image/jpeg", 0.7],
];

/** Recorta y reduce la foto elegida. Lanza si no es una imagen que el navegador sepa abrir. */
export async function cropPhoto(file: File): Promise<CroppedPhoto> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = PHOTO_SIZE;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Sin lienzo");
  const { x, y, side } = squareCrop(bitmap.width, bitmap.height);
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, x, y, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
  bitmap.close();

  for (const [mime, quality] of ENCODINGS) {
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, mime, quality));
    // Sin WebP, algunos navegadores devuelven un PNG: se pasa al siguiente
    if (!blob || blob.type !== mime || blob.size > PHOTO_MAX_BYTES) continue;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return { base64: btoa(binary), mime, url: URL.createObjectURL(blob) };
  }
  throw new Error("No se ha podido preparar la foto");
}
