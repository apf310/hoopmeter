// Piezas comunes de los premios 3D (Tarea 8.7, del prototipo aprobado el 25-nov): números repetibles, placa grabada,
// peana con lo que se ganó y balón con sus costuras. Usa el kit de las cartas (estudio, metales, texturas).
// Solo navegador; Three.js llega con import dinámico.
import * as THREE from "three";
import { chamfer, faceGeometry, fit, makeCanvas, metal, outline, slabGeometry, spaced, texture, type MetalName } from "@/components/cards/card-kit";

/** Suelo de la escena: todas las peanas apoyan aquí (el suelo de sombra está en -1,63). */
export const FLOOR = -1.62;

/** Números repetibles a partir de una semilla (misma semilla = mismo dibujo). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Rectángulo con las esquinas redondeadas. */
export const rect = (w: number, h: number, r = 0.02): THREE.Vector2[] => outline("base", w, h, (r / w) * (100 / 2.6));

export type PlaqueLine = { text: string; size: number; track?: number; weight?: number };

/** Placa de metal con texto grabado (relieve con el mapa de relieve). */
export function plaque(
  w: number,
  h: number,
  lines: PlaqueLine[],
  { color = "#e9b75a", ink = "#3a2405", z = 0.05, kind = "gold" }: { color?: string; ink?: string; z?: number; kind?: MetalName } = {}
): THREE.Group {
  const PX = 620;
  const cw = Math.round(w * PX);
  const ch = Math.round(h * PX);
  const total = lines.reduce((s, l) => s + l.size, 0);
  const paint = (ctx: CanvasRenderingContext2D, bg: string, fg: string, plain = false) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);
    if (!plain) {
      // Cepillado
      const r = rng(7);
      for (let i = 0; i < ch; i += 1) {
        ctx.fillStyle = `rgba(255,255,255,${r() * 0.07})`;
        ctx.fillRect(0, i, cw, 1);
      }
    }
    ctx.strokeStyle = fg;
    ctx.lineWidth = Math.max(2, ch * 0.016);
    ctx.globalAlpha = 0.55;
    ctx.strokeRect(ch * 0.07, ch * 0.07, cw - ch * 0.14, ch - ch * 0.14);
    ctx.globalAlpha = 1;
    ctx.fillStyle = fg;
    ctx.textBaseline = "middle";
    const free = ch * 0.8;
    let y = ch * 0.1;
    for (const l of lines) {
      const lh = (l.size / total) * free;
      const px = fit(ctx, l.text, l.weight ?? 800, lh * 0.86, cw * 0.86 - (l.track ?? 0) * lh * l.text.length);
      spaced(ctx, l.text, cw / 2, y + lh / 2 + px * 0.04, (l.track ?? 0.02) * px, "center");
      y += lh;
    }
  };
  const map = texture(makeCanvas(cw, ch, (ctx) => paint(ctx, color, ink)));
  const bump = texture(makeCanvas(cw, ch, (ctx) => paint(ctx, "#ffffff", "#000000", true)), false);
  const pts = rect(w, h, Math.min(w, h) * 0.08);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(slabGeometry(pts, 0, z, 0.012), metal(kind)));
  const face = new THREE.Mesh(faceGeometry(pts, w, h), new THREE.MeshPhysicalMaterial({ map, bumpMap: bump, bumpScale: 0.35, metalness: 1, roughness: 0.36 }));
  face.position.z = z + 0.002;
  face.scale.setScalar(0.985);
  g.add(face);
  return g;
}

export type Tone = { kind: MetalName; color?: string; ink?: string };

/** Oro, plata, bronce y acero de las placas (el oro es el de por defecto). */
export const TONES: Record<"gold" | "silver" | "bronze" | "steel", Tone> = {
  gold: { kind: "gold" },
  silver: { kind: "silver", color: "#d7dde6", ink: "#252c38" },
  bronze: { kind: "bronze", color: "#d9935f", ink: "#3a1a06" },
  steel: { kind: "steel", color: "#c7cfdb", ink: "#1a2230" },
};

/** Peana común: dice qué se ganó, quién y cuándo (las tres líneas de `engraving`). */
export function pedestal(
  [what, who, when]: readonly [string, string, string],
  { w = 1.9, d = 1.05, h = 0.44, tone = TONES.gold, trim }: { w?: number; d?: number; h?: number; tone?: Tone; trim?: MetalName } = {}
): { group: THREE.Group; top: number } {
  const g = new THREE.Group();
  const top = FLOOR + h;
  const block = new THREE.Mesh(
    slabGeometry(chamfer(w, d, 0.09), 0, h, 0.03),
    new THREE.MeshPhysicalMaterial({ color: "#0b0f18", metalness: 0.25, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 })
  );
  block.rotation.x = -Math.PI / 2;
  block.position.y = FLOOR;
  const edge = new THREE.Mesh(slabGeometry(chamfer(w - 0.1, d - 0.1, 0.07), 0, 0.03, 0.008), metal(trim ?? tone.kind));
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = top - 0.005;
  const lines: PlaqueLine[] = [
    { text: what, size: 1, track: 0.12, weight: 700 },
    { text: who, size: 1.5 },
    { text: when, size: 0.9, track: 0.08, weight: 600 },
  ];
  const plate = plaque(w * 0.8, h * 0.74, lines, { kind: tone.kind, z: 0.025, ...(tone.color ? { color: tone.color } : {}), ...(tone.ink ? { ink: tone.ink } : {}) });
  plate.position.set(0, FLOOR + h * 0.5, d / 2);
  g.add(block, edge, plate);
  return { group: g, top: top + 0.025 };
}

/** Balón: esfera y costuras (dos círculos máximos y dos laterales). */
export function ball(r: number, body: THREE.Material, seam: THREE.Material, width = 0.03): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 64, 48), body));
  const t = r * width;
  const ring = (radius: number, rot: [number, number, number], pos: [number, number, number] = [0, 0, 0]) => {
    const m = new THREE.Mesh(new THREE.TorusGeometry(radius, t, 10, 128), seam);
    m.rotation.set(...rot);
    m.position.set(...pos);
    g.add(m);
  };
  const o = r - t * 0.45;
  ring(o, [Math.PI / 2, 0, 0]);
  ring(o, [0, Math.PI / 2, 0]);
  const off = r * 0.6;
  const small = Math.sqrt(o * o - off * off);
  ring(small, [0, Math.PI / 2, 0], [off, 0, 0]);
  ring(small, [0, Math.PI / 2, 0], [-off, 0, 0]);
  return g;
}
