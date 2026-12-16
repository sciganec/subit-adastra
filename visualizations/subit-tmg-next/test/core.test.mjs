import test from "node:test";
import assert from "node:assert/strict";
import * as C from "../src/core.mjs";

test("24 тризвуки, маска C-dur = 145", () => {
  assert.equal(C.TRIADS.length, 24);
  assert.equal(C.triadMask(0), 145);
  assert.equal(C.chordName(145), "C-dur");
  assert.equal(C.chordName(C.triadMask(1)), "c-moll");
});

test("P, L, R — інволюції", () => {
  for (const t of C.TRIADS) for (const f of [C.P, C.L, C.R]) assert.equal(f(f(t)).id, t.id);
});

test("PLR: приклади C↔Em = L, діаметр 5, симетрія", () => {
  assert.equal(C.L(C.TRIADS[0]).label, "Em");
  assert.equal(C.PLR.diameter, 5);
  for (let i = 0; i < 24; i++) for (let j = 0; j < 24; j++) assert.equal(C.PLR.dist[i][j], C.PLR.dist[j][i]);
});

test("d_CH та d_VL для C ↔ Em (з README)", () => {
  const c = C.triadMask(0), em = C.triadMask(2 * 4 + 1);
  assert.equal(C.dCH(c, em), 2);
  assert.equal(C.dVL(c, em), 1);
});

test("d_CH = popcount(xor) та d_VL симетрична на вибірці", () => {
  for (let a = 0; a < 4096; a += 137) for (let b = 0; b < 4096; b += 211) {
    assert.equal(C.dCH(a, b), C.maskToPcs(a ^ b).length);
    assert.equal(C.dVL(a, b), C.dVL(b, a));
  }
});

test("Φ: split/join ін'єктивна на 4096 і є оберненою", () => {
  const seen = new Set();
  for (let a = 0; a < 64; a++) for (let b = 0; b < 64; b++) {
    const m = C.joinMask(a, b);
    seen.add(m);
    assert.deepEqual(C.splitMask(m), { a, b });
  }
  assert.equal(seen.size, 4096);
});

test("dGeo: нуль на собі, симетрія, тор (обгортка 64)", () => {
  assert.equal(C.dGeo(145, 145), 0);
  assert.equal(C.dGeo(C.joinMask(0, 0), C.joinMask(63, 0)), 1);
  assert.equal(C.dGeo(145, 2180), C.dGeo(2180, 145));
});

test("44 тропи: сигнатури збігаються з правилом, усі розрізнення збережені (0 згортань)", () => {
  assert.equal(C.TROPES.length, 44);
  for (const t of C.TROPES) assert.equal(C.signatureOf(t.phiH.a, t.phiH.b), t.signature);
  const r = C.checkTropes();
  // Факт, зафіксований вимірюванням: у поточному правилі сигнатура ін'єктивна на 44 тропах.
  assert.equal(r.preserved, 44);
  assert.equal(r.collapsed, 0);
  assert.deepEqual(r.groups, []);
});

test("tropeCollapses/checkTropes знаходять згортання, якщо вони є (синтетичний набір)", () => {
  const fake = [{ ...C.TROPES[0] }, { ...C.TROPES[1], signature: C.TROPES[0].signature }, { ...C.TROPES[2] }];
  const r = C.checkTropes(fake);
  assert.equal(r.collapsed, 1);
  assert.equal(r.preserved, 2);
  assert.equal(r.groups.length, 1);
});

test("тропи: H і K — доповнення, по 6 нот, орбіта ≤ 24 масок", () => {
  for (const t of C.TROPES) {
    assert.equal(t.H.length, 6); assert.equal(t.K.length, 6);
    assert.equal(t.maskH & t.maskK, 0); assert.equal(t.maskH | t.maskK, 4095);
    assert.ok(t.orbitMasks.length <= 24);
  }
});

test("подвійна метрика: для якогось тризвука списки сусідів різняться", () => {
  const diff = C.TRIADS.some((t) => C.nearestNeighbors(C.triadMask(t.id)).differs);
  assert.ok(diff);
});

test("nearestNeighbors: топ-5, без самого себе серед дублікатів не гарантується, але id унікальні", () => {
  const n = C.nearestNeighbors(145);
  assert.equal(n.byGeo.length, 5);
  assert.equal(new Set(n.byGeo.map((x) => x.id)).size, 5);
  assert.equal(n.byGeo[0].id, 0);
});

test("moveCell: обгортка по тору, зворотні напрями, ін'єктивність", () => {
  const m = C.joinMask(63, 0);
  assert.deepEqual(C.splitMask(C.moveCell(m, "right")), { a: 0, b: 0 });
  assert.deepEqual(C.splitMask(C.moveCell(m, "up")), { a: 63, b: 63 });
  for (let x = 0; x < 4096; x += 97) {
    assert.equal(C.moveCell(C.moveCell(x, "left"), "right"), x);
    assert.equal(C.moveCell(C.moveCell(x, "down"), "up"), x);
    assert.notEqual(C.moveCell(x, "right"), x);
  }
  // 64 кроків повертають у ту саму клітину
  let y = 145; for (let i = 0; i < 64; i++) y = C.moveCell(y, "right"); assert.equal(y, 145);
  assert.throws(() => C.moveCell(145, "diag"), /напрям/);
});

test("describeCell: містить назву акорду, координати, маску та ноти", () => {
  const t = C.describeCell(145);
  assert.match(t, /C-dur/); assert.match(t, /маска 145/); assert.match(t, /C E G/); assert.match(t, /3 ноти/);
  assert.doesNotMatch(C.describeCell(146), /C♯ E G.*C♯ E G/); assert.match(C.describeCell(0), /без нот/); assert.match(C.describeCell(1), /1 нота/);
});
