"use client";

import { createContext, useContext } from "react";
import type { MinigameId } from "@/lib/minijuegos";

export type CabinetControls = {
  /** Se está apagando o encendiendo la imagen: ni teclas ni toques. */
  switching: boolean;
  /** PRESS START: a la página del juego, con la transición CRT, y la partida empieza sola. */
  launch: (id: MinigameId) => void;
  /** Volver al menú (ESC, "MENÚ" o la opción de GAME OVER). */
  exit: () => void;
  /** Si a este juego se ha llegado con PRESS START; solo dice que sí una vez. */
  takeLaunch: (id: MinigameId) => boolean;
};

export const CabinetContext = createContext<CabinetControls>({ switching: false, launch: () => {}, exit: () => {}, takeLaunch: () => false });

export const useCabinet = () => useContext(CabinetContext);
