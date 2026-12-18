"use client";

import { useEffect, useRef, useState } from "react";
import { Camera, Check, ImageOff, LoaderCircle } from "lucide-react";
import { chooseAvatar, uploadPhoto } from "@/lib/account-store";
import { AVATARS, letterView, PHOTO_TRIES_PER_DAY } from "@/lib/avatars";
import { cropPhoto, type CroppedPhoto } from "@/lib/photo-crop";
import { cn } from "@/lib/utils";
import { AVATAR_ICONS, UserAvatar } from "./UserAvatar";

const BUTTON =
  "inline-flex h-11.5 items-center gap-2 px-4 font-display text-base font-bold uppercase tracking-wide outline-none transition-colors focus-visible:ring-2 focus-visible:ring-orange-400 disabled:opacity-50";

type Notice = { tone: "ok" | "error"; text: string } | null;

/**
 * Tu imagen de perfil (Tarea 8.22): la que sale junto a tu alias en el top de los minijuegos y en tu perfil. Una foto tuya
 * (recortada aquí a 192 px y revisada por Gemini antes de publicarla), uno de los avatares de dibujo o la inicial de tu
 * alias. Elegir un dibujo o la inicial borra la foto.
 */
export function AvatarSection({ alias, avatar }: { alias: string; avatar: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<CroppedPhoto | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const letter = letterView(alias);
  const photo = avatar?.startsWith("p:") ?? false;

  // La vista previa vive en memoria: fuera al cambiarla o al salir
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview.url)), [preview]);

  async function pick(file: File | undefined) {
    if (!file) return;
    setNotice(null);
    try {
      setPreview(await cropPhoto(file));
    } catch {
      setNotice({ tone: "error", text: "No hemos podido abrir esa imagen: prueba con una foto JPG o PNG." });
    }
  }

  async function publish() {
    if (!preview || busy) return;
    setBusy("photo");
    setNotice(null);
    const failure = await uploadPhoto(preview.base64);
    setBusy(null);
    if (failure) return setNotice({ tone: "error", text: failure.error });
    setPreview(null);
    setNotice({ tone: "ok", text: "Foto publicada: ya sale en el top de los minijuegos." });
  }

  async function choose(next: string | null) {
    if (busy || next === avatar) return;
    setBusy(next ?? "letter");
    setNotice(null);
    setPreview(null);
    const error = await chooseAvatar(next);
    setBusy(null);
    if (error) setNotice({ tone: "error", text: error });
  }

  return (
    <section aria-labelledby="tu-imagen" className="border-b border-slate-800 px-4 py-5 md:px-8">
      <h2 id="tu-imagen" className="font-display text-xs font-semibold uppercase tracking-[0.25em] text-slate-300">
        Tu imagen
      </h2>
      <div className="mt-3 flex items-center gap-4">
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element -- vista previa local (blob:) de la foto recortada
          <img src={preview.url} alt="Vista previa de tu foto" className="size-20 shrink-0 rounded-full object-cover ring-2 ring-orange-400 md:size-24" />
        ) : (
          <UserAvatar avatar={avatar} alias={alias} className="size-20 ring-2 ring-white/15 md:size-24" />
        )}
        <div className="min-w-0">
          <p className="text-sm text-slate-300">{preview ? "Así se verá. ¿La publicamos?" : "Sale junto a tu alias en el top de los minijuegos y en tu perfil."}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {preview ? (
              <>
                <button type="button" onClick={() => void publish()} disabled={busy !== null} className={cn(BUTTON, "bg-orange-500 text-slate-950 hover:bg-orange-400")}>
                  {busy === "photo" ? <LoaderCircle aria-hidden className="size-4.5 animate-spin" /> : <Check aria-hidden className="size-4.5" />}
                  {busy === "photo" ? "Revisando…" : "Usar esta foto"}
                </button>
                <button type="button" onClick={() => setPreview(null)} disabled={busy !== null} className={cn(BUTTON, "border border-slate-700 text-slate-200 hover:border-slate-500")}>
                  Cancelar
                </button>
              </>
            ) : (
              <>
                <button type="button" onClick={() => input.current?.click()} disabled={busy !== null} className={cn(BUTTON, "bg-orange-500 text-slate-950 hover:bg-orange-400")}>
                  <Camera aria-hidden className="size-4.5" />
                  {photo ? "Cambiar foto" : "Subir foto"}
                </button>
                {photo && (
                  <button type="button" onClick={() => void choose(null)} disabled={busy !== null} className={cn(BUTTON, "border border-slate-700 text-slate-200 hover:border-slate-500")}>
                    <ImageOff aria-hidden className="size-4.5" />
                    Quitar foto
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        tabIndex={-1}
        aria-hidden
        className="sr-only"
        onChange={(event) => {
          void pick(event.target.files?.[0]);
          event.target.value = "";
        }}
      />

      {notice && (
        <p role={notice.tone === "error" ? "alert" : "status"} className={cn("mt-3 text-sm", notice.tone === "error" ? "text-red-300" : "text-emerald-300")}>
          {notice.text}
        </p>
      )}

      <p className="mt-5 font-display text-xs font-semibold uppercase tracking-[0.2em] text-slate-400">O un dibujo</p>
      <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(2.875rem,1fr))] gap-2">
        <li>
          <AvatarChoice label={`La inicial de tu alias (${letter.letter})`} selected={avatar === null} busy={busy === "letter"} onClick={() => void choose(null)}>
            <UserAvatar avatar={null} alias={alias} className="size-full" />
          </AvatarChoice>
        </li>
        {AVATARS.map((a) => {
          const value = `a:${a.id}`;
          const Icon = AVATAR_ICONS[a.id];
          return (
            <li key={a.id}>
              <AvatarChoice label={a.label} selected={avatar === value} busy={busy === value} onClick={() => void choose(value)}>
                <span className="grid size-full place-items-center rounded-full" style={{ background: `radial-gradient(circle at 32% 25%, ${a.from}, ${a.to} 78%)` }}>
                  <Icon aria-hidden className="size-[56%] text-white" strokeWidth={2.4} />
                </span>
              </AvatarChoice>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 max-w-2xl text-xs leading-relaxed text-slate-400">
        Antes de publicar una foto la revisa una IA (Gemini, de Google): nada de desnudos, violencia, odio ni gestos o textos ofensivos. Hasta{" "}
        {PHOTO_TRIES_PER_DAY} intentos al día. Cualquiera con cuenta puede denunciar una foto desde tu perfil, y se quita si la denuncian varias
        personas. Elegir un dibujo o la inicial borra tu foto.
      </p>
    </section>
  );
}

function AvatarChoice({ label, selected, busy, onClick, children }: { label: string; selected: boolean; busy: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={selected}
      title={label}
      onClick={onClick}
      className={cn(
        "relative grid aspect-square w-full place-items-center rounded-full p-0.5 outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-orange-400 motion-reduce:transition-none",
        selected ? "ring-3 ring-orange-400" : "ring-1 ring-white/10"
      )}
    >
      {children}
      {busy && <LoaderCircle aria-hidden className="absolute size-1/2 animate-spin text-white" />}
    </button>
  );
}
