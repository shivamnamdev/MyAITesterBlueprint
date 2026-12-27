// Run with: node --test tests/extras_logic.test.js   (also run by tests/test_js_logic.py)
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../web/extras_logic.js");

test("quote is stable for a day, moves with shift, and never runs out of range", () => {
  assert.equal(L.quoteFor("2026-12-27"), L.quoteFor("2026-12-27"));
  assert.notEqual(L.quoteFor("2026-12-27"), L.quoteFor("2026-12-27", 1));
  assert.ok(L.quoteFor("2026-01-01", -5000).length > 5);
  assert.ok(L.QUOTES.every((q) => q.length <= 80 && !/[—–]\s*[A-Z]\w+$/.test(q)), "short, no attributions");
  assert.equal(new Set(L.QUOTES).size, L.QUOTES.length);
});

test("days written counts only non-empty lines of that year, per month", () => {
  const days = { "2026-01-02": { one_line: "a" }, "2026-01-03": { one_line: "  " }, "2026-03-01": { one_line: "b" }, "2025-03-01": { one_line: "c" }, "2026-04-01": {} };
  assert.equal(L.daysWritten(days, 2026), 2);
  assert.deepEqual(L.monthCounts(days, 2026), [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
});

test("yearly events match by month and day, one-off by full date", () => {
  const ev = [{ title: "B", yearly: true, dates: ["03-14"] }, { title: "O", yearly: false, dates: ["2026-12-31"] }];
  assert.equal(L.eventsOn(ev, "2030-03-14").length, 1);
  assert.equal(L.eventsOn(ev, "2030-12-31").length, 0);
  assert.equal(L.eventsOn(ev, "2026-12-31").length, 1);
});

test("upcoming looks 2 days back and across the new year, sorted", () => {
  const ev = [
    { title: "Xmas", yearly: true, dates: ["12-25"] }, { title: "NYE", yearly: true, dates: ["12-31"] },
    { title: "Pongal", yearly: true, dates: ["01-14"] }, { title: "Far", yearly: true, dates: ["09-09"] },
  ];
  const up = L.upcoming(ev, "2026-12-27", 90);
  assert.deepEqual(up.map((u) => [u.event.title, u.inDays]), [["Xmas", -2], ["NYE", 4], ["Pongal", 18]]);
  assert.equal(up[2].date, "2027-01-14");
});

test("29 February only exists in leap years", () => {
  const ev = [{ title: "Leap", yearly: true, dates: ["02-29"] }];
  assert.equal(L.upcoming(ev, "2027-02-20", 30).length, 0);
  assert.equal(L.upcoming(ev, "2028-02-20", 30).length, 1);
});

test("challenge progress, streak and finish", () => {
  const ch = { days: 4, done_dates: ["2026-12-25", "2026-12-26", "2026-12-27"] };
  assert.deepEqual(L.challengeStats(ch, "2026-12-27"), { done: 3, total: 4, left: 1, pct: 75, finished: false, doneToday: true, streak: 3 });
  const missed = L.challengeStats({ days: 30, done_dates: ["2026-12-20"] }, "2026-12-27");
  assert.equal(missed.streak, 0);
  assert.equal(missed.done, 1, "a missed stretch never resets progress");
  assert.equal(L.challengeStats({ days: 1, done_dates: ["2026-12-27"] }, "2026-12-27").finished, true);
});

test("activity counts habits and done tasks; levels are 0 to 4", () => {
  const data = { months: [{ id: "2026-12", habits: [{ days: [1, 0, 1] }, { days: [1, 1, 0] }], tasks_by_date: { "2026-12-01": [{ done: true }, { done: false }] } }] };
  assert.equal(L.activity(data, "2026-12-01"), 3);
  assert.equal(L.activity(data, "2026-12-02"), 1);
  assert.equal(L.activity(data, "2026-11-02"), 0);
  assert.deepEqual([0, 1, 2, 3, 4].map((c) => L.level(c, 4)), [0, 1, 2, 3, 4]);
  assert.equal(L.level(5, 0), 0);
});

test("year cells cover every day with Monday-first columns", () => {
  const c = L.yearCells(2026);
  assert.equal(c.length, 365);
  assert.deepEqual([c[0].iso, c[0].row, c[0].col], ["2026-01-01", 3, 0]);   // 1 Jan 2026 is a Thursday
  assert.equal(c[364].iso, "2026-12-31");
  assert.equal(L.yearCells(2028).length, 366);
  assert.ok(c.every((x) => x.row >= 0 && x.row < 7 && x.col >= 0 && x.col < 54));
});
