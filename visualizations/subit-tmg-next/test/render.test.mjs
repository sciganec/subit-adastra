import test from "node:test";
import assert from "node:assert/strict";
import * as R from "../src/render.mjs";
import { splitMask } from "../src/core.mjs";

test("геометрія: 4096 клітин на кожен вигляд, 6 вершин, маски ін'єктивні", () => {
  for (const kind of R.VIEW_KINDS) {
    const g = R.buildGeometry(kind);
    assert.equal(g.masks.length, 4096);
    assert.equal(g.verts.length, 4096 * 18);
    assert.equal(new Set(g.masks).size, 4096);
  }
});

test("геометрія кешується (та сама посилання)", () => {
  assert.equal(R.buildGeometry("torus"), R.buildGeometry("torus"));
});

test("тор: центри лежать на поверхні (відстань до осьового кола = r)", () => {
  const g = R.buildGeometry("torus");
  for (let i = 0; i < 4096; i += 97) {
    const x = g.centers[i * 3], y = g.centers[i * 3 + 1], z = g.centers[i * 3 + 2];
    assert.ok(Math.abs(Math.hypot(Math.hypot(x, y) - R.TORUS_R, z) - R.TORUS_r) < 1e-3);
  }
});

test("тор: нормалі одиничні і спрямовані назовні", () => {
  const g = R.buildGeometry("torus");
  for (let i = 0; i < 4096; i += 53) {
    const n = [g.normals[i*3], g.normals[i*3+1], g.normals[i*3+2]];
    assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-5);
    const c = [g.centers[i*3], g.centers[i*3+1], g.centers[i*3+2]];
    const ring = Math.hypot(c[0], c[1]), k = R.TORUS_R / ring;
    const axis = [c[0] * k, c[1] * k, 0];
    const out = [c[0]-axis[0], c[1]-axis[1], c[2]];
    assert.ok(n[0]*out[0] + n[1]*out[1] + n[2]*out[2] > 0);
  }
});

test("циліндр: усі центри на радіусі 95 навколо осі y", () => {
  const g = R.buildGeometry("cylinder");
  for (let i = 0; i < 4096; i += 31) assert.ok(Math.abs(Math.hypot(g.centers[i*3], g.centers[i*3+2]) - 95) < 1e-3);
});

test("сітка: z = 0, три вигляди дають різні центри", () => {
  const f = R.buildGeometry("flat"), t = R.buildGeometry("torus"), c = R.buildGeometry("cylinder");
  for (let i = 0; i < 4096; i += 31) assert.equal(f.centers[i*3+2], 0);
  assert.notDeepEqual([...f.centers.slice(0, 60)], [...t.centers.slice(0, 60)]);
  assert.notDeepEqual([...c.centers.slice(0, 60)], [...t.centers.slice(0, 60)]);
});

test("вершини шестикутника: 6 різних точок навколо центра, рівновіддалені (ґратка)", () => {
  const ds = [];
  for (let t = 0; t < 6; t++) { const p = R.hexVertexLattice(10, 10, t); ds.push(Math.hypot(p.a - 10 + (p.b - 10) / 2, ((p.b - 10) * Math.sqrt(3)) / 2)); }
  const m = ds.reduce((x, y) => x + y) / 6;
  for (const d of ds) assert.ok(Math.abs(d - m) < 1e-9);
});

test("cellIndexOfMask узгоджений зі splitMask", () => {
  for (let m = 0; m < 4096; m += 41) { const { a, b } = splitMask(m); assert.equal(R.cellIndexOfMask(m), a * 64 + b); }
});

test("кольори: кількість унікальних у режимах", () => {
  assert.equal(R.kColor(0), "#6b7a80");
  assert.equal(R.harmonyColor(0), "#6b7a80");
  assert.equal(R.harmonyColor(4095), "#f4f7f7");
  assert.match(R.abColor(3), /^hsl\(/);
});
