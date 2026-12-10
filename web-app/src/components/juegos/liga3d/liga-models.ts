// Las islas de las 8 ligas (Tarea 8.19, del prototipo del 10-dic): cada liga es una isla flotante con su cancha y lo que
// la rodea (de la valla con grafitis del Barrio a la montaña nevada con la cabra dorada del GOAT). Todo procedural, sin
// GLB, sin logos ni marcas. Para que vaya fluido en un móvil, cada isla junta sus piezas en una malla por material (cinco
// como mucho) con el color en los vértices; el blanco y negro de las bloqueadas es un uniforme que comparten sus
// materiales (`gray`: 0 color, 1 apagada), así que pasar a color al subir de liga es solo animar un número.
// Medidas en unidades del prototipo: isla de 12 × 12, x a la derecha, y hacia el que mira, z arriba. Solo navegador.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { LigaId } from "@/lib/reto";

/** Lo que mide la isla en la escena (de las 12 unidades del prototipo a unas 2,4). */
export const ISLAND_SCALE = 0.2;
const ISL = 12;

type Kind = "solid" | "metal" | "glow" | "glass" | "halo";

export type Island = {
  group: THREE.Group;
  /** 0 = en color, 1 = en blanco y negro (bloqueada). */
  gray: { value: number };
  /** Lo que se mueve solo (confeti, nubes). `dt` 0 = quieto. */
  tick: (time: number, dt: number) => void;
  dispose: () => void;
};

const color = new THREE.Color();

/**
 * Pinta todos los vértices de una geometría (y los de arriba de una caja, si se pide otro color) y la deja sin índice
 * (las figuras extruidas no lo tienen y para juntarlas todas tienen que ser iguales).
 */
function paint(geo: THREE.BufferGeometry, hex: string, top?: string): THREE.BufferGeometry {
  geo.deleteAttribute("uv");
  const count = geo.getAttribute("position").count;
  const data = new Float32Array(count * 3);
  color.set(hex);
  for (let i = 0; i < count; i++) color.toArray(data, i * 3);
  if (top) {
    // BoxGeometry: caras +x, -x, +y (la de arriba: vértices 8 a 11), -y, +z, -z
    color.set(top);
    for (let i = 8; i < 12; i++) color.toArray(data, i * 3);
  }
  geo.setAttribute("color", new THREE.BufferAttribute(data, 3));
  if (!geo.index) return geo;
  const flat = geo.toNonIndexed();
  geo.dispose();
  return flat;
}

const rng = (seed: number) => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const SKINS = ["#f1c7a5", "#d9a47a", "#a86b45", "#7a4a2c", "#5a3520"];

type BoxOptions = { top?: string; kind?: Kind; ry?: number };

/** Lo que se va montando de una isla: geometrías por material y lo que se anima aparte. */
class Kit {
  parts: Record<Kind, THREE.BufferGeometry[]> = { solid: [], metal: [], glow: [], glass: [], halo: [] };
  extras: { object: THREE.Object3D; tick: (time: number, dt: number) => void }[] = [];

  /** Una geometría ya en su sitio, en unidades del prototipo (x, y, z = suelo de la pieza). */
  put(geo: THREE.BufferGeometry, hex: string, kind: Kind = "solid", top?: string) {
    this.parts[kind].push(paint(geo, hex, top));
  }

  /** Caja con la esquina en (x, y) y la base en z. */
  box(x: number, y: number, z: number, w: number, d: number, h: number, hex: string, { top, kind = "solid", ry = 0 }: BoxOptions = {}) {
    const geo = new THREE.BoxGeometry(w, h, d);
    if (ry) geo.rotateY(ry);
    geo.translate(x - ISL / 2 + w / 2, z + h / 2, y - ISL / 2 + d / 2);
    this.put(geo, hex, kind, top);
  }

  /** Lámina en el suelo (líneas, alfombras, charcos de luz). */
  decal(x: number, y: number, z: number, w: number, d: number, hex: string, kind: Kind = "solid") {
    this.box(x, y, z, w, d, 0.03, hex, { kind });
  }

  /** Panel en la pared del fondo (mira hacia el que mira) o en la de la izquierda (mira a la derecha). */
  wallN(x: number, y: number, z: number, w: number, h: number, hex: string, kind: Kind = "solid") {
    this.box(x, y, z, w, 0.04, h, hex, { kind });
  }
  wallW(x: number, y: number, z: number, d: number, h: number, hex: string, kind: Kind = "solid") {
    this.box(x, y, z, 0.04, d, h, hex, { kind });
  }

  /** Una figura plana (estrella, camiseta, banderola) de `w` × `h` en una pared o tumbada en el suelo. */
  shape(points: readonly [number, number][], at: { x: number; y: number; z: number }, w: number, h: number, hex: string, face: "n" | "w" | "floor", kind: Kind = "solid") {
    const s = new THREE.Shape(points.map(([px, py]) => new THREE.Vector2((px - 0.5) * w, (0.5 - py) * h)));
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false });
    if (face === "w") geo.rotateY(Math.PI / 2);
    if (face === "floor") geo.rotateX(-Math.PI / 2);
    const cx = at.x - ISL / 2 + (face === "w" ? 0 : w / 2);
    const cz = at.y - ISL / 2 + (face === "w" ? w / 2 : face === "floor" ? h / 2 : 0);
    geo.translate(cx, at.z + (face === "floor" ? 0 : h / 2), cz);
    this.put(geo, hex, kind);
  }

  /** Aro tumbado (círculo central, aro de la canasta) o un trozo de él (líneas de triple). */
  ring(cx: number, cy: number, z: number, r: number, width: number, hex: string, kind: Kind = "solid", start = 0, length = Math.PI * 2) {
    const geo = new THREE.RingGeometry(r - width, r, 48, 1, start, length);
    geo.rotateX(-Math.PI / 2);
    geo.translate(cx - ISL / 2, z, cy - ISL / 2);
    this.put(geo, hex, kind);
  }

  disc(cx: number, cy: number, z: number, r: number, hex: string, kind: Kind = "solid") {
    const geo = new THREE.CircleGeometry(r, 36);
    geo.rotateX(-Math.PI / 2);
    geo.translate(cx - ISL / 2, z, cy - ISL / 2);
    this.put(geo, hex, kind);
  }

  cylinder(cx: number, cy: number, z: number, rTop: number, rBottom: number, h: number, hex: string, kind: Kind = "solid", segments = 12, open = false) {
    const geo = new THREE.CylinderGeometry(rTop, rBottom, h, segments, 1, open);
    geo.translate(cx - ISL / 2, z + h / 2, cy - ISL / 2);
    this.put(geo, hex, kind);
  }

  sphere(cx: number, cy: number, z: number, r: number, hex: string, kind: Kind = "solid", squash = 1) {
    const geo = new THREE.SphereGeometry(r, 18, 12);
    geo.scale(1, squash, 1);
    geo.translate(cx - ISL / 2, z, cy - ISL / 2);
    this.put(geo, hex, kind);
  }

  /** Balón: esfera naranja con una costura. */
  ball(cx: number, cy: number, z: number, r: number, hex = "#ea580c", kind: Kind = "solid") {
    this.sphere(cx, cy, z + r, r, hex, kind);
    const seam = new THREE.TorusGeometry(r * 1.003, r * 0.07, 4, 24);
    seam.rotateY(0.6);
    seam.translate(cx - ISL / 2, z + r, cy - ISL / 2);
    this.put(seam, "#431407");
  }

  /** Una persona: camiseta y cabeza. */
  person(x: number, y: number, z: number, shirt: string, skin: string) {
    this.box(x - 0.16, y - 0.13, z, 0.32, 0.26, 0.4, shirt);
    this.box(x - 0.11, y - 0.1, z + 0.4, 0.22, 0.2, 0.22, skin);
  }

  crowd(x0: number, x1: number, y: number, z: number, seed: number, shirts: readonly string[], density: number, step = 0.62) {
    const r = rng(seed);
    for (let x = x0; x < x1; x += step) if (r() < density) this.person(x, y, z, shirts[Math.floor(r() * shirts.length)], SKINS[Math.floor(r() * SKINS.length)]);
  }

  /** La isla flotante: tierra con borde de hierba (o nieve, o mármol), roca que se estrecha hacia abajo y piedras sueltas. */
  island({ top, soil, rock, rockTop, fringe }: { top: string; soil: string; rock: string; rockTop: string; fringe: string }, seed: number) {
    this.box(0, 0, -0.28, ISL, ISL, 0.28, fringe, { top });
    this.box(0.04, 0.04, -0.75, ISL - 0.08, ISL - 0.08, 0.47, soil);
    const layers: [inset: number, z: number, h: number][] = [
      [0.3, -2.0, 1.25],
      [0.95, -3.55, 1.55],
      [1.85, -5.0, 1.45],
      [2.95, -6.3, 1.3],
      [4.1, -7.4, 1.1],
      [5.15, -8.2, 0.8],
    ];
    layers.forEach(([inset, z, h], i) => {
      const w = ISL - inset * 2;
      const j = i % 2 ? 0.35 : -0.25;
      this.box(inset + j, inset - j * 0.6, z, w, w, h, i % 2 ? rock : rockTop, { top: rockTop });
    });
    const r = rng(seed);
    for (let i = 0; i < 4; i++) {
      const s = 0.5 + r() * 0.7;
      this.box(1 + r() * 9, 1 + r() * 9, -9.6 - r() * 2.2, s, s, s * 0.8, rock, { top: rockTop, ry: r() * 1.5 });
    }
  }

  /** La cancha: suelo (de un color o de dos, mitad y mitad), zonas, líneas, círculo central y triples. */
  court(
    c: { surface: string | [string, string]; paint: string; line: string; center?: string; apron?: string; lineKind?: Kind; surfaceKind?: Kind; star?: string },
    x: number,
    y: number,
    w: number,
    d: number,
    z = 0
  ) {
    const lk = c.lineKind ?? "solid";
    if (c.apron) this.decal(x - 0.3, y - 0.3, z, w + 0.6, d + 0.6, c.apron);
    const [a, b] = typeof c.surface === "string" ? [c.surface, c.surface] : c.surface;
    this.decal(x, y, z + 0.01, w / 2, d, a, c.surfaceKind);
    this.decal(x + w / 2, y, z + 0.01, w / 2, d, b, c.surfaceKind);
    const zl = z + 0.03;
    const lw = 0.1;
    const kw = w * 0.17;
    const kd = d * 0.34;
    const yc = y + d / 2;
    // Zonas pintadas
    this.decal(x, yc - kd / 2, zl - 0.005, kw, kd, c.paint);
    this.decal(x + w - kw, yc - kd / 2, zl - 0.005, kw, kd, c.paint);
    // Bordes, medio campo y bordes de las zonas
    this.decal(x, y, zl, w, lw, c.line, lk);
    this.decal(x, y + d - lw, zl, w, lw, c.line, lk);
    this.decal(x, y, zl, lw, d, c.line, lk);
    this.decal(x + w - lw, y, zl, lw, d, c.line, lk);
    this.decal(x + w / 2 - lw / 2, y, zl, lw, d, c.line, lk);
    for (const kx of [x, x + w - kw]) {
      this.decal(kx, yc - kd / 2, zl, kw, 0.08, c.line, lk);
      this.decal(kx, yc + kd / 2 - 0.08, zl, kw, 0.08, c.line, lk);
    }
    this.decal(x + kw - 0.08, yc - kd / 2, zl, 0.08, kd, c.line, lk);
    this.decal(x + w - kw, yc - kd / 2, zl, 0.08, kd, c.line, lk);
    // Círculo central y triples
    const cr = Math.min(1.1, d * 0.16);
    if (c.center) this.disc(x + w / 2, yc, zl - 0.004, cr, c.center);
    this.ring(x + w / 2, yc, zl + 0.004, cr, 0.08, c.line, lk);
    const tr = d * 0.42;
    this.ring(x + 0.5, yc, zl + 0.004, tr, 0.08, c.line, lk, -Math.PI / 2, Math.PI);
    this.ring(x + w - 0.5, yc, zl + 0.004, tr, 0.08, c.line, lk, Math.PI / 2, Math.PI);
    if (c.star) this.shape(STAR, { x: x + w / 2 - 0.65, y: yc - 0.65, z: zl + 0.01 }, 1.3, 1.3, c.star, "floor", "glow");
  }

  /** Una canasta a cada lado: poste fuera de la cancha, brazo, tablero, aro y red. */
  hoops(x0: number, x1: number, yc: number, h: { pole: string; board: string; glassBoard?: boolean; rim: string; net: string; base?: string; z?: number }) {
    const z = h.z ?? 0;
    for (const [x, s] of [
      [x0, 1],
      [x1, -1],
    ] as const) {
      const poleX = x - s * 0.9;
      this.box(poleX - 0.12, yc - 0.12, z, 0.24, 0.24, 3.3, h.pole);
      if (h.base) this.box(poleX - 0.5, yc - 0.45, z, 1.0, 0.9, 0.45, h.base);
      this.box(Math.min(poleX, x) - 0.02, yc - 0.06, z + 3.05, Math.abs(x - poleX) + 0.04, 0.12, 0.12, h.pole);
      this.box(x - 0.06, yc - 0.95, z + 2.75, 0.12, 1.9, 1.15, h.board, { kind: h.glassBoard ? "glass" : "solid" });
      this.box(x - 0.03 + s * 0.02, yc - 0.3, z + 2.95, 0.04, 0.6, 0.45, h.rim);
      const rx = x + s * 0.5;
      const rim = new THREE.TorusGeometry(0.4, 0.045, 6, 24);
      rim.rotateX(Math.PI / 2);
      rim.translate(rx - ISL / 2, z + 2.95, yc - ISL / 2);
      this.put(rim, h.rim);
      this.cylinder(rx, yc, z + 2.5, 0.38, 0.26, 0.45, h.net, "glass", 10, true);
    }
  }
}

const STAR: readonly [number, number][] = [
  [0.5, 0],
  [0.61, 0.35],
  [0.98, 0.35],
  [0.68, 0.57],
  [0.79, 0.91],
  [0.5, 0.7],
  [0.21, 0.91],
  [0.32, 0.57],
  [0.02, 0.35],
  [0.39, 0.35],
];
const JERSEY: readonly [number, number][] = [
  [0, 0.12],
  [0.25, 0],
  [0.38, 0.08],
  [0.62, 0.08],
  [0.75, 0],
  [1, 0.12],
  [0.92, 0.4],
  [0.8, 0.36],
  [0.8, 1],
  [0.2, 1],
  [0.2, 0.36],
  [0.08, 0.4],
];
const PENNANT: readonly [number, number][] = [
  [0, 0.22],
  [0.5, 0],
  [1, 0.22],
  [1, 1],
  [0, 1],
];
/** Mancha de grafiti: un óvalo irregular. */
const BLOB: readonly [number, number][] = Array.from({ length: 14 }, (_, i) => {
  const a = (i / 14) * Math.PI * 2;
  const r = 0.5 * (0.82 + 0.18 * Math.sin(i * 2.7));
  return [0.5 + Math.cos(a) * r, 0.5 + Math.sin(a) * r * 0.95] as [number, number];
});

// ---------------------------------------------------------------------------------------------------------
// Las 8 ligas

const BUILD: Record<LigaId, (k: Kit) => void> = {
  barrio(k) {
    k.island({ top: "#3b4250", soil: "#7c5a3c", rock: "#7a6a5c", rockTop: "#574a3f", fringe: "#4d7c0f" }, 1);
    k.decal(9.2, 0, 0.0, 2.8, 2.4, "#4d7c0f");
    k.decal(0, 10.4, 0.0, 2, 1.6, "#4d7c0f");
    k.court({ surface: "#235e78", paint: "#d9573a", line: "#f1f5f9", center: "#d9573a" }, 1.3, 3.4, 9.6, 7.0);
    // Valla metálica con grafitis: postes, travesaños y la malla en rombos
    for (let x = 0.3; x < 11.8; x += 2.85) k.box(x, 0.25, 0, 0.14, 0.14, 2.3, "#94a3b8");
    for (let y = 0.3; y < 11.8; y += 2.85) k.box(0.25, y, 0, 0.14, 0.14, 2.3, "#94a3b8");
    for (const z of [0.05, 2.18]) {
      k.box(0.3, 0.28, z, 11.4, 0.08, 0.08, "#94a3b8");
      k.box(0.28, 0.3, z, 0.08, 11.4, 0.08, "#94a3b8");
    }
    for (let t = 0.3; t < 11.7; t += 0.42) {
      k.box(t, 0.3, 0.1, 0.03, 0.03, 2.1, "#64748b");
      k.box(0.3, t, 0.1, 0.03, 0.03, 2.1, "#64748b");
    }
    for (let z = 0.45; z < 2.2; z += 0.42) {
      k.box(0.3, 0.3, z, 11.4, 0.03, 0.03, "#64748b");
      k.box(0.3, 0.3, z, 0.03, 11.4, 0.03, "#64748b");
    }
    k.shape(BLOB, { x: 2.0, y: 0.36, z: 0.3 }, 2.6, 1.3, "#ec4899", "n");
    k.shape(BLOB, { x: 2.7, y: 0.4, z: 0.55 }, 1.1, 0.7, "#facc15", "n");
    k.shape(BLOB, { x: 6.2, y: 0.36, z: 0.35 }, 2.4, 1.2, "#22d3ee", "n");
    k.shape(BLOB, { x: 7.4, y: 0.4, z: 0.6 }, 0.8, 0.6, "#1e1b4b", "n");
    k.shape(BLOB, { x: 0.36, y: 3.0, z: 0.3 }, 2.3, 1.2, "#a3e635", "w");
    k.shape(BLOB, { x: 0.4, y: 3.5, z: 0.55 }, 1.0, 0.65, "#7c3aed", "w");
    k.shape(BLOB, { x: 0.36, y: 7.6, z: 0.3 }, 2.3, 1.25, "#fb923c", "w");
    k.shape(BLOB, { x: 0.4, y: 8.7, z: 0.5 }, 0.9, 0.7, "#fef08a", "w");
    // Farola encendida y su charco de luz
    k.box(1.3, 1.3, 0, 0.2, 0.2, 4.3, "#475569");
    k.box(1.05, 1.05, 4.3, 0.7, 0.7, 0.22, "#1f2937");
    k.box(1.12, 1.12, 4.2, 0.56, 0.56, 0.1, "#fde68a", { kind: "glow" });
    k.disc(1.4, 1.4, 0.06, 1.6, "#fde68a", "halo");
    // Árbol
    k.box(10.9, 0.9, 0, 0.32, 0.32, 1.4, "#78350f");
    k.box(10.2, 0.3, 1.3, 1.5, 1.5, 1.1, "#16a34a", { ry: 0.3 });
    k.box(10.5, 0.6, 2.4, 0.95, 0.95, 0.7, "#22c55e", { ry: 0.7 });
    // Banco, boca de riego y radio
    k.box(3.0, 10.4, 0.35, 2.3, 0.55, 0.12, "#b45309");
    k.box(3.1, 10.45, 0, 0.15, 0.45, 0.35, "#374151");
    k.box(5.0, 10.45, 0, 0.15, 0.45, 0.35, "#374151");
    k.cylinder(10.62, 10.62, 0, 0.18, 0.2, 0.6, "#dc2626");
    k.sphere(10.62, 10.62, 0.6, 0.18, "#dc2626");
    k.box(1.5, 10.3, 0, 0.85, 0.35, 0.45, "#111827");
    k.disc(1.72, 10.29, 0.22, 0.13, "#94a3b8");
    k.hoops(1.3, 10.9, 6.9, { pole: "#9a6b4a", board: "#f8fafc", rim: "#ea580c", net: "#cbd5e1" });
    k.ball(7.2, 7.6, 0.02, 0.26);
  },

  amateur(k) {
    k.island({ top: "#b98552", soil: "#8b6b4a", rock: "#7c6f62", rockTop: "#5b5047", fringe: "#65a30d" }, 2);
    k.court({ surface: "#d9a066", paint: "#2f855a", line: "#f8fafc", center: "#2f855a" }, 1.3, 3.6, 9.6, 7.0);
    for (let x = 1.8; x < 10.9; x += 0.8) k.decal(x, 3.6, 0.025, 0.02, 7.0, "#b07a45");
    // El polideportivo: paredes con zócalo, ventanas encendidas y el marcador de números
    k.box(0, 0, 0, 12, 0.35, 3.4, "#e2e8f0");
    k.box(0, 0.35, 0, 0.35, 11.65, 3.4, "#cbd5e1");
    k.wallN(0, 0.36, 0, 12, 1.1, "#2f855a");
    k.wallW(0.36, 0.35, 0, 11.65, 1.1, "#276749");
    for (const x of [1.4, 4.1, 6.8, 9.5]) {
      k.wallN(x, 0.37, 2.0, 0.78, 0.95, "#bfdbfe", "glow");
      k.wallN(x + 0.82, 0.37, 2.0, 0.78, 0.95, "#bfdbfe", "glow");
    }
    k.box(0.36, 4.0, 2.0, 0.2, 3.0, 1.0, "#111827");
    k.wallW(0.57, 4.4, 2.2, 0.9, 0.55, "#f59e0b", "glow");
    k.wallW(0.57, 5.9, 2.2, 0.9, 0.55, "#f59e0b", "glow");
    // Gradas de madera con padres y amigos
    (
      [
        [0.45, 1.3],
        [1.05, 0.85],
        [1.65, 0.42],
      ] as const
    ).forEach(([y, h], i) => {
      k.box(2.2, y, 0, 7.6, 0.6, h, "#a16207", { top: "#ca8a04" });
      k.crowd(2.6, 9.6, y + 0.3, h, 20 + i, ["#1d4ed8", "#dc2626", "#f8fafc", "#16a34a"], 0.5, 0.75);
    });
    // Bidón de agua, banquillo y bolsas
    k.box(10.8, 1.0, 0, 0.5, 0.5, 0.7, "#e5e7eb");
    k.cylinder(11.05, 1.25, 0.7, 0.2, 0.2, 0.55, "#60a5fa", "glass");
    k.box(10.2, 10.3, 0, 1.2, 0.6, 0.12, "#64748b");
    k.box(1.4, 10.3, 0, 0.9, 0.5, 0.45, "#dc2626");
    k.box(2.6, 10.5, 0, 0.8, 0.45, 0.4, "#1d4ed8");
    k.hoops(1.3, 10.9, 7.1, { pole: "#475569", board: "#f8fafc", rim: "#ea580c", net: "#f8fafc" });
    k.ball(10.5, 10.6, 0.12, 0.24);
    k.ball(11.0, 10.9, 0.12, 0.24);
  },

  universidad(k) {
    k.island({ top: "#4a1f1f", soil: "#6b4a35", rock: "#7a6a5c", rockTop: "#574a3f", fringe: "#3f6212" }, 3);
    k.court({ apron: "#991b1b", surface: "#ebc189", paint: "#b91c1c", line: "#ffffff", center: "#fbbf24" }, 1.4, 4.2, 9.4, 6.6);
    // Pabellón de ladrillo con sus juntas y las banderolas de los títulos
    k.box(0, 0, 0, 12, 0.3, 4.4, "#a3401c");
    k.box(0, 0.3, 0, 0.3, 11.7, 4.4, "#8a3518");
    for (let z = 0.45; z < 4.4; z += 0.45) {
      k.wallN(0, 0.31, z, 12, 0.04, "#5b2210");
      k.wallW(0.31, 0.3, z, 11.7, 0.04, "#5b2210");
    }
    for (const x of [1.0, 10.4]) {
      k.shape(PENNANT, { x, y: 0.33, z: 2.6 }, 1.0, 1.55, "#1e3a8a", "n");
      k.wallN(x + 0.05, 0.38, 2.75, 0.9, 0.22, "#fbbf24");
    }
    for (const y of [2.6, 8.6]) {
      k.shape(PENNANT, { x: 0.33, y, z: 2.6 }, 1.0, 1.55, "#1e3a8a", "w");
      k.wallW(0.38, y + 0.05, 2.75, 0.9, 0.22, "#fbbf24");
    }
    // Cuatro filas de gradas a reventar, de rojo y blanco
    (
      [
        [0.35, 2.2],
        [0.95, 1.65],
        [1.55, 1.1],
        [2.15, 0.55],
      ] as const
    ).forEach(([y, h], i) => {
      k.box(1.6, y, 0, 8.8, 0.6, h, "#475569", { top: "#64748b" });
      k.crowd(1.95, 10.3, y + 0.3, h, 40 + i, ["#dc2626", "#dc2626", "#f8fafc"], 0.92, 0.6);
    });
    // La mascota y dos animadores
    k.box(9.8, 10.2, 0, 0.8, 0.8, 0.9, "#f8fafc", { top: "#b91c1c" });
    k.box(9.95, 10.35, 0.9, 0.5, 0.5, 0.45, "#b91c1c");
    k.person(8.6, 10.6, 0, "#b91c1c", SKINS[1]);
    k.person(9.1, 10.9, 0, "#f8fafc", SKINS[3]);
    k.hoops(1.4, 10.8, 7.5, { pole: "#334155", board: "#e0f2fe", glassBoard: true, rim: "#ea580c", net: "#f8fafc", base: "#b91c1c" });
  },

  profesional(k) {
    k.island({ top: "#0b1220", soil: "#3f3f46", rock: "#6b6b74", rockTop: "#4a4a52", fringe: "#334155" }, 4);
    k.court({ apron: "#172554", surface: "#c8955a", paint: "#1d4ed8", line: "#ffffff", center: "#1d4ed8" }, 1.3, 4.1, 9.6, 6.6);
    // Pabellón lleno: cuatro filas de gradas, la banda de LED y los banquillos
    (
      [
        [0.2, 2.0],
        [0.75, 1.5],
        [1.3, 1.0],
        [1.85, 0.5],
      ] as const
    ).forEach(([y, h], i) => {
      k.box(0.4, y, 0, 11.2, 0.55, h, "#1e293b", { top: "#334155" });
      k.crowd(0.7, 11.5, y + 0.28, h, 60 + i, ["#1d4ed8", "#f8fafc", "#f97316", "#0ea5e9", "#64748b"], 0.9, 0.55);
    });
    const led = ["#0ea5e9", "#22d3ee", "#a78bfa", "#0ea5e9", "#22d3ee"];
    led.forEach((c, i) => k.box(1 + i * 2, 2.55, 0, 2, 0.12, 0.42, c, { kind: "glow" }));
    for (let x = 2.4; x < 5.4; x += 0.6) k.box(x, 10.9, 0, 0.36, 0.36, 0.45, "#1e3a8a");
    for (let x = 6.8; x < 9.8; x += 0.6) k.box(x, 10.9, 0, 0.36, 0.36, 0.45, "#7f1d1d");
    k.box(5.3, 10.75, 0, 1.4, 0.5, 0.6, "#111827");
    k.wallN(5.3, 11.26, 0.08, 1.4, 0.45, "#22d3ee", "glow");
    k.disc(6.0, 7.4, 0.07, 2.2, "#38bdf8", "halo");
    k.hoops(1.3, 10.9, 7.4, { pole: "#64748b", board: "#e0f2fe", glassBoard: true, rim: "#f97316", net: "#f8fafc", base: "#1e3a8a" });
    // Videomarcador colgado sobre el centro, con sus cables
    const cx = 6.1;
    const cy = 7.4;
    for (const [px, py] of [
      [cx - 0.9, cy - 0.9],
      [cx + 0.9, cy - 0.9],
      [cx - 0.9, cy + 0.9],
      [cx + 0.9, cy + 0.9],
    ])
      k.box(px - 0.03, py - 0.03, 6.2, 0.06, 0.06, 3.0, "#475569");
    k.box(cx - 1.1, cy - 1.1, 4.9, 2.2, 2.2, 1.3, "#0f172a");
    k.wallN(cx - 1.0, cy + 1.11, 5.0, 2.0, 1.1, "#38bdf8", "glow");
    k.wallW(cx + 1.11, cy - 1.0, 5.0, 2.0, 1.1, "#0284c7", "glow");
    k.wallN(cx - 1.0, cy - 1.15, 5.0, 2.0, 1.1, "#0284c7", "glow");
    k.wallW(cx - 1.15, cy - 1.0, 5.0, 2.0, 1.1, "#38bdf8", "glow");
    k.box(cx - 0.9, cy - 0.9, 6.2, 1.8, 1.8, 0.25, "#1e293b");
  },

  allstar(k) {
    k.island({ top: "#1e1b4b", soil: "#3b0764", rock: "#5b3f8c", rockTop: "#3c2766", fringe: "#7c3aed" }, 5);
    k.court({ apron: "#2e1065", surface: ["#4c1d95", "#831843"], paint: "#db2777", line: "#67e8f9", lineKind: "glow", star: "#fbbf24" }, 1.3, 4.0, 9.6, 6.8);
    // Escenario con LED, altavoces y cuatro torres de luces
    k.box(0.3, 0.3, 0, 3.6, 2.6, 0.7, "#312e81", { top: "#1e1b4b" });
    ["#f472b6", "#a78bfa", "#67e8f9"].forEach((c, i) => k.wallN(0.3 + i * 1.2, 2.91, 0.1, 1.2, 0.5, c, "glow"));
    k.box(0.6, 0.6, 0.7, 0.6, 0.6, 1.3, "#0f172a");
    k.box(3.0, 0.6, 0.7, 0.6, 0.6, 1.3, "#0f172a");
    k.disc(0.9, 0.91, 1.55, 0.2, "#334155");
    for (const [px, py] of [
      [0.35, 3.2],
      [4.4, 0.35],
      [11.3, 0.35],
      [11.3, 11.2],
    ]) {
      k.box(px, py, 0, 0.22, 0.22, 5.4, "#94a3b8");
      k.box(px - 0.2, py - 0.2, 5.4, 0.62, 0.62, 0.35, "#f8fafc", { kind: "glow" });
    }
    k.disc(6.1, 7.4, 0.07, 3.0, "#f0abfc", "halo");
    k.hoops(1.3, 10.9, 7.4, { pole: "#a78bfa", board: "#e9d5ff", glassBoard: true, rim: "#f472b6", net: "#67e8f9" });
    // Confeti dando vueltas sobre la pista
    const r = rng(55);
    const bits: THREE.BufferGeometry[] = [];
    const cols = ["#fbbf24", "#f472b6", "#67e8f9", "#f8fafc", "#a78bfa"];
    for (let i = 0; i < 46; i++) {
      const g = new THREE.PlaneGeometry(0.26, 0.14);
      g.rotateX(r() * Math.PI);
      g.rotateY(r() * Math.PI);
      const a = r() * Math.PI * 2;
      const rad = 1 + r() * 4.5;
      g.translate(Math.cos(a) * rad, 2 + r() * 6, Math.sin(a) * rad);
      bits.push(paint(g, cols[Math.floor(r() * cols.length)]));
    }
    const confetti = new THREE.Mesh(mergeGeometries(bits), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    for (const g of bits) g.dispose();
    k.extras.push({ object: confetti, tick: (_, dt) => (confetti.rotation.y += dt * 0.35) });
  },

  mvp(k) {
    k.island({ top: "#111827", soil: "#1f2937", rock: "#4b5563", rockTop: "#2f3742", fringe: "#d97706" }, 6);
    // Tarima dorada y la cancha de oro encima
    k.box(0.6, 3.0, 0, 10.8, 7.4, 0.4, "#b45309", { top: "#1f2937", kind: "metal" });
    k.court({ surface: "#f2b53a", surfaceKind: "metal", paint: "#b45309", line: "#fffbeb", center: "#fde68a" }, 1.1, 3.4, 9.8, 6.6, 0.4);
    k.hoops(1.1, 10.9, 6.7, { z: 0.4, pole: "#111827", board: "#fef3c7", glassBoard: true, rim: "#b45309", net: "#fde68a" });
    // Alfombra roja con sus postes dorados
    k.decal(5.3, 10.4, 0, 1.4, 1.6, "#b91c1c");
    for (const [px, py] of [
      [5.0, 10.5],
      [5.0, 11.6],
      [6.84, 10.5],
      [6.84, 11.6],
    ]) {
      k.cylinder(px, py, 0, 0.07, 0.09, 0.6, "#fbbf24", "metal");
      k.sphere(px, py, 0.62, 0.09, "#fbbf24", "metal");
    }
    // El balón de oro en su pedestal y los fotógrafos
    k.box(0.7, 0.7, 0, 1.8, 1.8, 1.0, "#1f2937", { top: "#374151" });
    k.ball(1.6, 1.6, 1.0, 0.8, "#f5b82e", "metal");
    for (const [px, py] of [
      [2.6, 11.0],
      [3.6, 11.4],
      [9.2, 10.9],
      [8.4, 11.4],
    ]) {
      k.person(px, py, 0, "#334155", SKINS[Math.floor(px * 7) % 5]);
      k.box(px - 0.15, py - 0.42, 0.42, 0.3, 0.2, 0.2, "#0f172a");
      k.box(px - 0.05, py - 0.43, 0.49, 0.1, 0.02, 0.06, "#f8fafc", { kind: "glow" });
    }
    k.disc(6.0, 6.7, 0.46, 3.2, "#fffbeb", "halo");
  },

  leyenda(k) {
    k.island({ top: "#eeebe8", soil: "#d6d3d1", rock: "#b5afa9", rockTop: "#8e8781", fringe: "#fafaf9" }, 7);
    k.court({ surface: "#f5e6c8", paint: "#1e3a8a", line: "#ca8a04", center: "#ca8a04" }, 1.8, 3.4, 9.4, 7.2);
    // Columnas de mármol y el arquitrabe con las camisetas retiradas
    const column = (x: number, y: number) => {
      k.box(x - 0.45, y - 0.45, 0, 0.9, 0.9, 0.25, "#e7e5e4");
      k.cylinder(x, y, 0.25, 0.3, 0.34, 3.5, "#fafaf9", "solid", 14);
      k.box(x - 0.5, y - 0.5, 3.75, 1.0, 1.0, 0.3, "#e7e5e4");
    };
    for (const x of [0.55, 3.3, 6.1, 8.9, 11.45]) column(x, 0.55);
    for (const y of [3.0, 6.0, 9.0, 11.45]) column(0.55, y);
    k.box(0, 0, 4.05, 12, 1.05, 0.45, "#f5f5f4");
    k.box(0, 1.05, 4.05, 1.05, 10.95, 0.45, "#e7e5e4");
    for (const [x, c] of [
      [1.6, "#6d28d9"],
      [4.4, "#15803d"],
      [7.2, "#b91c1c"],
      [9.9, "#1e3a8a"],
    ] as const) {
      k.box(x + 0.43, 0.6, 3.9, 0.04, 0.04, 0.15, "#a8a29e");
      k.shape(JERSEY, { x, y: 0.62, z: 2.6 }, 0.9, 1.3, c, "n");
      k.wallN(x + 0.18, 0.67, 2.85, 0.54, 0.16, "#fbbf24");
    }
    // El trofeo en su peana
    k.box(10.1, 9.9, 0, 1.0, 1.0, 0.6, "#e7e5e4");
    k.cylinder(10.6, 10.4, 0.6, 0.12, 0.26, 0.15, "#f59e0b", "metal");
    k.cylinder(10.6, 10.4, 0.75, 0.07, 0.07, 0.45, "#f59e0b", "metal");
    k.cylinder(10.6, 10.4, 1.2, 0.34, 0.16, 0.42, "#fbbf24", "metal", 18);
    k.ball(10.6, 10.4, 1.5, 0.2, "#f59e0b", "metal");
    k.hoops(1.8, 11.2, 7.0, { pole: "#d6d3d1", board: "#fafaf9", glassBoard: true, rim: "#ca8a04", net: "#fde68a" });
    clouds(k, ["#ffffff", "#fff7ed"], 77);
  },

  goat(k) {
    k.island({ top: "#eef4fb", soil: "#94a3b8", rock: "#6b7a90", rockTop: "#4a5568", fringe: "#f8fafc" }, 8);
    k.court({ surface: "#bfeffc", surfaceKind: "metal", paint: "#7dd3fc", line: "#ecfeff", lineKind: "glow" }, 2.6, 3.0, 8.9, 7.6);
    // Picos nevados: roca y la nieve de la punta
    const peak = (x: number, y: number, r: number, h: number, seg = 7) => {
      k.cylinder(x, y, 0, 0, r, h, "#64748b", "solid", seg);
      k.cylinder(x, y, h * 0.55, 0, r * 0.45 + 0.02, h * 0.45 + 0.01, "#f1f5f9", "solid", seg);
    };
    peak(1.8, 1.8, 1.8, 6.0);
    peak(4.3, 1.0, 1.05, 3.6, 6);
    peak(1.0, 4.3, 1.0, 3.2, 6);
    peak(1.1, 8.6, 0.85, 2.4, 5);
    // La cabra dorada en su roca
    k.box(10.2, 0.4, 0, 1.6, 1.4, 1.0, "#64748b", { top: "#f1f5f9" });
    k.box(10.45, 0.7, 1.35, 1.2, 0.6, 0.55, "#fbbf24", { kind: "metal" });
    for (const [lx, ly] of [
      [10.55, 0.75],
      [11.4, 0.75],
      [10.55, 1.12],
      [11.4, 1.12],
    ])
      k.box(lx, ly, 1.0, 0.16, 0.16, 0.35, "#d97706", { kind: "metal" });
    k.box(10.1, 0.75, 1.75, 0.5, 0.5, 0.45, "#fbbf24", { kind: "metal" });
    k.box(10.15, 0.78, 2.2, 0.12, 0.12, 0.4, "#d97706", { kind: "metal", ry: 0.3 });
    k.box(10.15, 1.1, 2.2, 0.12, 0.12, 0.4, "#d97706", { kind: "metal", ry: -0.3 });
    k.hoops(2.6, 11.5, 6.8, { pole: "#cbd5e1", board: "#bae6fd", glassBoard: true, rim: "#fbbf24", net: "#e0f2fe" });
    clouds(k, ["#e2e8f0", "#cbd5e1"], 88);
  },
};

/** Nubes que pasan despacio alrededor de la isla (Leyenda y GOAT). */
function clouds(k: Kit, tones: readonly [string, string], seed: number) {
  const r = rng(seed);
  const puffs: THREE.BufferGeometry[] = [];
  for (let c = 0; c < 4; c++) {
    const a = (c / 4) * Math.PI * 2 + r();
    const cx = Math.cos(a) * 8.6;
    const cz = Math.sin(a) * 8.6;
    const cy = -2.5 + r() * 4;
    for (let p = 0; p < 4; p++) {
      const g = new THREE.SphereGeometry(0.7 + r() * 0.6, 10, 8);
      g.scale(1.3, 0.75, 1);
      g.translate(cx + (p - 1.5) * 0.85, cy + r() * 0.4, cz + (r() - 0.5) * 0.6);
      g.deleteAttribute("uv");
      puffs.push(paint(g, tones[p % 2]));
    }
  }
  const mesh = new THREE.Mesh(mergeGeometries(puffs), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, opacity: 0.92 }));
  for (const g of puffs) g.dispose();
  k.extras.push({ object: mesh, tick: (_, dt) => (mesh.rotation.y += dt * 0.06) });
}

// ---------------------------------------------------------------------------------------------------------
// Materiales y montaje

/** Blanco y negro (un poco azulado y oscuro) según `gray`, al final del sombreado de cualquier material. */
function grayable<M extends THREE.Material>(material: M, gray: { value: number }): M {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uGray = gray;
    shader.fragmentShader = shader.fragmentShader
      .replace("void main() {", "uniform float uGray;\nvoid main() {")
      .replace(
        "#include <dithering_fragment>",
        "#include <dithering_fragment>\n  float hmLum = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(hmLum) * vec3(0.5, 0.53, 0.6), uGray);"
      );
  };
  return material;
}

function materialOf(kind: Kind): THREE.Material {
  switch (kind) {
    case "solid":
      return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 });
    case "metal":
      return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, metalness: 1 });
    case "glow":
      return new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
    case "glass":
      return new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.15, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    case "halo":
      return new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending });
  }
}

/** Monta la isla de una liga, ya a la escala de la escena y con la cancha a la altura del centro. */
export function buildIsland(id: LigaId): Island {
  const kit = new Kit();
  BUILD[id](kit);
  const gray = { value: 0 };
  const group = new THREE.Group();
  const inner = new THREE.Group();
  inner.scale.setScalar(ISLAND_SCALE);
  inner.position.y = 0.32;
  group.add(inner);
  for (const kind of Object.keys(kit.parts) as Kind[]) {
    const list = kit.parts[kind];
    if (!list.length) continue;
    const geometry = mergeGeometries(list);
    for (const g of list) g.dispose();
    const material = grayable(materialOf(kind), gray);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = kind === "solid" || kind === "metal";
    mesh.receiveShadow = kind === "solid" || kind === "metal";
    if (kind === "halo" || kind === "glass") mesh.renderOrder = 2;
    inner.add(mesh);
  }
  for (const extra of kit.extras) {
    for (const m of ([] as THREE.Material[]).concat((extra.object as THREE.Mesh).material)) grayable(m, gray);
    inner.add(extra.object);
  }
  return {
    group,
    gray,
    tick: (time, dt) => {
      for (const extra of kit.extras) extra.tick(time, dt);
    },
    dispose: () => {
      group.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        for (const m of ([] as THREE.Material[]).concat(o.material)) m.dispose();
      });
    },
  };
}
