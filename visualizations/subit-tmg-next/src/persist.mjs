// Збереження стану SUBIT-TMG. Транспорт (`call`) і таймери передаються ззовні — модуль тестується без мережі.
// Відмінності від оригіналу:
//  - камера (settings.view) НЕ запускає запис; вона потрапляє в наступний запис або у flush();
//  - один запис із двома слотами (значення + `previous`) замість двох колекцій і зайвого records.list на кожен бекап;
//  - повтори з наростальною паузою; невдалий запис лишається «брудним» і повторюється наступним зверненням;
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
} = {}) {
  let recordId = null, lastSig = null, lastSaved = null;
  let pending = null, pendingView = null, timer = null, inFlight = null, destroyed = false;

  const status = (s) => { if (!destroyed) onStatus(s); };

  async function writeOnce(state) {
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
        lastErr = e;
        if (i < maxRetries) await new Promise((res) => setTimer(res, backoffMs * 2 ** i));
      }
    }
    throw lastErr;
  }

  async function run() {
    if (!pending) return;
    const state = pending; pending = null;
    const sig = signature(state);
    if (sig === lastSig) { status({ status: "saved" }); return; }
    status({ status: "saving" });
    try {
      const value = await attempt(state);
      lastSig = sig; lastSaved = stripVolatile(value);
      status({ status: "saved", savedAt: value.updated });
    } catch (e) {
      if (!pending) pending = state; // лишаємо брудним — наступний schedule/flush повторить
      status({ status: "error", error: String(e && e.message ? e.message : e) });
    }
  }

  function drain() {
    inFlight = (inFlight || Promise.resolve()).then(run).finally(() => { /* ланцюг тримається */ });
    return inFlight;
  }

  return {
    /** Заплановане збереження зі «склеюванням» змін. Зміна лише камери запис НЕ запускає. */
    schedule(state) {
      if (destroyed) return;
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
      lastSig = signature(state); lastSaved = stripVolatile(state);
      return { state, usedPrevious, foreignWriter: !!(best.value && best.value.writer && best.value.writer !== writer) };
    },
    destroy() { destroyed = true; if (timer) clearTimer(timer); },
    get recordId() { return recordId; },
    get dirty() { return !!pending; },
  };
}
