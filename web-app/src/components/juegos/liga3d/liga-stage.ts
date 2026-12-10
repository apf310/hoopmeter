// El escenario de las ligas en 3D (Tarea 8.19): un solo lienzo WebGL con la isla que se mira en medio y sus vecinas
// asomando por los lados (`slotOf`). Arrastrar gira la isla (con inercia) y la inclina; un deslizamiento rápido avisa a
// la pantalla (`onSwipe`), que decide a qué liga ir y llama a `go`: el carrusel llega con un muelle y la isla nueva entra
// dando media vuelta. En reposo, la isla flota y gira despacio. Con "reducir movimiento", nada se mueve solo y los cambios
// son al momento. `celebrate`: la isla de en medio pasa de blanco y negro a color dando una vuelta (subir de liga).
// Estudio de las cartas y los premios (`stage-scene.ts`) con el fondo transparente: el cielo lo pone la página. Solo
// navegador; llega con import dinámico.
import * as THREE from "three";
import { createScene } from "@/components/cards/stage-scene";
import { clampTilt, mountedIslands, slotOf, swipeIntent, type LigaState } from "@/lib/ligas-3d";
import type { LigaId } from "@/lib/reto";
import { buildIsland, ISLAND_SCALE, type Island } from "./liga-models";

export { hasWebGL } from "@/components/cards/stage-scene";

/** Ancho de la isla en la escena. */
const WIDTH = 12 * ISLAND_SCALE;
/** Giro e inclinación de reposo: la esquina de las paredes, al fondo. */
const REST_SPIN = -0.66;
const REST_TILT = 0.5;
/** Cuánto gira e inclina cada píxel arrastrado. */
const SPIN_PER_PX = 0.0095;
const TILT_PER_PX = 0.005;
/** Muelle del carrusel (rigidez y amortiguación): llega con un pequeño rebote. */
const SPRING = 120;
const DAMPING = 16;
/** Segundos sin tocar antes de que la isla empiece a girar sola. */
const IDLE_SECONDS = 2.5;

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type Mounted = { island: Island; slot: THREE.Group; tilt: THREE.Group; spinner: THREE.Group; spin: number; spinVel: number; lean: number };

export type LeagueStageOptions = {
  ids: readonly LigaId[];
  states: readonly LigaState[];
  start: number;
  /** Solo una isla, sin vecinas ni gestos de cambiar de liga (el anuncio de subir). */
  single?: boolean;
  /** false: solo se mira (la isla de la portada de Juegos, dentro de un enlace): sin gestos y gira sola desde el principio. */
  interactive?: boolean;
  onSwipe?: (dir: 1 | -1) => void;
  /** El primer toque (para quitar la pista de cómo se usa). */
  onInteract?: () => void;
};

export type LeagueStage = {
  go: (index: number) => void;
  setStates: (states: readonly LigaState[]) => void;
  celebrate: () => void;
  destroy: () => void;
};

export function createLeagueStage(host: HTMLElement, { ids, states: initial, start, single = false, interactive = true, onSwipe, onInteract }: LeagueStageOptions): LeagueStage {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setClearColor(0x000000, 0);
  const s = createScene(renderer, single ? { height: 3.8, width: 3.3, eye: 0, look: -0.1 } : { height: 4.4, width: 4.3, eye: 0, look: -0.05 });
  s.setGlow(null);
  s.key.shadow.mapSize.set(1024, 1024);
  Object.assign(s.key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 });
  s.key.shadow.camera.updateProjectionMatrix();
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  Object.assign(
    canvas.style,
    interactive ? { display: "block", width: "100%", height: "100%", touchAction: "none", cursor: "grab" } : { display: "block", width: "100%", height: "100%", pointerEvents: "none" }
  );
  host.prepend(canvas);

  const still = calm();
  let states = initial;
  const mounted = new Map<number, Mounted>();
  let target = start;
  let pos = start;
  let vel = 0;
  let idle = interactive ? 0 : 1e6;
  let time = 0;
  /** Fuera de la pantalla no se dibuja. */
  let onScreen = true;
  /** Paso de blanco y negro a color (segundos desde que empezó; null = nada). */
  let colorize: number | null = null;

  const grayOf = (i: number) => (states[i] === "locked" ? 1 : 0);

  function mount(i: number): Mounted {
    let m = mounted.get(i);
    if (m) return m;
    const island = buildIsland(ids[i]);
    island.gray.value = grayOf(i);
    const slot = new THREE.Group();
    const tilt = new THREE.Group();
    const spinner = new THREE.Group();
    spinner.add(island.group);
    tilt.add(spinner);
    slot.add(tilt);
    s.pivot.add(slot);
    m = { island, slot, tilt, spinner, spin: 0, spinVel: 0, lean: 0 };
    mounted.set(i, m);
    return m;
  }

  function unmount(i: number) {
    const m = mounted.get(i);
    if (!m) return;
    s.pivot.remove(m.slot);
    m.island.dispose();
    mounted.delete(i);
  }

  const resize = () => {
    const w = host.clientWidth;
    const h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    s.frame(w / h);
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  const seen = new IntersectionObserver(([entry]) => (onScreen = entry.isIntersecting));
  seen.observe(host);

  // ------------------------------------------------------------------ gestos
  const drag = { on: false, id: -1, x: 0, y: 0, x0: 0, y0: 0, t0: 0 };

  const down = (e: PointerEvent) => {
    if (drag.on) return;
    Object.assign(drag, { on: true, id: e.pointerId, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now() });
    const m = mounted.get(target);
    if (m) m.spinVel = 0;
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
    idle = 0;
    onInteract?.();
  };
  const move = (e: PointerEvent) => {
    if (!drag.on || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    drag.x = e.clientX;
    drag.y = e.clientY;
    const m = mounted.get(target);
    if (!m) return;
    m.spin += dx * SPIN_PER_PX;
    m.spinVel = dx * SPIN_PER_PX;
    m.lean = clampTilt(m.lean + dy * TILT_PER_PX);
    idle = 0;
  };
  const up = (e: PointerEvent) => {
    if (!drag.on || e.pointerId !== drag.id) return;
    drag.on = false;
    canvas.style.cursor = "grab";
    if (single || !onSwipe) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    const ms = performance.now() - drag.t0;
    const intent = swipeIntent({ dx, dy, ms });
    if (intent) {
      onSwipe(intent);
      return;
    }
    // Un toque en una de las vecinas (los bordes del lienzo) también lleva a ella
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && ms < 350) {
      const rect = canvas.getBoundingClientRect();
      const at = (e.clientX - rect.left) / rect.width;
      if (at < 0.17) onSwipe(-1);
      else if (at > 0.83) onSwipe(1);
    }
  };
  if (interactive) {
    canvas.addEventListener("pointerdown", down);
    canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up);
    canvas.addEventListener("pointercancel", up);
  }

  // ------------------------------------------------------------------ cada fotograma
  let last = performance.now();
  let raf = 0;
  const step = (now: number) => {
    raf = requestAnimationFrame(step);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (document.hidden || !onScreen || !host.clientWidth) return;
    time += dt;
    idle += dt;

    // El carrusel, con muelle (al momento si se pide menos movimiento)
    if (still) {
      pos = target;
      vel = 0;
    } else {
      vel += (target - pos) * SPRING * dt;
      vel *= Math.exp(-DAMPING * dt);
      pos += vel * dt;
      if (Math.abs(target - pos) < 0.0005 && Math.abs(vel) < 0.001) {
        pos = target;
        vel = 0;
      }
    }

    const keep = new Set(single ? [target] : mountedIslands(pos, ids.length));
    keep.add(target);
    for (const i of keep) mount(i);
    for (const i of [...mounted.keys()]) if (!keep.has(i)) unmount(i);

    for (const [i, m] of mounted) {
      const offset = single ? 0 : i - pos;
      const slot = slotOf(offset);
      m.slot.visible = slot.visible;
      if (!slot.visible) continue;
      const bob = still ? 0 : Math.sin(time * 1.25 + i * 1.7) * 0.035;
      m.slot.position.set(slot.x * WIDTH, slot.y * WIDTH + bob, slot.z * WIDTH);
      m.slot.scale.setScalar(slot.scale);
      const active = i === target;
      if (active && !drag.on) {
        // Inercia al soltar y, en reposo, vueltas despacio
        m.spin += m.spinVel;
        m.spinVel *= Math.exp(-dt * 3.2);
        if (!still && idle > IDLE_SECONDS) m.spin += dt * 0.22 * Math.min(1, idle - IDLE_SECONDS);
        if (!still) m.lean += (0 - m.lean) * Math.min(1, dt * 0.6) * (idle > IDLE_SECONDS ? 1 : 0);
      } else if (!active) {
        // La que se va vuelve poco a poco a su postura de reposo
        m.spinVel = 0;
        m.spin += (Math.round(m.spin / (Math.PI * 2)) * Math.PI * 2 - m.spin) * Math.min(1, dt * 2.5);
        m.lean += (0 - m.lean) * Math.min(1, dt * 3);
      }
      m.spinner.rotation.y = REST_SPIN + slot.spin + m.spin;
      m.tilt.rotation.x = REST_TILT + m.lean;
      // Color o blanco y negro (al subir, el paso lo lleva `colorize`)
      if (!(active && colorize !== null)) m.island.gray.value += (grayOf(i) - m.island.gray.value) * Math.min(1, dt * 5);
      m.island.tick(time, still ? 0 : dt);
    }

    if (colorize !== null) {
      colorize += dt;
      const m = mounted.get(target);
      const k = Math.min(1, Math.max(0, (colorize - 0.35) / 1.1));
      if (m) m.island.gray.value = 1 - k * k * (3 - 2 * k);
      if (colorize > 1.6) colorize = null;
    }

    renderer.render(s.scene, s.camera);
  };
  raf = requestAnimationFrame(step);

  return {
    go: (index) => {
      if (index === target || index < 0 || index >= ids.length) return;
      target = index;
      idle = 0;
    },
    setStates: (next) => {
      states = next;
    },
    celebrate: () => {
      const m = mount(target);
      m.island.gray.value = 1;
      colorize = still ? 1.6 : 0;
      if (!still) m.spinVel = 0.24;
      idle = 0;
    },
    destroy: () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      seen.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      for (const i of [...mounted.keys()]) unmount(i);
      canvas.remove();
      s.destroy();
    },
  };
}
