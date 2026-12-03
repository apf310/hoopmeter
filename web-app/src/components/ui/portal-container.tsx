"use client";

import { createContext, useContext } from "react";

/**
 * Dónde abren sus ventanas los diálogos de Base UI (Tarea 8.7). Por defecto, en el `<body>`; dentro de un `<dialog>`
 * nativo abierto con `showModal()` (la hoja del perfil), en él: lo de fuera queda inerte y por debajo de la capa superior,
 * así que una pieza en 3D o el botón de compartir abiertos desde ahí no se verían ni se podrían tocar.
 */
export const PortalContainer = createContext<HTMLElement | null>(null);

export const usePortalContainer = (): HTMLElement | undefined => useContext(PortalContainer) ?? undefined;
