// SUBIT-TMG 0.5 — застосунок. Збирається в один HTML (app/build.mjs).
import * as C from "../src/core.mjs";
import { TmgRenderer, DEFAULT_CAMERA, VIEW_KINDS } from "../src/render.mjs";
import { createPersistence } from "../src/persist.mjs";
import { TUNINGS, TUNING_IDS, frequency, centsFromEqual } from "../src/tuning.mjs";
import { trajectoryToMidi } from "../src/midi.mjs";

// Збірка для вікна артефакту (--artifact): без завантажень файлів і без API actions.
const ARTIFACT = __ARTIFACT__; // літерал true/false із build.mjs (--define)
const $ = (id) => document.getElementById(id);
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const MAX_TRAJ = 64;
const COLOR_MODES = ["harmony", "k", "ab"];
const METRICS = ["geometry", "matching", "both"];
const TIMBRES = ["sine", "triangle", "sawtooth", "square", "piano"];

// ---------- Пресети ----------
const fifthsMajors = () => Array.from({ length: 12 }, (_, i) => C.triadMask(2 * ((i * 7) % 12)));
function plrWalk(ops, start = 0) {
  let t = C.TRIADS[start]; const out = [C.triadMask(t.id)];
  for (const o of ops) { t = { P: C.P, L: C.L, R: C.R }[o](t); out.push(C.triadMask(t.id)); }
  return out;
}
const PRESETS = [
  { id: "circle5", name: "Коло квінт", masks: [...fifthsMajors(), C.triadMask(0)] },
  { id: "diatonic", name: "Діатонічний C", masks: [0, 2 * 2 + 1, 2 * 4 + 1, 2 * 5, 2 * 7, 2 * 9 + 1, 2 * 4 + 1, 0].map((id) => C.triadMask(id)) },
  { id: "hexatonic", name: "Гексатонічний цикл (PL)", masks: plrWalk(["P", "L", "P", "L", "P", "L"]) },
  { id: "octatonic", name: "Октатонічний цикл (LR)", masks: plrWalk(["L", "R", "L", "R", "L", "R", "L", "R"]) },
  { id: "diagonal", name: "Діагональ 64×64", masks: [650, 1300, 1950, 2600, 3250, 3900, 650] },
];

// ---------- Стан ----------
const S = {
  current: C.triadMask(0), traj: [...PRESETS[0].masks], presetId: "circle5",
  viewKind: "torus", colorMode: "harmony", highContrast: false, showGrid: true, showTrajLine: true,
  metricMode: "geometry", tropeId: null, hoverTraj: null, cam: { ...DEFAULT_CAMERA },
  sound: { on: true, timbre: "sawtooth", bpm: 84, volume: 0.8, tuning: "equal", tonic: 0 },
};
S.current = S.traj.at(-1);

const readOnly = new URLSearchParams(location.search).get("readonly") === "1";

// ---------- Збереження ----------
function serialize() {
  return {
    schemaVersion: 1, masks: S.traj, currentMask: S.current,
    settings: {
      viewKind: S.viewKind, colorMode: S.colorMode, highContrast: S.highContrast, showGrid: S.showGrid, showTrajLine: S.showTrajLine,
      metricMode: S.metricMode, selectedTropeId: S.tropeId, activePresetId: S.presetId,
      timbre: S.sound.timbre, bpm: S.sound.bpm, volume: S.sound.volume, soundOn: S.sound.on, tuning: S.sound.tuning, tonic: S.sound.tonic,
      view: { ...S.cam },
    },
  };
}
/** Нормалізує й перевіряє стан (сумісний із v0/v1 оригіналу). Кидає помилку для зовсім непридатного значення. */
function migrate(v) {
  if (!v || typeof v !== "object") throw new Error("Недійсний стан");
  if (v.schemaVersion !== undefined && v.schemaVersion !== 1) throw new Error(`Невідома версія стану: ${v.schemaVersion}`);
  let masks = Array.isArray(v.masks) ? v.masks.filter(C.isMask).slice(-MAX_TRAJ) : [];
  if (!masks.length) masks = [C.isMask(v.currentMask) ? v.currentMask : 145];
  const s = v.settings && typeof v.settings === "object" ? v.settings : {};
  const view = s.view && typeof s.view === "object" ? s.view : {};
  const num = (x, d, lo, hi) => (typeof x === "number" && Number.isFinite(x) ? clamp(x, lo, hi) : d);
  return {
    schemaVersion: 1, masks, currentMask: C.isMask(v.currentMask) ? v.currentMask : masks.at(-1),
    settings: {
      viewKind: VIEW_KINDS.includes(s.viewKind) ? s.viewKind : "torus",
      colorMode: COLOR_MODES.includes(s.colorMode) ? s.colorMode : "harmony",
      highContrast: s.highContrast === true, showGrid: s.showGrid !== false, showTrajLine: s.showTrajLine !== false,
      metricMode: METRICS.includes(s.metricMode) ? s.metricMode : "geometry",
      selectedTropeId: C.TROPES.some((t) => t.id === s.selectedTropeId) ? s.selectedTropeId : null,
      activePresetId: typeof s.activePresetId === "string" ? s.activePresetId : null,
      timbre: TIMBRES.includes(s.timbre) ? s.timbre : (s.timbre === "organ" || s.timbre === "strings" ? "sawtooth" : s.timbre === "pluck" ? "triangle" : "sawtooth"),
      bpm: num(s.bpm, 84, 60, 180), volume: num(s.volume, 0.8, 0, 1), soundOn: s.soundOn !== false,
      tuning: TUNING_IDS.includes(s.tuning) ? s.tuning : "equal", tonic: Number.isInteger(s.tonic) ? C.mod12(s.tonic) : 0,
      view: { scale: num(view.scale, 1, 0.4, 4), tx: num(view.tx, 0, -2000, 2000), ty: num(view.ty, 0, -2000, 2000), rotX: num(view.rotX, DEFAULT_CAMERA.rotX, -1.5, 1.5), rotY: num(view.rotY, DEFAULT_CAMERA.rotY, -100, 100) },
    },
    updated: typeof v.updated === "string" ? v.updated : undefined,
  };
}
function applyState(v) {
  const s = v.settings;
  S.traj = [...v.masks]; S.current = v.currentMask; S.viewKind = s.viewKind; S.colorMode = s.colorMode; S.highContrast = s.highContrast;
  S.showGrid = s.showGrid; S.showTrajLine = s.showTrajLine; S.metricMode = s.metricMode; S.tropeId = s.selectedTropeId; S.presetId = s.activePresetId;
  S.sound = { on: s.soundOn, timbre: s.timbre, bpm: s.bpm, volume: s.volume, tuning: s.tuning, tonic: s.tonic };
  S.cam = { ...DEFAULT_CAMERA, ...s.view };
}

// Транспорт: спільний API `actions` (якщо розгорнуто з ним), інакше локальне сховище.
async function remoteCall(action, args) {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 3000);
  try {
    const r = await fetch("actions", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, args }), signal: ctl.signal });
    const j = await r.json();
    if (!r.ok || j.error) throw new Error(j.error || `Помилка ${r.status}`);
    return j.data;
  } finally { clearTimeout(t); }
}
const memStore = new Map();
function localCall(action, args) {
  const key = `subit-tmg-v05:${args.collection}`;
  const read = () => { try { const raw = localStorage.getItem(key); if (raw) return JSON.parse(raw); } catch { /* сховище недоступне */ } return memStore.get(key) || []; };
  const write = (rows) => { memStore.set(key, rows); try { localStorage.setItem(key, JSON.stringify(rows)); } catch { /* лишається в пам'яті */ } };
  const rows = read();
  if (action === "records.list") return Promise.resolve({ records: rows });
  if (action === "records.create") { const id = `r${Date.now().toString(36)}`; write([...rows, { id, value: args.value }]); return Promise.resolve({ id }); }
  if (action === "records.replace") { write(rows.map((r) => (r.id === args.id ? { id: r.id, value: args.value } : r))); return Promise.resolve({}); }
  return Promise.reject(new Error(`Невідома дія: ${action}`));
}
async function pickTransport() {
  if (ARTIFACT || location.protocol === "file:") return { kind: "local", call: localCall }; // спільного API на диску немає
  try { await remoteCall("records.list", { collection: "tmg_main" }); return { kind: "shared", call: remoteCall }; }
  catch { return { kind: "local", call: localCall }; }
}

let persist = null, transportKind = "local", loaded = false;
const statusEl = $("status");
function onStatus(s) {
  const where = transportKind === "shared" ? "спільно" : "локально";
  statusEl.classList.toggle("err", s.status === "error" || s.status === "conflict");
  if (readOnly) { statusEl.textContent = "Лише перегляд"; return; }
  if (s.status === "pending") statusEl.textContent = "Є зміни…";
  else if (s.status === "saving") statusEl.textContent = "Збереження…";
  else if (s.status === "saved") statusEl.textContent = `Збережено (${where})${s.savedAt ? " " + new Date(s.savedAt).toLocaleTimeString("uk-UA", { hour: "2-digit", minute: "2-digit" }) : ""}`;
  else if (s.status === "error") statusEl.textContent = "Помилка збереження — повторимо";
  else if (s.status === "conflict") {
    statusEl.textContent = "Конфлікт збереження";
    $("bannerText").textContent = "Інший автор зберіг новішу версію. Що зробити з вашими змінами?";
    $("banner").hidden = false;
  }
  if (s.status === "saved") $("banner").hidden = true;
}
const touch = () => { if (loaded && persist && !readOnly) persist.schedule(serialize()); };

// ---------- Звук ----------
const audio = { ctx: null, master: null, timer: null, playing: false, idx: 0 };
function ensureAudio() {
  if (!audio.ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { announce("Браузер не підтримує Web Audio."); return null; }
    const ctx = new AC(), g = ctx.createGain(), comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 20; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.25;
    g.connect(comp); comp.connect(ctx.destination); audio.ctx = ctx; audio.master = g;
  }
  audio.master.gain.value = S.sound.volume * 0.5;
  if (audio.ctx.state === "suspended") audio.ctx.resume().catch(() => {});
  return audio.ctx;
}
const ENV = { sine: [0.01, 0.1, 0.9, 0.3], triangle: [0.008, 0.25, 0.4, 0.35], sawtooth: [0.01, 0.05, 0.85, 0.25], square: [0.008, 0.08, 0.7, 0.25], piano: [0.005, 0.35, 0.25, 0.4] };
function playChord(mask, dur) {
  if (!S.sound.on) return;
  const ctx = ensureAudio(); if (!ctx) return;
  const pcs = C.maskToPcs(mask); if (!pcs.length) return;
  const [a, d, sus, rel] = ENV[S.sound.timbre] || ENV.sawtooth, now = ctx.currentTime, peak = 0.6 / Math.sqrt(pcs.length);
  for (const pc of pcs) {
    const osc = ctx.createOscillator(), env = ctx.createGain();
    osc.type = S.sound.timbre === "piano" ? "triangle" : S.sound.timbre;
    osc.frequency.value = frequency(60 + pc, S.sound.tuning, S.sound.tonic);
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(peak, now + a);
    env.gain.linearRampToValueAtTime(peak * sus, now + a + d);
    env.gain.setValueAtTime(peak * sus, now + Math.max(a + d, dur));
    env.gain.linearRampToValueAtTime(0.0001, now + Math.max(a + d, dur) + rel);
    osc.connect(env); env.connect(audio.master);
    osc.start(now); osc.stop(now + Math.max(a + d, dur) + rel + 0.05);
  }
}
function stopPlayback() {
  if (audio.timer) clearTimeout(audio.timer);
  audio.timer = null; audio.playing = false;
  $("play").textContent = "▶ Відтворити"; $("play").setAttribute("aria-pressed", "false");
}
function startPlayback() {
  if (audio.playing) return stopPlayback();
  if (S.traj.length < 1) return;
  audio.playing = true; audio.idx = 0; $("play").textContent = "⏸ Стоп"; $("play").setAttribute("aria-pressed", "true");
  const beat = 60 / S.sound.bpm;
  const step = () => {
    if (!audio.playing) return;
    const m = S.traj[audio.idx]; S.current = m; renderAll(false); playChord(m, beat * 0.92);
    announce(C.describeCell(m));
    audio.idx++;
    if (audio.idx >= S.traj.length) { audio.timer = setTimeout(() => { stopPlayback(); renderAll(false); }, beat * 1000); return; }
    audio.timer = setTimeout(step, beat * 1000);
  };
  step();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { stopPlayback(); if (audio.ctx && audio.ctx.state === "running") audio.ctx.suspend().catch(() => {}); }
  else if (audio.ctx && S.sound.on) audio.ctx.resume().catch(() => {});
});

// ---------- Дії над станом ----------
function announce(t) { $("live").textContent = t; }
function selectMask(m, { append = true, sound = true } = {}) {
  S.current = m;
  if (append && S.traj.at(-1) !== m) { S.traj.push(m); if (S.traj.length > MAX_TRAJ) S.traj = S.traj.slice(-MAX_TRAJ); S.presetId = null; }
  if (sound) playChord(m, 0.5);
  announce(C.describeCell(m));
  renderAll(true);
}
function setTraj(masks, presetId = null) {
  stopPlayback(); S.traj = masks.slice(-MAX_TRAJ); S.current = S.traj.at(-1); S.presetId = presetId; renderAll(true);
}

// ---------- Рендер UI ----------
const cv = $("cv"), stage = $("stage");
const R = new TmgRenderer(cv, { kind: S.viewKind });
const fit = () => { const b = stage.getBoundingClientRect(); R.resize(b.width, b.height, window.devicePixelRatio || 1); };
new ResizeObserver(fit).observe(stage);

const fmt = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(2));
function neighborCard(title, list, other, key) {
  const otherIds = new Set(other.map((x) => x.id));
  const chips = list.map((x) => `<span class="chip ${otherIds.has(x.id) ? "" : "diff"}" role="listitem">${x.label} · ${key === "geo" ? fmt(x.geo) : fmt(x.cost)}</span>`).join("");
  return `<div class="card"><h3>${title}</h3><div class="chips" role="list">${chips}</div></div>`;
}
function renderPanel() {
  const m = S.current, { a, b } = C.splitMask(m), pcs = C.maskToPcs(m);
  $("chordName").textContent = C.chordName(m);
  $("chordMeta").textContent = `маска ${m} · ${pcs.length ? pcs.map(C.noteName).join(" ") : "∅"} · (a=${a}, b=${b})`;
  const nn = C.nearestNeighbors(m);
  const gCard = neighborCard("За геометрією (відстань на 64×64)", nn.byGeo, nn.byMatch, "geo");
  const mCard = neighborCard("За зіставленням голосів (вартість)", nn.byMatch, nn.byGeo, "cost");
  const nb = $("neighbors");
  nb.innerHTML = S.metricMode === "geometry" ? gCard + `<div class="card"><h3>Зміна порівняно з «Зіставленням»</h3>${nn.differs ? "<span class='warn'>Список змінюється: " + (nn.onlyGeo.map((x) => x.label).join(", ") || "—") + " ↔ " + (nn.onlyMatch.map((x) => x.label).join(", ") || "—") + "</span>" : "<span class='mut'>Списки збігаються</span>"}</div>`
    : S.metricMode === "matching" ? mCard + `<div class="card"><h3>Зміна порівняно з «Геометрією»</h3>${nn.differs ? "<span class='warn'>Список змінюється: " + (nn.onlyMatch.map((x) => x.label).join(", ") || "—") + " ↔ " + (nn.onlyGeo.map((x) => x.label).join(", ") || "—") + "</span>" : "<span class='mut'>Списки збігаються</span>"}</div>`
    : gCard + mCard;
  const prev = S.traj.at(-1) === m ? (S.traj.at(-2) ?? m) : (S.traj.at(-1) ?? m);
  $("transFrom").textContent = prev === m ? "(немає попереднього кроку)" : `${C.chordName(prev)} → ${C.chordName(m)}`;
  $("mGeo").textContent = prev === m ? "0" : fmt(C.dGeo(prev, m));
  $("mCost").textContent = String(C.dVL(prev, m));
  $("mEnt").textContent = `ентропія відповідності: ${C.matchEntropy(C.maskToPcs(prev), pcs).toFixed(2)} біт`;
  const ip = C.triadIdFromMask(prev), ic = C.triadIdFromMask(m);
  $("mPlr").textContent = ip !== null && ic !== null ? `d_PLR = ${C.PLR.dist[ip][ic]} · d_CH = ${C.dCH(prev, m)}` : `d_CH = ${C.dCH(prev, m)} (d_PLR визначено лише для тризвуків)`;
  for (const btn of document.querySelectorAll("[data-metric]")) btn.setAttribute("aria-pressed", String(btn.dataset.metric === S.metricMode));
}
function renderChips() {
  const box = $("trajChips"); box.textContent = "";
  S.traj.forEach((mask, i) => {
    const b = document.createElement("button");
    b.className = "chip" + (mask === S.current && i === S.traj.length - 1 ? " cur" : ""); b.type = "button";
    b.textContent = C.chordName(mask); b.title = `Крок ${i + 1}: маска ${mask}`;
    b.addEventListener("click", () => { stopPlayback(); selectMask(mask, { append: false }); });
    b.addEventListener("mouseenter", () => { S.hoverTraj = mask; syncRenderer(); });
    b.addEventListener("mouseleave", () => { S.hoverTraj = null; syncRenderer(); });
    box.append(b);
  });
}
function renderTrope() {
  const t = C.TROPES.find((x) => x.id === S.tropeId), box = $("tropeInfo");
  if (!t) { box.innerHTML = "<span class='mut'>Оберіть троп, щоб побачити орбіту на торі.</span>"; return; }
  box.innerHTML = `<div class="big">Троп ${t.index}</div><div>${t.typeLabel} · фаза ${t.phase ?? "не визначено в наборі"}</div>
    <div class="mut">H = ${t.H.map(C.noteName).join(" ")}<br>K = ${t.K.map(C.noteName).join(" ")}<br>Φ(H) = (${t.phiH.a}, ${t.phiH.b}) · сигнатура ${t.signature} · орбіта: ${t.orbitMasks.length} конфігурацій</div>`;
}
function syncRenderer() {
  const t = C.TROPES.find((x) => x.id === S.tropeId);
  R.setKind(S.viewKind); R.setColorMode(S.colorMode); R.setHighContrast(S.highContrast);
  R.setOptions({ showGrid: S.showGrid, showTrajLine: S.showTrajLine }); R.setTrajectory(S.traj);
  R.setSelection({ current: S.current, trajMask: S.hoverTraj, orbit: t ? new Set(t.orbitMasks) : null, orbitEnds: t ? new Set([t.maskH, t.maskK]) : null });
  Object.assign(R.cam, S.cam);
}
function renderControls() {
  for (const b of document.querySelectorAll("[data-kind]")) b.setAttribute("aria-pressed", String(b.dataset.kind === S.viewKind));
  $("color").value = S.colorMode; $("tGrid").setAttribute("aria-pressed", String(S.showGrid)); $("tLine").setAttribute("aria-pressed", String(S.showTrajLine)); $("tHC").setAttribute("aria-pressed", String(S.highContrast));
  $("preset").value = S.presetId || ""; $("trope").value = S.tropeId || "";
  $("sndOn").setAttribute("aria-pressed", String(S.sound.on)); $("sndOn").textContent = `Звук: ${S.sound.on ? "увімк." : "вимк."}`;
  $("timbre").value = S.sound.timbre; $("tuning").value = S.sound.tuning; $("tonic").value = String(S.sound.tonic);
  $("bpm").value = String(S.sound.bpm); $("bpmV").textContent = `${S.sound.bpm} BPM`; $("vol").value = String(S.sound.volume); $("volV").textContent = `${Math.round(S.sound.volume * 100)}%`;
  const d = Array.from({ length: 12 }, (_, i) => centsFromEqual(S.sound.tuning, i));
  $("tuneNote").textContent = S.sound.tuning === "equal" ? "Рівномірна темперація: усі ступені без відхилень." : `Відхилення ступенів від темперації (центи): ${d.map((x, i) => `${i}:${x > 0 ? "+" : ""}${x.toFixed(1)}`).join("  ")}`;
}
function renderAll(save) {
  renderPanel(); renderChips(); renderTrope(); renderControls(); syncRenderer();
  if (save) touch();
}

// ---------- Ініціалізація елементів ----------
for (const p of PRESETS) $("preset").add(new Option(p.name, p.id));
$("preset").add(new Option("— власна —", ""), 0);
$("trope").add(new Option("— без тропа —", ""));
for (const t of C.TROPES) $("trope").add(new Option(`Троп ${t.index} · ${t.typeLabel}`, t.id));
for (const id of TUNING_IDS) $("tuning").add(new Option(TUNINGS[id].label, id));
for (let i = 0; i < 12; i++) $("tonic").add(new Option(C.noteName(i), String(i)));

for (const b of document.querySelectorAll("[data-kind]")) b.addEventListener("click", () => { S.viewKind = b.dataset.kind; renderAll(true); });
for (const b of document.querySelectorAll("[data-metric]")) b.addEventListener("click", () => { S.metricMode = b.dataset.metric; renderAll(true); });
$("color").addEventListener("change", (e) => { S.colorMode = e.target.value; renderAll(true); });
$("tGrid").addEventListener("click", () => { S.showGrid = !S.showGrid; renderAll(true); });
$("tLine").addEventListener("click", () => { S.showTrajLine = !S.showTrajLine; renderAll(true); });
$("tHC").addEventListener("click", () => { S.highContrast = !S.highContrast; renderAll(true); });
const resetView = () => { S.cam = { ...DEFAULT_CAMERA }; renderAll(true); };
$("reset").addEventListener("click", resetView);
$("preset").addEventListener("change", (e) => { const p = PRESETS.find((x) => x.id === e.target.value); if (p) setTraj(p.masks, p.id); });
$("trope").addEventListener("change", (e) => { S.tropeId = e.target.value || null; renderAll(true); });
$("play").addEventListener("click", () => { ensureAudio(); startPlayback(); });
$("undo").addEventListener("click", () => { stopPlayback(); if (S.traj.length > 1) { S.traj.pop(); S.current = S.traj.at(-1); S.presetId = null; renderAll(true); } });
$("clear").addEventListener("click", () => { stopPlayback(); S.traj = [S.current]; S.presetId = null; renderAll(true); });
$("sndOn").addEventListener("click", () => { S.sound.on = !S.sound.on; if (S.sound.on) ensureAudio(); renderAll(true); });
$("timbre").addEventListener("change", (e) => { S.sound.timbre = e.target.value; playChord(S.current, 0.5); renderAll(true); });
$("tuning").addEventListener("change", (e) => { S.sound.tuning = e.target.value; playChord(S.current, 0.7); renderAll(true); });
$("tonic").addEventListener("change", (e) => { S.sound.tonic = Number(e.target.value); renderAll(true); });
$("bpm").addEventListener("input", (e) => { S.sound.bpm = Number(e.target.value); renderControls(); touch(); });
$("vol").addEventListener("input", (e) => { S.sound.volume = Number(e.target.value); if (audio.master) audio.master.gain.value = S.sound.volume * 0.5; renderControls(); touch(); });

$("check").addEventListener("click", () => {
  const c = C.checkTropes();
  $("tropeInfo").innerHTML = `<div class="big">Перевірка 44 тропів</div><div>Збережено розрізнень: <b class="acc">${c.preserved}</b> · згорнуто: <b class="${c.collapsed ? "warn" : "acc"}">${c.collapsed}</b></div>` +
    (c.groups.length ? `<ul class="plain">${c.groups.map((g) => `<li>${g.tropes.join(" = ")} (сигнатура ${g.signature})</li>`).join("")}</ul>` : "<div class='mut'>Згортань немає: Φ зберігає всі 44 розрізнення.</div>");
});
$("audit").addEventListener("click", () => {
  const rows = [];
  const add = (name, ok, detail) => rows.push(`<div class="card" style="margin:4px 0"><b class="${ok ? "acc" : "warn"}">${ok ? "✓" : "✗"}</b> ${name} <span class="mut">${detail}</span></div>`);
  let inv = true; for (const t of C.TRIADS) for (const f of [C.P, C.L, C.R]) if (f(f(t)).id !== t.id) inv = false;
  add("P/L/R — інволюції", inv, "для всіх 24 тризвуків");
  add("d_PLR: діаметр 5", C.PLR.diameter === 5, `діаметр ${C.PLR.diameter}`);
  const seen = new Set(); for (let a = 0; a < 64; a++) for (let b = 0; b < 64; b++) seen.add(C.joinMask(a, b));
  add("Φ ін'єктивна на 64×64", seen.size === 4096, `унікальних масок ${seen.size} з 4096`);
  const cc = C.dVL(C.triadMask(0), C.triadMask(9)) === 1 && C.dCH(C.triadMask(0), C.triadMask(9)) === 2;
  add("C ↔ Em: d_VL = 1, d_CH = 2", cc, "приклад зі специфікації");
  const tr = C.checkTropes(); add("44 тропи", tr.total === 44, `збережено ${tr.preserved}, згорнуто ${tr.collapsed}`);
  add("Подвійна метрика змінює сусідів", C.TRIADS.some((t) => C.nearestNeighbors(C.triadMask(t.id)).differs), "існує тризвук зі списками, що різняться");
  $("auditOut").innerHTML = rows.join("");
});

// Траєкторії: JSON і MIDI
function download(name, type, data) {
  const url = URL.createObjectURL(new Blob([data], { type })), a = document.createElement("a");
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function showJson() {
  const box = $("impBox"), ta = $("impTxt"), msg = $("impMsg");
  ta.value = JSON.stringify({ format: "subit-tmg-trajectory", version: 1, masks: S.traj, labels: S.traj.map(C.chordName) }, null, 2);
  box.hidden = false; ta.focus(); ta.select();
  const ok = () => { msg.textContent = "JSON скопійовано. Його можна вставити назад через «Вставити»."; };
  const manual = () => { msg.textContent = "Виділено — скопіюйте вручну (Ctrl/Cmd+C)."; };
  try { navigator.clipboard.writeText(ta.value).then(ok, manual); } catch { manual(); }
}
$("expJson").textContent = ARTIFACT ? "Копіювати JSON" : "Експорт JSON";
if (__ARTIFACT__) {
  $("expJson").addEventListener("click", showJson);
  $("expMidi").disabled = true; $("expMidi").textContent = "MIDI: у файловій версії";
  $("expMidi").title = "У вікні артефакту завантаження файлів заблоковані. Відкрийте subit-tmg-viz-v0.5.html.";
} else {
  $("expJson").addEventListener("click", () => download("subit-tmg-trajectory.json", "application/json", JSON.stringify({ format: "subit-tmg-trajectory", version: 1, masks: S.traj, labels: S.traj.map(C.chordName) }, null, 2)));
  $("expMidi").addEventListener("click", () => {
    try { download("subit-tmg-trajectory.mid", "audio/midi", trajectoryToMidi(S.traj, { bpm: S.sound.bpm })); announce("MIDI-файл збережено."); }
    catch (e) { announce(`Не вдалося створити MIDI: ${e.message}`); }
  });
}
$("impBtn").addEventListener("click", () => { const b = $("impBox"); b.hidden = !b.hidden; if (!b.hidden) $("impTxt").focus(); });
$("impOk").addEventListener("click", () => {
  const msg = $("impMsg");
  try {
    const j = JSON.parse($("impTxt").value), arr = Array.isArray(j) ? j : j && j.masks;
    if (!Array.isArray(arr) || !arr.length || !arr.every(C.isMask)) throw new Error("Траєкторія має бути масивом масок 0–4095");
    setTraj(arr); msg.textContent = `Вставлено: ${Math.min(arr.length, MAX_TRAJ)} кроків.`; if (arr.length > MAX_TRAJ) msg.textContent += ` (залишено останні ${MAX_TRAJ})`;
  } catch (e) { msg.textContent = e instanceof SyntaxError ? "Не вдалося розібрати JSON" : e.message; }
});

// Жести й клавіатура
const ptr = new Map(); let moved = false, pinch0 = 0, scale0 = 1;
cv.addEventListener("pointerdown", (e) => {
  cv.setPointerCapture(e.pointerId); ptr.set(e.pointerId, [e.clientX, e.clientY]); moved = false;
  if (ptr.size === 2) { const [p, q] = [...ptr.values()]; pinch0 = Math.hypot(p[0] - q[0], p[1] - q[1]); scale0 = R.cam.scale; }
});
cv.addEventListener("pointermove", (e) => {
  const p = ptr.get(e.pointerId); if (!p) return;
  if (ptr.size === 1) {
    const dx = e.clientX - p[0], dy = e.clientY - p[1];
    if (Math.hypot(dx, dy) > 3) moved = true;
    if (S.viewKind === "flat") R.setCamera({ tx: R.cam.tx + dx, ty: R.cam.ty + dy });
    else R.setCamera({ rotY: R.cam.rotY + dx * 0.008, rotX: clamp(R.cam.rotX + dy * 0.008, -1.5, 1.5) });
  } else if (ptr.size === 2) {
    ptr.set(e.pointerId, [e.clientX, e.clientY]); const [a, b] = [...ptr.values()]; moved = true;
    R.setCamera({ scale: clamp(scale0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinch0, 0.4, 4) });
  }
  ptr.set(e.pointerId, [e.clientX, e.clientY]);
});
const endPtr = (e, click) => {
  if (click && !moved && ptr.size === 1) {
    const b = cv.getBoundingClientRect(), m = R.pick(e.clientX - b.left, e.clientY - b.top);
    if (m !== null) { stopPlayback(); selectMask(m); }
  } else if (moved || ptr.size > 1) { S.cam = { ...R.cam }; touch(); }
  ptr.delete(e.pointerId);
};
cv.addEventListener("pointerup", (e) => endPtr(e, true));
cv.addEventListener("pointercancel", (e) => endPtr(e, false));
let wheelT = 0;
cv.addEventListener("wheel", (e) => { e.preventDefault(); R.setCamera({ scale: clamp(R.cam.scale * (e.deltaY < 0 ? 1.1 : 0.9), 0.4, 4) }); clearTimeout(wheelT); wheelT = setTimeout(() => { S.cam = { ...R.cam }; touch(); }, 400); }, { passive: false });
cv.addEventListener("keydown", (e) => {
  const dirs = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
  if (dirs[e.key]) {
    e.preventDefault();
    if (e.shiftKey) {
      const k = 0.08, dx = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0, dy = e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0;
      if (S.viewKind === "flat") R.setCamera({ tx: R.cam.tx + dx * 20, ty: R.cam.ty + dy * 20 });
      else R.setCamera({ rotY: R.cam.rotY + dx * k, rotX: clamp(R.cam.rotX + dy * k, -1.5, 1.5) });
      S.cam = { ...R.cam }; touch();
    } else { stopPlayback(); selectMask(C.moveCell(S.current, dirs[e.key])); }
  } else if (e.key === "+" || e.key === "=") { e.preventDefault(); R.setCamera({ scale: clamp(R.cam.scale * 1.15, 0.4, 4) }); S.cam = { ...R.cam }; touch(); }
  else if (e.key === "-") { e.preventDefault(); R.setCamera({ scale: clamp(R.cam.scale / 1.15, 0.4, 4) }); S.cam = { ...R.cam }; touch(); }
  else if (e.key === "0") { e.preventDefault(); resetView(); }
  else if (e.key === " ") { e.preventDefault(); ensureAudio(); startPlayback(); }
});
setInterval(() => { $("fps").textContent = `кадр ${R.stats.frameMs.toFixed(1)} мс · клітин ${R.stats.visible}`; }, 500);
window.addEventListener("pagehide", () => { if (persist && loaded && !readOnly) persist.flush(serialize()); });

// Конфлікт
$("ovr").addEventListener("click", () => { persist.resolve("overwrite", migrate); });
$("rld").addEventListener("click", async () => {
  const r = await persist.resolve("reload", migrate);
  if (r) { applyState(r.state); stopPlayback(); renderAll(false); }
});

// ---------- Старт ----------
fit(); renderAll(false);
(async function boot() {
  const t = await pickTransport(); transportKind = t.kind;
  $("storeInfo").textContent = t.kind === "shared" ? "Режим збереження: спільна база розгортання." : "Режим збереження: локально в цьому браузері (API actions недоступне).";
  persist = createPersistence({ call: t.call, collection: "tmg_main", onStatus, readOnly });
  try {
    const r = await persist.load(migrate);
    if (r) { applyState(r.state); renderAll(false); if (r.usedPrevious) announce("Відновлено попередню версію стану."); if (r.foreignWriter && t.kind === "shared") announce("Стан востаннє змінив інший автор."); }
    onStatus({ status: "saved" });
  } catch (e) { statusEl.textContent = "Не вдалося прочитати збережений стан"; statusEl.classList.add("err"); }
  loaded = true;
  window.__tmg = { S, R, persist, C, transportKind: t.kind, migrate, serialize };
})();
