import test from "node:test";
import assert from "node:assert/strict";
import { trajectoryToMidi, vlq, PPQ } from "../src/midi.mjs";
import { triadMask } from "../src/core.mjs";

// Мінімальний SMF-парсер для перевірки результату
function parse(b) {
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  assert.equal(String.fromCharCode(...b.slice(0, 4)), "MThd"); assert.equal(dv.getUint32(4), 6);
  const hdr = { format: dv.getUint16(8), tracks: dv.getUint16(10), ppq: dv.getUint16(12) };
  assert.equal(String.fromCharCode(...b.slice(14, 18)), "MTrk");
  const len = dv.getUint32(18); assert.equal(22 + len, b.length, "довжина треку збігається");
  let p = 22, tick = 0; const ev = [];
  while (p < b.length) {
    let d = 0, x; do { x = b[p++]; d = (d << 7) | (x & 0x7f); } while (x & 0x80); tick += d;
    const st = b[p++];
    if (st === 0xff) { const type = b[p++], l = b[p++]; ev.push({ tick, meta: type, data: [...b.slice(p, p + l)] }); p += l; }
    else { ev.push({ tick, st: st & 0xf0, ch: st & 15, note: b[p], vel: b[p + 1] }); p += 2; }
  }
  return { hdr, ev };
}

test("VLQ: відомі значення зі специфікації SMF", () => {
  assert.deepEqual(vlq(0), [0]); assert.deepEqual(vlq(0x7f), [0x7f]); assert.deepEqual(vlq(0x80), [0x81, 0x00]);
  assert.deepEqual(vlq(0x3fff), [0xff, 0x7f]); assert.deepEqual(vlq(0x200000), [0x81, 0x80, 0x80, 0x00]);
  assert.throws(() => vlq(-1)); assert.throws(() => vlq(0x10000000));
});

test("заголовок: формат 0, 1 трек, PPQ 480; темп 84 bpm", () => {
  const { hdr, ev } = parse(trajectoryToMidi([145], { bpm: 84 }));
  assert.deepEqual(hdr, { format: 0, tracks: 1, ppq: PPQ });
  const t = ev.find((e) => e.meta === 0x51); const mpq = (t.data[0] << 16) | (t.data[1] << 8) | t.data[2];
  assert.equal(mpq, Math.round(60e6 / 84));
});

test("C-dur → ноти 60,64,67; потім D-dur → 62,66,69; послідовність і тривалість", () => {
  const { ev } = parse(trajectoryToMidi([triadMask(0), triadMask(4)], { beatsPerChord: 2 }));
  const on = ev.filter((e) => e.st === 0x90), off = ev.filter((e) => e.st === 0x80);
  assert.deepEqual(on.filter((e) => e.tick === 0).map((e) => e.note), [60, 64, 67]);
  assert.deepEqual(on.filter((e) => e.tick === 960).map((e) => e.note), [62, 66, 69]);
  assert.equal(on.length, 6); assert.equal(off.length, 6);
  assert.deepEqual([...new Set(off.map((e) => e.tick))].sort((a, b) => a - b), [960, 1920]);
  assert.equal(ev.at(-1).meta, 0x2f, "кінець треку");
});

test("кожне note-on має парне note-off, паузи (маска 0) не дають нот", () => {
  const { ev } = parse(trajectoryToMidi([0, 145, 0]));
  const on = ev.filter((e) => e.st === 0x90), off = ev.filter((e) => e.st === 0x80);
  assert.equal(on.length, 3); assert.equal(off.length, 3);
  assert.ok(on.every((e) => e.tick === 480));
});

test("note-off раніше за note-on на тому самому такті (без накладання однакових нот)", () => {
  const { ev } = parse(trajectoryToMidi([145, 145]));
  const at = ev.filter((e) => e.tick === 480 && e.st);
  assert.equal(at[0].st, 0x80); assert.equal(at.at(-1).st, 0x90);
});

test("валідація входу", () => {
  assert.throws(() => trajectoryToMidi([]), /Порожня/); assert.throws(() => trajectoryToMidi([4096]), /маски/);
  assert.throws(() => trajectoryToMidi([1], { bpm: 5 })); assert.throws(() => trajectoryToMidi([1], { velocity: 0 }));
  assert.throws(() => trajectoryToMidi([1], { beatsPerChord: 0 })); assert.throws(() => trajectoryToMidi("x"));
});
