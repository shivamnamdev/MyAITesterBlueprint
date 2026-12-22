/* Pure calendar and weekday maths for the Month view. SOP: architecture/07_month_view.md */
(function (root) {
  const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
  const SHORT = WEEKDAYS.map((d) => d.slice(0, 3));
  const LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

  /** Monday = 0 ... Sunday = 6. `month` is 1-12. */
  function weekdayIndex(year, month, day) {
    return (new Date(year, month - 1, day).getDay() + 6) % 7;
  }

  function daysIn(year, month) {
    return new Date(year, month, 0).getDate();
  }

  /** Rows of 7: a day number, or null for a tile outside the month. Monday-first. */
  function calendarWeeks(year, month) {
    const cells = Array(weekdayIndex(year, month, 1)).fill(null);
    for (let d = 1; d <= daysIn(year, month); d++) cells.push(d);
    while (cells.length % 7) cells.push(null);
    const weeks = [];
    for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
    return weeks;
  }

  /** The workbook's WEEK 1..5 blocks: 7 days each, counted from day 1. */
  function weekGroups(daysInMonth) {
    const groups = [];
    for (let start = 1, n = 1; start <= daysInMonth; start += 7, n++) {
      groups.push({ n, start, end: Math.min(start + 6, daysInMonth) });
    }
    return groups;
  }

  /** Month id to open first: today's month, else the latest before it, else the earliest. */
  function defaultMonthId(ids, todayIso) {
    const sorted = [...ids].sort();
    const cur = todayIso.slice(0, 7);
    if (sorted.includes(cur)) return cur;
    const before = sorted.filter((id) => id < cur);
    return before.length ? before[before.length - 1] : sorted[0];
  }

  /** Per-day habit completion for the month: [{day, done, total, pct}]. pct is a whole number, 0 with no habits. */
  function dailyProgress(habits, daysInMonth) {
    const total = habits.length;
    return Array.from({ length: daysInMonth }, (_, i) => {
      const done = habits.reduce((a, h) => a + (h.days[i] === 1 ? 1 : 0), 0);
      return { day: i + 1, done, total, pct: total ? Math.round((done / total) * 100) : 0 };
    });
  }

  /** Colour band for a rate: 'good' from 80, 'mid' from 50, else 'low'. */
  function band(pct) { return pct >= 80 ? "good" : pct >= 50 ? "mid" : "low"; }

  const api = {
    defaultMonthId, dailyProgress, band,
    WEEKDAYS, SHORT, LETTERS, weekdayIndex, daysIn, calendarWeeks, weekGroups,
    weekdayLetter: (y, m, d) => LETTERS[weekdayIndex(y, m, d)],
    weekdayName: (y, m, d) => WEEKDAYS[weekdayIndex(y, m, d)],
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MonthLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
