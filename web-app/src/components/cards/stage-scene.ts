// Estudio 3D común (Tarea 7.11, del prototipo del 25-nov): foco con sombra, reflejos de estudio, suelo de sombra y el
// brillo de fondo dentro de la escena (el cristal refracta lo que hay detrás). Lo usan la carta (`card-stage.ts`) y las
// piezas de los premios (`components/prizes/prize-stage.ts`, Tarea 8.7). Solo navegador.
import * as THREE from "three";
import { dispose, studio } from "./card-kit";

/** WebGL disponible (sin él, el inspector enseña la versión plana y no se ofrece el vídeo). */
export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return !!(canvas.getContext("webgl2") ?? canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

export type StageScene = {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  key: THREE.DirectionalLight;
  pivot: THREE.Group;
  floor: THREE.Mesh;
  setGlow: (glow: string | null) => void;
  frame: (aspect: number) => void;
  destroy: () => void;
};

/** Fondo dentro de la escena: el brillo del material detrás de la carta. */
function backdrop(glow: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#020617";
  ctx.fillRect(0, 0, 512, 512);
  const ellipse = (cx: number, cy: number, rx: number, ry: number, color: string, stop: number) => {
    ctx.save();
    ctx.translate(cx * 512, cy * 512);
    ctx.scale(rx * 512, ry * 512);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(stop, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(-2, -2, 4, 4);
    ctx.restore();
  };
  ellipse(0.5, 0.93, 0.4, 0.08, glow, 0.8);
  ellipse(0.5, 0.46, 0.56, 0.5, glow, 0.9);
  ellipse(0.5, -0.06, 0.3, 0.7, "rgba(255,255,255,.1)", 0.8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Lo que tiene que caber en el encuadre (en unidades de la escena) y desde qué altura se mira. */
export type StageView = { height?: number; width?: number; eye?: number; look?: number };

/** Estudio con foco, sombra y fondo dentro de la escena (también lo usan los premios, Tarea 8.7). */
export function createScene(renderer: THREE.WebGLRenderer, { height = 4.15, width = 3.0, eye = 0, look = 0 }: StageView = {}): StageScene {
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  const environment = studio(renderer);
  scene.environment = environment;
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
  const key = new THREE.DirectionalLight("#ffffff", 2.1);
  key.position.set(2.4, 4.2, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -2.4, right: 2.4, top: 2.6, bottom: -2.4, near: 1, far: 14 });
  scene.add(key, new THREE.AmbientLight("#8fa5c8", 0.25));
  const pivot = new THREE.Group();
  scene.add(pivot);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.4 }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -1.63;
  floor.receiveShadow = true;
  floor.visible = false;
  scene.add(floor);

  const setGlow = (glow: string | null) => {
    (scene.background as THREE.Texture | null)?.dispose?.();
    scene.background = glow ? backdrop(glow) : null;
  };
  // Encuadre: toda la carta, también en un móvil estrecho
  const frame = (aspect: number) => {
    camera.aspect = aspect;
    const t = Math.tan((camera.fov * Math.PI) / 360);
    const dist = Math.max(height / 2 / t, width / 2 / t / aspect);
    camera.position.set(0, eye, dist + 0.4);
    camera.lookAt(0, look, 0);
    camera.updateProjectionMatrix();
  };
  const destroy = () => {
    for (const child of [...pivot.children]) {
      pivot.remove(child);
      dispose(child);
    }
    dispose(floor);
    setGlow(null);
    environment.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
  };
  return { renderer, scene, camera, key, pivot, floor, setGlow, frame, destroy };
}
