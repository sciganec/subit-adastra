// Відтворення алгоритму малювання ОРИГІНАЛУ (subit-tmg-viz.html, функція ou()) для порівняння.
import { joinMask, popcount } from "../src/core.mjs";
import { harmonyColor, hexVertexLattice, TORUS_R, TORUS_r } from "../src/render.mjs";

const Lp = (e, n) => {
  const t = ((e % 64) + 64) % 64, r = ((n % 64) + 64) % 64, l = (t / 64) * Math.PI * 2, u = (r / 64) * Math.PI * 2, i = TORUS_R + TORUS_r * Math.cos(u);
  return { x: i * Math.cos(l), y: i * Math.sin(l), z: TORUS_r * Math.sin(u) };
};
const cells = (() => { const e = []; for (let n = 0; n < 64; n++) for (let t = 0; t < 64; t++) { const r = joinMask(n, t, 0); e.push({ a: n, b: t, mask: r, k: popcount(r), center: Lp(n, t) }); } return e; })();

export function naiveDraw(ctx, c, w, h, cam, current, cull = false) {
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, c.width, c.height);
  const H = w / 2 + cam.tx, O = h / 2 + cam.ty, B = (Math.min(w, h) / 2 / (TORUS_R + TORUS_r)) * 0.92 * cam.scale;
  const ye = Math.cos(cam.rotX), K = Math.sin(cam.rotX), pe = Math.cos(cam.rotY), Kn = Math.sin(cam.rotY);
  const _t = (I) => { const G = I.x * pe + I.z * Kn, Ye = -I.x * Kn + I.z * pe, kt = I.y * ye - Ye * K, Cn = I.y * K + Ye * ye; return { x: H + G * B, y: O + kt * B, z: Cn }; };
  const be = [];
  for (const I of cells) {
    if (cull) { const l = (I.a / 64) * Math.PI * 2, u = (I.b / 64) * Math.PI * 2, nx = Math.cos(u) * Math.cos(l), ny = Math.cos(u) * Math.sin(l), nz = Math.sin(u); if (ny * K + (-nx * Kn + nz * pe) * ye < -0.04) continue; }
    const G = _t(I.center);
    if (G.x < -30 || G.x > w + 30 || G.y < -30 || G.y > h + 30) continue;
    const Ye = [];
    for (let kt = 0; kt < 6; kt++) { const Cn = hexVertexLattice(I.a, I.b, kt); const Nt = _t(Lp(Cn.a, Cn.b)); Ye.push({ x: Nt.x, y: Nt.y }); }
    be.push({ x: G.x, y: G.y, z: G.z, cell: I, verts: Ye });
  }
  be.sort((I, G) => I.z - G.z);
  for (const I of be) {
    const G = harmonyColor(I.cell.mask), isCur = I.cell.mask === current;
    const path = () => { ctx.beginPath(); I.verts.forEach((Nt, i) => (i === 0 ? ctx.moveTo(Nt.x, Nt.y) : ctx.lineTo(Nt.x, Nt.y))); ctx.closePath(); };
    ctx.globalAlpha = 1; ctx.fillStyle = G; path(); ctx.fill(); path();
    ctx.strokeStyle = "rgba(8,14,17,0.35)"; ctx.lineWidth = Math.max(0.5, Math.min(0.9, B * 0.35)); ctx.stroke();
    if (isCur) { path(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5; ctx.stroke(); }
  }
}
