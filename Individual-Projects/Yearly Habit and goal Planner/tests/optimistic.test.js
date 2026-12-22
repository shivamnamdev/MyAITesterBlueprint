const test = require("node:test");
const assert = require("node:assert");
const O = require("../web/optimistic.js");

const data = () => ({
  months: [{
    id: "2026-12",
    habits: [{ id: "h1", days: [0, 1, 0] }],
    tasks_by_date: { "2026-12-01": [{ id: "t1", done: false }] },
    weekly_tasks: { "WEEK 1": [{ id: "w1", done: true }] },
    monthly_tasks: [{ id: "m1", done: false }],
  }],
  goals: [{ id: "g1", status: "○ In Progress", steps: [{ id: "s1", done: false }] }],
  side_quests: [{ id: "q1", completed_dates: ["2026-12-01"] }],
});

test("toggles flip and flip back", () => {
  const d = data();
  assert.ok(O.apply(d, "/api/habit/toggle", { month_id: "2026-12", habit_id: "h1", day_index: 0 }));
  assert.deepStrictEqual(d.months[0].habits[0].days, [1, 1, 0]);
  assert.ok(O.apply(d, "/api/habit/toggle", { month_id: "2026-12", habit_id: "h1", day_index: 0 }));
  assert.deepStrictEqual(d.months[0].habits[0].days, [0, 1, 0]);
  assert.ok(O.apply(d, "/api/task/toggle", { month_id: "2026-12", date: "2026-12-01", task_id: "t1" }));
  assert.strictEqual(d.months[0].tasks_by_date["2026-12-01"][0].done, true);
  assert.ok(O.apply(d, "/api/weekly_task/toggle", { month_id: "2026-12", week_key: "WEEK 1", task_id: "w1" }));
  assert.strictEqual(d.months[0].weekly_tasks["WEEK 1"][0].done, false);
  assert.ok(O.apply(d, "/api/monthly_task/toggle", { month_id: "2026-12", task_id: "m1" }));
  assert.strictEqual(d.months[0].monthly_tasks[0].done, true);
});

test("quest adds and removes a date", () => {
  const d = data();
  assert.ok(O.apply(d, "/api/quest/toggle", { quest_id: "q1", date: "2026-12-02" }));
  assert.deepStrictEqual(d.side_quests[0].completed_dates, ["2026-12-01", "2026-12-02"]);
  assert.ok(O.apply(d, "/api/quest/toggle", { quest_id: "q1", date: "2026-12-01" }));
  assert.deepStrictEqual(d.side_quests[0].completed_dates, ["2026-12-02"]);
});

test("goal step and status; richer goal updates go to the server", () => {
  const d = data();
  assert.ok(O.apply(d, "/api/goal/update", { goal_id: "g1", toggle_step_id: "s1" }));
  assert.strictEqual(d.goals[0].steps[0].done, true);
  assert.ok(O.apply(d, "/api/goal/update", { goal_id: "g1", status: "✓ Achieved" }));
  assert.strictEqual(d.goals[0].status, "✓ Achieved");
  assert.strictEqual(O.apply(d, "/api/goal/update", { goal_id: "g1", title: "x", toggle_step_id: "s1" }), false);
});

test("anything it cannot do exactly is refused and leaves data untouched", () => {
  const d = data();
  const before = JSON.stringify(d);
  for (const [p, b] of [
    ["/api/habit/toggle", { month_id: "2026-12", habit_id: "h1", day_index: 3 }],
    ["/api/habit/toggle", { month_id: "2026-12", habit_id: "h1", day_index: "0" }],
    ["/api/habit/toggle", { month_id: "nope", habit_id: "h1", day_index: 0 }],
    ["/api/task/toggle", { month_id: "2026-12", date: "2026-12-09", task_id: "t1" }],
    ["/api/quest/toggle", { quest_id: "q1" }],
    ["/api/habit/add", { month_id: "2026-12", name: "x" }],
    ["/api/vitals", { water: 3 }],
  ]) assert.strictEqual(O.apply(d, p, b), false, p);
  assert.strictEqual(JSON.stringify(d), before);
});
