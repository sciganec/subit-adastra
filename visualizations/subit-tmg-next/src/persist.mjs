// Збереження стану SUBIT-TMG. Транспорт (`call`) і таймери передаються ззовні — модуль тестується без мережі.
// Відмінності від оригіналу:
//  - камера (settings.view) НЕ запускає запис; вона потрапляє в наступний запис або у flush();
//  - один запис із двома слотами (значення + `previous`) замість двох колекцій і зайвого records.list на кожен бекап;
//  - повтори з наростальною паузою; невдалий запис лишається «брудним» і повторюється наступним зверненням;
//  - спільний запис: виявлення новішої версії іншого автора (status "conflict") і режим readOnly;
//  - формат значення сумісний з v1 (зайве поле `previous` старий код ігнорує).

export const SCHEMA_VERSION = 1;
export const stripVolatile = (state) => {
  const settings = { ...(state.settings || {}) };
  delete settings.view;
  return { ...state, settings };
};
const signature = (state) => JSON.stringify({ ...stripVolatile(state), updated: "" });

export function createPersistence({
  call,
  collection = "tmg_main",
  debounceMs = 800,
  maxRetries = 3,
  backoffMs = 500,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  now = () => new Date().toISOString(),
  writer = Math.random().toString(36).slice(2, 10),
  onStatus = () => {},
  readOnly = false,        // режим перегляду: нічого не записуємо
  detectConflicts = true,  // перед записом перевіряти, чи інший автор не записав новішу версію
} = {}) {
  let recordId = null, lastSig = null, lastSaved = null, knownUpdated = null, conflict = null;
  let pending = null, pendingView = null, timer = null, inFlight = null, destroyed = false;

  const status = (s) => { if (!destroyed) onStatus(s); };

  class ConflictError extends Error {}
  const ts = (v) => { const t = Date.parse(String(v || "")); return Number.isFinite(t) ? t : 0; };

  async function checkConflict() {
    if (!detectConflicts || !recordId) return;
    const res = await call("records.list", { collection });
    const row = ((res && res.records) || []).find((r) => r.id === recordId);
    const v = row && row.value;
    if (v && v.writer && v.writer !== writer && ts(v.updated) > ts(knownUpdated)) {
      conflict = { remote: v, remoteUpdated: v.updated, remoteWriter: v.writer };
      throw new ConflictError("Запис змінив інший автор");
    }
  }

  async function writeOnce(state) {
    await checkConflict();
    const value = { ...state, writer, updated: now(), previous: lastSaved ? { ...lastSaved, previous: undefined } : undefined };
    if (recordId) await call("records.replace", { collection, id: recordId, value });
    else {
      const r = await call("records.create", { collection, idempotency_key: "tmg-main-v1", value });
      if (r && r.id) recordId = r.id;
    }
    return value;
  }

  async function attempt(state) {
    let lastErr;
    for (let i = 0; i <= maxRetries; i++) {
      try { return await writeOnce(state); }
      catch (e) {
        if (e instanceof ConflictError) throw e; // повтори тут не допоможуть
        lastErr = e;
        if (i < maxRetries) await new Promise((res) => setTimer(res, backoffMs * 2 ** i));
      }
    }
    throw lastErr;
  }

  async function run() {
    if (!pending || readOnly) return;
    if (conflict) { status({ status: "conflict", remoteUpdated: conflict.remoteUpdated, remoteWriter: conflict.remoteWriter }); return; }
    const state = pending; pending = null;
    const sig = signature(state);
    if (sig === lastSig) { status({ status: "saved" }); return; }
    status({ status: "saving" });
    try {
      const value = await attempt(state);
      lastSig = sig; lastSaved = stripVolatile(value); knownUpdated = value.updated; conflict = null;
      status({ status: "saved", savedAt: value.updated });
    } catch (e) {
      if (!pending) pending = state; // лишаємо брудним — наступний schedule/flush повторить
      if (e instanceof ConflictError) status({ status: "conflict", remoteUpdated: conflict && conflict.remoteUpdated, remoteWriter: conflict && conflict.remoteWriter });
      else status({ status: "error", error: String(e && e.message ? e.message : e) });
    }
  }

  function drain() {
    inFlight = (inFlight || Promise.resolve()).then(run).finally(() => { /* ланцюг тримається */ });
    return inFlight;
  }

  return {
    /** Заплановане збереження зі «склеюванням» змін. Зміна лише камери запис НЕ запускає. */
    schedule(state) {
      if (destroyed || readOnly) return;
      const sig = signature(state);
      pendingView = state.settings && state.settings.view ? state.settings.view : pendingView;
      if (sig === lastSig && !pending) return;
      pending = { ...stripVolatile(state), settings: { ...stripVolatile(state).settings } };
      if (timer) clearTimer(timer);
      status({ status: "pending" });
      timer = setTimer(() => { timer = null; drain(); }, debounceMs);
    },
    /** Негайний запис (напр. pagehide); додає останню камеру. */
    async flush(state) {
      if (readOnly) return;
      if (timer) { clearTimer(timer); timer = null; }
      if (state) { pendingView = state.settings && state.settings.view ? state.settings.view : pendingView; pending = stripVolatile(state); }
      if (pending && pendingView) pending = { ...pending, settings: { ...pending.settings, view: pendingView } };
      await drain();
    },
    /** Читає найновіший запис; якщо він пошкоджений — слот `previous`. */
    async load(migrate) {
      const res = await call("records.list", { collection });
      const rows = (res && res.records) || [];
      if (!rows.length) return null;
      let best = rows[0], bt = -1;
      for (const r of rows) { const t = Date.parse(String((r.value && r.value.updated) || "")); if (Number.isFinite(t) && t > bt) { best = r; bt = t; } }
      recordId = best.id;
      let state, usedPrevious = false;
      try { state = migrate(best.value); }
      catch (e) {
        if (best.value && best.value.previous) { state = migrate(best.value.previous); usedPrevious = true; }
        else throw e;
      }
      lastSig = signature(state); lastSaved = stripVolatile(state); knownUpdated = best.value && best.value.updated; conflict = null;
      return { state, usedPrevious, foreignWriter: !!(best.value && best.value.writer && best.value.writer !== writer) };
    },
    /** Розв'язання конфлікту: "overwrite" — перезаписати своєю версією; "reload" — взяти чужу (повертає стан). */
    async resolve(choice, migrate) {
      if (!conflict) return null;
      if (choice === "overwrite") { knownUpdated = conflict.remoteUpdated; conflict = null; await drain(); return null; }
      if (choice === "reload") { pending = null; if (timer) { clearTimer(timer); timer = null; } conflict = null; const r = await this.load(migrate); status({ status: "saved", savedAt: knownUpdated }); return r; }
      throw new Error(`Невідомий вибір: ${choice}`);
    },
    get conflict() { return conflict; },
    get readOnly() { return readOnly; },
    destroy() { destroyed = true; if (timer) clearTimer(timer); },
    get recordId() { return recordId; },
    get dirty() { return !!pending; },
  };
}
