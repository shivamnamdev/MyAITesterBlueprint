const test = require("node:test");
const assert = require("node:assert");
const T = require("../web/tiles_logic.js");

const NOW = new Date(2026, 11, 22); // Tue 22 Dec 2026
const data = () => ({
  months: [
    { id: "2026-11", habits: [{ id: "h1", name: "Read", days: Array(30).fill(1) }], tasks_by_date: {}, weekly_tasks: {}, monthly_tasks: [] },
    {
      id: "2026-12",
      habits: [
        { id: "h1", name: "Read", days: [...Array(22).fill(1), ...Array(9).fill(0)] },
        { id: "h2", name: "Gym", days: [...Array(20).fill(0), 1, 0, ...Array(9).fill(0)] },
      ],
      tasks_by_date: { "2026-12-22": [{ id: "t1", title: "A", done: true }, { id: "t2", title: "B", done: false }] },
      weekly_tasks: { "WEEK 1": [{ id: "w1", title: "W", done: true }], "WEEK 4": [{ id: "w2", title: "X", done: false }, { id: "w3", title: "Y", done: false }] },
      monthly_tasks: [{ id: "m1", title: "M", done: false }],
    },
  ],
  vitals: { days: { "2026-12-22": { water: 5 }, "2026-12-21": { device: { sleep_h: 6.5 } }, "2026-12-20": { sleep: 8, device: { sleep_h: 5 } } } },
});
const tile = (o) => ({ id: "x", size: "s", range: "7", ...o });

test("kpi: habits and tasks today", () => {
  assert.deepStrictEqual(T.compute(tile({ type: "kpi", source: "habits_done" }), data(), NOW), { kind: "kpi", value: 1, goal: 2, sub: "of 2 today", unit: "" });
  assert.strictEqual(T.compute(tile({ type: "kpi", source: "tasks_done" }), data(), NOW).value, 1);
});

test("vitals: typed value wins, device fills in, unlogged is null", () => {
  const sleep = T.compute(tile({ type: "line", source: "sleep", range: "7" }), data(), NOW).points;
  assert.strictEqual(sleep.length, 7);
  assert.strictEqual(sleep[6].value, null);      // 22nd not logged
  assert.strictEqual(sleep[5].value, 6.5);       // 21st from device
  assert.strictEqual(sleep[4].value, 8);         // 20th typed beats device
  const ring = T.compute(tile({ type: "ring", source: "water" }), data(), NOW);
  assert.strictEqual(ring.value, 5); assert.strictEqual(ring.goal, 8);
});

test("series cross the month boundary", () => {
  const pts = T.compute(tile({ type: "bar", source: "habits_done", range: "30" }), data(), NOW).points;
  assert.strictEqual(pts.length, 30);
  assert.strictEqual(pts[0].date, "2026-11-23");
  assert.strictEqual(pts[0].value, 1);           // November habit counts
});

test("weekly tasks: per week bars, open kpi, list opens first", () => {
  const bars = T.compute(tile({ type: "bar", source: "weekly_tasks" }), data(), NOW).points;
  assert.deepStrictEqual(bars, [{ label: "W1", value: 1 }, { label: "W4", value: 0 }]);
  const k = T.compute(tile({ type: "kpi", source: "weekly_tasks" }), data(), NOW);
  assert.strictEqual(k.value, 2); assert.strictEqual(k.goal, 3);
  const rows = T.compute(tile({ type: "list", source: "weekly_tasks" }), data(), NOW).rows;
  assert.deepStrictEqual(rows.map((r) => r.done), [false, false, true]);
  assert.deepStrictEqual(rows[0].act, { kind: "weekly", id: "w2", week: "WEEK 4" });
});

test("one habit: needs a name, line is rolling percent, kpi counts days", () => {
  assert.strictEqual(T.compute(tile({ type: "kpi", source: "habit" }), data(), NOW).kind, "error");
  const line = T.compute(tile({ type: "line", source: "habit", param: "Gym", range: "7" }), data(), NOW);
  assert.strictEqual(line.percent, true);
  assert.strictEqual(line.points[6].value, 14);  // 1 of last 7 days
  const kpi = T.compute(tile({ type: "kpi", source: "habit", param: "Read" }), data(), NOW);
  assert.strictEqual(kpi.value, 22); assert.strictEqual(kpi.goal, 22);
});

test("streaks: best streak and ranked list", () => {
  const k = T.compute(tile({ type: "kpi", source: "streaks" }), data(), NOW);
  assert.strictEqual(k.value, 52); assert.strictEqual(k.sub, "Read"); // 22 in Dec + 30 in Nov
  const l = T.compute(tile({ type: "list", source: "streaks" }), data(), NOW).rows;
  assert.strictEqual(l[0].value, "52d");
});

test("bad combinations and missing months do not throw", () => {
  assert.strictEqual(T.compute(tile({ type: "line", source: "monthly_tasks" }), data(), NOW).kind, "error");
  assert.strictEqual(T.compute(tile({ type: "ring", source: "streaks" }), data(), NOW).kind, "error");
  assert.strictEqual(T.compute(tile({ type: "pie", source: "water" }), data(), NOW).kind, "error");
  const later = new Date(2027, 5, 1);
  assert.strictEqual(T.compute(tile({ type: "kpi", source: "habits_done" }), data(), later).value, null);
  assert.deepStrictEqual(T.compute(tile({ type: "list", source: "tasks_done" }), data(), later).rows, []);
  T.DEFAULTS.forEach((d) => assert.notStrictEqual(T.compute(d, data(), NOW).kind, "error"));
});

test("every source lists only types it can compute", () => {
  for (const [src, meta] of Object.entries(T.SOURCES)) {
    for (const type of meta.types) {
      const r = T.compute({ id: "x", size: "s", range: "7", type, source: src, param: "Read" }, data(), NOW);
      assert.notStrictEqual(r.kind, "error", `${src}/${type}: ${r.message}`);
    }
  }
});
