// Експорт траєкторії в Standard MIDI File (формат 0). Без залежностей; повертає Uint8Array.
import { isMask, maskToPcs } from "./core.mjs";

export const PPQ = 480;

/** Variable-length quantity (SMF). */
export function vlq(n) {
  if (!Number.isInteger(n) || n < 0 || n > 0x0fffffff) throw new RangeError(`VLQ поза діапазоном: ${n}`);
  const out = [n & 0x7f];
  while ((n >>= 7) > 0) out.unshift((n & 0x7f) | 0x80);
  return out;
}
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u16 = (n) => [(n >> 8) & 255, n & 255];

/**
 * @param {number[]} masks   траєкторія (маски 0–4095); 0 = пауза
 * @param {{bpm?:number, beatsPerChord?:number, velocity?:number, base?:number, channel?:number}} o
 * Голоси: кожен клас висоти ставиться на base + pc (замкнене розташування в межах октави від base, за замовчуванням C4=60).
 */
export function trajectoryToMidi(masks, { bpm = 84, beatsPerChord = 1, velocity = 80, base = 60, channel = 0 } = {}) {
  if (!Array.isArray(masks) || masks.length === 0) throw new Error("Порожня траєкторія");
  if (!masks.every(isMask)) throw new Error("Траєкторія має містити маски 0–4095");
  if (!(bpm >= 20 && bpm <= 300)) throw new RangeError("bpm має бути в межах 20–300");
  if (!(beatsPerChord > 0)) throw new RangeError("beatsPerChord має бути > 0");
  if (!(velocity >= 1 && velocity <= 127)) throw new RangeError("velocity 1–127");
  if (!(base >= 0 && base <= 115)) throw new RangeError("base 0–115");
  const dur = Math.round(PPQ * beatsPerChord), ch = channel & 15, vel = Math.round(velocity);

  const events = []; // {tick, order (0=off,1=on), bytes}
  masks.forEach((m, i) => {
    const t = i * dur;
    for (const pc of maskToPcs(m)) {
      events.push({ tick: t, order: 1, bytes: [0x90 | ch, base + pc, vel] });
      events.push({ tick: t + dur, order: 0, bytes: [0x80 | ch, base + pc, 0] });
    }
  });
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);

  const mpq = Math.round(60_000_000 / bpm);
  const track = [0x00, 0xff, 0x51, 0x03, (mpq >> 16) & 255, (mpq >> 8) & 255, mpq & 255]; // tempo
  let prev = 0;
  for (const e of events) { track.push(...vlq(e.tick - prev), ...e.bytes); prev = e.tick; }
  const end = masks.length * dur;
  track.push(...vlq(Math.max(0, end - prev)), 0xff, 0x2f, 0x00); // end of track

  return Uint8Array.from([
    0x4d, 0x54, 0x68, 0x64, ...u32(6), ...u16(0), ...u16(1), ...u16(PPQ),
    0x4d, 0x54, 0x72, 0x6b, ...u32(track.length), ...track,
  ]);
}
