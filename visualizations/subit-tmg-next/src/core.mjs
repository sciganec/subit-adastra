// SUBIT-TMG core: чисті функції без залежностей від DOM/React.
// Перенесено з мінімізованого бандла subit-tmg-viz.html; поведінка збережена.

export const NOTE_NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];

export const mod12 = (n) => ((n % 12) + 12) % 12;
export const noteName = (n) => NOTE_NAMES[mod12(n)];
export const popcount = (m) => { let c = 0; for (let i = 0; i < 12; i++) if ((m >> i) & 1) c++; return c; };
export const maskToPcs = (m) => { const r = []; for (let i = 0; i < 12; i++) if ((m >> i) & 1) r.push(i); return r; };
export const pcsToMask = (pcs) => pcs.reduce((m, p) => m | (1 << mod12(p)), 0);
export const isMask = (m) => Number.isInteger(m) && m >= 0 && m <= 4095;

// ---- 24 тризвуки: id = 2r + q (q=0 мажор, q=1 мінор) ----
export const TRIADS = Array.from({ length: 24 }, (_, id) => {
  const r = id >> 1, q = id & 1;
  const set = q === 0 ? [r, mod12(r + 4), mod12(r + 7)] : [r, mod12(r + 3), mod12(r + 7)];
  return { id, r, q, set, label: `${noteName(r)}${q ? "m" : ""}` };
});
export const triadMask = (id) => pcsToMask(TRIADS[id].set);
const MASK_TO_TRIAD = new Map(TRIADS.map((t) => [triadMask(t.id), t.id]));
export const triadIdFromMask = (m) => (MASK_TO_TRIAD.has(m) ? MASK_TO_TRIAD.get(m) : null);

export function chordName(m) {
  const id = triadIdFromMask(m);
  if (id !== null) {
    const t = TRIADS[id];
    return t.q === 0 ? `${noteName(t.r)}-dur` : `${noteName(t.r).toLowerCase()}-moll`;
  }
  if (m === 0) return "∅";
  if (popcount(m) === 12) return "12 нот";
  return maskToPcs(m).map(noteName).join(" ");
}

// ---- P, L, R ----
export const P = (t) => TRIADS[2 * t.r + (1 - t.q)];
export const L = (t) => (t.q === 0 ? TRIADS[2 * mod12(t.r + 4) + 1] : TRIADS[2 * mod12(t.r - 4) + 0]);
export const R = (t) => (t.q === 0 ? TRIADS[2 * mod12(t.r - 3) + 1] : TRIADS[2 * mod12(t.r + 3) + 0]);
export const plrNeighbors = (id) => [P(TRIADS[id]).id, L(TRIADS[id]).id, R(TRIADS[id]).id];

export function buildPlrDistances() {
  const dist = Array.from({ length: 24 }, () => Array(24).fill(Infinity));
  for (let s = 0; s < 24; s++) {
    const queue = [s];
    dist[s][s] = 0;
    for (let h = 0; h < queue.length; h++) {
      const u = queue[h];
      for (const v of plrNeighbors(u)) if (dist[s][v] === Infinity) { dist[s][v] = dist[s][u] + 1; queue.push(v); }
    }
  }
  let diameter = 0;
  for (const row of dist) for (const d of row) diameter = Math.max(diameter, d);
  return { dist, diameter };
}
export const PLR = buildPlrDistances();

// ---- Метрики ----
export const circ12 = (a, b) => { const d = Math.abs(mod12(a - b)); return Math.min(d, 12 - d); };
export const dCH = (a, b) => popcount(a ^ b);

/** Мінімальна вартість зіставлення голосів (DP по маскам). Нестача голосів коштує 6 за голос. */
export function matchCost(A, B) {
  if (A.length === 0 && B.length === 0) return 0;
  if (A.length === 0) return 6 * B.length;
  if (B.length === 0) return 6 * A.length;
  const small = A.length <= B.length ? A : B;
  const big = A.length <= B.length ? B : A;
  const full = 1 << big.length;
  const dp = new Array(full).fill(Infinity);
  dp[0] = 0;
  for (let used = 0; used < full; used++) {
    if (dp[used] === Infinity) continue;
    const k = popcount(used);
    if (k >= small.length) continue;
    for (let j = 0; j < big.length; j++) {
      if ((used >> j) & 1) continue;
      const nu = used | (1 << j), c = dp[used] + circ12(small[k], big[j]);
      if (c < dp[nu]) dp[nu] = c;
    }
  }
  let best = Infinity;
  for (let used = 0; used < full; used++) {
    if (popcount(used) !== small.length) continue;
    best = Math.min(best, dp[used] + 6 * (big.length - small.length));
  }
  return best;
}
export const dVL = (maskA, maskB) => matchCost(maskToPcs(maskA), maskToPcs(maskB));

/** Ентропія відповідності (біти): softmax(-δ) по кожному голосу, усереднено. */
export function matchEntropy(A, B) {
  if (!A.length || !B.length) return 0;
  let total = 0;
  for (const a of A) {
    const w = B.map((b) => Math.exp(-circ12(a, b)));
    const s = w.reduce((x, y) => x + y, 0);
    let h = 0;
    for (const x of w) { const p = x / s; if (p > 0) h -= p * Math.log2(p); }
    total += h;
  }
  return total / A.length;
}

// ---- Вкладення 12-бітної маски в 64×64: дві 6-бітні половини ----
export function splitMask(mask, shift = 0) {
  let a = 0, b = 0;
  for (let i = 0; i < 6; i++) {
    if ((mask >> mod12(shift + i)) & 1) a |= 1 << i;
    if ((mask >> mod12(shift + 6 + i)) & 1) b |= 1 << i;
  }
  return { a, b };
}
export function joinMask(a, b, shift = 0) {
  let m = 0;
  for (let i = 0; i < 6; i++) {
    if ((a >> i) & 1) m |= 1 << mod12(shift + i);
    if ((b >> i) & 1) m |= 1 << mod12(shift + 6 + i);
  }
  return m;
}
const torus64 = (x, y) => Math.min(Math.abs(x - y), 64 - Math.abs(x - y));
/** Геометрична відстань на торі 64×64 між масками. */
export function dGeo(maskA, maskB) {
  const p = splitMask(maskA), q = splitMask(maskB);
  return Math.hypot(torus64(p.a, q.a), torus64(p.b, q.b));
}

/**
 * Найближчі сусіди стану серед 24 тризвуків.
 * Повертає ДВА незалежні рейтинги (геометрія, зіставлення) та їх об'єднання.
 * Числа не змішуються в єдину метрику (DO NOT COLLAPSE); `union` — лише перелік id.
 */
export function nearestNeighbors(mask, topN = 5) {
  const pcs = maskToPcs(mask);
  const rows = TRIADS.map((t) => {
    const m = triadMask(t.id), q = maskToPcs(m);
    return { id: t.id, label: t.label, mask: m, geo: dGeo(mask, m), cost: matchCost(pcs, q), ent: matchEntropy(pcs, q) };
  });
  const byGeo = [...rows].sort((x, y) => x.geo - y.geo || x.label.localeCompare(y.label)).slice(0, topN);
  const byMatch = [...rows].sort((x, y) => x.cost - y.cost || x.ent - y.ent || x.label.localeCompare(y.label)).slice(0, topN);
  const ids = (xs) => new Set(xs.map((x) => x.id));
  const g = ids(byGeo), m = ids(byMatch);
  return {
    byGeo, byMatch,
    onlyGeo: byGeo.filter((x) => !m.has(x.id)),
    onlyMatch: byMatch.filter((x) => !g.has(x.id)),
    union: [...new Set([...g, ...m])],
    differs: byGeo.some((x) => !m.has(x.id)),
  };
}

// ---- 44 тропи Гауера: орбіти шеститонових піврядів під транспозиціями + доповнення ----
const lexCmp = (a, b) => { for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i]; return a.length - b.length; };
const complement = (pcs) => { const r = []; for (let i = 0; i < 12; i++) if (!pcs.includes(i)) r.push(i); return r; };
const transpose = (pcs, k) => pcs.map((p) => mod12(p + k)).sort((x, y) => x - y);

/** Канонічний представник класу {H, K} за транспозиціями (лексикографічний мінімум). */
export function canonicalHexachord(pcs) {
  let best = null;
  for (const base of [pcs, complement(pcs)])
    for (let k = 0; k < 12; k++) { const u = transpose(base, k); if (!best || lexCmp(u, best) < 0) best = u; }
  return best;
}

/** Сигнатура образу в 64×64, інваріантна до заміни (a,b)→(b,a) та 63-x. */
export function signatureOf(a, b) {
  const v = [[a, b], [b, a], [63 - a, 63 - b], [63 - b, 63 - a]].sort(lexCmp);
  return `${v[0][0]},${v[0][1]}`;
}

export function buildTropes() {
  const classes = new Map();
  for (let m = 0; m < 4096; m++) {
    if (popcount(m) !== 6) continue;
    const c = canonicalHexachord(maskToPcs(m));
    classes.set(c.join(","), c);
  }
  const keys = [...classes.keys()].sort((x, y) => lexCmp(x.split(",").map(Number), y.split(",").map(Number)));
  if (keys.length !== 44) throw new Error(`Очікувалось 44 тропи, отримано ${keys.length}`);
  return keys.map((key, i) => {
    const H = classes.get(key), K = complement(H);
    const maskH = pcsToMask(H), maskK = pcsToMask(K);
    let selfCount = 0, complementCount = 0, phase = null;
    for (let k = 1; k < 12; k++) if (lexCmp(transpose(H, k), H) === 0) selfCount++;
    for (let k = 0; k < 12; k++) if (lexCmp(transpose(H, k), K) === 0) { complementCount++; if (phase === null) phase = k; }
    // Тип: «ендо» якщо транспозиція переводить H у доповнення K; «полі» якщо H має нетривіальну самосиметрію.
    const typeLabel = `${complementCount > 0 ? "ендо" : "екзо"}-${selfCount > 0 ? "полі" : "моно"}симетрія`;
    const phiH = splitMask(maskH), phiK = splitMask(maskK);
    const orbit = new Set();
    for (let k = 0; k < 12; k++) { orbit.add(pcsToMask(transpose(H, k))); orbit.add(pcsToMask(transpose(K, k))); }
    return {
      id: `trope-${i + 1}`, index: i + 1, H, K, maskH, maskK, selfCount, complementCount,
      typeLabel, phase: phase === null ? null : `+${phase}`,
      phiH, phiK, signature: signatureOf(phiH.a, phiH.b), orbitMasks: [...orbit].sort((x, y) => x - y),
    };
  });
}
export const TROPES = buildTropes();

/** Групи тропів із однаковою сигнатурою = згортання розрізнень у 64×64. */
export function tropeCollapses(tropes = TROPES) {
  const by = new Map();
  for (const t of tropes) { const g = by.get(t.signature) || []; g.push(t); by.set(t.signature, g); }
  return [...by.values()].filter((g) => g.length > 1);
}
export function checkTropes(tropes = TROPES) {
  const groups = tropeCollapses(tropes);
  const distinct = new Set(tropes.map((t) => t.signature)).size;
  return {
    total: tropes.length, preserved: distinct, collapsed: tropes.length - distinct,
    groups: groups.map((g) => ({ signature: g[0].signature, tropes: g.map((t) => `Троп ${t.index}`) })),
  };
}

// ---- Навігація по клітинах 64×64 (клавіатура/доступність) ----
export const DIRECTIONS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
/** Зсув на одну клітину по тору 64×64 (обгортка по обох осях). Повертає нову маску. */
export function moveCell(mask, dir) {
  const d = DIRECTIONS[dir];
  if (!d) throw new Error(`Невідомий напрям: ${dir}`);
  const { a, b } = splitMask(mask);
  return joinMask((a + d[0] + 64) % 64, (b + d[1] + 64) % 64);
}
/** Текстовий опис клітини для скрінрідерів. */
export function describeCell(mask) {
  const { a, b } = splitMask(mask), n = popcount(mask);
  const notes = n === 0 ? "без нот" : maskToPcs(mask).map(noteName).join(" ");
  const word = n === 1 ? "нота" : n >= 2 && n <= 4 ? "ноти" : "нот";
  const name = triadIdFromMask(mask) !== null ? `${chordName(mask)}, ` : "";
  return `Клітина a=${a}, b=${b}: ${name}маска ${mask}, ${n} ${word}: ${notes}`;
}
