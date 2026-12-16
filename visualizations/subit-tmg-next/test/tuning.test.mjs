import test from "node:test";
import assert from "node:assert/strict";
import { frequency, centsFromEqual, TUNINGS, TUNING_IDS } from "../src/tuning.mjs";

const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≉ ${b}`);

test("equal: A4=440, C4≈261.6256, октава = ×2", () => {
  near(frequency(69), 440); near(frequency(60), 261.6255653, 1e-4); near(frequency(72) / frequency(60), 2);
});
test("just: велика терція від тоніки = 5/4, квінта = 3/2, тоніка не зсувається", () => {
  const c = frequency(60, "just"); near(c, frequency(60, "equal"));
  near(frequency(64, "just") / c, 5 / 4); near(frequency(67, "just") / c, 3 / 2);
});
test("pythagorean: велика терція 81/64, мала терція 32/27", () => {
  const c = frequency(60, "pythagorean");
  near(frequency(64, "pythagorean") / c, 81 / 64); near(frequency(63, "pythagorean") / c, 32 / 27);
});
test("тоніка змінює опорний ступінь (D як тоніка: E = 9/8 від D)", () => {
  near(frequency(64, "just", 2) / frequency(62, "just", 2), 9 / 8);
});
test("відхилення в центах: чиста велика терція ≈ −13.69, піфагорова ≈ +7.82", () => {
  near(centsFromEqual("just", 4), -13.686, 5e-3); near(centsFromEqual("pythagorean", 4), 7.820, 5e-3);
  for (let d = 0; d < 12; d++) near(centsFromEqual("equal", d), 0, 1e-9);
});
test("таблиці: 12 ступенів, перший = 1, зростають", () => {
  for (const id of TUNING_IDS) { const r = TUNINGS[id].ratios; assert.equal(r.length, 12); assert.equal(r[0], 1); for (let i = 1; i < 12; i++) assert.ok(r[i] > r[i - 1]); assert.ok(r[11] < 2); }
});
test("невідомий стрій — помилка", () => assert.throws(() => frequency(60, "meantone"), /Невідомий/));
