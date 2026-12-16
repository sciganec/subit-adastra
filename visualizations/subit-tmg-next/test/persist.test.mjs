import test from "node:test";
import assert from "node:assert/strict";
import { createPersistence, stripVolatile } from "../src/persist.mjs";

// Керований годинник
function clock() {
  let t = 0, id = 0; const q = new Map();
  return {
    setTimer: (fn, ms) => { q.set(++id, { fn, at: t + ms }); return id; },
    clearTimer: (i) => q.delete(i),
    async advance(ms) {
      const end = t + ms;
      for (;;) {
        const next = [...q.entries()].filter(([, v]) => v.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        t = next[1].at; q.delete(next[0]); next[1].fn();
        for (let k = 0; k < 20; k++) await Promise.resolve();
      }
      t = end; for (let k = 0; k < 20; k++) await Promise.resolve();
    },
    get pending() { return q.size; },
  };
}
function server(failures = 0) {
  const db = new Map(); let n = 0, fail = failures; const calls = [];
  return {
    db, calls,
    call: async (action, args) => {
      calls.push(action);
      if (action !== "records.list" && fail > 0) { fail--; throw new Error("network"); }
      if (action === "records.create") { const id = `r${++n}`; db.set(id, args.value); return { id }; }
      if (action === "records.replace") { db.set(args.id, args.value); return {}; }
      if (action === "records.list") return { records: [...db].map(([id, value]) => ({ id, value })) };
    },
  };
}
const st = (over = {}) => ({ schemaVersion: 1, masks: [145], currentMask: 145, settings: { bpm: 84, view: { scale: 1, rotX: 0.6, rotY: 0.6 } }, ...over });

test("stripVolatile прибирає камеру, не мутуючи вхід", () => {
  const s = st(); const o = stripVolatile(s);
  assert.equal(o.settings.view, undefined); assert.ok(s.settings.view);
});

test("debounce: кілька змін за 800 мс дають один запис", async () => {
  const c = clock(), s = server();
  const p = createPersistence({ call: s.call, ...c });
  p.schedule(st({ currentMask: 1 })); await c.advance(300);
  p.schedule(st({ currentMask: 2 })); await c.advance(300);
  p.schedule(st({ currentMask: 3 })); await c.advance(900);
  assert.equal(s.calls.filter((a) => a !== "records.list").length, 1);
  assert.equal([...s.db.values()][0].currentMask, 3);
});

test("зміна лише камери НЕ запускає запис", async () => {
  const c = clock(), s = server();
  const p = createPersistence({ call: s.call, ...c });
  p.schedule(st()); await c.advance(1000);
  const before = s.calls.length;
  p.schedule(st({ settings: { bpm: 84, view: { scale: 2, rotX: 1, rotY: 2 } } })); await c.advance(2000);
  assert.equal(s.calls.length, before);
});

test("flush() записує останню камеру разом зі станом", async () => {
  const c = clock(), s = server();
  const p = createPersistence({ call: s.call, ...c });
  p.schedule(st()); await c.advance(1000);
  p.schedule(st({ settings: { bpm: 84, view: { scale: 3, rotX: 1, rotY: 2 } } }));
  await p.flush(st({ currentMask: 9, settings: { bpm: 84, view: { scale: 3, rotX: 1, rotY: 2 } } }));
  assert.equal([...s.db.values()][0].settings.view.scale, 3);
  assert.equal([...s.db.values()][0].currentMask, 9);
});

test("повтор після збою: 2 помилки, третя спроба успішна, статус saved", async () => {
  const c = clock(), s = server(2), log = [];
  const p = createPersistence({ call: s.call, ...c, onStatus: (x) => log.push(x.status) });
  p.schedule(st()); await c.advance(800); await c.advance(500); await c.advance(1000);
  assert.equal(s.db.size, 1);
  assert.equal(log.at(-1), "saved");
});

test("повний збій: статус error, стан лишається брудним і повторюється наступним schedule", async () => {
  const c = clock(), s = server(100), log = [];
  const p = createPersistence({ call: s.call, ...c, maxRetries: 1, onStatus: (x) => log.push(x.status) });
  p.schedule(st()); await c.advance(800); await c.advance(600);
  assert.equal(log.at(-1), "error"); assert.equal(p.dirty, true); assert.equal(s.db.size, 0);
});

test("однаковий стан після збереження не пишеться вдруге", async () => {
  const c = clock(), s = server();
  const p = createPersistence({ call: s.call, ...c });
  p.schedule(st()); await c.advance(1000);
  const n = s.calls.length;
  p.schedule(st()); await c.advance(2000);
  assert.equal(s.calls.length, n);
});

test("другий запис використовує replace того ж id, `previous` містить попередній стан", async () => {
  const c = clock(), s = server();
  const p = createPersistence({ call: s.call, ...c });
  p.schedule(st({ currentMask: 1 })); await c.advance(1000);
  p.schedule(st({ currentMask: 2 })); await c.advance(1000);
  assert.equal(s.db.size, 1);
  const v = [...s.db.values()][0];
  assert.equal(v.currentMask, 2); assert.equal(v.previous.currentMask, 1);
  assert.ok(s.calls.includes("records.replace"));
});

test("load: бере найновіший запис, відкат на previous якщо поточний пошкоджений", async () => {
  const s = server();
  s.db.set("a", { ...st({ currentMask: 5 }), updated: "2026-01-01T00:00:00Z", writer: "x" });
  s.db.set("b", { ...st({ currentMask: -1 }), updated: "2026-02-01T00:00:00Z", writer: "y", previous: { ...st({ currentMask: 7 }), updated: "2026-01-15T00:00:00Z" } });
  const migrate = (v) => { if (!(Number.isInteger(v.currentMask) && v.currentMask >= 0)) throw new Error("bad"); return v; };
  const p = createPersistence({ call: s.call });
  const r = await p.load(migrate);
  assert.equal(r.state.currentMask, 7); assert.equal(r.usedPrevious, true); assert.equal(r.foreignWriter, true);
});

test("load на порожній колекції повертає null", async () => {
  const p = createPersistence({ call: server().call });
  assert.equal(await p.load((x) => x), null);
});

// ---- Спільний запис ----
test("конфлікт: чужий новіший запис не перезаписується, статус conflict", async () => {
  const c = clock(), s = server(), logA = [];
  let t = 0; const nowA = () => new Date(Date.UTC(2026, 0, 1, 0, 0, ++t)).toISOString();
  const A = createPersistence({ call: s.call, ...c, now: nowA, writer: "A", onStatus: (x) => logA.push(x.status) });
  const B = createPersistence({ call: s.call, ...c, now: nowA, writer: "B" });
  A.schedule(st({ currentMask: 1 })); await c.advance(1000);           // A створив запис
  await B.load((x) => x);                                              // B бачить A
  B.schedule(st({ currentMask: 2 })); await c.advance(1000);           // B записав новіше
  A.schedule(st({ currentMask: 3 })); await c.advance(1000);           // A не знає про зміну B
  assert.equal(logA.at(-1), "conflict");
  assert.equal([...s.db.values()][0].currentMask, 2, "версію B не перезаписано");
  assert.equal(A.dirty, true);
});

test("resolve(overwrite) записує свою версію; resolve(reload) бере чужу", async () => {
  for (const choice of ["overwrite", "reload"]) {
    const c = clock(), s = server(); let t = 0;
    const now = () => new Date(Date.UTC(2026, 0, 1, 0, 0, ++t)).toISOString();
    const A = createPersistence({ call: s.call, ...c, now, writer: "A" });
    const B = createPersistence({ call: s.call, ...c, now, writer: "B" });
    A.schedule(st({ currentMask: 1 })); await c.advance(1000);
    await B.load((x) => x); B.schedule(st({ currentMask: 2 })); await c.advance(1000);
    A.schedule(st({ currentMask: 3 })); await c.advance(1000);
    const r = await A.resolve(choice, (x) => x);
    await c.advance(1000);
    if (choice === "overwrite") assert.equal([...s.db.values()][0].currentMask, 3);
    else { assert.equal(r.state.currentMask, 2); assert.equal([...s.db.values()][0].currentMask, 2); assert.equal(A.dirty, false); }
  }
});

test("власні записи конфлікту не дають (той самий автор)", async () => {
  const c = clock(), s = server(), log = []; let t = 0;
  const now = () => new Date(Date.UTC(2026, 0, 1, 0, 0, ++t)).toISOString();
  const A = createPersistence({ call: s.call, ...c, now, writer: "A", onStatus: (x) => log.push(x.status) });
  for (const m of [1, 2, 3]) { A.schedule(st({ currentMask: m })); await c.advance(1000); }
  assert.equal(log.at(-1), "saved"); assert.equal([...s.db.values()][0].currentMask, 3);
});

test("readOnly: жодних записів, навіть flush", async () => {
  const c = clock(), s = server();
  const p = createPersistence({ call: s.call, ...c, readOnly: true });
  p.schedule(st()); await c.advance(2000); await p.flush(st());
  assert.equal(s.calls.filter((a) => a !== "records.list").length, 0);
  assert.equal(p.readOnly, true);
});

test("detectConflicts:false відключає перевірку (одна операція на запис)", async () => {
  const c = clock(), s = server();
  const p = createPersistence({ call: s.call, ...c, detectConflicts: false });
  p.schedule(st({ currentMask: 1 })); await c.advance(1000);
  p.schedule(st({ currentMask: 2 })); await c.advance(1000);
  assert.equal(s.calls.filter((a) => a === "records.list").length, 0);
});
