// Dioramas de las 8 ligas del Reto (Tarea 8.13): islas flotantes isométricas con su cancha, en SVG propio y sin
// dependencias. Uso (desde web-app/): `npm run ligas` → `public/ligas/{id}.svg`.
//
// Cada archivo es independiente (sus degradados y filtros van dentro) y se pinta con <img>. Son los dioramas aprobados
// en el prototipo del 2-dic, pulidos: luz desde arriba a la izquierda, sombras de contacto en el suelo, brillo en los
// bordes, roca con degradado y vetas, hierba que cuelga del borde, raíces y piedras flotando debajo. Cuando estén las
// imágenes definitivas (generadas con los prompts del prototipo), basta con poner un archivo con el mismo nombre.
// Nunca logos de la NBA ni de equipos, ni texto.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "ligas");
const VIEWBOX = "8 0 184 184";

// ---------------------------------------------------------------------------------------------------------
// Proyección isométrica: la isla es un cuadrado de 12 × 12; z hacia arriba

const SC = 6.6;
const OX = 100;
const OY = 46;
const PJ = (x, y, z = 0) => [OX + (x - y) * 0.866 * SC, OY + (x + y) * 0.5 * SC - z * SC];
const r1 = (v) => Math.round(v * 10) / 10;
const pp = (a) => a.map((p) => { const q = PJ(p[0], p[1], p[2] || 0); return `${r1(q[0])},${r1(q[1])}`; }).join(" ");
const poly = (a, fill, ex = "") => `<polygon points="${pp(a)}" fill="${fill}"${ex}/>`;
const spoly = (a, fill, ex = "") => `<polygon points="${a.map((p) => `${r1(p[0])},${r1(p[1])}`).join(" ")}" fill="${fill}"${ex}/>`;

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shade(hex, f) {
  if (!hex.startsWith("#")) return hex;
  const n = parseInt(hex.slice(1), 16);
  let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  if (f < 1) { r *= f; g *= f; b *= f; } else { const t = f - 1; r += (255 - r) * t; g += (255 - g) * t; b += (255 - b) * t; }
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

/** Caja con sus tres caras visibles: arriba (luz), izquierda (media) y derecha (sombra). */
function box(x, y, z, w, d, h, c, o = {}) {
  const top = [[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]];
  const fx = [[x + w, y, z], [x + w, y + d, z], [x + w, y + d, z + h], [x + w, y, z + h]];
  const fy = [[x, y + d, z], [x + w, y + d, z], [x + w, y + d, z + h], [x, y + d, z + h]];
  const op = o.op != null ? ` opacity="${o.op}"` : "";
  const edge = o.edge === false ? "" : `<polyline points="${pp([[x, y + d, z + h], [x + w, y + d, z + h], [x + w, y, z + h]])}" fill="none" stroke="${shade(c.startsWith("#") ? c : "#ffffff", 1.35)}" stroke-width=".45" opacity=".55"/>`;
  return `<g${op}>${poly(fy, o.cy || shade(c, 0.82))}${poly(fx, o.cx || shade(c, 0.62))}${poly(top, o.ct || shade(c, 1.08))}${edge}</g>`;
}

const it = (k, s) => ({ k, s });
const B = (x, y, z, w, d, h, c, o) => it(x + w / 2 + y + d / 2 + z * 0.01, box(x, y, z, w, d, h, c, o));
const circ = (x, y, z, r, fill, ex = "") => { const [cx, cy] = PJ(x, y, z); return `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r}" fill="${fill}"${ex}/>`; };
const isoG = (z, inner, ex = "") => `<g transform="matrix(${(0.866 * SC).toFixed(3)} ${(0.5 * SC).toFixed(3)} ${(-0.866 * SC).toFixed(3)} ${(0.5 * SC).toFixed(3)} ${OX} ${r1(OY - z * SC)})"${ex}>${inner}</g>`;
/** Sombra de contacto en el suelo (en el plano de la isla). */
const shadowOn = (x, y, rx, ry, op = 0.35, z = 0) => isoG(z, `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="#000" opacity="${op}" filter="url(#soft)"/>`);
const person = (x, y, z, shirt, skin = "#e0ac69") => {
  const [cx, cy] = PJ(x, y, z);
  return `<ellipse cx="${r1(cx)}" cy="${r1(cy - 1.6)}" rx="2" ry="2.1" fill="${shirt}"/><ellipse cx="${r1(cx - 0.5)}" cy="${r1(cy - 2.2)}" rx=".9" ry="1" fill="#fff" opacity=".18"/><circle cx="${r1(cx)}" cy="${r1(cy - 4.6)}" r="1.45" fill="${skin}"/>`;
};
const SKINS = ["#f1c27d", "#e0ac69", "#c68642", "#8d5524", "#ffdbac"];

function star(cx, cy, r, fill, ex = "") {
  let d = "";
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r; d += `${i ? "L" : "M"}${r1(cx + rr * Math.cos(a))} ${r1(cy + rr * Math.sin(a))}`; }
  return `<path d="${d}Z" fill="${fill}"${ex}/>`;
}
const sparkle = (cx, cy, r, fill = "#fff") =>
  `<path d="M${r1(cx)} ${r1(cy - r)}L${r1(cx + r * 0.22)} ${r1(cy - r * 0.22)}L${r1(cx + r)} ${r1(cy)}L${r1(cx + r * 0.22)} ${r1(cy + r * 0.22)}L${r1(cx)} ${r1(cy + r)}L${r1(cx - r * 0.22)} ${r1(cy + r * 0.22)}L${r1(cx - r)} ${r1(cy)}L${r1(cx - r * 0.22)} ${r1(cy - r * 0.22)}Z" fill="${fill}"/>`;
const cloud = (cx, cy, s, fill = "#f8fafc") =>
  `<g><ellipse cx="${cx}" cy="${cy + 3.5 * s}" rx="${16 * s}" ry="${4.5 * s}" fill="${shade(fill, 0.84)}"/><circle cx="${cx - 8 * s}" cy="${cy}" r="${6 * s}" fill="${fill}"/><circle cx="${cx}" cy="${cy - 3 * s}" r="${8 * s}" fill="${fill}"/><circle cx="${cx + 9 * s}" cy="${cy + 0.5 * s}" r="${6 * s}" fill="${fill}"/><circle cx="${cx - 2 * s}" cy="${cy - 5 * s}" r="${3.5 * s}" fill="#fff" opacity=".7"/></g>`;

function peak(xc, yc, r, h, rock) {
  const a = [xc, yc, h];
  const fx = [[xc + r, yc - r, 0], [xc + r, yc + r, 0], a];
  const fy = [[xc - r, yc + r, 0], [xc + r, yc + r, 0], a];
  const lerp = (p, t) => [p[0] + (a[0] - p[0]) * t, p[1] + (a[1] - p[1]) * t, p[2] + (a[2] - p[2]) * t];
  const capX = [lerp(fx[0], 0.6), lerp([xc + r, yc, 0], 0.5), lerp(fx[1], 0.6), a];
  const capY = [lerp(fy[0], 0.6), lerp([xc, yc + r, 0], 0.5), lerp(fy[1], 0.6), a];
  return it(xc + yc + 0.2, poly(fy, shade(rock, 0.95)) + poly(fx, shade(rock, 0.68)) + poly(capY, "#f8fafc") + poly(capX, "#c7d2e0"));
}

// ---------------------------------------------------------------------------------------------------------
// La isla: tierra, roca con degradado, hierba que cuelga, raíces y piedras flotando

function island(o) {
  const r = rng(o.seed || 3);
  const band = 1.35;
  const tip = PJ(6.4, 6.4, -11.5);
  const B0 = PJ(12, 12, -band), A0 = PJ(0, 12, -band), C0 = PJ(12, 0, -band);
  const jag = (from, to, n, amp) => {
    const out = [];
    for (let i = 1; i < n; i++) { const t = i / n; out.push([from[0] + (to[0] - from[0]) * t + (r() - 0.5) * amp, from[1] + (to[1] - from[1]) * t + (r() - 0.4) * amp]); }
    return out;
  };
  const ridge = jag(B0, tip, 4, 3);
  const leftEdge = jag(tip, A0, 7, 7);
  const rightEdge = jag(C0, tip, 7, 7);
  const L = [PJ(0, 12, 0), PJ(12, 12, 0), B0, ...ridge, tip, ...leftEdge, A0];
  const R = [PJ(12, 12, 0), PJ(12, 0, 0), C0, ...rightEdge, tip, ...[...ridge].reverse(), B0];

  let s = "";
  // Sombra lejana de la isla (da sensación de flotar)
  s += `<ellipse cx="${r1(tip[0])}" cy="${r1(tip[1] + 9)}" rx="34" ry="5" fill="#000" opacity=".22" filter="url(#blur)"/>`;
  s += spoly(L, "url(#rockL)") + spoly(R, "url(#rockR)");
  // Estratos: líneas paralelas al borde, más oscuras hacia abajo
  for (let k = 1; k <= 4; k++) {
    const t = k / 5.2;
    const a = [A0[0] + (tip[0] - A0[0]) * t * 0.55, A0[1] + (tip[1] - A0[1]) * t * 0.55];
    const b = [B0[0] + (tip[0] - B0[0]) * t, B0[1] + (tip[1] - B0[1]) * t];
    const c = [C0[0] + (tip[0] - C0[0]) * t * 0.55, C0[1] + (tip[1] - C0[1]) * t * 0.55];
    const wob = () => (r() - 0.5) * 2.2;
    s += `<path d="M${r1(a[0])} ${r1(a[1] + wob())}Q${r1((a[0] + b[0]) / 2)} ${r1((a[1] + b[1]) / 2 + 3 + wob())} ${r1(b[0])} ${r1(b[1])}" fill="none" stroke="${shade(o.rockL, 0.72)}" stroke-width=".8" opacity=".55" stroke-linecap="round"/>`;
    s += `<path d="M${r1(b[0])} ${r1(b[1])}Q${r1((b[0] + c[0]) / 2)} ${r1((b[1] + c[1]) / 2 + 3 + wob())} ${r1(c[0])} ${r1(c[1] + wob())}" fill="none" stroke="${shade(o.rockR, 0.7)}" stroke-width=".8" opacity=".55" stroke-linecap="round"/>`;
  }
  // Piedras incrustadas
  for (let k = 0; k < 4; k++) {
    const left = k % 2 === 0;
    const u = 0.15 + r() * 0.7, t = 0.15 + r() * 0.5;
    const base = left ? [A0[0] + (B0[0] - A0[0]) * u, A0[1] + (B0[1] - A0[1]) * u] : [C0[0] + (B0[0] - C0[0]) * u, C0[1] + (B0[1] - C0[1]) * u];
    const p = [base[0] + (tip[0] - base[0]) * t, base[1] + (tip[1] - base[1]) * t + 3];
    const w = 1.6 + r() * 1.6;
    const col = left ? shade(o.rockL, 1.12) : shade(o.rockR, 1.12);
    s += spoly([[p[0] - w, p[1]], [p[0] - w * 0.3, p[1] - w * 0.7], [p[0] + w * 0.7, p[1] - w * 0.45], [p[0] + w, p[1] + w * 0.3], [p[0], p[1] + w * 0.6]], col, ` opacity=".45"`);
  }
  if (o.snow) {
    s += spoly([PJ(0, 12, -band), PJ(12, 12, -band), ridge[0], [ridge[0][0] - 22, ridge[0][1] - 3], leftEdge[leftEdge.length - 2] || A0], "#e8eef6", ' opacity=".6"');
    s += spoly([PJ(12, 12, -band), PJ(12, 0, -band), rightEdge[0], [rightEdge[0][0] - 14, rightEdge[0][1] + 6], ridge[0]], "#dbe4ef", ' opacity=".45"');
  }
  // Raíces que cuelgan
  if (o.roots !== false) {
    for (let k = 0; k < 5; k++) {
      const left = k % 2 === 1;
      const u = 0.12 + r() * 0.76;
      const p = left ? [A0[0] + (B0[0] - A0[0]) * u, A0[1] + (B0[1] - A0[1]) * u] : [C0[0] + (B0[0] - C0[0]) * u, C0[1] + (B0[1] - C0[1]) * u];
      const len = 5 + r() * 9;
      s += `<path d="M${r1(p[0])} ${r1(p[1])}q${r1((r() - 0.5) * 5)} ${r1(len * 0.5)} ${r1((r() - 0.5) * 3)} ${r1(len)}" fill="none" stroke="${o.root ?? shade(o.soil, 0.7)}" stroke-width=".7" stroke-linecap="round" opacity=".8"/>`;
    }
  }
  // Tierra y borde de arriba
  s += poly([[0, 12, 0], [12, 12, 0], [12, 12, -band], [0, 12, -band]], o.soil) + poly([[12, 12, 0], [12, 0, 0], [12, 0, -band], [12, 12, -band]], shade(o.soil, 0.74));
  s += poly([[0, 12, 0], [12, 12, 0], [12, 12, -0.45], [0, 12, -0.45]], o.lip) + poly([[12, 12, 0], [12, 0, 0], [12, 0, -0.45], [12, 12, -0.45]], shade(o.lip, 0.76));
  // Hierba (o lo que sea el borde) que cuelga en dientes
  if (o.fringe) {
    const teeth = (from, to, col) => {
      let d = "";
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const x = from[0] + (to[0] - from[0]) * t, y = from[1] + (to[1] - from[1]) * t;
        const drop = i % 2 ? 1.1 + r() * 1.6 : 0.2;
        d += `${i ? "L" : "M"}${r1(x)} ${r1(y + drop)}`;
      }
      return `<path d="${d}L${r1(to[0])} ${r1(to[1] - 1.2)}L${r1(from[0])} ${r1(from[1] - 1.2)}Z" fill="${col}"/>`;
    };
    s += teeth(PJ(0, 12, -0.45), PJ(12, 12, -0.45), o.fringe) + teeth(PJ(12, 12, -0.45), PJ(12, 0, -0.45), shade(o.fringe, 0.78));
  }
  s += poly([[0, 0], [12, 0], [12, 12], [0, 12]], o.top);
  // Brillo de los bordes de delante (luz de contorno)
  s += `<polyline points="${pp([[0, 12, 0], [12, 12, 0], [12, 0, 0]])}" fill="none" stroke="#fff" stroke-width=".7" opacity=".28"/>`;
  // Piedras flotando debajo
  const pebble = (x, y, w, col) => spoly([[x - w, y], [x - w * 0.2, y - w * 0.55], [x + w * 0.8, y - w * 0.3], [x + w, y + w * 0.35], [x - w * 0.1, y + w * 0.8]], col);
  s += pebble(tip[0] - 26, tip[1] - 8, 3, shade(o.rockR, 0.95)) + pebble(tip[0] + 24, tip[1] - 3, 2.3, shade(o.rockL, 0.9)) + pebble(tip[0] + 6, tip[1] + 9, 1.6, shade(o.rockR, 0.85));
  return s;
}

// ---------------------------------------------------------------------------------------------------------
// La cancha (en el plano del suelo) y las canastas

function court(o) {
  const L = o.line, w = o.lw || 0.12;
  const st = `fill="none" stroke="${L}" stroke-width="${w}" stroke-linejoin="round"`;
  let s = "";
  if (o.apron) s += `<rect x="0.55" y="2.75" width="10.9" height="6.5" fill="${o.apron}"/>`;
  s += `<rect x="1" y="3.3" width="10" height="5.4" fill="${o.surface}"/>`;
  if (o.planks) { let d = ""; for (let y = 3.7; y < 8.7; y += 0.42) d += `M1 ${y.toFixed(2)}H11`; s += `<path d="${d}" stroke="${o.planks}" stroke-width=".035"/>`; }
  s += `<rect x="1" y="5.12" width="2.09" height="1.76" fill="${o.paint}"/><rect x="8.91" y="5.12" width="2.09" height="1.76" fill="${o.paint}"/>`;
  if (o.centerFill) s += `<circle cx="6" cy="6" r="${o.centerR || 0.65}" fill="${o.centerFill}"/>`;
  let lines = `<path d="M1 3.3H11V8.7H1ZM6 3.3V8.7M1 5.12H3.09V6.88H1M11 5.12H8.91V6.88H11M1 3.63H2.64A2.6 2.6 0 0 1 2.64 8.37H1M11 3.63H9.36A2.6 2.6 0 0 0 9.36 8.37H11" ${st}/>`;
  lines += `<circle cx="6" cy="6" r="0.65" ${st}/><circle cx="3.09" cy="6" r="0.62" ${st}/><circle cx="8.91" cy="6" r="0.62" ${st}/>`;
  s += o.glow ? `<g filter="url(#neon)">${lines}</g>` : lines;
  if (o.extra) s += o.extra;
  // Brillo del parqué (reflejo suave de la luz de arriba)
  if (o.gloss !== false) s += `<rect x="1" y="3.3" width="10" height="5.4" fill="url(#gloss)"/>`;
  return isoG(o.z || 0, s);
}

function hoops(o) {
  const z = o.z || 0, out = [];
  const rim = (x) => {
    const [cx, cy] = PJ(x, 6, z + 2.12);
    const rx = 1.2247 * SC * 0.24, ry = 0.707 * SC * 0.24;
    let net = "";
    if (o.net) for (let i = 0; i < 5; i++) { const t = -1 + i * 0.5; net += `<line x1="${r1(cx + t * rx)}" y1="${r1(cy)}" x2="${r1(cx + t * rx * 0.55)}" y2="${r1(cy + 4.2)}" stroke="${o.net}" stroke-width=".55"/>`; }
    if (o.net) net += `<path d="M${r1(cx - rx * 0.8)} ${r1(cy + 2)}Q${r1(cx)} ${r1(cy + 3.2)} ${r1(cx + rx * 0.8)} ${r1(cy + 2)}" fill="none" stroke="${o.net}" stroke-width=".45"/>`;
    return net + `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="none" stroke="${o.rim}" stroke-width="1.25"/>`;
  };
  // Sombras de los postes y de los tableros en el suelo
  out.push(it(-50, shadowOn(0.75, 6.4, 0.9, 0.5, 0.4, z) + shadowOn(11.35, 6.4, 0.9, 0.5, 0.4, z) + shadowOn(2.6, 6.6, 1.2, 0.35, 0.18, z) + shadowOn(9.4, 6.6, 1.2, 0.35, 0.18, z)));
  if (o.base) out.push(B(0.05, 5.45, z, 0.8, 1.1, 0.55, o.base), B(11.15, 5.45, z, 0.8, 1.1, 0.55, o.base));
  out.push(B(0.55, 5.82, z, 0.3, 0.36, 2.75, o.pole));
  out.push(B(0.7, 5.91, z + 2.48, 0.6, 0.18, 0.16, o.pole));
  out.push(it(7.3, box(1.22, 5.25, z + 1.95, 0.1, 1.5, 0.95, o.board, { op: o.boardOp, edge: false }) + (o.boardMark ? poly([[1.32, 5.75, z + 2.15], [1.32, 6.25, z + 2.15], [1.32, 6.25, z + 2.5], [1.32, 5.75, z + 2.5]], "none", ` stroke="${o.boardMark}" stroke-width=".5"`) : "")));
  out.push(it(7.7, rim(1.6)));
  out.push(B(11.15, 5.82, z, 0.3, 0.36, 2.75, o.pole));
  out.push(B(10.7, 5.91, z + 2.48, 0.6, 0.18, 0.16, o.pole));
  out.push(it(16.4, rim(10.4)));
  out.push(it(16.75, box(10.68, 5.25, z + 1.95, 0.1, 1.5, 0.95, o.board, { op: o.boardOp, edge: false })));
  return out;
}

// ---------------------------------------------------------------------------------------------------------
// Las 8 ligas

const ARENA = {
  barrio() {
    const I = [];
    const cracks = `<path d="M7.2 4.1l.5 .8-.3 .9.6 .7M3.8 7.6l.7-.2.4.6M9.6 7.9l-.6.5.2.6M5.2 3.6l.3.5-.4.4" fill="none" stroke="#0f172a" stroke-width=".05" opacity=".7"/>`;
    const floor =
      isoG(0, `<rect x="9.2" y="0" width="2.8" height="2.4" fill="#4d7c0f"/><rect x="0" y="10.2" width="2" height="1.8" fill="#4d7c0f"/><ellipse cx="1.5" cy="1.5" rx="2.6" ry="2.6" fill="url(#pool)"/><path d="M.6 9.6h1.2M.6 10.0h.8" stroke="#facc15" stroke-width=".08" opacity=".7"/>`) +
      court({ surface: "#235e78", paint: "#d9573a", line: "#f1f5f9", lw: 0.1, extra: cracks, centerFill: "#d9573a" });
    for (let x = 0.3; x < 11.6; x += 2.85) {
      const x1 = Math.min(x + 2.85, 11.7);
      I.push(it(x + 0.3, poly([[x, 0.3, 0], [x1, 0.3, 0], [x1, 0.3, 2.1], [x, 0.3, 2.1]], "url(#mesh)", ' stroke="#94a3b8" stroke-width=".5"') + box(x, 0.25, 0, 0.12, 0.12, 2.25, "#94a3b8")));
    }
    for (let y = 0.3; y < 11.6; y += 2.85) {
      const y1 = Math.min(y + 2.85, 11.7);
      I.push(it(y + 0.25, poly([[0.3, y, 0], [0.3, y1, 0], [0.3, y1, 2.1], [0.3, y, 2.1]], "url(#mesh)", ' stroke="#94a3b8" stroke-width=".5"') + box(0.25, y, 0, 0.12, 0.12, 2.25, "#94a3b8")));
    }
    // Grafitis
    I.push(it(2.2, poly([[2, 0.32, 0.35], [3.2, 0.32, 0.2], [4.7, 0.32, 0.45], [4.5, 0.32, 1.45], [3.2, 0.32, 1.7], [2.1, 0.32, 1.3]], "#ec4899") + poly([[2.5, 0.33, 0.7], [4.2, 0.33, 0.8], [4.1, 0.33, 1.1], [2.6, 0.33, 1.05]], "#facc15") + poly([[2.8, 0.34, 0.85], [3.8, 0.34, 0.9], [3.8, 0.34, 0.97], [2.8, 0.34, 0.92]], "#1e1b4b")));
    I.push(it(5.9, poly([[6.2, 0.32, 0.4], [8.7, 0.32, 0.3], [8.8, 0.32, 1.5], [6.3, 0.32, 1.6]], "#22d3ee") + poly([[6.6, 0.33, 0.75], [8.3, 0.33, 0.7], [8.3, 0.33, 1.15], [6.7, 0.33, 1.2]], "#1e1b4b") + poly([[9.2, 0.32, 0.5], [10.6, 0.32, 0.6], [10.4, 0.32, 1.3], [9.3, 0.32, 1.2]], "#f97316")));
    I.push(it(3.9, poly([[0.32, 3, 0.3], [0.32, 5.3, 0.4], [0.32, 5.2, 1.5], [0.32, 3.1, 1.4]], "#a3e635") + poly([[0.33, 3.4, 0.7], [0.33, 4.9, 0.75], [0.33, 4.9, 1.05], [0.33, 3.4, 1.0]], "#7c3aed")));
    I.push(it(8.4, poly([[0.32, 7.6, 0.3], [0.32, 9.9, 0.25], [0.32, 9.8, 1.45], [0.32, 7.7, 1.6]], "#fb923c") + poly([[0.33, 8.0, 0.6], [0.33, 9.4, 0.62], [0.33, 9.4, 0.85], [0.33, 8.0, 0.83]], "#fef08a")));
    // Farola encendida
    I.push(it(-40, shadowOn(1.4, 1.4, 0.4, 0.4, 0.4)), B(1.3, 1.3, 0, 0.2, 0.2, 4.3, "#475569"), it(2.9, box(1.1, 1.1, 4.3, 0.6, 0.6, 0.22, "#1f2937") + circ(1.4, 1.4, 4.15, 14, "url(#lamp)")));
    // Árbol
    I.push(it(-40, shadowOn(11.1, 1.1, 1.2, 1.0, 0.35)));
    I.push(it(12.6, box(10.95, 0.85, 0, 0.3, 0.3, 1.5, "#78350f") + circ(10.7, 1.4, 1.9, 7, "#22c55e") + circ(11.4, 0.8, 1.9, 6.5, "#15803d") + circ(11.1, 1.0, 2.5, 8.5, "#16a34a") + circ(10.85, 0.8, 2.75, 4, "#4ade80", ' opacity=".55"')));
    // Banco, boca de riego, radio y balón
    I.push(it(-40, shadowOn(4.15, 10.75, 1.4, 0.45, 0.35)));
    I.push(B(3.1, 10.45, 0, 0.15, 0.45, 0.35, "#374151"), B(5.0, 10.45, 0, 0.15, 0.45, 0.35, "#374151"), B(3, 10.4, 0.35, 2.3, 0.55, 0.12, "#b45309"), B(3, 10.95, 0.35, 2.3, 0.1, 0.6, "#92400e"));
    I.push(it(21.3, shadowOn(10.62, 10.62, 0.4, 0.4, 0.4) + box(10.45, 10.45, 0, 0.35, 0.35, 0.55, "#dc2626") + circ(10.62, 10.62, 0.62, 1.7, "#ef4444")));
    I.push(it(12.1, box(1.5, 10.3, 0, 0.85, 0.35, 0.45, "#111827") + circ(1.75, 10.65, 0.22, 1.1, "#475569") + circ(2.1, 10.65, 0.22, 1.1, "#475569")));
    I.push(it(14.6, shadowOn(7.2, 7.4, 0.3, 0.3, 0.45) + circ(7.2, 7.4, 0.24, 1.9, "url(#ball)") + `<path d="M${r1(PJ(7.2, 7.4, 0.24)[0] - 1.9)} ${r1(PJ(7.2, 7.4, 0.24)[1])}h3.8" stroke="#7c2d12" stroke-width=".35"/>`));
    I.push(...hoops({ pole: "#9a6b4a", board: "#f8fafc", rim: "#ea580c", net: "#cbd5e1", boardMark: "#dc2626" }));
    return { isl: { top: "#3b4250", lip: "#57534e", soil: "#7c5a3c", rockL: "#7a6a5c", rockR: "#574a3f", fringe: "#4d7c0f", seed: 11 }, floor, items: I };
  },

  amateur() {
    const I = [];
    const floor =
      isoG(0, (() => { let d = ""; for (let y = 0.45; y < 12; y += 0.45) d += `M0 ${y.toFixed(2)}H12`; return `<path d="${d}" stroke="rgba(0,0,0,.12)" stroke-width=".035"/>`; })()) +
      court({ surface: "#d9a066", paint: "#2f855a", line: "rgba(255,255,255,.78)", lw: 0.1, planks: "rgba(0,0,0,.09)", centerFill: "#2f855a" });
    I.push(it(-1, box(0, 0, 0, 12, 0.35, 3.4, "#e2e8f0") + poly([[0, 0.35, 0], [12, 0.35, 0], [12, 0.35, 1.1], [0, 0.35, 1.1]], "#2f855a")));
    I.push(it(-0.9, box(0, 0.35, 0, 0.35, 11.65, 3.4, "#cbd5e1") + poly([[0.35, 0.35, 0], [0.35, 12, 0], [0.35, 12, 1.1], [0.35, 0.35, 1.1]], "#276749")));
    // Ventanas altas con luz que entra
    let win = "";
    [1.4, 4.1, 6.8, 9.5].forEach((x) => {
      win += poly([[x, 0.36, 2.1], [x + 1.6, 0.36, 2.1], [x + 1.6, 0.36, 3.0], [x, 0.36, 3.0]], "#bfdbfe", ' stroke="#94a3b8" stroke-width=".5"') + poly([[x + 0.78, 0.37, 2.1], [x + 0.82, 0.37, 2.1], [x + 0.82, 0.37, 3.0], [x + 0.78, 0.37, 3.0]], "#94a3b8");
    });
    I.push(it(-0.8, win));
    I.push(it(-0.7, isoG(0, `<path d="M1.4 .4L3 .4 4.4 4.4 2.8 4.4ZM6.8 .4L8.4 .4 9.8 4.4 8.2 4.4Z" fill="#fef9c3" opacity=".16"/>`)));
    // Marcador de números que se giran
    I.push(it(-0.5, box(0.35, 3.6, 2.0, 0.18, 3.0, 1.0, "#111827") + poly([[0.54, 4.0, 2.25], [0.54, 4.9, 2.25], [0.54, 4.9, 2.8], [0.54, 4.0, 2.8]], "#f59e0b") + poly([[0.54, 5.6, 2.25], [0.54, 6.5, 2.25], [0.54, 6.5, 2.8], [0.54, 5.6, 2.8]], "#f59e0b") + poly([[0.55, 4.45, 2.25], [0.55, 4.48, 2.25], [0.55, 4.48, 2.8], [0.55, 4.45, 2.8]], "#111827") + poly([[0.55, 6.05, 2.25], [0.55, 6.08, 2.25], [0.55, 6.08, 2.8], [0.55, 6.05, 2.8]], "#111827")));
    // Gradas de madera con algunos padres y amigos
    I.push(it(-40, shadowOn(6, 2.4, 3.9, 0.35, 0.3)));
    [[0.4, 1.3], [1.0, 0.85], [1.65, 0.42]].forEach(([y, h], k) => {
      I.push(it(0.5 + k * 0.6, box(2.2, y, 0, 7.6, 0.62, h, "#a16207")));
      const r = rng(20 + k);
      let ppl = "";
      for (let x = 2.6; x < 9.6; x += 0.9) if (r() > 0.55) ppl += person(x, y + 0.31, h, ["#1d4ed8", "#dc2626", "#f8fafc", "#16a34a"][(r() * 4) | 0], SKINS[(r() * 5) | 0]);
      I.push(it(0.55 + k * 0.6 + 0.01, ppl));
    });
    I.push(it(12.3, shadowOn(11.05, 1.25, 0.45, 0.45, 0.35) + box(10.8, 1.0, 0, 0.5, 0.5, 0.7, "#e5e7eb") + `<ellipse cx="${r1(PJ(11.05, 1.25, 1.05)[0])}" cy="${r1(PJ(11.05, 1.25, 1.05)[1])}" rx="2.2" ry="2.8" fill="#60a5fa" opacity=".9"/><ellipse cx="${r1(PJ(11.05, 1.25, 1.05)[0] - 0.7)}" cy="${r1(PJ(11.05, 1.25, 1.05)[1] - 0.8)}" rx=".6" ry="1.2" fill="#fff" opacity=".5"/>`));
    I.push(it(20.8, shadowOn(10.75, 10.5, 0.8, 0.45, 0.35) + box(10.2, 10.2, 0, 1.1, 0.6, 0.12, "#64748b") + circ(10.5, 10.5, 0.42, 1.8, "url(#ball)") + circ(10.9, 10.5, 0.42, 1.8, "url(#ball)") + circ(10.7, 10.6, 0.78, 1.8, "url(#ball)")));
    I.push(it(-40, shadowOn(2.4, 10.6, 1.3, 0.45, 0.3)));
    I.push(B(1.4, 10.3, 0, 0.9, 0.5, 0.45, "#dc2626"), B(2.6, 10.5, 0, 0.8, 0.45, 0.4, "#1d4ed8"));
    I.push(...hoops({ pole: "#475569", board: "#f8fafc", rim: "#ea580c", net: "#f8fafc", boardMark: "#2f855a" }));
    return { isl: { top: "#b98552", lip: "#a8a29e", soil: "#8b6b4a", rockL: "#7c6f62", rockR: "#5b5047", fringe: "#65a30d", seed: 4 }, floor, items: I };
  },

  universidad() {
    const I = [];
    const floor = court({ apron: "#991b1b", surface: "#ebc189", paint: "#b91c1c", line: "#fff", planks: "rgba(120,70,20,.12)", centerFill: "#b91c1c", centerR: 1.0, extra: `<circle cx="6" cy="6" r="1.0" fill="none" stroke="#fff" stroke-width=".12"/><circle cx="6" cy="6" r=".45" fill="#fbbf24"/>` });
    const bricks = (axis) => {
      let s = "";
      for (let z = 0.4; z < 4.4; z += 0.4) s += axis === "y" ? `<polyline points="${pp([[0, 0.31, z], [12, 0.31, z]])}" stroke="rgba(0,0,0,.22)" stroke-width=".45" fill="none"/>` : `<polyline points="${pp([[0.31, 0.3, z], [0.31, 12, z]])}" stroke="rgba(0,0,0,.25)" stroke-width=".45" fill="none"/>`;
      return s;
    };
    I.push(it(-1, box(0, 0, 0, 12, 0.3, 4.4, "#a3401c") + bricks("y")));
    I.push(it(-0.9, box(0, 0.3, 0, 0.3, 11.7, 4.4, "#8a3518") + bricks("x")));
    const banner = (x) => poly([[x, 0.32, 4.15], [x + 1, 0.32, 4.15], [x + 1, 0.32, 2.95], [x + 0.5, 0.32, 2.6], [x, 0.32, 2.95]], "#1e3a8a") + poly([[x, 0.33, 4.15], [x + 1, 0.33, 4.15], [x + 1, 0.33, 3.85], [x, 0.33, 3.85]], "#fbbf24") + poly([[x + 0.35, 0.33, 3.5], [x + 0.65, 0.33, 3.5], [x + 0.65, 0.33, 3.2], [x + 0.35, 0.33, 3.2]], "#fbbf24");
    const bannerX = (y) => poly([[0.32, y, 4.15], [0.32, y + 1, 4.15], [0.32, y + 1, 2.95], [0.32, y + 0.5, 2.6], [0.32, y, 2.95]], "#1e3a8a") + poly([[0.33, y, 4.15], [0.33, y + 1, 4.15], [0.33, y + 1, 3.85], [0.33, y, 3.85]], "#fbbf24");
    I.push(it(-0.8, banner(1.0) + banner(10.4) + bannerX(2.6) + bannerX(8.6)));
    // La grada de estudiantes, llena
    I.push(it(-40, shadowOn(6, 2.75, 4.6, 0.3, 0.35)));
    [[0.3, 2.2], [0.9, 1.65], [1.5, 1.1], [2.1, 0.55]].forEach(([y, h], k) => {
      I.push(it(0.4 + k * 0.6, box(1.6, y, 0, 8.8, 0.6, h, "#475569")));
      const r = rng(40 + k);
      let ppl = "";
      for (let x = 1.95; x < 10.3; x += 0.55) ppl += person(x, y + 0.3, h, r() > 0.35 ? "#dc2626" : "#f8fafc", SKINS[(r() * 5) | 0]);
      // Banderines
      if (k === 0) for (let x = 2.5; x < 10; x += 2.2) { const [px, py] = PJ(x, y + 0.3, h + 0.9); ppl += `<path d="M${r1(px)} ${r1(py)}v-5l4 1.5-4 1.5" fill="#fbbf24" stroke="#78350f" stroke-width=".3"/>`; }
      I.push(it(0.45 + k * 0.6 + 0.01, ppl));
    });
    const [dx, dy] = PJ(10.2, 10.6, 0.05);
    I.push(it(21, shadowOn(10.2, 10.6, 0.8, 0.6, 0.4) + `<rect x="${r1(dx - 6)}" y="${r1(dy - 9)}" width="12" height="9" fill="#f8fafc"/><rect x="${r1(dx + 2)}" y="${r1(dy - 9)}" width="4" height="9" fill="#cbd5e1"/><ellipse cx="${r1(dx)}" cy="${r1(dy)}" rx="6" ry="2.2" fill="#e2e8f0"/><ellipse cx="${r1(dx)}" cy="${r1(dy - 9)}" rx="6" ry="2.2" fill="#fff" stroke="#b91c1c" stroke-width="1.1"/><path d="M${r1(dx - 6)} ${r1(dy - 7)}l3 4 3 -4 3 4 3 -4" fill="none" stroke="#b91c1c" stroke-width=".8"/>`));
    I.push(it(19.5, person(8.6, 10.3, 0, "#b91c1c", SKINS[1]) + person(9.1, 10.5, 0, "#f8fafc", SKINS[3])));
    I.push(...hoops({ pole: "#334155", board: "#e0f2fe", boardOp: 0.9, rim: "#ea580c", net: "#f8fafc", base: "#b91c1c", boardMark: "#b91c1c" }));
    return { isl: { top: "#4a1f1f", lip: "#7f1d1d", soil: "#6b4a35", rockL: "#7a6a5c", rockR: "#574a3f", fringe: "#3f6212", seed: 8 }, floor, items: I };
  },

  profesional() {
    const I = [];
    const floor = isoG(0, `<rect x="0" y="0" width="12" height="12" fill="#0b1220"/>`) + court({ apron: "#172554", surface: "url(#pro)", paint: "#1d4ed8", line: "#fff", planks: "rgba(60,30,10,.18)", centerFill: "#1d4ed8" });
    I.push(it(-40, shadowOn(6, 2.6, 5.2, 0.35, 0.4)));
    [[0.2, 2.0], [0.75, 1.5], [1.3, 1.0], [1.85, 0.5]].forEach(([y, h], k) => {
      I.push(it(0.4 + k * 0.6, box(0.4, y, 0, 11.2, 0.55, h, "#1e293b")));
      const r = rng(60 + k);
      let ppl = "";
      for (let x = 0.7; x < 11.5; x += 0.5) if (r() > 0.12) ppl += person(x, y + 0.28, h, ["#1d4ed8", "#f8fafc", "#f97316", "#0ea5e9", "#64748b"][(r() * 5) | 0], SKINS[(r() * 5) | 0]);
      I.push(it(0.45 + k * 0.6 + 0.01, ppl));
    });
    I.push(it(3.1, box(1, 2.5, 0, 10, 0.12, 0.42, "#0ea5e9", { cy: "url(#led)", edge: false })));
    for (let x = 2.4; x < 5.4; x += 0.55) I.push(B(x, 9.5, 0, 0.36, 0.36, 0.45, "#1e3a8a"), it(x + 9.9, box(x + 0.05, 9.55, 0.45, 0.26, 0.26, 0.05, "#f8fafc", { edge: false })));
    for (let x = 6.8; x < 9.8; x += 0.55) I.push(B(x, 9.5, 0, 0.36, 0.36, 0.45, "#7f1d1d"));
    I.push(it(-40, shadowOn(6, 9.6, 3.8, 0.35, 0.35)));
    I.push(it(15.5, box(5.3, 9.35, 0, 1.4, 0.5, 0.6, "#111827", { cy: "url(#led)" })));
    I.push(...hoops({ pole: "#64748b", board: "#e0f2fe", boardOp: 0.5, rim: "#f97316", net: "#f8fafc", base: "#1e3a8a", boardMark: "#f8fafc" }));
    // Videomarcador colgado sobre el centro de la pista, con su luz en el suelo
    I.push(it(-30, isoG(0, `<ellipse cx="6" cy="6" rx="2.2" ry="2.2" fill="#38bdf8" opacity=".12" filter="url(#soft)"/>`)));
    const [c1x, c1y] = PJ(5.2, 5.2, 6.4), [c2x] = PJ(6.8, 5.2, 6.4), [c3x] = PJ(5.2, 6.8, 6.4);
    I.push(it(100, `<path d="M${r1(c1x)} ${r1(c1y)}V0M${r1(c2x)} ${r1(c1y + 4)}V0M${r1(c3x)} ${r1(c1y + 4)}V0" stroke="#475569" stroke-width=".6"/>` + box(5.1, 5.1, 4.65, 1.8, 1.8, 0.3, "#1e293b") + box(4.9, 4.9, 4.95, 2.2, 2.2, 1.15, "#0f172a", { cx: "url(#screen)", cy: "url(#screen)" }) + poly([[4.95, 7.11, 5.35], [6.4, 7.11, 5.35], [6.4, 7.11, 5.7], [4.95, 7.11, 5.7]], "#fff", ' opacity=".25"')));
    return { isl: { top: "#0b1220", lip: "#334155", soil: "#3f3f46", rockL: "#6b6b74", rockR: "#4a4a52", root: "#27272a", seed: 5 }, floor, items: I };
  },

  allstar() {
    const I = [];
    const st = (() => { let d = ""; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 0.45 : 1.05; d += `${i ? "L" : "M"}${(6 + rr * Math.cos(a)).toFixed(2)} ${(6 + rr * Math.sin(a)).toFixed(2)}`; } return `<path d="${d}Z" fill="#fbbf24"/>`; })();
    const floor = isoG(0, `<rect x="0" y="0" width="12" height="12" fill="#1e1b4b"/>`) + court({ apron: "#2e1065", surface: "url(#allstar)", paint: "#db2777", line: "#67e8f9", lw: 0.11, glow: true, extra: st });
    I.push(it(-40, shadowOn(2, 1.5, 2.2, 1.6, 0.4)));
    I.push(it(1.5, box(0.3, 0.3, 0, 3.4, 2.4, 0.7, "#312e81", { cy: "url(#led)", cx: "#4338ca" })));
    I.push(B(0.5, 0.5, 0.7, 0.6, 0.6, 1.3, "#0f172a"), B(2.8, 0.5, 0.7, 0.6, 0.6, 1.3, "#0f172a"));
    const tower = (x, y) => B(x, y, 0, 0.22, 0.22, 5, "#94a3b8");
    I.push(tower(0.35, 3.0), tower(4.0, 0.35), tower(11.3, 0.35));
    const beam = (x, y, tx, ty, g) => { const a = PJ(x, y, 5), b = PJ(tx, ty, 0); return `<polygon points="${r1(a[0])},${r1(a[1])} ${r1(b[0] - 14)},${r1(b[1])} ${r1(b[0] + 14)},${r1(b[1])}" fill="url(#${g})" style="mix-blend-mode:screen"/>`; };
    // Charcos de luz de los focos en la pista
    I.push(it(-30, isoG(0, `<ellipse cx="7" cy="6.5" rx="1.6" ry="1.6" fill="#fff" opacity=".18" filter="url(#soft)"/><ellipse cx="5" cy="7" rx="1.4" ry="1.4" fill="#f0abfc" opacity=".2" filter="url(#soft)"/>`)));
    I.push(it(90, beam(0.45, 3.1, 7, 6.5, "beam") + beam(4.1, 0.45, 5, 7, "beam2") + beam(11.4, 0.45, 6, 6, "beam") + box(0.3, 2.95, 5, 0.32, 0.32, 0.3, "#e2e8f0") + box(3.95, 0.3, 5, 0.32, 0.32, 0.3, "#e2e8f0") + box(11.25, 0.3, 5, 0.32, 0.32, 0.3, "#e2e8f0")));
    const r = rng(77);
    let conf = "";
    for (let i = 0; i < 46; i++) {
      const x = 30 + r() * 140, y = 8 + r() * 105, c = ["#fbbf24", "#f472b6", "#67e8f9", "#f8fafc", "#a78bfa"][(r() * 5) | 0];
      conf += i % 4 === 0 ? star(x, y, 2.4, c) : `<rect x="${r1(x)}" y="${r1(y)}" width="2.4" height="1.3" fill="${c}" transform="rotate(${(r() * 180) | 0} ${r1(x)} ${r1(y)})"/>`;
    }
    const fw = (cx, cy, c) => { let s = ""; for (let i = 0; i < 12; i++) { const a = (i * Math.PI) / 6; s += `<line x1="${r1(cx + 3 * Math.cos(a))}" y1="${r1(cy + 3 * Math.sin(a))}" x2="${r1(cx + 11 * Math.cos(a))}" y2="${r1(cy + 11 * Math.sin(a))}" stroke="${c}" stroke-width="1.1" stroke-linecap="round"/>`; } return s + `<circle cx="${cx}" cy="${cy}" r="2" fill="${c}"/>`; };
    I.push(it(95, conf));
    I.push(...hoops({ pole: "#a78bfa", board: "#e9d5ff", boardOp: 0.55, rim: "#f472b6", net: "#67e8f9" }));
    return { back: `<circle cx="100" cy="90" r="95" fill="url(#purple)"/>` + fw(40, 22, "#f472b6") + fw(166, 34, "#67e8f9") + fw(120, 10, "#fbbf24"), isl: { top: "#1e1b4b", lip: "#7c3aed", soil: "#3b0764", rockL: "#5b3f8c", rockR: "#3c2766", root: "#c084fc", seed: 9 }, floor, items: I };
  },

  mvp() {
    const I = [];
    const floor = isoG(0, `<rect x="0" y="0" width="12" height="12" fill="#111827"/><path d="M1 1.5l3 1.2M8 10.5l2.5-1.5M10 2l1.2 2" stroke="#374151" stroke-width=".05"/><rect x="5.3" y="9.3" width="1.4" height="2.7" fill="#b91c1c"/><path d="M5.3 9.3V12M6.7 9.3V12" stroke="#fbbf24" stroke-width=".06"/>`);
    I.push(it(-40, shadowOn(6, 6.4, 5.8, 3.6, 0.45)));
    I.push(it(-0.5, box(0.6, 2.7, 0, 10.8, 6.6, 0.4, "#b45309", { ct: "#1f2937" }) + court({ z: 0.4, surface: "url(#gold)", paint: "#d97706", line: "#fffbeb", centerFill: "#fde68a", extra: `<path d="M6 5.35l.2.42.46.07-.33.32.08.46-.41-.22-.41.22.08-.46-.33-.32.46-.07z" fill="#b45309"/>` })));
    I.push(...hoops({ z: 0.4, pole: "#111827", board: "#fef3c7", boardOp: 0.7, rim: "#b45309", net: "#fde68a" }));
    const post = (x, y) => B(x, y, 0, 0.16, 0.16, 0.6, "#fbbf24");
    I.push(post(5.0, 9.8), post(5.0, 11.2), post(6.84, 9.8), post(6.84, 11.2));
    const [a1x, a1y] = PJ(5.08, 9.88, 0.55), [a2x, a2y] = PJ(5.08, 11.28, 0.55), [b1x, b1y] = PJ(6.92, 9.88, 0.55), [b2x, b2y] = PJ(6.92, 11.28, 0.55);
    I.push(it(19, `<path d="M${r1(a1x)} ${r1(a1y)}Q${r1((a1x + a2x) / 2)} ${r1((a1y + a2y) / 2 + 2.5)} ${r1(a2x)} ${r1(a2y)}M${r1(b1x)} ${r1(b1y)}Q${r1((b1x + b2x) / 2)} ${r1((b1y + b2y) / 2 + 2.5)} ${r1(b2x)} ${r1(b2y)}" fill="none" stroke="#b91c1c" stroke-width="1"/>`));
    I.push(it(-40, shadowOn(1.6, 1.6, 1.1, 1.1, 0.45)), B(0.7, 0.7, 0, 1.8, 1.8, 1.0, "#1f2937"));
    const [bx, by] = PJ(1.6, 1.6, 2.05);
    I.push(it(3.4, `<circle cx="${r1(bx)}" cy="${r1(by)}" r="8.5" fill="url(#goldball)"/><path d="M${r1(bx - 8.5)} ${r1(by)}H${r1(bx + 8.5)}M${r1(bx)} ${r1(by - 8.5)}V${r1(by + 8.5)}M${r1(bx - 6)} ${r1(by - 6)}Q${r1(bx - 1)} ${r1(by)} ${r1(bx - 6)} ${r1(by + 6)}M${r1(bx + 6)} ${r1(by - 6)}Q${r1(bx + 1)} ${r1(by)} ${r1(bx + 6)} ${r1(by + 6)}" fill="none" stroke="#92400e" stroke-width=".7"/><ellipse cx="${r1(bx - 3)}" cy="${r1(by - 3.5)}" rx="2.2" ry="1.4" fill="#fff" opacity=".55"/>`));
    const ph = (x, y) => it(x + y + 0.3, shadowOn(x, y, 0.4, 0.4, 0.35) + person(x, y, 0, "#334155", SKINS[Math.floor(x * 7) % 5]) + box(x - 0.15, y - 0.4, 0.4, 0.3, 0.2, 0.2, "#0f172a") + sparkle(PJ(x, y, 1.1)[0] - 1.5, PJ(x, y, 1.1)[1], 4.5));
    I.push(ph(2.6, 10.6), ph(3.6, 11.0), ph(9.2, 10.4), ph(8.4, 11.0));
    const [s1] = PJ(6, 6, 0.4);
    const cyS = PJ(6, 6, 0.4)[1];
    I.push(it(99, `<polygon points="${r1(s1 - 6)},0 ${r1(s1 + 6)},0 ${r1(s1 + 42)},${r1(cyS + 4)} ${r1(s1 - 42)},${r1(cyS + 4)}" fill="url(#spot)" style="mix-blend-mode:screen"/><ellipse cx="${r1(s1)}" cy="${r1(cyS + 3)}" rx="42" ry="14" fill="#fffbeb" opacity=".16"/>` + sparkle(36, 40, 3.5, "#fde68a") + sparkle(170, 70, 3, "#fde68a") + sparkle(150, 22, 2.5, "#fff") + sparkle(52, 96, 2, "#fde68a")));
    return { isl: { top: "#111827", lip: "#d97706", soil: "#1f2937", rockL: "#4b5563", rockR: "#2f3742", root: "#d97706", seed: 6 }, floor, items: I };
  },

  leyenda() {
    const I = [];
    const floor = isoG(0, `<path d="M0.5 9.5c1.5-.6 2.3.2 3.6-.4M8.5 1.2c.8.9 1.9.6 2.8 1.4M9.8 10.4c.6-.8 1.5-.9 2.1-.5" fill="none" stroke="#a8a29e" stroke-width=".05"/>`) + court({ surface: "#f5e6c8", paint: "#1e3a8a", line: "#ca8a04", lw: 0.13, centerFill: "#ca8a04", centerR: 0.35, planks: "rgba(160,120,60,.12)" });
    const col = (x, y) =>
      it(
        x + y,
        shadowOn(x + 0.2, y + 0.2, 0.6, 0.6, 0.3) +
          box(x - 0.45, y - 0.45, 0, 0.9, 0.9, 0.25, "#e7e5e4") +
          box(x - 0.3, y - 0.3, 0.25, 0.6, 0.6, 3.5, "#fafaf9") +
          `<polyline points="${pp([[x + 0.3, y - 0.1, 0.3], [x + 0.3, y - 0.1, 3.7]])}" stroke="#d6d3d1" stroke-width=".6"/><polyline points="${pp([[x - 0.1, y + 0.3, 0.3], [x - 0.1, y + 0.3, 3.7]])}" stroke="#e7e5e4" stroke-width=".6"/>` +
          box(x - 0.5, y - 0.5, 3.75, 1.0, 1.0, 0.3, "#e7e5e4")
      );
    [0.55, 3.3, 6.1, 8.9, 11.5].forEach((x) => I.push(col(x, 0.55)));
    [2.9, 9.3, 11.5].forEach((y) => I.push(col(0.55, y)));
    const jersey = (xc, ztop, c, t, plane = "y") => {
      const L = [[-0.55, 0], [-0.25, 0], [-0.12, -0.14], [0.12, -0.14], [0.25, 0], [0.55, 0], [0.5, -0.5], [0.38, -0.5], [0.38, -1.45], [-0.38, -1.45], [-0.38, -0.5], [-0.5, -0.5]];
      const N = [[-0.16, -0.62], [0.16, -0.62], [0.16, -1.15], [-0.16, -1.15]];
      const map = (p) => (plane === "y" ? [xc + p[0], 1.08, ztop + p[1]] : [1.08, xc + p[0], ztop + p[1]]);
      return poly(L.map(map), c) + poly(N.map(map), t);
    };
    I.push(it(0.9, box(0, 0, 4.05, 12, 1.05, 0.45, "#f5f5f4") + jersey(1.95, 3.95, "#6d28d9", "#fbbf24") + jersey(4.7, 3.95, "#15803d", "#f8fafc") + jersey(7.5, 3.95, "#b91c1c", "#f8fafc") + jersey(10.2, 3.95, "#1e3a8a", "#cbd5e1")));
    I.push(it(1.0, box(0, 1.05, 4.05, 1.05, 10.95, 0.45, "#e7e5e4") + jersey(4.3, 3.95, "#0f766e", "#f8fafc", "x") + jersey(7.9, 3.95, "#111827", "#fbbf24", "x")));
    const [tx, ty] = PJ(10.6, 10.4, 0.6);
    I.push(it(21.5, shadowOn(10.6, 10.4, 0.7, 0.7, 0.3) + box(10.1, 9.9, 0, 1.0, 1.0, 0.6, "#e7e5e4") + `<path d="M${r1(tx - 5)} ${r1(ty - 15)}h10c0 6-2 8.5-4 9.2v2.3h2.5v1.8h-7v-1.8h2.5v-2.3c-2-.7-4-3.2-4-9.2z" fill="url(#gold)"/><path d="M${r1(tx - 5)} ${r1(ty - 13.5)}c-3 0-3.4 4 .6 4.6M${r1(tx + 5)} ${r1(ty - 13.5)}c3 0 3.4 4-.6 4.6" fill="none" stroke="#d97706" stroke-width="1"/><path d="M${r1(tx - 3)} ${r1(ty - 14)}c0 3 .5 5 1.5 6.5" fill="none" stroke="#fff" stroke-width=".8" opacity=".6"/>` + sparkle(tx + 6, ty - 17, 2.5, "#fde68a")));
    I.push(...hoops({ pole: "#d6d3d1", board: "#fafaf9", boardOp: 0.85, rim: "#ca8a04", net: "#fde68a" }));
    return { back: `<circle cx="100" cy="95" r="92" fill="url(#warm)"/>` + cloud(30, 120, 1.0) + cloud(172, 112, 0.9), isl: { top: "#eeebe8", lip: "#fafaf9", soil: "#d6d3d1", rockL: "#b5afa9", rockR: "#8e8781", roots: false, seed: 2 }, floor, items: I, front: cloud(72, 170, 1.15) + cloud(132, 176, 0.95) };
  },

  goat() {
    const I = [];
    const floor = isoG(0, `<path d="M0 3.2c1 .3 1.8-.4 2.8.2M9.2 11c.6-.4 1.4 0 2.8-.5M10 0.6c.5.6 1.2.4 1.7 1" fill="none" stroke="#bfdbfe" stroke-width=".07"/>`) + court({ surface: "url(#ice)", paint: "rgba(14,165,233,.55)", line: "#ecfeff", lw: 0.11, glow: true });
    I.push(it(-40, shadowOn(2, 2, 2.2, 2.2, 0.3)));
    I.push(peak(1.7, 1.7, 1.7, 6.4, "#64748b"), peak(4.1, 0.95, 1.0, 4.0, "#64748b"), peak(0.95, 4.1, 1.0, 3.6, "#64748b"));
    I.push(it(-40, shadowOn(11, 1.1, 1.1, 0.9, 0.35)));
    I.push(it(12.2, box(10.2, 0.4, 0, 1.6, 1.4, 1.0, "#64748b", { ct: "#f1f5f9" })));
    const [gx, gy] = PJ(11.0, 1.1, 1.0);
    const goat = `<g transform="translate(${r1(gx - 15)} ${r1(gy - 26)})"><path d="M14 13 9 5c-.8-1.6-2.6-2-3.9-1L2 6.6c-1 .9-.6 2.4.6 2.6l5 .9 3.4 7z" fill="url(#gold)"/><path d="M8.6 4.6C10 .2 15.4-.8 18 2.2c-2.8-.9-5.6-.2-7.4 3.4z" fill="#d97706"/><path d="M3.4 9.2l1 4.2 1.2-3.9z" fill="#d97706"/><ellipse cx="20" cy="17" rx="10.5" ry="6.2" fill="url(#gold)"/><ellipse cx="17" cy="14.5" rx="5" ry="2" fill="#fff" opacity=".35"/><rect x="12.4" y="20" width="2.2" height="7" fill="#d97706"/><rect x="15.6" y="20.5" width="2.2" height="6.5" fill="#b45309"/><rect x="23.8" y="20" width="2.2" height="7" fill="#d97706"/><rect x="27" y="19.5" width="2.2" height="7.5" fill="#b45309"/><path d="M30 13.5l3.4-3-.6 4.6z" fill="#d97706"/><circle cx="6.5" cy="6.8" r=".7" fill="#78350f"/></g>`;
    I.push(it(12.3, goat + sparkle(gx + 14, gy - 26, 2.5, "#fde68a")));
    I.push(...hoops({ pole: "#cbd5e1", board: "#bae6fd", boardOp: 0.55, rim: "#fbbf24", net: "#e0f2fe" }));
    const r = rng(31);
    let stars = "";
    for (let i = 0; i < 26; i++) stars += `<circle cx="${r1(12 + r() * 176)}" cy="${r1(4 + r() * 70)}" r="${r1(0.4 + r() * 0.8)}" fill="#e0f2fe" opacity="${r1(0.4 + r() * 0.6)}"/>`;
    const aur = `<g filter="url(#blur)" opacity=".7"><path d="M8 40C40 18 70 50 110 30S170 10 192 26" stroke="url(#aurora)" stroke-width="12" fill="none"/><path d="M12 62C50 44 90 70 130 52S180 40 192 48" stroke="url(#aurora)" stroke-width="7" fill="none" opacity=".7"/></g>`;
    return { back: `<circle cx="100" cy="80" r="98" fill="url(#night)"/>` + aur + stars, isl: { top: "#eef4fb", lip: "#f8fafc", soil: "#94a3b8", rockL: "#6b7a90", rockR: "#4a5568", snow: true, roots: false, seed: 13 }, floor, items: I, front: cloud(58, 168, 0.85, "#e2e8f0") + cloud(146, 174, 1.0, "#e2e8f0") };
  },
};

// ---------------------------------------------------------------------------------------------------------
// Degradados y filtros (cada archivo lleva los suyos)

function defs(isl) {
  return `<defs>
<linearGradient id="rockL" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(isl.rockL, 1.06)}"/><stop offset="1" stop-color="${shade(isl.rockL, 0.55)}"/></linearGradient>
<linearGradient id="rockR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(isl.rockR, 1.04)}"/><stop offset="1" stop-color="${shade(isl.rockR, 0.5)}"/></linearGradient>
<linearGradient id="gloss" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".2"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
<pattern id="mesh" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><path d="M0 0L5 5M5 0L0 5" stroke="#cbd5e1" stroke-width=".45" opacity=".55"/></pattern>
<radialGradient id="lamp"><stop offset="0" stop-color="#fde68a" stop-opacity=".95"/><stop offset=".35" stop-color="#fbbf24" stop-opacity=".45"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></radialGradient>
<radialGradient id="pool"><stop offset="0" stop-color="#fde68a" stop-opacity=".35"/><stop offset="1" stop-color="#fde68a" stop-opacity="0"/></radialGradient>
<radialGradient id="ball" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fdba74"/><stop offset=".5" stop-color="#f97316"/><stop offset="1" stop-color="#9a3412"/></radialGradient>
<linearGradient id="pro" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#d1964f"/><stop offset=".5" stop-color="#b8763a"/><stop offset="1" stop-color="#9a5f2c"/></linearGradient>
<linearGradient id="led" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#22d3ee"/><stop offset=".5" stop-color="#f97316"/><stop offset="1" stop-color="#22d3ee"/></linearGradient>
<linearGradient id="screen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#38bdf8"/><stop offset="1" stop-color="#1d4ed8"/></linearGradient>
<linearGradient id="allstar" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6d28d9"/><stop offset="1" stop-color="#3b0764"/></linearGradient>
<linearGradient id="beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".75"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<linearGradient id="beam2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f0abfc" stop-opacity=".7"/><stop offset="1" stop-color="#f0abfc" stop-opacity="0"/></linearGradient>
<linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".45" stop-color="#fbbf24"/><stop offset="1" stop-color="#d97706"/></linearGradient>
<radialGradient id="goldball" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="#fef3c7"/><stop offset=".4" stop-color="#fbbf24"/><stop offset="1" stop-color="#b45309"/></radialGradient>
<linearGradient id="spot" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffbeb" stop-opacity="0"/><stop offset=".25" stop-color="#fffbeb" stop-opacity=".22"/><stop offset="1" stop-color="#fffbeb" stop-opacity=".38"/></linearGradient>
<radialGradient id="warm"><stop offset="0" stop-color="#fbbf24" stop-opacity=".32"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></radialGradient>
<linearGradient id="ice" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e0f2fe"/><stop offset=".5" stop-color="#7dd3fc"/><stop offset="1" stop-color="#38bdf8"/></linearGradient>
<linearGradient id="aurora" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#34d399" stop-opacity="0"/><stop offset=".3" stop-color="#34d399"/><stop offset=".7" stop-color="#a78bfa"/><stop offset="1" stop-color="#a78bfa" stop-opacity="0"/></linearGradient>
<radialGradient id="night"><stop offset="0" stop-color="#312e81" stop-opacity=".55"/><stop offset="1" stop-color="#312e81" stop-opacity="0"/></radialGradient>
<radialGradient id="purple"><stop offset="0" stop-color="#c026d3" stop-opacity=".35"/><stop offset="1" stop-color="#c026d3" stop-opacity="0"/></radialGradient>
<filter id="neon" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".9" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
<filter id="blur" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation=".18"/></filter>
</defs>`;
}

mkdirSync(OUT, { recursive: true });
let total = 0;
for (const [id, make] of Object.entries(ARENA)) {
  const A = make();
  const items = A.items.slice().sort((a, b) => a.k - b.k).map((i) => i.s).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${VIEWBOX}" width="184" height="184">${defs(A.isl)}${A.back ?? ""}${island(A.isl)}${A.floor ?? ""}${items}${A.front ?? ""}</svg>\n`;
  writeFileSync(join(OUT, `${id}.svg`), svg);
  total += svg.length;
  console.log(`${id}.svg  ${(svg.length / 1024).toFixed(1)} KB`);
}
console.log(`8 dioramas en public/ligas (${(total / 1024).toFixed(0)} KB)`);
