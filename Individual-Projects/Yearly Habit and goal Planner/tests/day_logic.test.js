// Run with: node --test tests/day_logic.test.js   (also run by tests/test_js_logic.py)
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../web/day_logic.js");

const month = (y, m, habitDays, tasks) => ({
  id: `${y}-${String(m).padStart(2, "0")}`, year: y, month: m, days_in_month: 31,
  habits: [{ name: "Walk", days: habitDays }, { name: "Read", days: [] }],
  tasks_by_date: tasks || {},
});
const data = {
  months: [
    month(2025, 12, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], { "2025-12-18": [{ title: "A", done: true }, { title: "B", done: false }] }),
    month(2026, 12, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1], { "2026-12-18": [{ title: "A", done: true }, { title: "B", done: true }] }),
  ],
  vitals: { days: { "2025-12-18": { water: 3, sleep: 6, mood: "Okay" }, "2026-12-18": { water: 6, sleep: 7.5, move: 30, one_line: "Good day", top3: [{ text: "x", done: true }] } } },
  side_quests: [{ title: "Walk", completed_dates: ["2026-12-18"] }],
};

test("facts for a day combine habits, tasks, vitals and quests", () => {
  const f = L.dayFacts(data, "2026-12-18");
  assert.equal(f.habitsDone, 1); assert.equal(f.habitsTotal, 2);
  assert.equal(f.tasksDone, 2); assert.equal(f.tasksTotal, 2);
  assert.equal(f.water, 6); assert.equal(f.sleep, 7.5); assert.equal(f.move, 30); assert.equal(f.reading, null);
  assert.equal(f.top3Done, 1); assert.deepEqual(f.quests, ["Walk"]);
  assert.equal(f.score, 75); assert.equal(f.hasData, true); assert.equal(f.oneLine, "Good day");
});

test("a day with no records is flagged empty, not crashed on", () => {
  const f = L.dayFacts(data, "2026-12-02");
  assert.equal(f.hasData, false); assert.equal(f.hasMonth, true);
  const none = L.dayFacts(data, "2031-03-04");
  assert.equal(none.hasMonth, false); assert.equal(none.habitsTotal, 0); assert.equal(none.score, null);
});

test("comparison lists years newest first with trends against the older year", () => {
  const c = L.compareYears(data, "2026-12-18");
  assert.deepEqual(c.columns.map((x) => x.year), [2026, 2025]);
  const row = (k) => c.rows.find((r) => r.key === k).cells;
  assert.equal(row("water")[0].text, "6 glasses"); assert.equal(row("water")[0].trend, "up");
  assert.equal(row("water")[1].trend, "");
  assert.equal(row("tasks")[0].trend, "up");
  assert.equal(row("mood")[1].text, "Okay");
});

test("29 Feb only compares years that have one", () => {
  const leap = { months: [month(2024, 2, [], {}), month(2025, 2, [], {}), month(2028, 2, [], {})], vitals: { days: {} } };
  assert.deepEqual(L.compareYears(leap, "2028-02-29").columns.map((x) => x.year), [2028, 2024]);
});

test("device values: sleep/move fall back to the device, typed wins, extras are exposed", () => {
  const data = { months: [], vitals: { days: {
    "2026-12-20": { device: { steps: 8421, resting_hr: 58, sleep_h: 7.2, move_min: 34, source: "apple-health", updated_at: "2026-12-20T20:00:00Z" } },
    "2026-12-21": { sleep: 5, device: { sleep_h: 7.2, move_min: 10 } },
  } } };
  const a = L.dayFacts(data, "2026-12-20");
  assert.deepEqual([a.sleep, a.sleepFromDevice, a.move, a.moveFromDevice, a.steps, a.restingHr, a.deviceSource], [7.2, true, 34, true, 8421, 58, "apple-health"]);
  assert.equal(a.hasData, true);
  const b = L.dayFacts(data, "2026-12-21");
  assert.deepEqual([b.sleep, b.sleepFromDevice, b.move, b.moveFromDevice], [5, false, 10, true]);
});

test("deviceStaleHours: null when never connected or fresh; hours when older than 36 h", () => {
  const at = (iso) => ({ vitals: { days: { "2026-12-01": { device: { updated_at: iso } } } } });
  const now = Date.parse("2026-12-22T12:00:00Z");
  assert.equal(L.deviceStaleHours({ vitals: { days: {} } }, now), null);
  assert.equal(L.deviceStaleHours(at("2026-12-22T00:00:00Z"), now), null); // 12 h
  assert.equal(L.deviceStaleHours(at("2026-12-20T12:00:00Z"), now), 48);
  assert.equal(L.deviceStaleHours(at("2026-12-21T00:00:00Z"), now), null); // exactly 36 h is not stale
});
