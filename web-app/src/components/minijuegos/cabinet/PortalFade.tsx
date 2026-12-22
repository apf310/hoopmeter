"use client";

import type { ReactNode } from "react";
import { NavigationFade } from "@/components/layout/SharedLink";
import { useCabinet } from "./cabinet-context";

/** El fundido de la app al entrar en el portal; de una pantalla de la recreativa a otra, solo su apagado y encendido. */
export function PortalFade({ children }: { children: ReactNode }) {
  const { switching } = useCabinet();
  return <NavigationFade still={switching}>{children}</NavigationFade>;
}
