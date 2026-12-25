/* Pure per-day facts and same-day-across-years comparison. SOP: architecture/11_year_day_detail.md */
(function (root) {
  const pad = (n) => String(n).padStart(2, "0");
  const num = (v) => (v === undefined || v === null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));

  function validDate(y, m, d) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }

  function dayFacts(data, iso) {
    const [y, m, d] = iso.split("-").map(Number);
    const month = (data.months || []).find((x) => x.id === `${y}-${pad(m)}`);
    const habits = month ? (month.habits || []).map((h) => ({ name: h.name, done: !!(h.days || [])[d - 1] })) : [];
    const tasks = month ? ((month.tasks_by_date || {})[iso] || []).map((t) => ({ title: t.title, done: !!t.done })) : [];
    const v = ((data.vitals || {}).days || {})[iso] || {};
    const top3 = (v.top3 || []).filter((t) => t && t.text).map((t) => ({ text: t.text, done: !!t.done }));
    const quests = (data.side_quests || []).filter((q) => (q.completed_dates || []).includes(iso)).map((q) => q.title);
    const dev = (v.device && typeof v.device === "object") ? v.device : {};
    const typedSleep = num(v.sleep), typedMove = num(v.move);
    const f = {
      iso, year: y, month: m, day: d, hasMonth: !!month,
      steps: num(dev.steps), restingHr: num(dev.resting_hr), hrv: num(dev.hrv_ms), activeKcal: num(dev.active_kcal),
      weightKg: num(dev.weight_kg), mindful: num(dev.mindful_min), deviceSource: dev.source || "",
      sleepFromDevice: typedSleep === null && num(dev.sleep_h) !== null,
      moveFromDevice: typedMove === null && num(dev.move_min) !== null,
      habits, habitsDone: habits.filter((h) => h.done).length, habitsTotal: habits.length,
      tasks, tasksDone: tasks.filter((t) => t.done).length, tasksTotal: tasks.length,
      water: num(v.water), sleep: typedSleep !== null ? typedSleep : num(dev.sleep_h), move: typedMove !== null ? typedMove : num(dev.move_min), reading: num(v.reading),
      mood: v.mood || "", energy: v.energy || "", oneLine: v.one_line || "",
      top3, top3Done: top3.filter((t) => t.done).length, quests,
    };
    f.score = f.habitsTotal + f.tasksTotal ? Math.round(((f.habitsDone + f.tasksDone) / (f.habitsTotal + f.tasksTotal)) * 100) : null;
    f.hasData = f.habitsDone > 0 || f.tasksTotal > 0 || top3.length > 0 || quests.length > 0 || !!f.oneLine || !!f.mood || !!f.energy ||
      [f.water, f.sleep, f.move, f.reading, f.steps, f.restingHr, f.hrv, f.activeKcal, f.weightKg, f.mindful].some((x) => x !== null && x > 0);
    return f;
  }

  const frac = (done, total) => (total ? `${done}/${total}` : "–");
  const withUnit = (v, u) => (v === null ? "–" : `${v}${u}`);
  const ROWS = [
    { key: "score", label: "Day score", val: (f) => f.score, text: (f) => (f.score === null ? "–" : `${f.score}%`) },
    { key: "habits", label: "Habits done", val: (f) => (f.habitsTotal ? f.habitsDone : null), text: (f) => frac(f.habitsDone, f.habitsTotal) },
    { key: "tasks", label: "Tasks done", val: (f) => (f.tasksTotal ? f.tasksDone : null), text: (f) => frac(f.tasksDone, f.tasksTotal) },
    { key: "top3", label: "Top 3 done", val: (f) => (f.top3.length ? f.top3Done : null), text: (f) => frac(f.top3Done, f.top3.length) },
    { key: "water", label: "Water", val: (f) => f.water, text: (f) => withUnit(f.water, " glasses") },
    { key: "sleep", label: "Sleep", val: (f) => f.sleep, text: (f) => withUnit(f.sleep, " h") },
    { key: "move", label: "Movement", val: (f) => f.move, text: (f) => withUnit(f.move, " min") },
    { key: "steps", label: "Steps", val: (f) => f.steps, text: (f) => (f.steps === null ? "–" : f.steps.toLocaleString("en-US")) },
    { key: "restinghr", label: "Resting HR", val: (f) => f.restingHr, text: (f) => withUnit(f.restingHr, " bpm") },
    { key: "reading", label: "Reading", val: (f) => f.reading, text: (f) => withUnit(f.reading, " pages") },
    { key: "mood", label: "Mood", val: () => null, text: (f) => f.mood || "–" },
    { key: "energy", label: "Energy", val: () => null, text: (f) => f.energy || "–" },
    { key: "quests", label: "Side quests", val: (f) => f.quests.length, text: (f) => String(f.quests.length) },
  ];

  /** One column per year that has this calendar date, newest first; `trend` compares with the next older column. */
  function compareYears(data, iso) {
    const [, m, d] = iso.split("-").map(Number);
    const years = new Set((data.months || []).map((x) => x.year));
    for (const k of Object.keys((data.vitals || {}).days || {})) years.add(Number(k.slice(0, 4)));
    const cols = [...years].filter((y) => validDate(y, m, d)).sort((a, b) => b - a)
      .map((y) => ({ year: y, iso: `${y}-${pad(m)}-${pad(d)}` }))
      .map((c) => ({ ...c, facts: dayFacts(data, c.iso) }))
      .filter((c) => c.facts.hasMonth || c.facts.hasData);
    const rows = ROWS.map((r) => ({
      key: r.key, label: r.label,
      cells: cols.map((c, i) => {
        const val = r.val(c.facts), older = cols[i + 1] ? r.val(cols[i + 1].facts) : null;
        const trend = val !== null && older !== null && val !== older ? (val > older ? "up" : "down") : "";
        return { text: r.text(c.facts), trend };
      }),
    }));
    return { columns: cols.map((c) => ({ year: c.year, iso: c.iso, hasData: c.facts.hasData, oneLine: c.facts.oneLine })), rows };
  }

  /** Newest `device.updated_at` across all days, as epoch ms; null when no device ever pushed. */
  function lastDeviceSync(data) {
    let best = null;
    Object.values(((data || {}).vitals || {}).days || {}).forEach((d) => {
      const t = d && d.device && Date.parse(d.device.updated_at);
      if (Number.isFinite(t) && (best === null || t > best)) best = t;
    });
    return best;
  }

  const STALE_HOURS = 36;
  /** Hours since the last device push when that is over STALE_HOURS, else null (also null when never connected). */
  function deviceStaleHours(data, nowMs) {
    const t = lastDeviceSync(data);
    if (t === null) return null;
    const h = (nowMs - t) / 3600000;
    return h > STALE_HOURS ? Math.floor(h) : null;
  }

  const api = { dayFacts, compareYears, validDate, ROWS, lastDeviceSync, deviceStaleHours, STALE_HOURS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.DayLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
