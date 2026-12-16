// SUBIT-TMG renderer: 64×64 клітини на торі / циліндрі / плоскій сітці.
// Оптимізації відносно оригіналу:
//  - геометрія (3D вершини, нормалі) рахується один раз на вигляд, без алокацій у кадрі;
//  - кольори кешуються (оригінал перераховував HSL для 4096 клітин на кожен кадр);
//  - відсікання клітин, повернутих від глядача (для замкнених поверхонь вони завжди приховані);
//  - один побудований шлях на клітину для fill+stroke;
//  - малювання коалесується через requestAnimationFrame (requestDraw).
import { splitMask, joinMask, popcount, maskToPcs, mod12 } from "./core.mjs";

export const TORUS_R = 118;
export const TORUS_r = 52;
const SQRT3 = Math.sqrt(3);
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const N_CELLS = 4096;
export const VIEW_KINDS = ["torus", "cylinder", "flat"];
export const DEFAULT_CAMERA = { scale: 1, tx: 0, ty: 0, rotX: 0.6, rotY: 0.6 };

/** Центр шестикутника-клітини в ґратчастих координатах (a,b) та його 6 вершин (центроїди сусідніх трикутників). */
export function hexVertexLattice(a, b, t) {
  const r = DIRS[t], l = DIRS[(t + 1) % 6];
  const pts = [[a, b], [a + r[0], b + r[1]], [a + l[0], b + l[1]]];
  let x = 0, y = 0;
  for (const [pa, pb] of pts) { x += pa + pb * 0.5; y += (pb * SQRT3) / 2; }
  x /= 3; y /= 3;
  const bb = (y * 2) / SQRT3;
  return { a: x - bb / 2, b: bb };
}

// ---- Кольори (перенесено з оригіналу) ----
const FIFTHS = [0, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10, 5];
const hsl = (h, s, l) => `hsl(${((h % 360) + 360) % 360} ${s}% ${l}%)`;
export function harmonyColor(mask) {
  const n = popcount(mask);
  if (n === 0) return "#6b7a80";
  if (n === 12) return "#f4f7f7";
  let sx = 0, sy = 0;
  for (const p of maskToPcs(mask)) {
    const idx = FIFTHS.indexOf(mod12(p));
    const ang = (((idx >= 0 ? idx : 0) * 30) * Math.PI) / 180;
    sx += Math.cos(ang); sy += Math.sin(ang);
  }
  const len = Math.hypot(sx, sy) / n;
  let hue = (Math.atan2(sy, sx) * 180) / Math.PI;
  if (hue < 0) hue += 360;
  return hsl(hue, 35 + 65 * len, 55);
}
export const kColor = (k) => (k === 0 ? "#6b7a80" : hsl(k * 30, 85, 55));
export const abColor = (a) => hsl((a * 360) / 64, 80, 55);

// ---- Геометрія виглядів ----
const projectTorus = (a, b) => {
  const l = (((a % 64) + 64) % 64) / 64 * Math.PI * 2, u = (((b % 64) + 64) % 64) / 64 * Math.PI * 2;
  const i = TORUS_R + TORUS_r * Math.cos(u);
  return [i * Math.cos(l), i * Math.sin(l), TORUS_r * Math.sin(u)];
};
const normalTorus = (a, b) => {
  const l = (a / 64) * Math.PI * 2, u = (b / 64) * Math.PI * 2;
  return [Math.cos(u) * Math.cos(l), Math.cos(u) * Math.sin(l), Math.sin(u)];
};
const CYL_R = 95, CYL_UNIT = (2 * Math.PI * CYL_R) / 64, CYL_VSCALE = 0.55, ROW_MID = (63 * SQRT3) / 2 / 2;
const projectCylinder = (a, b) => {
  const th = ((a + b / 2) / 64) * Math.PI * 2;
  return [CYL_R * Math.cos(th), (b * SQRT3 / 2 - ROW_MID) * CYL_UNIT * CYL_VSCALE, CYL_R * Math.sin(th)];
};
const normalCylinder = (a, b) => { const th = ((a + b / 2) / 64) * Math.PI * 2; return [Math.cos(th), 0, Math.sin(th)]; };
const FLAT_UNIT = 4, COL_MID = 47.25;
const projectFlat = (a, b) => [(a + b / 2 - COL_MID) * FLAT_UNIT, (b * SQRT3 / 2 - ROW_MID) * FLAT_UNIT, 0];
const normalFlat = () => [0, 0, 1];

export const VIEW_DEFS = {
  torus: { project: projectTorus, normal: normalTorus, extent: TORUS_R + TORUS_r, rotates: true, sorted: true },
  cylinder: { project: projectCylinder, normal: normalCylinder, extent: 150, rotates: true, sorted: false },
  flat: { project: projectFlat, normal: normalFlat, extent: 200, rotates: false, sorted: false },
};

const latticeCache = { verts: null };
function latticeVerts() {
  if (latticeCache.verts) return latticeCache.verts;
  const v = new Float64Array(N_CELLS * 12);
  for (let a = 0; a < 64; a++) for (let b = 0; b < 64; b++) {
    const i = a * 64 + b;
    for (let t = 0; t < 6; t++) { const p = hexVertexLattice(a, b, t); v[i * 12 + t * 2] = p.a; v[i * 12 + t * 2 + 1] = p.b; }
  }
  return (latticeCache.verts = v);
}

const geomCache = new Map();
/** 3D-геометрія 4096 клітин для виду (кешується). */
export function buildGeometry(kind) {
  if (geomCache.has(kind)) return geomCache.get(kind);
  const def = VIEW_DEFS[kind];
  if (!def) throw new Error(`Невідомий вигляд: ${kind}`);
  const lat = latticeVerts();
  const centers = new Float32Array(N_CELLS * 3), normals = new Float32Array(N_CELLS * 3), verts = new Float32Array(N_CELLS * 18);
  const masks = new Uint16Array(N_CELLS), ks = new Uint8Array(N_CELLS);
  for (let a = 0; a < 64; a++) for (let b = 0; b < 64; b++) {
    const i = a * 64 + b, c = def.project(a, b), n = def.normal(a, b);
    centers.set(c, i * 3); normals.set(n, i * 3);
    for (let t = 0; t < 6; t++) verts.set(def.project(lat[i * 12 + t * 2], lat[i * 12 + t * 2 + 1]), i * 18 + t * 3);
    masks[i] = joinMask(a, b, 0); ks[i] = popcount(masks[i]);
  }
  const g = { kind, def, centers, normals, verts, masks, ks };
  geomCache.set(kind, g);
  return g;
}
export const cellIndexOfMask = (mask) => { const { a, b } = splitMask(mask); return a * 64 + b; };

export class TmgRenderer {
  constructor(canvas, opts = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.w = 300; this.h = 300; this.dpr = 1;
    this.kind = opts.kind || "torus";
    this.cam = { ...DEFAULT_CAMERA, ...(opts.camera || {}) };
    this.colorMode = opts.colorMode || "harmony";
    this.highContrast = !!opts.highContrast;
    this.sel = { current: null, trajMask: null, orbit: null, orbitEnds: null };
    this.showGrid = opts.showGrid !== false;
    this.showTrajLine = opts.showTrajLine !== false;
    this.traj = [];
    this.stats = { frameMs: 0, visible: 0, frames: 0 };
    this._raf = 0;
    this._colors = null;
    this._vis = new Uint16Array(N_CELLS);
    this._sx = new Float32Array(N_CELLS); this._sy = new Float32Array(N_CELLS); this._sd = new Float32Array(N_CELLS);
    this._geom = buildGeometry(this.kind);
    this._nVis = 0; this._scale = 1;
  }
  setKind(kind) { this.kind = kind; this._geom = buildGeometry(kind); this.requestDraw(); }
  setCamera(c) { Object.assign(this.cam, c); this.requestDraw(); }
  setColorMode(m) { if (m !== this.colorMode) { this.colorMode = m; this._colors = null; } this.requestDraw(); }
  setHighContrast(v) { this.highContrast = !!v; this.requestDraw(); }
  setTrajectory(masks) { this.traj = Array.isArray(masks) ? masks : []; this.requestDraw(); }
  setOptions(o) { if (o.showGrid !== undefined) this.showGrid = !!o.showGrid; if (o.showTrajLine !== undefined) this.showTrajLine = !!o.showTrajLine; this.requestDraw(); }
  setSelection(s) { Object.assign(this.sel, s); this.requestDraw(); }
  resize(w, h, dpr = 1) {
    this.w = Math.max(1, w); this.h = Math.max(1, h); this.dpr = Math.min(2, dpr || 1);
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
    this.requestDraw();
  }
  /** Коалесує багато змін у один кадр. */
  requestDraw() {
    if (this._raf || typeof requestAnimationFrame === "undefined") return;
    this._raf = requestAnimationFrame(() => { this._raf = 0; this.draw(); });
  }
  _colorTable() {
    if (this._colors) return this._colors;
    const g = this._geom, c = new Array(N_CELLS), m = this.colorMode;
    for (let i = 0; i < N_CELLS; i++) c[i] = m === "k" ? kColor(g.ks[i]) : m === "ab" ? abColor(i >> 6) : harmonyColor(g.masks[i]);
    return (this._colors = c);
  }
  _fillOf(i) {
    if (this.highContrast) return this._geom.masks[i] === this.sel.current ? "#ffffff" : "#111111";
    return this._colorTable()[i];
  }
  /** Перший прохід: перетворення центрів, відсікання, сортування. Повертає кількість видимих клітин. */
  _prepare() {
    const g = this._geom, { def } = g, cam = this.cam, w = this.w, h = this.h;
    const rot = def.rotates;
    const cX = rot ? Math.cos(cam.rotX) : 1, sX = rot ? Math.sin(cam.rotX) : 0, cY = rot ? Math.cos(cam.rotY) : 1, sY = rot ? Math.sin(cam.rotY) : 0;
    const B = (Math.min(w, h) / 2 / def.extent) * 0.92 * cam.scale;
    const ox = w / 2 + cam.tx, oy = h / 2 + cam.ty;
    this._rot = { cX, sX, cY, sY, B, ox, oy, rot };
    const C = g.centers, Nn = g.normals, vis = this._vis, sx = this._sx, sy = this._sy, sd = this._sd;
    let n = 0;
    for (let i = 0; i < N_CELLS; i++) {
      const k = i * 3;
      if (rot) {
        const nx = Nn[k], ny = Nn[k + 1], nz = Nn[k + 2];
        if (ny * sX + (-nx * sY + nz * cY) * cX < -0.04) continue; // повернута від глядача
      }
      const x = C[k], y = C[k + 1], z = C[k + 2];
      const gx = x * cY + z * sY, zz = -x * sY + z * cY;
      const px = ox + gx * B, py = oy + (y * cX - zz * sX) * B;
      if (px < -30 || px > w + 30 || py < -30 || py > h + 30) continue;
      sx[i] = px; sy[i] = py; sd[i] = y * sX + zz * cX;
      vis[n++] = i;
    }
    this._nVis = n;
    if (def.sorted) {
      const sub = vis.subarray(0, n);
      sub.sort((p, q) => sd[p] - sd[q]);
    }
    return n;
  }
  _cellPath(path, i) {
    const { cX, sX, cY, sY, B, ox, oy } = this._rot, V = this._geom.verts, o = i * 18;
    for (let t = 0; t < 6; t++) {
      const x = V[o + t * 3], y = V[o + t * 3 + 1], z = V[o + t * 3 + 2];
      const gx = x * cY + z * sY, zz = -x * sY + z * cY;
      const px = ox + gx * B, py = oy + (y * cX - zz * sX) * B;
      if (t === 0) path.moveTo(px, py); else path.lineTo(px, py);
    }
    path.closePath();
  }
  draw() {
    const t0 = typeof performance !== "undefined" ? performance.now() : Date.now();
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    const n = this._prepare(), vis = this._vis, g = this._geom;
    const strokeStyle = this.highContrast ? "rgba(255,255,255,0.9)" : "rgba(8,14,17,0.35)";
    const lw = Math.max(0.5, Math.min(0.9, this._rot.B * 0.35));
    ctx.lineWidth = lw; ctx.strokeStyle = strokeStyle; ctx.globalAlpha = 1;
    // fill+stroke одним шляхом на клітину. Групування Path2D за кольором перевірено вимірюванням і виявилось
    // повільнішим (сотні унікальних кольорів = сотні викликів fill), тому порядок малювання зберігається простим.
    let last = "";
    for (let j = 0; j < n; j++) {
      const i = vis[j];
      ctx.beginPath(); this._cellPath(ctx, i);
      const f = this._fillOf(i);
      if (f !== last) { ctx.fillStyle = f; last = f; }
      ctx.fill(); if (this.showGrid) ctx.stroke();
    }
    this._drawOverlay();
    if (this.kind === "flat") this._drawFlatDomain();
    const t1 = typeof performance !== "undefined" ? performance.now() : Date.now();
    this.stats.frameMs = t1 - t0; this.stats.visible = n; this.stats.frames++;
  }
  _drawOverlay() {
    const ctx = this.ctx, { current, trajMask, orbit, orbitEnds } = this.sel;
    const visSet = new Set(this._vis.subarray(0, this._nVis));
    const B = this._rot.B;
    if (this.showTrajLine && this.traj.length > 1) {
      ctx.beginPath(); let pen = false;
      for (const mask of this.traj) {
        const i = cellIndexOfMask(mask);
        if (!visSet.has(i)) { pen = false; continue; }
        if (pen) ctx.lineTo(this._sx[i], this._sy[i]); else ctx.moveTo(this._sx[i], this._sy[i]);
        pen = true;
      }
      ctx.lineJoin = "round"; ctx.lineCap = "round";
      ctx.strokeStyle = "rgba(0,0,0,0.55)"; ctx.lineWidth = 4.5; ctx.stroke();
      ctx.strokeStyle = this.highContrast ? "#ffffff" : "#ffe08a"; ctx.lineWidth = 2; ctx.stroke();
    }
    const outline = (mask, color, width) => {
      if (mask === null || mask === undefined) return;
      const i = cellIndexOfMask(mask);
      if (!visSet.has(i)) return;
      ctx.beginPath(); this._cellPath(ctx, i); ctx.strokeStyle = color; ctx.lineWidth = width; ctx.stroke();
    };
    if (trajMask !== null && trajMask !== undefined && trajMask !== current) outline(trajMask, "#ffe08a", 2);
    outline(current, "#fff", 2.5);
    if (orbit && orbit.size) {
      for (const mask of orbit) {
        const i = cellIndexOfMask(mask);
        if (!visSet.has(i)) continue;
        const end = orbitEnds && orbitEnds.has(mask), x = this._sx[i], y = this._sy[i];
        ctx.beginPath(); ctx.arc(x, y, end ? Math.max(9, 9 * B) : Math.max(6, 6 * B), 0, Math.PI * 2);
        ctx.strokeStyle = end ? "#ffffff" : "#ffe08a"; ctx.lineWidth = end ? 3 : 2; ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 2.2, 0, Math.PI * 2); ctx.fillStyle = end ? "#ffffff" : "#ffe08a"; ctx.fill();
      }
    }
  }
  /** Плоский вигляд: показати межі фундаментальної області (періодичність a↺64, b↺64). */
  _drawFlatDomain() {
    const ctx = this.ctx, { B, ox, oy } = this._rot, def = VIEW_DEFS.flat;
    const P = (a, b) => { const p = def.project(a - 0.5, b - 0.5); return [ox + p[0] * B, oy + p[1] * B]; };
    const pts = [P(0, 0), P(64, 0), P(64, 64), P(0, 64)];
    ctx.save();
    ctx.setLineDash([6, 4]); ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = 1.5;
    ctx.beginPath(); pts.forEach(([x, y], k) => (k ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); ctx.stroke();
    ctx.setLineDash([]); ctx.fillStyle = "rgba(255,255,255,0.8)"; ctx.font = "11px system-ui, sans-serif";
    ctx.fillText("a ↺ 64", (pts[0][0] + pts[1][0]) / 2 - 16, pts[0][1] - 6);
    ctx.fillText("b ↺ 64", Math.max(4, (pts[0][0] + pts[3][0]) / 2 - 52), (pts[0][1] + pts[3][1]) / 2);
    ctx.restore();
  }
  /** Знайти клітину (маску) під точкою екрана: найближча за відстанню на екрані; за рівності — ближча до глядача. */
  pick(px, py) {
    const n = this._nVis, vis = this._vis, sx = this._sx, sy = this._sy, sd = this._sd;
    const r = Math.max(12, 8 * this._rot.B), r2 = r * r;
    let best = -1, bestScore = Infinity;
    for (let j = 0; j < n; j++) {
      const i = vis[j], dx = sx[i] - px, dy = sy[i] - py, d = dx * dx + dy * dy;
      if (d > r2) continue;
      const score = d - sd[i] * 1e-3;
      if (score < bestScore) { bestScore = score; best = i; }
    }
    return best >= 0 ? this._geom.masks[best] : null;
  }
}
