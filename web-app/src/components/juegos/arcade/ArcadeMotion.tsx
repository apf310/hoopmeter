"use client";

import type { ReactNode } from "react";
import { LazyMotion, MotionConfig } from "framer-motion";

const features = () => import("./motion-features").then((mod) => mod.default);

/**
 * framer-motion en /juegos (rediseño arcade): solo componentes `m` (más ligeros que `motion`) y las animaciones bajo
 * demanda. Con "reducir movimiento" en el sistema, nada se desplaza ni gira (solo fundidos).
 */
export function ArcadeMotion({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={features} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
