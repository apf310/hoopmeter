"use client";

import { useId, type CSSProperties, type ReactNode } from "react";
import type { MinigameId } from "@/lib/minijuegos";
import { cn } from "@/lib/utils";
import { DueloArt } from "./DueloArt";

// Dibujos pixel de los 10 cartuchos del portal (Tarea 8B.1), los del prototipo aprobado el 17-dic: 64×40 "píxeles" sin
// suavizado. Propios: ningún logo, ni de la NBA ni de equipos, ni caras reales (eso es de los juegos de cancha), salvo
// la carátula de ¿Más o menos? (`DueloArt`: LeBron y Curry en caricatura pixel, pedida por el usuario el 22-dic).
// Los patrones y piezas reutilizadas llevan un prefijo único por dibujo (`useId`): dos cartuchos iguales en la misma
// página (el destacado y el del mosaico) no se pisan.
// Las clases `demo-*` los mueven solo dentro de la vista previa de la recreativa (`.cab-demo`, `cabinet/cabinet.css`): en
// cualquier otro sitio (la tarjeta de compartir) son dibujos quietos.
const at = (i: number) => ({ "--i": i }) as CSSProperties;

const ART: Record<MinigameId, (p: string) => ReactNode> = {
  "mas-o-menos": (p) => <DueloArt p={p} />,
  "tiro-ciego": (p) => (
    <>
      <defs>
      <pattern id={`${p}wood-t`} width="64" height="5" patternUnits="userSpaceOnUse"><rect width="64" height="5" fill="#c27a3a" /><rect y="4" width="64" height="1" fill="#b06c30" /></pattern>
      <g id={`${p}hxb-t`}><rect x="2" width="3" height="1" /><rect x="1" y="1" width="5" height="1" /><rect y="2" width="7" height="2" /><rect x="1" y="4" width="5" height="1" /><rect x="2" y="5" width="3" height="1" /></g>
      <g id={`${p}hxs-t`}><rect x="1" width="3" height="1" /><rect y="1" width="5" height="2" /><rect x="1" y="3" width="3" height="1" /></g>
      <g id={`${p}hrt-t`}><rect x="1" width="2" height="1" /><rect x="4" width="2" height="1" /><rect y="1" width="7" height="2" /><rect x="1" y="3" width="5" height="1" /><rect x="2" y="4" width="3" height="1" /><rect x="3" y="5" width="1" height="1" /></g>
      </defs>
      <rect width="64" height="34" fill={`url(#${p}wood-t)`} />
      <rect x="24" width="16" height="17" fill="#9a3412" />
      <rect width="64" height="1" fill="#f4f1ea" /><rect x="28" y="1" width="8" height="1" fill="#f4f1ea" />
      <g fill="#fe6e00"><rect x="30" y="2" width="1" height="1" /><rect x="33" y="2" width="1" height="1" /><rect x="30" y="3" width="4" height="1" /></g>
      <polyline points="4,0 4,12 5,16 7,20 10,24 14,27 19,29 25,30 32,31 39,30 45,29 50,27 54,24 57,20 59,16 60,12 60,0" fill="none" stroke="#f4f1ea" strokeWidth="1" />
      <use className="demo-pop" style={at(0)} href={`#${p}hxb-t`} x="29" y="5" fill="#10b981" />
      <use className="demo-pop" style={at(1)} href={`#${p}hxb-t`} x="20" y="10" fill="#10b981" />
      <use className="demo-pop" style={at(2)} href={`#${p}hxs-t`} x="38" y="11" fill="#fbbf24" />
      <use className="demo-pop" style={at(3)} href={`#${p}hxs-t`} x="12" y="18" fill="#ef4444" />
      <use className="demo-pop" style={at(4)} href={`#${p}hxb-t`} x="45" y="16" fill="#fbbf24" />
      <use className="demo-pop" style={at(5)} href={`#${p}hxs-t`} x="0" y="5" fill="#10b981" />
      <use className="demo-pop" style={at(6)} href={`#${p}hxs-t`} x="59" y="5" fill="#fbbf24" />
      <use className="demo-pop" style={at(7)} href={`#${p}hxs-t`} x="16" y="25" fill="#ef4444" />
      <use className="demo-pop" style={at(8)} href={`#${p}hxs-t`} x="29" y="24" fill="#fbbf24" />
      <use className="demo-pop" style={at(9)} href={`#${p}hxb-t`} x="40" y="24" fill="#10b981" />
      <rect y="34" width="64" height="6" fill="#080b11" />
      <g fill="#fbbf24"><rect x="4" y="35" width="3" height="1" /><rect x="6" y="36" width="1" height="1" /><rect x="5" y="37" width="2" height="1" /><rect x="5" y="39" width="1" height="1" /></g>
      <rect x="10" y="36" width="16" height="2" fill="#2a3548" />
      <use href={`#${p}hrt-t`} x="42" y="34" fill="#ef4444" /><use className="demo-blink" href={`#${p}hrt-t`} x="49" y="34" fill="#ef4444" /><use href={`#${p}hrt-t`} x="56" y="34" fill="#3b4459" />
    </>
  ),
  "radar": () => (
    <>
      <rect width="64" height="40" fill="#0f1a2e" />
      <g fill="#1c2a44"><rect x="5" y="13" width="6" height="1" /><rect x="4" y="14" width="8" height="7" /><rect x="6" y="21" width="4" height="2" /><rect x="2" y="23" width="12" height="2" /><rect x="1" y="25" width="14" height="15" /></g>
      <polygon points="32,4 46,12 46,28 32,36 18,28 18,12" fill="#16243d" stroke="#2a3548" strokeWidth="1" />
      <polygon points="32,12 39,16 39,24 32,28 25,24 25,16" fill="none" stroke="#2a3548" strokeWidth="1" />
      <path d="M32 4V36M18 12L46 28M46 12L18 28" stroke="#2a3548" strokeWidth="1" fill="none" />
      <polygon className="demo-pulse" points="32,6 43,14 41,26 32,31 21,27 23,14" fill="#fe6e00" fillOpacity=".55" stroke="#fe6e00" strokeWidth="1" />
      <g fill="#fbbf24"><rect className="demo-seq" style={at(0)} x="31" y="5" width="2" height="2" /><rect className="demo-seq" style={at(1)} x="42" y="13" width="2" height="2" /><rect className="demo-seq" style={at(2)} x="40" y="25" width="2" height="2" /><rect className="demo-seq" style={at(3)} x="31" y="30" width="2" height="2" /><rect className="demo-seq" style={at(4)} x="20" y="26" width="2" height="2" /><rect className="demo-seq" style={at(5)} x="22" y="13" width="2" height="2" /></g>
      <g className="demo-blink" transform="translate(51 12) scale(2)" fill="#f4f1ea"><rect x="1" width="3" height="1" /><rect y="1" width="1" height="1" /><rect x="4" y="1" width="1" height="2" /><rect x="3" y="3" width="1" height="1" /><rect x="2" y="4" width="1" height="2" /><rect x="2" y="7" width="1" height="1" /></g>
    </>
  ),
  "carrera-oculta": (p) => (
    <>
      <defs>
      <g id={`${p}sh-c`}><rect width="8" height="7" /><rect x="1" y="7" width="6" height="1" /><rect x="2" y="8" width="4" height="1" /><rect x="3" y="9" width="2" height="1" /></g>
      <g id={`${p}q-c`}><rect width="3" height="1" /><rect x="2" y="1" width="1" height="1" /><rect x="1" y="2" width="2" height="1" /><rect x="1" y="4" width="1" height="1" /></g>
      </defs>
      <rect width="64" height="40" fill="#17122b" />
      <rect x="5" y="3" width="16" height="9" fill="#241c44" /><rect x="7" y="5" width="10" height="1" fill="#8b9bb4" /><rect x="7" y="8" width="6" height="2" fill="#fbbf24" />
      <rect x="24" y="3" width="16" height="9" fill="#241c44" /><rect x="26" y="5" width="12" height="1" fill="#8b9bb4" /><rect x="26" y="8" width="8" height="2" fill="#fbbf24" />
      <rect x="43" y="3" width="16" height="9" fill="#1d1736" /><rect x="45" y="5" width="10" height="1" fill="#3b3360" /><rect x="45" y="8" width="7" height="2" fill="#3b3360" />
      <rect x="2" y="24" width="60" height="2" fill="#2a3548" />
      <use href={`#${p}sh-c`} x="3" y="19" fill="#16a34a" /><rect x="6" y="20" width="2" height="6" fill="#4ade80" />
      <use href={`#${p}sh-c`} x="15" y="19" fill="#7c3aed" /><rect x="18" y="20" width="2" height="6" fill="#c4b5fd" />
      <use href={`#${p}sh-c`} x="27" y="19" fill="#3b4459" /><use className="demo-seq" style={at(0)} href={`#${p}q-c`} x="30" y="21" fill="#f4f1ea" />
      <use href={`#${p}sh-c`} x="39" y="19" fill="#3b4459" /><use className="demo-seq" style={at(2)} href={`#${p}q-c`} x="42" y="21" fill="#f4f1ea" />
      <use href={`#${p}sh-c`} x="51" y="19" fill="#3b4459" /><use className="demo-seq" style={at(4)} href={`#${p}q-c`} x="54" y="21" fill="#f4f1ea" />
      <g className="demo-walk" fill="#fbbf24"><rect x="29" y="15" width="4" height="1" /><rect x="30" y="16" width="2" height="1" /></g>
      <g fill="#8b9bb4"><rect x="6" y="31" width="2" height="1" /><rect x="18" y="31" width="2" height="1" /><rect x="30" y="31" width="2" height="1" /><rect x="42" y="31" width="2" height="1" /><rect x="54" y="31" width="2" height="1" /></g>
      <rect x="20" y="35" width="3" height="3" fill="#ef4444" /><rect x="25" y="35" width="3" height="3" fill="#ef4444" /><rect x="30" y="35" width="3" height="3" fill="#3b4459" /><rect x="35" y="35" width="3" height="3" fill="#3b4459" /><rect x="40" y="35" width="3" height="3" fill="#3b4459" />
    </>
  ),
  "3x3": (p) => (
    <>
      <defs><g id={`${p}hd-g`}><rect x="3" y="2" width="3" height="3" /><rect x="2" y="5" width="5" height="4" /></g>
      <g id={`${p}pl-g`}><rect x="4" y="3" width="1" height="3" /><rect x="3" y="4" width="3" height="1" /></g></defs>
      <rect width="64" height="40" fill="#0b1424" />
      <rect x="22" y="1" width="9" height="6" fill="#16a34a" /><rect x="33" y="1" width="9" height="6" fill="#7c3aed" /><rect x="44" y="1" width="9" height="6" fill="#f59e0b" />
      <rect x="11" y="9" width="9" height="9" fill="#dc2626" /><rect x="11" y="20" width="9" height="9" fill="#2563eb" /><rect x="11" y="31" width="9" height="9" fill="#0f766e" />
      <g fill="#f4f1ea" fillOpacity=".85"><rect x="25" y="3" width="3" height="2" /><rect x="36" y="3" width="3" height="2" /><rect x="47" y="3" width="3" height="2" /><rect x="14" y="12" width="3" height="3" /><rect x="14" y="23" width="3" height="3" /><rect x="14" y="34" width="3" height="3" /></g>
      <g className="demo-pop" style={at(0)}><rect x="22" y="9" width="9" height="9" fill="#10b981" /><use href={`#${p}hd-g`} x="22" y="9" fill="#0a0f1a" fillOpacity=".5" /></g><g className="demo-pop" style={at(4)}><rect x="33" y="9" width="9" height="9" fill="#10b981" /><use href={`#${p}hd-g`} x="33" y="9" fill="#0a0f1a" fillOpacity=".5" /></g><g fill="#182030"><rect x="22" y="9" width="9" height="9" /><rect x="33" y="9" width="9" height="9" /><rect x="33" y="20" width="9" height="9" /><rect x="44" y="20" width="9" height="9" /><rect x="22" y="31" width="9" height="9" /></g><rect x="44" y="9" width="9" height="9" fill="#182030" />
      <rect x="22" y="20" width="9" height="9" fill="#182030" /><g className="demo-pop" style={at(6)}><rect x="33" y="20" width="9" height="9" fill="#fbbf24" /><use href={`#${p}hd-g`} x="33" y="20" fill="#0a0f1a" fillOpacity=".5" /></g><g className="demo-pop" style={at(2)}><rect x="44" y="20" width="9" height="9" fill="#10b981" /><use href={`#${p}hd-g`} x="44" y="20" fill="#0a0f1a" fillOpacity=".5" /></g>
      <rect x="33" y="31" width="9" height="9" fill="#182030" /><rect x="44" y="31" width="9" height="9" fill="#182030" />
      <g fill="#2a3548"><use href={`#${p}pl-g`} x="44" y="9" /><use href={`#${p}pl-g`} x="22" y="20" /><use href={`#${p}pl-g`} x="33" y="31" /><use href={`#${p}pl-g`} x="44" y="31" /></g>
      <g className="demo-pop" style={at(8)}><rect x="22" y="31" width="9" height="9" fill="#ef4444" /><path d="M24.5 33.5l5 5M29.5 33.5l-5 5" stroke="#7f1d1d" strokeWidth="1.4" fill="none" /></g>
    </>
  ),
  "82-0": () => (
    <>
      <g className="demo-spin"><polygon points="15,20 35,20 35,40" fill="#16a34a" /><polygon points="15,20 35,40 15,40" fill="#552583" /><polygon points="15,20 15,40 -5,40" fill="#fbbf24" /><polygon points="15,20 -5,40 -5,20" fill="#1d428a" /><polygon points="15,20 -5,20 -5,0" fill="#ce1141" /><polygon points="15,20 -5,0 15,0" fill="#007ac1" /><polygon points="15,20 15,0 35,0" fill="#f58426" /><polygon points="15,20 35,0 35,20" fill="#c4ced4" /></g>
      <g fill="#1b1030"><rect width="36" height="6" /><rect y="6" width="10" height="2" /><rect x="20" y="6" width="16" height="2" /><rect y="8" width="6" height="2" /><rect x="24" y="8" width="12" height="2" /><rect y="10" width="4" height="3" /><rect x="26" y="10" width="10" height="3" /><rect y="13" width="2" height="14" /><rect x="28" y="13" width="8" height="14" /><rect y="27" width="4" height="3" /><rect x="26" y="27" width="10" height="3" /><rect y="30" width="6" height="2" /><rect x="24" y="30" width="12" height="2" /><rect y="32" width="10" height="2" /><rect x="20" y="32" width="16" height="2" /><rect y="34" width="36" height="6" /><rect x="36" width="28" height="40" /></g>
      <rect x="13" y="18" width="4" height="4" fill="#080b11" /><rect x="14" y="19" width="2" height="2" fill="#fbbf24" />
      <g fill="#f4f1ea"><rect x="12" y="1" width="7" height="1" /><rect x="13" y="2" width="5" height="1" /><rect x="14" y="3" width="3" height="1" /><rect x="15" y="4" width="1" height="1" /></g>
      <rect x="31" y="8" width="32" height="24" fill="#2a3548" /><rect x="32" y="9" width="30" height="22" fill="#080b11" />
      <g transform="translate(33 12) scale(2)" fill="#10b981"><rect width="3" height="1" /><rect y="1" width="1" height="1" /><rect x="2" y="1" width="1" height="1" /><rect y="2" width="3" height="1" /><rect y="3" width="1" height="1" /><rect x="2" y="3" width="1" height="1" /><rect y="4" width="3" height="1" /><rect x="4" width="3" height="1" /><rect x="6" y="1" width="1" height="1" /><rect x="4" y="2" width="3" height="1" /><rect x="4" y="3" width="1" height="1" /><rect x="4" y="4" width="3" height="1" /><rect x="8" y="2" width="2" height="1" /><rect x="11" width="3" height="1" /><rect x="11" y="1" width="1" height="3" /><rect x="13" y="1" width="1" height="3" /><rect x="11" y="4" width="3" height="1" /></g>
      <rect className="demo-fill" x="34" y="26" width="18" height="2" fill="#10b981" /><rect x="53" y="26" width="7" height="2" fill="#2a3548" />
    </>
  ),
  "retrato-robot": (p) => (
    <>
      <defs><pattern id={`${p}ln-r`} width="64" height="4" patternUnits="userSpaceOnUse"><rect width="64" height="4" fill="#d6d0c0" /><rect y="3" width="64" height="1" fill="#b3ac99" /></pattern></defs>
      <rect width="64" height="34" fill={`url(#${p}ln-r)`} />
      <g fill="#6b6557"><rect x="1" y="3" width="4" height="1" /><rect x="1" y="11" width="4" height="1" /><rect x="1" y="19" width="4" height="1" /><rect x="1" y="27" width="4" height="1" /><rect x="59" y="3" width="4" height="1" /><rect x="59" y="11" width="4" height="1" /><rect x="59" y="19" width="4" height="1" /><rect x="59" y="27" width="4" height="1" /></g>
      <g fill="#111622"><rect x="28" y="6" width="8" height="1" /><rect x="27" y="7" width="10" height="9" /><rect x="28" y="16" width="8" height="1" /><rect x="30" y="17" width="4" height="2" /><rect x="22" y="19" width="20" height="2" /><rect x="20" y="21" width="24" height="13" /></g>
      <rect x="26" y="24" width="12" height="7" fill="#f4f1ea" />
      <g className="demo-blink" fill="#111622"><rect x="31" y="25" width="3" height="1" /><rect x="33" y="26" width="1" height="1" /><rect x="32" y="27" width="2" height="1" /><rect x="32" y="29" width="1" height="1" /></g>
      <rect y="34" width="64" height="6" fill="#080b11" />
      <rect className="demo-pop" style={at(0)} x="3" y="35" width="8" height="4" fill="#10b981" /><rect className="demo-pop" style={at(2)} x="13" y="35" width="8" height="4" fill="#10b981" /><g className="demo-pop" style={at(4)}><rect x="23" y="35" width="8" height="4" fill="#f59e0b" /><rect x="26" y="36" width="2" height="1" fill="#080b11" /><rect x="25" y="37" width="4" height="1" fill="#080b11" /></g><rect className="demo-pop" style={at(6)} x="33" y="35" width="8" height="4" fill="#3b4459" /><g className="demo-pop" style={at(8)}><rect x="43" y="35" width="8" height="4" fill="#f59e0b" /><rect x="45" y="36" width="4" height="1" fill="#080b11" /><rect x="46" y="37" width="2" height="1" fill="#080b11" /></g><rect className="demo-pop" style={at(10)} x="53" y="35" width="8" height="4" fill="#10b981" />
    </>
  ),
  "triples": (p) => (
    <>
      <defs><pattern id={`${p}cr-tp`} width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="#24324d" /></pattern></defs>
      <rect width="64" height="30" fill="#0d1320" /><rect className="demo-crowd" y="2" width="64" height="12" fill={`url(#${p}cr-tp)`} />
      <g fill="#fde68a"><rect x="6" width="2" height="1" /><rect x="20" width="2" height="1" /><rect x="34" width="2" height="1" /><rect x="48" width="2" height="1" /></g>
      <rect y="30" width="64" height="10" fill="#c27a3a" /><rect y="30" width="64" height="1" fill="#e0a060" /><rect y="34" width="64" height="1" fill="#b06c30" />
      <rect x="58" y="12" width="2" height="18" fill="#4b5563" /><rect x="56" y="12" width="2" height="1" fill="#4b5563" /><rect x="55" y="6" width="1" height="12" fill="#f4f1ea" />
      <rect x="48" y="15" width="7" height="1" fill="#fe6e00" />
      <g className="demo-net" fill="#f4f1ea"><rect x="49" y="16" width="1" height="1" /><rect x="51" y="16" width="1" height="1" /><rect x="53" y="16" width="1" height="1" /><rect x="50" y="17" width="1" height="1" /><rect x="52" y="17" width="1" height="1" /><rect x="50" y="18" width="3" height="1" /></g>
      <rect x="9" y="8" width="5" height="1" fill="#1f1309" /><rect x="9" y="9" width="5" height="5" fill="#8d5524" /><rect x="8" y="14" width="7" height="7" fill="#1d4ed8" /><rect x="10" y="16" width="2" height="3" fill="#fbbf24" /><rect x="8" y="21" width="7" height="3" fill="#1e3a8a" />
      <g fill="#8d5524"><rect x="9" y="24" width="2" height="5" /><rect x="12" y="24" width="2" height="5" /><rect x="14" y="9" width="2" height="6" /><rect x="14" y="7" width="2" height="2" /></g>
      <rect x="8" y="29" width="3" height="1" fill="#f4f1ea" /><rect x="12" y="29" width="3" height="1" fill="#f4f1ea" />
      <g fill="#fbbf24" fillOpacity=".8"><rect x="18" y="6" width="1" height="1" /><rect x="22" y="4" width="1" height="1" /><rect x="26" y="3" width="1" height="1" /><rect x="40" y="4" width="1" height="1" /><rect x="44" y="6" width="1" height="1" /><rect x="47" y="9" width="1" height="1" /><rect x="49" y="12" width="1" height="1" /></g>
      <g className="demo-shot"><rect x="33" y="2" width="2" height="1" fill="#f97316" /><rect x="32" y="3" width="4" height="2" fill="#f97316" /><rect x="33" y="5" width="2" height="1" fill="#f97316" /><rect x="34" y="2" width="1" height="4" fill="#7c2d12" /></g>
      <rect x="21" y="28" width="17" height="1" fill="#9ca3af" /><rect x="21" y="29" width="1" height="1" fill="#9ca3af" /><rect x="37" y="29" width="1" height="1" fill="#9ca3af" />
      <g fill="#f97316"><rect x="22" y="25" width="3" height="3" /><rect x="26" y="25" width="3" height="3" /><rect x="30" y="25" width="3" height="3" /></g>
      <rect x="34" y="25" width="3" height="1" fill="#ef4444" /><rect x="34" y="26" width="3" height="1" fill="#f4f1ea" /><rect x="34" y="27" width="3" height="1" fill="#2563eb" />
      <rect x="2" y="6" width="3" height="22" fill="#080b11" /><rect x="3" y="7" width="1" height="20" fill="#2a3548" /><rect x="3" y="13" width="1" height="4" fill="#10b981" /><rect x="3" y="22" width="1" height="5" fill="#ef4444" /><rect className="demo-meter" x="1" y="14" width="5" height="1" fill="#f4f1ea" />
    </>
  ),
  "ultima-posesion": (p) => (
    <>
      <defs><pattern id={`${p}wd-u`} width="64" height="5" patternUnits="userSpaceOnUse"><rect width="64" height="5" fill="#b9733a" /><rect y="4" width="64" height="1" fill="#a8652f" /></pattern></defs>
      <rect width="64" height="40" fill={`url(#${p}wd-u)`} />
      <rect x="24" width="16" height="18" fill="#1e3a8a" />
      <rect width="64" height="1" fill="#f4f1ea" /><rect x="28" y="1" width="8" height="1" fill="#f4f1ea" />
      <g fill="#fe6e00"><rect x="30" y="2" width="1" height="1" /><rect x="33" y="2" width="1" height="1" /><rect x="30" y="3" width="4" height="1" /></g>
      <polyline points="4,0 4,12 5,16 7,20 10,24 14,27 19,29 25,30 32,31 39,30 45,29 50,27 54,24 57,20 59,16 60,12 60,0" fill="none" stroke="#f4f1ea" strokeWidth="1" />
      <g fill="#ef4444" fillOpacity=".4"><rect x="27" y="4" width="10" height="11" /><rect x="25" y="6" width="14" height="7" /></g>
      <rect x="30" y="8" width="4" height="4" fill="#d1d5db" /><rect x="31" y="6" width="2" height="2" fill="#3b2416" />
      <rect x="44" y="12" width="4" height="4" fill="#d1d5db" /><rect x="45" y="10" width="2" height="2" fill="#5b3a22" />
      <g className="demo-shuffle"><rect x="20" y="21" width="4" height="4" fill="#d1d5db" /><rect x="21" y="19" width="2" height="2" fill="#8d5524" /></g>
      <rect x="40" y="15" width="4" height="4" fill="#7c3aed" /><rect x="41" y="13" width="2" height="2" fill="#8d5524" />
      <g className="demo-drive"><rect x="14" y="25" width="4" height="4" fill="#7c3aed" /><rect x="15" y="23" width="2" height="2" fill="#8d5524" /><rect x="18" y="28" width="2" height="2" fill="#f97316" /></g>
      <rect x="55" y="25" width="4" height="4" fill="#7c3aed" /><rect x="56" y="23" width="2" height="2" fill="#5b3a22" />
      <g fill="#fbbf24"><rect x="53" y="21" width="8" height="1" /><rect x="53" y="30" width="8" height="1" /><rect x="53" y="21" width="1" height="10" /><rect x="60" y="21" width="1" height="10" /><rect x="13" y="21" width="1" height="1" /><rect x="15" y="18" width="1" height="1" /><rect x="18" y="16" width="1" height="1" /><rect x="21" y="14" width="1" height="1" /><rect x="24" y="12" width="1" height="1" /></g>
      <rect x="2" y="31" width="21" height="8" fill="#080b11" />
      <g className="demo-blink" transform="translate(4 32)" fill="#ef4444"><rect width="1" height="3" /><rect x="2" width="1" height="5" /><rect x="1" y="2" width="1" height="1" /><rect x="4" y="4" width="1" height="1" /><rect x="6" width="3" height="1" /><rect x="6" y="1" width="1" height="1" /><rect x="8" y="1" width="1" height="1" /><rect x="6" y="2" width="3" height="1" /><rect x="6" y="3" width="1" height="1" /><rect x="8" y="3" width="1" height="1" /><rect x="6" y="4" width="3" height="1" /></g>
      <g transform="translate(15 32)" fill="#f4f1ea"><rect y="2" width="2" height="1" /><rect x="3" width="3" height="1" /><rect x="5" y="1" width="1" height="1" /><rect x="3" y="2" width="3" height="1" /><rect x="3" y="3" width="1" height="1" /><rect x="3" y="4" width="3" height="1" /></g>
    </>
  ),
  "2x2": (p) => (
    <>
      <defs>
      <pattern id={`${p}cr-d`} width="4" height="4" patternUnits="userSpaceOnUse"><rect width="2" height="2" fill="#24324d" /></pattern>
      <g id={`${p}pl-d`}><rect x="1" width="4" height="1" fill="#1f1309" /><rect x="1" y="1" width="4" height="3" fill="#8d5524" /><rect y="4" width="6" height="7" fill="currentColor" /><rect x="1" y="11" width="1" height="2" fill="#8d5524" /><rect x="4" y="11" width="1" height="2" fill="#8d5524" /><rect y="13" width="2" height="1" fill="#f4f1ea" /><rect x="4" y="13" width="2" height="1" fill="#f4f1ea" /></g>
      </defs>
      <rect width="64" height="30" fill="#0d1320" /><rect className="demo-crowd" y="2" width="64" height="12" fill={`url(#${p}cr-d)`} />
      <rect y="30" width="64" height="10" fill="#c27a3a" /><rect y="30" width="64" height="1" fill="#e0a060" /><rect x="36" y="31" width="28" height="2" fill="#9f1239" /><rect y="35" width="64" height="1" fill="#b06c30" />
      <rect x="59" y="8" width="2" height="22" fill="#4b5563" /><rect x="56" y="8" width="3" height="1" fill="#4b5563" /><rect x="55" y="2" width="1" height="11" fill="#f4f1ea" />
      <rect x="48" y="11" width="7" height="1" fill="#fe6e00" />
      <g fill="#f4f1ea"><rect x="49" y="12" width="1" height="1" /><rect x="51" y="12" width="1" height="1" /><rect x="53" y="12" width="1" height="1" /><rect x="50" y="13" width="3" height="1" /></g>
      <use className="demo-up" href={`#${p}pl-d`} x="8" y="16" color="#ea580c" />
      <use className="demo-down" href={`#${p}pl-d`} x="17" y="16" color="#0891b2" />
      <use href={`#${p}pl-d`} x="37" y="15" color="#0891b2" /><rect x="42" y="11" width="1" height="5" fill="#8d5524" />
      <g className="demo-jump"><use href={`#${p}pl-d`} x="44" y="8" color="#ea580c" /><rect x="49" y="7" width="1" height="5" fill="#8d5524" /><rect x="49" y="5" width="3" height="3" fill="#f97316" /><rect x="50" y="5" width="1" height="3" fill="#7c2d12" /></g>
      <g fill="#fbbf24"><rect x="31" y="25" width="1" height="1" /><rect x="33" y="21" width="2" height="2" /><rect x="36" y="17" width="1" height="1" /><rect x="40" y="10" width="1" height="1" /><rect x="46" y="4" width="1" height="1" /><rect x="53" y="3" width="1" height="1" /></g>
      <g className="demo-blink" fill="#fde68a"><rect x="29" y="27" width="1" height="1" /><rect x="38" y="13" width="1" height="1" /><rect x="47" y="2" width="1" height="1" /><rect x="52" y="8" width="1" height="1" /></g>
    </>
  ),
};

/** El dibujo de un juego a todo el ancho de su caja (proporción 8:5). */
export function CartArt({ game, className }: { game: MinigameId; className?: string }) {
  const prefix = useId().replace(/[^\w-]/g, "");
  return (
    <svg viewBox="0 0 64 40" shapeRendering="crispEdges" aria-hidden className={cn("block aspect-[8/5] w-full bg-[#080b11]", className)}>
      {ART[game](`${prefix}-`)}
    </svg>
  );
}
