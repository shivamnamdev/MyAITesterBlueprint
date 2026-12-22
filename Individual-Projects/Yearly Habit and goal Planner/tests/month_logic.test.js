// Run with: node --test tests/month_logic.test.js   (also run by tests/test_js_logic.py)
const test = require("node:test");
const assert = require("node:assert/strict");
const L = require("../web/month_logic.js");

const firstRow = (y, m) => L.calendarWeeks(y, m)[0];

test("a month starting on Sunday puts day 1 in the LAST tile of the first row", () => {
  assert.deepEqual(firstRow(2026, 11), [null, null, null, null, null, null, 1]); // Nov 1 2026 is a Sunday
});

test("a month starting on Monday has no leading blanks", () => {
  assert.deepEqual(firstRow(2027, 2), [1, 2, 3, 4, 5, 6, 7]); // Feb 1 2027 is a Monday
});

test("other start days land in the right column", () => {
  assert.deepEqual(firstRow(2026, 12), [null, 1, 2, 3, 4, 5, 6]); // Tue
  assert.deepEqual(firstRow(2026, 1), [null, null, null, 1, 2, 3, 4]); // Thu
  assert.deepEqual(firstRow(2026, 5), [null, null, null, null, 1, 2, 3]); // Fri
  assert.deepEqual(firstRow(2026, 8), [null, null, null, null, null, 1, 2]); // Sat
});

test("every row has 7 tiles and the days run 1..N exactly once", () => {
  for (let y = 2024; y <= 2030; y++) {
    for (let m = 1; m <= 12; m++) {
      const weeks = L.calendarWeeks(y, m);
      assert.ok(weeks.every((w) => w.length === 7), `${y}-${m} row width`);
      const days = weeks.flat().filter((d) => d !== null);
      assert.deepEqual(days, Array.from({ length: L.daysIn(y, m) }, (_, i) => i + 1), `${y}-${m} days`);
      // no stray blanks between days: blanks only before the 1st and after the last day
      const flat = weeks.flat();
      assert.ok(flat.slice(flat.indexOf(1), flat.indexOf(L.daysIn(y, m)) + 1).every((d) => d !== null));
    }
  }
});

test("Sunday is always the 7th tile and Monday the 1st", () => {
  for (const [y, m] of [[2026, 1], [2026, 11], [2026, 12], [2027, 2], [2028, 2]]) {
    for (const week of L.calendarWeeks(y, m)) {
      week.forEach((d, col) => {
        if (d !== null) assert.equal(L.weekdayIndex(y, m, d), col, `${y}-${m}-${d}`);
      });
    }
  }
});

test("month lengths including leap years", () => {
  assert.equal(L.daysIn(2027, 2), 28);
  assert.equal(L.daysIn(2028, 2), 29);
  assert.equal(L.daysIn(2026, 12), 31);
  assert.equal(L.calendarWeeks(2026, 2).length, 5); // Feb 2026: Sun start, 28 days
  assert.equal(L.calendarWeeks(2027, 2).length, 4); // Mon start, 28 days: exactly 4 rows
  assert.equal(L.calendarWeeks(2026, 8).length, 6); // Sat start, 31 days
});

test("weekday letters and names", () => {
  assert.equal(L.weekdayLetter(2026, 1, 1), "T"); // Thu
  assert.equal(L.weekdayName(2026, 1, 1), "Thursday");
  assert.equal(L.weekdayLetter(2026, 1, 3), "S"); // Sat
  assert.equal(L.weekdayName(2026, 1, 4), "Sunday");
  assert.equal(L.weekdayLetter(2026, 2, 1), "S"); // Sun
  assert.equal(L.weekdayName(2026, 12, 17), "Thursday");
});

test("workbook-style WEEK 1..5 groups", () => {
  assert.deepEqual(L.weekGroups(31).map((g) => [g.n, g.start, g.end]), [[1, 1, 7], [2, 8, 14], [3, 15, 21], [4, 22, 28], [5, 29, 31]]);
  assert.deepEqual(L.weekGroups(28).map((g) => g.end), [7, 14, 21, 28]);
  assert.deepEqual(L.weekGroups(30).at(-1), { n: 5, start: 29, end: 30 });
});

test("default month: today's month, else latest before today, else earliest", () => {
  const ids = ["2025-12", "2026-01", "2026-10", "2026-12"];
  assert.equal(L.defaultMonthId(ids, "2026-12-18"), "2026-12");
  assert.equal(L.defaultMonthId(ids, "2026-11-05"), "2026-10"); // no Nov: latest earlier month
  assert.equal(L.defaultMonthId(ids, "2027-03-01"), "2026-12");
  assert.equal(L.defaultMonthId(ids, "2024-06-01"), "2025-12"); // before all data
  assert.equal(L.defaultMonthId(["2026-12", "2026-01"], "2026-12-31"), "2026-12"); // unsorted input
  assert.equal(L.defaultMonthId([], "2026-12-18"), undefined);
});

test("dailyProgress: whole-number percent of habits ticked per day", () => {
  const habits = [{ days: [1, 0, 1] }, { days: [1, 1, 0] }, { days: [0, 0, 0] }];
  assert.deepEqual(L.dailyProgress(habits, 3).map((d) => [d.done, d.total, d.pct]), [[2, 3, 67], [1, 3, 33], [1, 3, 33]]);
});

test("dailyProgress with no habits is 0%, never NaN; band thresholds", () => {
  assert.deepEqual(L.dailyProgress([], 2).map((d) => d.pct), [0, 0]);
  assert.deepEqual([100, 80, 79, 50, 49, 0].map(L.band), ["good", "good", "mid", "mid", "low", "low"]);
});
