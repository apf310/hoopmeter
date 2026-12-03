// Escenario de las piezas (Tarea 8.7, del prototipo del 25-nov): el estudio de las cartas con el suelo de sombra. Tres
// usos: el visor (arrastrar gira, en reposo da vueltas despacio; la primera vez, la entrega: a oscuras, se enciende el
// foco y la pieza sube girando), las miniaturas de la vitrina y la imagen y el vídeo de compartir (un solo renderizador
// fuera de pantalla). Solo navegador; Three.js llega con import dinámico.
import * as THREE from "three";
import { dispose, loadCardFonts } from "@/components/cards/card-kit";
import { createScene, type StageScene } from "@/components/cards/stage-scene";
import { prizeVideoPose, PRIZE_REST, revealPose, REVEAL_SECONDS, type PrizePose } from "@/lib/prize-video";
import { pieceLook, type Piece } from "@/lib/prizes";
import { buildPiece, loadPieceAssets, PIECE_VIEW, tickOf } from "./prize-pieces";

export { hasWebGL } from "@/components/cards/stage-scene";

const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Carga las fuentes y monta la pieza. */
export async function preparePiece(p: Piece): Promise<THREE.Group> {
  await Promise.all([loadCardFonts(), loadPieceAssets(p)]);
  return buildPiece(p);
}

/** Luz de la escena: 0 = a oscuras (la entrega empieza así), 1 = el estudio entero. */
function setLight(s: StageScene, light: number) {
  s.scene.environmentIntensity = 0.02 + 0.98 * light;
  s.key.intensity = 0.02 + 2.08 * light;
  s.scene.backgroundIntensity = 0.12 + 0.88 * light;
}

// ---------------------------------------------------------------- visor

export type PieceViewer = { destroy: () => void };

/**
 * Visor: arrastrar gira (con inercia) y en reposo da vueltas despacio. Con `reveal`, la entrega antes (sin ella si el
 * sistema pide menos movimiento). Solo dibuja con la pestaña a la vista; `destroy` libera la GPU.
 */
export function createPieceViewer(host: HTMLElement, object: THREE.Group, p: Piece, { reveal = false, onRevealed }: { reveal?: boolean; onRevealed?: () => void } = {}): PieceViewer {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const s = createScene(renderer, PIECE_VIEW);
  s.setGlow(pieceLook(p).glow);
  s.floor.visible = true;
  s.pivot.add(object);
  const canvas = renderer.domElement;
  canvas.setAttribute("aria-hidden", "true");
  canvas.style.touchAction = "pan-y";
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  host.prepend(canvas);

  const still = calm();
  const pose = { ry: PRIZE_REST, rx: 0.06, vy: 0, drag: false, idle: 0 };
  let revealing = reveal && !still ? 0 : null;
  if (revealing === null) onRevealed?.();
  let time = 0;
  let last = performance.now();
  let raf = 0;
  let x = 0;
  let y = 0;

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

  const down = (e: PointerEvent) => {
    if (revealing !== null) return;
    pose.drag = true;
    pose.vy = 0;
    x = e.clientX;
    y = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent) => {
    if (!pose.drag) return;
    const dx = e.clientX - x;
    const dy = e.clientY - y;
    x = e.clientX;
    y = e.clientY;
    pose.ry += dx * 0.0095;
    pose.vy = dx * 0.0095;
    pose.rx = Math.max(-0.4, Math.min(0.5, pose.rx + dy * 0.006));
    pose.idle = 0;
  };
  const up = () => {
    pose.drag = false;
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);

  const step = (now: number) => {
    raf = requestAnimationFrame(step);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (document.hidden) return;
    time += dt;
    if (revealing !== null) {
      revealing += dt;
      const r = revealPose(revealing);
      setLight(s, r.light);
      pose.ry = r.ry;
      s.pivot.position.y = -1.5 * (1 - r.rise);
      if (revealing >= REVEAL_SECONDS) {
        revealing = null;
        setLight(s, 1);
        s.pivot.position.y = 0;
        onRevealed?.();
      }
    } else if (!pose.drag) {
      pose.idle += dt;
      pose.ry += pose.vy;
      pose.vy *= 0.94;
      // En reposo, vueltas despacio
      if (pose.idle > 1.1 && !still) {
        pose.ry += dt * 0.28 * Math.min(1, pose.idle - 1.1);
        pose.rx += (0.04 - pose.rx) * Math.min(1, dt * 1.5);
      }
    }
    s.pivot.rotation.set(pose.rx, pose.ry, 0);
    tickOf(object)?.(time, still ? 0 : dt);
    renderer.render(s.scene, s.camera);
  };
  if (revealing !== null) setLight(s, 0);
  raf = requestAnimationFrame(step);

  return {
    destroy: () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.remove();
      s.destroy();
    },
  };
}

// ---------------------------------------------------------------- fuera de pantalla (miniaturas, imagen y vídeo)

type Offscreen = { scene: StageScene; width: number; height: number };
let offscreen: Offscreen | null = null;

/** Un solo renderizador fuera de pantalla (WebGL tiene pocos contextos), con fondo transparente y la sombra en el suelo. */
function offscreenScene(width: number, height: number): StageScene {
  if (!offscreen) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    const scene = createScene(renderer, PIECE_VIEW);
    scene.setGlow(null);
    scene.floor.visible = true;
    offscreen = { scene, width: 0, height: 0 };
  }
  if (offscreen.width !== width || offscreen.height !== height) {
    offscreen.scene.renderer.setSize(width, height, false);
    offscreen.scene.frame(width / height);
    offscreen.width = width;
    offscreen.height = height;
  }
  return offscreen.scene;
}

/** Dibuja la pieza con una pose y devuelve el lienzo (válido hasta el siguiente render). */
function renderPiece(object: THREE.Group, width: number, height: number, pose: Partial<PrizePose> = {}, time = 0): HTMLCanvasElement {
  const s = offscreenScene(width, height);
  if (object.parent !== s.pivot) {
    for (const child of [...s.pivot.children]) s.pivot.remove(child);
    s.pivot.add(object);
  }
  const { ry = PRIZE_REST, rx = 0.08, rise = 1, light = 1 } = pose;
  s.pivot.rotation.set(rx, ry, 0);
  s.pivot.position.y = -1.5 * (1 - rise);
  setLight(s, light);
  tickOf(object)?.(time, 0);
  s.renderer.render(s.scene, s.camera);
  return s.renderer.domElement;
}

const snapshots = new Map<string, Promise<string | null>>();

/** Foto fija de la pieza, un poco girada (PNG con fondo transparente): miniaturas e imagen de compartir. */
export function pieceSnapshot(p: Piece, width: number, height: number): Promise<string | null> {
  const key = `${p.id}|${width}x${height}`;
  let shot = snapshots.get(key);
  if (!shot) {
    shot = preparePiece(p).then((object) => {
      try {
        return renderPiece(object, width, height).toDataURL("image/png");
      } finally {
        offscreen?.scene.pivot.remove(object);
        dispose(object);
      }
    });
    shot.catch(() => snapshots.delete(key));
    snapshots.set(key, shot);
  }
  return shot;
}

/** Para el vídeo: monta la pieza una vez y devuelve el dibujo de cada instante. */
export async function pieceFrames(p: Piece, width: number, height: number): Promise<(t: number) => { canvas: HTMLCanvasElement; pose: PrizePose }> {
  const object = await preparePiece(p);
  return (t) => {
    const pose = prizeVideoPose(t);
    return { canvas: renderPiece(object, width, height, pose, t), pose };
  };
}
