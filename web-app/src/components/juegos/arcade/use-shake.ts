"use client";

import { useAnimationControls } from "framer-motion";

/**
 * Vibración horizontal al fallar (rediseño arcade): `controls` va en el `animate` de un `m.div` y `shake()` la lanza.
 * Con "reducir movimiento", framer-motion no la hace.
 */
export function useShake() {
  const controls = useAnimationControls();
  const shake = () => {
    void controls.start({ x: [0, -14, 12, -9, 7, -4, 2, 0], transition: { duration: 0.48, ease: "easeOut" } });
  };
  return { controls, shake };
}
