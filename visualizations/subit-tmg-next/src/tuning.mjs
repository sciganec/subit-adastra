// Системи строю. Семантика збережена з оригіналу: тоніка зберігає рівномірно-темперовану висоту,
// решта ступенів зсувається на (чистий інтервал / темперований інтервал).
import { mod12 } from "./core.mjs";

const frac = (n, d) => n / d;
export const TUNINGS = {
  equal: { name: "Equal", label: "Рівномірно темперований", ratios: Array.from({ length: 12 }, (_, i) => 2 ** (i / 12)) },
  just: {
    name: "Just", label: "Чистий (5-limit)",
    ratios: [frac(1, 1), frac(16, 15), frac(9, 8), frac(6, 5), frac(5, 4), frac(4, 3), frac(45, 32), frac(3, 2), frac(8, 5), frac(5, 3), frac(16, 9), frac(15, 8)],
  },
  pythagorean: {
    name: "Pythagorean", label: "Піфагорів",
    ratios: [frac(1, 1), frac(256, 243), frac(9, 8), frac(32, 27), frac(81, 64), frac(4, 3), frac(729, 512), frac(3, 2), frac(128, 81), frac(27, 16), frac(16, 9), frac(243, 128)],
  },
};
export const TUNING_IDS = Object.keys(TUNINGS);

/** Частота MIDI-ноти (A4 = 69 = `a4` Гц) у заданому строї відносно тоніки (клас висоти 0–11). */
export function frequency(midi, tuning = "equal", tonic = 0, a4 = 440) {
  const t = TUNINGS[tuning];
  if (!t) throw new Error(`Невідомий стрій: ${tuning}`);
  const equal = a4 * 2 ** ((midi - 69) / 12);
  if (tuning === "equal") return equal;
  const degree = mod12(midi - tonic);
  return equal * (t.ratios[degree] / 2 ** (degree / 12));
}

/** Відхилення ступеня від рівномірної темперації, центи. */
export const centsFromEqual = (tuning, degree) => 1200 * Math.log2(TUNINGS[tuning].ratios[mod12(degree)] / 2 ** (mod12(degree) / 12));
