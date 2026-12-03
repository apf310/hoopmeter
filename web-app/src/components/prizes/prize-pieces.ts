// Las cinco piezas de los premios (Tarea 8.7, del prototipo aprobado el 25-nov; Tarea 8.15: fuera el Pulso y el Prisma,
// entra la cancha): cada una con su forma, y su dibujo sale de los resultados de quien la gana (`lib/prizes.ts` los
// normaliza): ninguna se repite. Peana con lo grabado. Propias: sin jugadores ni logos. Solo navegador (Three.js con
// import dinámico).
import * as THREE from "three";
import { chamfer, circle, DISPLAY, makeCanvas, metal, shadowed, slabGeometry, spaced, TAU, texture } from "@/components/cards/card-kit";
import {
  canchaLiga,
  dayShares,
  engraving,
  pieceSeed,
  seasonForm,
  STREAK_MAX_MARK,
  streakMarks,
  streakTargetOf,
  type Piece,
  type PieceId,
} from "@/lib/prizes";
import { ball, pedestal, rect, rng, TONES, type Tone } from "./prize-kit";

type Tick = (time: number, dt: number) => void;

/** Encuadre de todas las piezas: peana y pieza, con la cámara un poco alta. */
export const PIECE_VIEW = { height: 4.0, width: 3.2, eye: 0.75, look: 0.05 } as const;

const PLACE_TONE: Record<number, Tone> = { 1: TONES.gold, 2: TONES.silver, 3: TONES.bronze };

// ---------------------------------------------------------------- SEMANA · Parqué

function board(seed: number, light: boolean) {
  const r = rng(seed);
  const cw = 1024;
  const ch = 1340;
  const planks = 7;
  const pw = cw / planks;
  const lines = (ctx: CanvasRenderingContext2D, color: string) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = 11;
    const cx = cw / 2;
    ctx.strokeRect(46, 46, cw - 92, ch - 92);
    ctx.strokeRect(cx - 170, ch - 46 - 470, 340, 470);
    ctx.beginPath();
    ctx.arc(cx, ch - 46 - 470, 170, Math.PI, 0);
    ctx.stroke();
    ctx.setLineDash([26, 22]);
    ctx.beginPath();
    ctx.arc(cx, ch - 46 - 470, 170, 0, Math.PI);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(110, ch - 46);
    ctx.lineTo(110, ch - 330);
    ctx.bezierCurveTo(150, 300, cw - 150, 300, cw - 110, ch - 330);
    ctx.lineTo(cw - 110, ch - 46);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, ch - 300, 46, 0, TAU);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, 46, 150, 0, Math.PI);
    ctx.stroke();
  };
  const map = makeCanvas(cw, ch, (ctx) => {
    for (let k = 0; k < planks; k++) {
      let y = -r() * 300;
      while (y < ch) {
        const len = 320 + r() * 360;
        const l = light ? 46 + r() * 12 : 12 + r() * 7;
        ctx.fillStyle = light ? `hsl(${30 + r() * 5} ${48 + r() * 10}% ${l}%)` : `hsl(${16 + r() * 10} ${42 + r() * 14}% ${l}%)`;
        ctx.fillRect(k * pw, y, pw, len - 3);
        ctx.strokeStyle = light ? "#4a2607" : "#000";
        for (let i = 0; i < 12; i++) {
          ctx.globalAlpha = 0.1 + r() * 0.16;
          ctx.lineWidth = 0.8 + r() * 2.2;
          const x = k * pw + 6 + r() * (pw - 12);
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.bezierCurveTo(x + (r() - 0.5) * 34, y + len * 0.3, x + (r() - 0.5) * 34, y + len * 0.7, x + (r() - 0.5) * 18, y + len);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        y += len;
      }
    }
    lines(ctx, "#e7b653");
  });
  const mask = makeCanvas(cw, ch, (ctx) => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, cw, ch);
    lines(ctx, "#fff");
  });
  const rough = makeCanvas(cw, ch, (ctx) => {
    ctx.fillStyle = light ? "#777" : "#686868";
    ctx.fillRect(0, 0, cw, ch);
    lines(ctx, "#2c2c2c");
  });
  return { map: texture(map), metalness: texture(mask, false), roughness: texture(rough, false) };
}

function parque(p: Piece): THREE.Group {
  const league = p.league !== null;
  const pts = dayShares(p.data, 7);
  const g = new THREE.Group();
  const base = pedestal(engraving(p), { tone: league ? TONES.silver : TONES.gold });
  g.add(base.group);
  const w = 2.0;
  const h = 2.62;
  const cy = base.top + h / 2 - 0.04;
  const brass = metal(league ? "silver" : "gold");
  const tex = board(pieceSeed(p.id), league);
  const wood = new THREE.MeshPhysicalMaterial({ map: tex.map, metalnessMap: tex.metalness, metalness: 1, roughnessMap: tex.roughness, roughness: 1, clearcoat: 0.12, clearcoatRoughness: 0.3, envMapIntensity: 0.9 });
  const side = new THREE.MeshPhysicalMaterial({ color: league ? "#a0713c" : "#1a100a", roughness: 0.5, clearcoat: 0.4 });
  const pw = w / 7;
  pts.forEach((v, i) => {
    const d = 0.1 + 0.62 * Math.pow(v, 1.4);
    const geo = new THREE.BoxGeometry(pw - 0.012, h, d);
    const uv = geo.attributes.uv;
    for (let k = 16; k < 20; k++) uv.setX(k, (i + uv.getX(k)) / 7); // cara delantera
    const m = new THREE.Mesh(geo, [side, side, side, side, wood, side]);
    m.position.set(-w / 2 + pw * (i + 0.5), cy, -0.22 + d / 2);
    g.add(m);
    // Marca de los puntos del día, incrustada a su altura
    const mark = new THREE.Mesh(new THREE.BoxGeometry(pw - 0.07, 0.05, 0.03), brass);
    mark.position.set(m.position.x, cy - h / 2 + 0.28 + (h - 0.5) * v, -0.22 + d + 0.008);
    g.add(mark);
    const letter = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.2),
      new THREE.MeshBasicMaterial({
        map: texture(
          makeCanvas(128, 128, (ctx) => {
            ctx.fillStyle = league ? "#f8fafc" : "#f3cf6b";
            ctx.textAlign = "center";
            ctx.font = DISPLAY(800, 104);
            ctx.fillText("LMXJVSD"[i], 64, 100);
          })
        ),
        transparent: true,
        toneMapped: false,
      })
    );
    letter.position.set(m.position.x, cy - h / 2 + 0.24, -0.22 + d + 0.004);
    letter.userData.noShadow = true;
    g.add(letter);
  });
  const frameShape = new THREE.Shape(rect(w + 0.2, h + 0.18, 0.06));
  frameShape.holes.push(new THREE.Path(rect(w + 0.02, h + 0.02, 0.02).reverse()));
  const frame = new THREE.ExtrudeGeometry(frameShape, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.018, bevelOffset: -0.018, bevelSegments: 3 });
  frame.translate(0, cy, -0.3);
  g.add(new THREE.Mesh(frame, metal("dark", { color: league ? "#7f8896" : "#12151d", roughness: 0.32 })));
  return shadowed(g);
}

// ---------------------------------------------------------------- TEMPORADA · Espiral

/** Color de la cinta según el puesto: oro, plata o bronce, más vivo en las buenas rachas. */
const RIBBON: Record<number, (form: number, c: THREE.Color) => void> = {
  1: (f, c) => c.setHSL(0.088 + 0.03 * f, 0.82, 0.42 + 0.2 * f),
  2: (f, c) => c.setHSL(0.6, 0.1, 0.5 + 0.28 * f),
  3: (f, c) => c.setHSL(0.06, 0.62, 0.33 + 0.2 * f),
  // La de una liga con amigos (Tarea 8.15): acero azulado
  4: (f, c) => c.setHSL(0.58, 0.22, 0.42 + 0.26 * f),
};

function espiral(p: Piece): THREE.Group {
  // La de oro, con el balón dentro, es una sola al año: la del 1.º del general. La de una liga, de acero.
  const gold = p.place === 1 && p.league === null;
  const tone = p.league !== null ? TONES.steel : (PLACE_TONE[p.place] ?? TONES.gold);
  const trim = tone.kind;
  const g = new THREE.Group();
  const base = pedestal(engraving(p), { tone, w: 2.2, d: 1.5, h: 0.5 });
  g.add(base.group);
  const tier = new THREE.Mesh(slabGeometry(circle(0.62, 96), 0, 0.14, 0.03), new THREE.MeshPhysicalMaterial({ color: "#0b0f18", roughness: 0.25, metalness: 0.3, clearcoat: 1 }));
  tier.rotation.x = -Math.PI / 2;
  tier.position.y = base.top;
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.022, 12, 96), metal(trim));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = base.top + 0.15;
  g.add(tier, lip);
  const spin = new THREE.Group();
  // Un valor por día de la temporada; los días sin jugar, una muesca
  const raw = seasonForm(p.data);
  const form = (raw.length > 0 ? raw : Array.from({ length: 365 }, () => 0)).map((f) => (f > 0 ? f : 0.04));
  const days = form.length;
  const y0 = base.top + 0.18;
  const tall = 2.42;
  const N = days * 5;
  const turns = 6.5;
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  const paint = p.league !== null ? RIBBON[4] : (RIBBON[p.place] ?? RIBBON[1]);
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const d = Math.min(days - 1, Math.floor(t * days));
    const local = t * days - d;
    const step = local > 0.86 ? 0.55 : 1; // muesca entre un día y el siguiente
    const belly = Math.sin(Math.PI * Math.pow(t, 0.92));
    const inner = 0.07 + 0.44 * Math.pow(Math.max(0, belly), 1.25);
    const width = (0.07 + 0.42 * form[d] * (0.35 + 0.65 * belly)) * step + 0.03;
    const a = t * TAU * turns;
    const y = y0 + tall * t;
    const lift = 0.3 * width;
    const thick = 0.016;
    const ring: [number, number][] = [
      [inner, y - thick],
      [inner + width, y + lift - thick],
      [inner + width, y + lift + thick],
      [inner, y + thick],
    ];
    for (const [rad, yy] of ring) {
      pos.push(rad * Math.cos(a), yy, rad * Math.sin(a));
      paint(form[d], c);
      col.push(c.r, c.g, c.b);
    }
    if (i < N)
      for (let k = 0; k < 4; k++) {
        const pp = i * 4 + k;
        const q = i * 4 + ((k + 1) % 4);
        idx.push(pp, pp + 4, q, q, pp + 4, q + 4);
      }
  }
  const ribbon = new THREE.BufferGeometry();
  ribbon.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  ribbon.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  ribbon.setIndex(idx);
  const flat = ribbon.toNonIndexed();
  ribbon.dispose();
  flat.computeVertexNormals();
  spin.add(new THREE.Mesh(flat, new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 1, roughness: 0.2, clearcoat: 0.4, clearcoatRoughness: 0.1, side: THREE.DoubleSide, envMapIntensity: 1.15 })));
  g.add(spin);
  const stem = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 32), metal(trim));
  stem.position.y = y0 + 0.08;
  const tipBall = new THREE.Mesh(new THREE.SphereGeometry(0.055, 32, 24), metal(trim));
  tipBall.position.y = y0 + tall + 0.05;
  g.add(stem, tipBall);
  // La de oro lleva el balón dentro; las del podio, una esfera de su metal
  const core = gold
    ? ball(0.4, new THREE.MeshPhysicalMaterial({ color: "#f97316", roughness: 0.4, clearcoat: 0.5, clearcoatRoughness: 0.25, emissive: "#ff5a00", emissiveIntensity: 0.4 }), new THREE.MeshStandardMaterial({ color: "#1a0a02", roughness: 0.7 }), 0.03)
    : new THREE.Mesh(new THREE.SphereGeometry(0.3, 64, 48), metal(trim, { roughness: 0.15 }));
  core.rotation.set(0.35, 0.5, 0.15);
  core.position.y = y0 + tall * 0.47;
  g.add(core);
  if (gold) {
    const heart = new THREE.PointLight("#ff7a1a", 7, 2.2, 1.5);
    heart.position.y = y0 + tall * 0.47;
    g.add(heart);
  }
  shadowed(g);
  const tick: Tick = (_, dt) => {
    spin.rotation.y += dt * 0.25;
    core.rotation.y += dt * 0.35;
  };
  g.userData.tick = tick;
  return g;
}

// ---------------------------------------------------------------- CANCHA

// Los dioramas de las ligas (`public/ligas/{id}.svg`), ya dibujados en un lienzo: `loadPieceAssets` los carga antes de
// montar la pieza (así la foto y el vídeo nunca salen sin él)
const dioramas = new Map<string, HTMLCanvasElement>();

/** Lo que una pieza necesita descargar antes de montarse (la cancha, su diorama). */
export async function loadPieceAssets(p: Piece): Promise<void> {
  if (p.piece !== "cancha") return;
  const { id } = canchaLiga(p);
  if (dioramas.has(id)) return;
  const img = new Image();
  img.decoding = "async";
  img.src = `/ligas/${id}.svg`;
  await img.decode();
  dioramas.set(id, makeCanvas(1024, 1024, (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h)));
}

/** Tono de la peana según la liga: oro de MVP arriba, plata en All-Star y Profesional, bronce abajo. */
const canchaTone = (tier: number): Tone => (tier >= 5 ? TONES.gold : tier >= 3 ? TONES.silver : TONES.bronze);

function cancha(p: Piece): THREE.Group {
  const liga = canchaLiga(p);
  const tier = Math.max(1, Math.min(7, p.place));
  const phase = (pieceSeed(p.id) % 628) / 100;
  const g = new THREE.Group();
  const base = pedestal(engraving(p), { tone: canchaTone(tier) });
  g.add(base.group);
  const w = 2.0;
  const h = 2.5;
  const cy = base.top + h / 2 - 0.03;
  const pts = chamfer(w, h, 0.16);
  // Dentro del cristal: el brillo de la liga, el diorama flotando y su nombre
  const inner = new THREE.Group();
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 2.1),
    new THREE.MeshBasicMaterial({
      map: texture(
        makeCanvas(256, 256, (ctx, cw, ch) => {
          const grad = ctx.createRadialGradient(cw / 2, ch / 2, 0, cw / 2, ch / 2, cw / 2);
          grad.addColorStop(0, liga.color);
          grad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, cw, ch);
        })
      ),
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  glow.position.set(0, 0.18, -0.17);
  const art = dioramas.get(liga.id);
  const diorama = new THREE.Mesh(
    new THREE.PlaneGeometry(1.84, 1.84),
    new THREE.MeshBasicMaterial({ ...(art ? { map: texture(art) } : { color: liga.color, opacity: 0.25 }), transparent: true, depthWrite: false })
  );
  diorama.position.set(0, 0.2, -0.04);
  const name = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 0.36),
    new THREE.MeshBasicMaterial({
      map: texture(
        makeCanvas(1024, 216, (ctx, cw) => {
          ctx.fillStyle = liga.color;
          ctx.textAlign = "center";
          ctx.font = DISPLAY(800, 150);
          spaced(ctx, liga.name.toUpperCase(), cw / 2, 168, 10, "center");
        })
      ),
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    })
  );
  name.position.set(0, -0.93, -0.06);
  for (const m of [glow, diorama, name]) m.userData.noShadow = true;
  inner.add(glow, diorama, name);
  inner.position.y = cy;
  g.add(inner);
  // El bloque de cristal (con el fondo oscuro detrás para que el diorama se lea) y su canto de metal
  const back = new THREE.Mesh(slabGeometry(pts, -0.24, -0.19, 0.01), new THREE.MeshPhysicalMaterial({ color: "#05070c", roughness: 0.6, envMapIntensity: 0.1 }));
  back.position.y = cy;
  const glass = new THREE.Mesh(
    slabGeometry(pts, -0.19, 0.19, 0.06, 5),
    new THREE.MeshPhysicalMaterial({ color: "#0a0f18", metalness: 0, roughness: 0.04, transparent: true, opacity: 0.1, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.5, specularIntensity: 1, depthWrite: false })
  );
  glass.position.y = cy;
  glass.renderOrder = 4;
  glass.userData.noShadow = true;
  const rimShape = new THREE.Shape(chamfer(w + 0.1, h + 0.1, 0.18));
  rimShape.holes.push(new THREE.Path(chamfer(w - 0.01, h - 0.01, 0.15).reverse()));
  const rimGeo = new THREE.ExtrudeGeometry(rimShape, { depth: 0.28, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelOffset: -0.02, bevelSegments: 4 });
  rimGeo.translate(0, cy, -0.25);
  g.add(back, new THREE.Mesh(rimGeo, metal(canchaTone(tier).kind, { roughness: 0.22 })), glass);
  shadowed(g);
  for (const o of [glow, diorama, name]) o.traverse((m) => ((m.castShadow = false), (m.receiveShadow = false)));
  // El diorama flota dentro del cristal, como en el recorrido de las ligas
  const tick: Tick = (time) => {
    diorama.position.y = 0.2 + 0.035 * Math.sin(time * 1.4 + phase);
    glow.scale.setScalar(1 + 0.04 * Math.sin(time * 1.4 + phase));
  };
  g.userData.tick = tick;
  return g;
}

// ---------------------------------------------------------------- FUNDADOR

function tube(points: [number, number][], radius: number, mat: THREE.Material, closed = false): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), closed, "catmullrom", 0);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, points.length * 8, radius, 8, closed), mat);
}

const arc = (cx: number, cy: number, r: number, a0: number, a1: number, n = 28): [number, number][] =>
  Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos(a0 + ((a1 - a0) * i) / n), cy + r * Math.sin(a0 + ((a1 - a0) * i) / n)]);

/** Pista de baloncesto en tubos de luz (con su halo). */
function court(w: number, h: number, color: string, halo = false): THREE.Group {
  const g = new THREE.Group();
  if (!halo) g.add(court(w, h, color, true));
  const mat = halo
    ? new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 0.13, blending: THREE.AdditiveBlending, depthWrite: false })
    : new THREE.MeshBasicMaterial({ color, toneMapped: false });
  const x = w / 2;
  const y = h / 2;
  const t = halo ? 0.034 : 0.0075;
  const seg = (...pts: [number, number][]) => g.add(tube(pts, t, mat));
  seg([-x, -y], [x, -y], [x, y], [-x, y], [-x, -y]);
  seg([-x, 0], [x, 0]);
  g.add(tube(arc(0, 0, w * 0.15, 0, TAU), t, mat));
  for (const s of [-1, 1]) {
    const kw = w * 0.17;
    seg([-kw, s * y], [-kw, s * y * 0.58], [kw, s * y * 0.58], [kw, s * y]);
    g.add(tube(arc(0, s * y * 0.58, kw, 0, TAU), t, mat));
    g.add(
      tube(
        [
          [-w * 0.43, s * y],
          [-w * 0.43, s * y * 0.8],
          ...arc(0, s * y * 0.88, w * 0.46, s > 0 ? Math.PI * 1.06 : Math.PI * 0.94, s > 0 ? Math.PI * 1.94 : Math.PI * 0.06),
          [w * 0.43, s * y * 0.8],
          [w * 0.43, s * y],
        ],
        t,
        mat
      )
    );
    g.add(tube(arc(0, s * y * 0.87, 0.035, 0, TAU, 14), t * 0.8, mat));
  }
  return g;
}

function fundador(p: Piece): THREE.Group {
  const number = String(p.place).padStart(3, "0");
  const phase = (pieceSeed(p.id) % 628) / 100;
  const g = new THREE.Group();
  const base = pedestal(engraving(p), { tone: TONES.bronze });
  g.add(base.group);
  const w = 1.62;
  const h = 2.6;
  const cy = base.top + h / 2 - 0.03;
  const pts = chamfer(w, h, 0.13);
  // Cristal ahumado: la pista y el número van dentro del grosor
  const inner = new THREE.Group();
  const glow = court(1.12, 1.7, "#ff8a3c");
  glow.position.set(0, 0.28, -0.1);
  const ghost = court(1.12, 1.7, "#2dd4bf");
  ghost.position.set(0.045, 0.28, -0.17);
  const num = new THREE.Mesh(
    new THREE.PlaneGeometry(1.2, 0.5),
    new THREE.MeshBasicMaterial({
      map: texture(
        makeCanvas(768, 320, (ctx) => {
          ctx.fillStyle = "#fff";
          ctx.textAlign = "center";
          ctx.font = DISPLAY(800, 290);
          ctx.fillText(number, 384, 262);
        })
      ),
      color: "#ffd7b0",
      transparent: true,
      toneMapped: false,
      depthWrite: false,
    })
  );
  num.position.set(0, -0.92, -0.08);
  num.userData.noShadow = true;
  inner.add(glow, ghost, num);
  inner.position.y = cy;
  g.add(inner);
  const back = new THREE.Mesh(slabGeometry(pts, -0.26, -0.2, 0.01), new THREE.MeshPhysicalMaterial({ color: "#010204", roughness: 0.6, metalness: 0, envMapIntensity: 0.1 }));
  back.position.y = cy;
  const glass = new THREE.Mesh(
    slabGeometry(pts, -0.2, 0.2, 0.06, 5),
    new THREE.MeshPhysicalMaterial({ color: "#04070d", metalness: 0, roughness: 0.04, transparent: true, opacity: 0.32, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.9, specularIntensity: 1, depthWrite: false })
  );
  glass.position.y = cy;
  glass.renderOrder = 4;
  glass.userData.noShadow = true;
  const rimShape = new THREE.Shape(chamfer(w + 0.1, h + 0.1, 0.15));
  rimShape.holes.push(new THREE.Path(chamfer(w - 0.01, h - 0.01, 0.13).reverse()));
  const rimGeo = new THREE.ExtrudeGeometry(rimShape, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelOffset: -0.02, bevelSegments: 4 });
  rimGeo.translate(0, cy, -0.27);
  g.add(back, new THREE.Mesh(rimGeo, metal("bronze", { roughness: 0.22 })), glass);
  shadowed(g);
  for (const o of [glow, ghost]) o.traverse((m) => ((m.castShadow = false), (m.receiveShadow = false)));
  const tick: Tick = (time) => {
    ghost.position.x = 0.045 * Math.sin(time * 1.3 + phase);
  };
  g.userData.tick = tick;
  return g;
}

// ---------------------------------------------------------------- CONSTANCIA

let leatherBump: THREE.CanvasTexture | null = null;

function leatherMap(): THREE.CanvasTexture {
  const r = rng(11);
  const size = 1024;
  const bump = makeCanvas(size, size / 2, (ctx, w, h) => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    const d = 15;
    for (let y = 0, j = 0; y < h + d; y += d * 0.86, j++)
      for (let x = (j % 2) * (d / 2); x < w + d; x += d) {
        const px = x + (r() - 0.5) * 3;
        const py = y + (r() - 0.5) * 3;
        const grad = ctx.createRadialGradient(px, py, 0, px, py, d * 0.55);
        grad.addColorStop(0, "#fff");
        grad.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(px - d, py - d, d * 2, d * 2);
      }
  });
  const t = texture(bump, false);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}

function constancia(p: Piece): THREE.Group {
  const target = streakTargetOf(p);
  const full = target >= 100;
  const marks = streakMarks(p.data).slice(0, 100);
  const g = new THREE.Group();
  const base = pedestal(engraving(p), { tone: full ? TONES.gold : TONES.steel, w: 2.0, d: 1.5 });
  g.add(base.group);
  const R = 1.12;
  const cy = base.top + R + 0.16;
  // El mapa de relieve se clona: `dispose` libera las texturas de cada pieza
  leatherBump ??= leatherMap();
  const leather = new THREE.MeshPhysicalMaterial({ color: "#14161b", roughness: 0.55, bumpMap: leatherBump.clone(), bumpScale: 3.2, clearcoat: 0.25, clearcoatRoughness: 0.4 });
  const glowColor = full ? "#ffb12b" : "#ff6a13";
  const lava = new THREE.MeshBasicMaterial({ color: glowColor, toneMapped: false });
  const b = ball(R, leather, lava, 0.022);
  b.rotation.set(0.28, 0.55, 0.12);
  b.position.y = cy;
  g.add(b);
  const lamp = new THREE.PointLight("#ff6a13", full ? 10 : 6, 3, 1.7);
  lamp.position.set(0, base.top + 0.15, 0.9);
  g.add(lamp);
  // Corona de 100 marcas: encendidas, los días de la racha (más altas cuantos más retos; los del escudo, en azul)
  const crown = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.05, 16, 96), metal(full ? "gold" : "steel"));
  crown.rotation.x = Math.PI / 2;
  crown.scale.set(1.28, 0.92, 1);
  crown.position.y = base.top + 0.14;
  g.add(crown);
  const tickGeo = new THREE.BoxGeometry(0.022, 0.07, 0.07);
  const on = new THREE.InstancedMesh(tickGeo, new THREE.MeshBasicMaterial({ color: "#ff8a2b", toneMapped: false }), 100);
  const shield = new THREE.InstancedMesh(tickGeo, new THREE.MeshBasicMaterial({ color: "#7dd3fc", toneMapped: false }), 100);
  const off = new THREE.InstancedMesh(tickGeo, metal("dark", { color: "#39414f" }), 100);
  const M = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  let lit = 0;
  let saved = 0;
  let dark = 0;
  for (let i = 0; i < 100; i++) {
    const t = Math.PI / 2 + (i / 100) * TAU;
    Q.setFromEuler(new THREE.Euler(0, t, 0));
    const count = i < marks.length ? marks[i] : -1;
    const tall = count > 0 ? 0.7 + (0.9 * count) / STREAK_MAX_MARK : count === 0 ? 0.55 : 1;
    M.compose(new THREE.Vector3(Math.cos(t) * 0.93, base.top + 0.035 * tall, Math.sin(t) * 0.68), Q, new THREE.Vector3(1, tall, 1));
    if (count > 0) on.setMatrixAt(lit++, M);
    else if (count === 0) shield.setMatrixAt(saved++, M);
    else off.setMatrixAt(dark++, M);
  }
  on.count = lit;
  shield.count = saved;
  off.count = dark;
  g.add(on, shield, off);
  shadowed(g);
  const tick: Tick = (time, dt) => {
    b.rotation.y += dt * 0.12;
    const k = 0.82 + 0.18 * Math.sin(time * 2.1);
    lava.color.set(glowColor).multiplyScalar(k);
    lamp.intensity = (full ? 10 : 6) * k;
  };
  g.userData.tick = tick;
  return g;
}

// ----------------------------------------------------------------

const BUILDERS: Record<PieceId, (p: Piece) => THREE.Group> = { parque, espiral, cancha, fundador, constancia };

/** Monta la pieza (las fuentes de Barlow tienen que estar cargadas: `loadCardFonts`; y lo suyo, `loadPieceAssets`). */
export function buildPiece(p: Piece): THREE.Group {
  return BUILDERS[p.piece](p);
}

/** Lo que se mueve solo en cada pieza (la cinta gira, el balón respira…). */
export const tickOf = (object: THREE.Object3D): Tick | undefined => object.userData.tick as Tick | undefined;
