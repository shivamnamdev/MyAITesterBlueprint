/* Pure data layer for the "My tiles" dashboard. SOP: architecture/14c_my_tiles.md
   compute(tile, data, now) turns a tile setting plus the planner data into what the tile shows. No DOM here. */
(function (root) {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  const TYPES = ["kpi", "line", "bar", "ring", "list"];
  const SIZES = ["s", "m", "w"];
  const RANGES = ["7", "14", "30"];
  const ALL = ["kpi", "line", "bar", "ring", "list"];
  const VITALS = { water: { goal: 8, unit: "" }, sleep: { goal: 8, unit: "h" }, move: { goal: 30, unit: "min" }, reading: { goal: 20, unit: "pages" } };
  const DEVICE_FOR = { sleep: "sleep_h", move: "move_min" };

  // Keep the keys in step with tools/dashboard_prefs.py (a test checks this).
  const SOURCES = {
    habits_done: { label: "Habits done", types: ALL },
    tasks_done: { label: "Daily tasks done", types: ALL },
    water: { label: "Water", types: ["kpi", "line", "bar", "ring"] },
    sleep: { label: "Sleep", types: ["kpi", "line", "bar", "ring"] },
    move: { label: "Move", types: ["kpi", "line", "bar", "ring"] },
    reading: { label: "Reading", types: ["kpi", "line", "bar", "ring"] },
    weekly_tasks: { label: "Weekly tasks (this month)", types: ["kpi", "bar", "ring", "list"] },
    monthly_tasks: { label: "Monthly list", types: ["kpi", "ring", "list"] },
    streaks: { label: "Habit streaks", types: ["kpi", "bar", "list"] },
    habit: { label: "One habit", types: ["kpi", "line", "bar", "ring"], param: true },
  };

  const DEFAULTS = [
    { id: "d1", type: "kpi", source: "habits_done", size: "s", range: "7" },
    { id: "d2", type: "kpi", source: "tasks_done", size: "s", range: "7" },
    { id: "d3", type: "ring", source: "water", size: "s", range: "7" },
    { id: "d4", type: "kpi", source: "streaks", size: "s", range: "7" },
    { id: "d5", type: "line", source: "sleep", size: "m", range: "14" },
    { id: "d6", type: "bar", source: "habits_done", size: "m", range: "7" },
    { id: "d7", type: "list", source: "tasks_done", size: "m", range: "7" },
    { id: "d8", type: "bar", source: "weekly_tasks", size: "m", range: "7" },
  ];

  function defaultTitle(tile) {
    if (tile.title) return tile.title;
    if (tile.source === "habit") return tile.param || "One habit";
    return (SOURCES[tile.source] || {}).label || "Tile";
  }

  function view(data, now) {
    const months = data.months || [];
    const monthOf = (d) => months.find((m) => m.id === iso(d).slice(0, 7)) || null;
    const days = ((data.vitals || {}).days) || {};
    const idx = now.getDate() - 1;
    const cur = monthOf(now);

    const habitsOn = (d) => {
      const m = monthOf(d);
      if (!m) return null;
      const hs = m.habits || [], i = d.getDate() - 1;
      return { done: hs.filter((h) => h.days[i] === 1).length, total: hs.length };
    };
    const tasksOn = (d) => {
      const m = monthOf(d);
      if (!m) return null;
      const list = (m.tasks_by_date || {})[iso(d)] || [];
      return { done: list.filter((t) => t.done).length, total: list.length, list };
    };
    const vitalOn = (d, key) => {
      const r = days[iso(d)] || {};
      if (r[key] != null) return r[key];
      const dev = r.device && typeof r.device === "object" ? r.device : {};
      const v = dev[DEVICE_FOR[key]];
      return typeof v === "number" ? v : null;
    };
    const habitDoneOn = (name, d) => {
      const m = monthOf(d), h = m && (m.habits || []).find((x) => x.name === name);
      return h ? (h.days[d.getDate() - 1] === 1 ? 1 : 0) : null;
    };
    const streakOf = (name) => {
      let d = habitDoneOn(name, now) === 1 ? now : addDays(now, -1), n = 0;
      while (habitDoneOn(name, d) === 1) { n++; d = addDays(d, -1); }
      return n;
    };
    const weekly = () => Object.entries((cur && cur.weekly_tasks) || {}).map(([k, l]) => ({ key: k, list: l || [] }));
    return { iso, addDays, cur, idx, habitsOn, tasksOn, vitalOn, habitDoneOn, streakOf, weekly };
  }

  const label = (d, n) => (n <= 7 ? WEEKDAY[d.getDay()] : `${d.getMonth() + 1}/${d.getDate()}`);

  function series(tile, v, now) {
    const n = Number(tile.range) || 7, src = tile.source;
    if (src === "weekly_tasks") {
      return v.weekly().map(({ key, list }) => ({ label: key.replace("WEEK ", "W").replace("OTHERS", "Other"), value: list.filter((t) => t.done).length }));
    }
    if (src === "streaks") {
      const hs = (v.cur && v.cur.habits) || [];
      return hs.map((h) => ({ label: h.name, value: v.streakOf(h.name) })).sort((a, b) => b.value - a.value).slice(0, 7);
    }
    return Array.from({ length: n }, (_, i) => {
      const d = addDays(now, i - (n - 1));
      let value = null;
      if (src === "habits_done") { const r = v.habitsOn(d); value = r ? r.done : null; }
      else if (src === "tasks_done") { const r = v.tasksOn(d); value = r ? r.done : null; }
      else if (VITALS[src]) value = v.vitalOn(d, src);
      else if (src === "habit") {
        if (tile.type === "line") { // rolling 7-day completion, a flat 0/1 line says nothing
          let done = 0, seen = 0;
          for (let k = 0; k < 7; k++) { const x = v.habitDoneOn(tile.param, addDays(d, -k)); if (x != null) { seen++; done += x; } }
          value = seen ? Math.round((done / seen) * 100) : null;
        } else value = v.habitDoneOn(tile.param, d);
      }
      return { date: iso(d), label: label(d, n), value };
    });
  }

  const listRows = (items, mk) => {
    const rows = items.map(mk);
    return rows.sort((a, b) => Number(a.done) - Number(b.done)).slice(0, 12);
  };

  function compute(tile, data, now) {
    const meta = SOURCES[tile.source];
    if (!meta || !TYPES.includes(tile.type)) return { kind: "error", message: "Unknown tile" };
    if (!meta.types.includes(tile.type)) return { kind: "error", message: `${meta.label} cannot be shown as ${tile.type}` };
    if (tile.source === "habit" && !tile.param) return { kind: "error", message: "Pick a habit" };
    const v = view(data, now), src = tile.source, t = tile.type;
    const vit = VITALS[src];

    if (t === "line" || t === "bar") return { kind: t, unit: vit ? vit.unit : "", percent: src === "habit" && t === "line", points: series(tile, v, now) };

    if (t === "kpi" || t === "ring") {
      let value = null, goal = null, sub = "", unit = vit ? vit.unit : "";
      if (src === "habits_done") { const r = v.habitsOn(now); if (r) { value = r.done; goal = r.total; sub = `of ${r.total} today`; } }
      else if (src === "tasks_done") { const r = v.tasksOn(now); if (r) { value = r.done; goal = r.total; sub = `of ${r.total} today`; } }
      else if (vit) { value = v.vitalOn(now, src); goal = vit.goal; sub = `goal ${vit.goal}${vit.unit ? " " + vit.unit : ""}`; }
      else if (src === "weekly_tasks" || src === "monthly_tasks") {
        const all = src === "weekly_tasks" ? v.weekly().flatMap((w) => w.list) : (v.cur && v.cur.monthly_tasks) || [];
        const done = all.filter((x) => x.done).length;
        if (t === "kpi") { value = all.length - done; goal = all.length; sub = `open of ${all.length}`; }
        else { value = done; goal = all.length; sub = `done of ${all.length}`; }
      } else if (src === "streaks") {
        const top = series({ ...tile, type: "bar" }, v, now)[0];
        value = top ? top.value : 0; sub = top && top.value ? top.label : "no streak yet"; unit = "d";
      } else if (src === "habit") {
        let done = 0;
        for (let i = 0; i <= v.idx; i++) done += v.habitDoneOn(tile.param, new Date(now.getFullYear(), now.getMonth(), i + 1)) === 1 ? 1 : 0;
        value = done; goal = v.idx + 1; sub = `of ${v.idx + 1} days this month`;
      }
      if (src === "streaks" && t === "ring") return { kind: "error", message: "Streaks cannot be a ring" };
      return { kind: t, value, goal, sub, unit };
    }

    // list
    let rows = [];
    if (src === "habits_done") rows = listRows(((v.cur && v.cur.habits) || []), (h) => ({ label: h.name, done: h.days[v.idx] === 1, act: { kind: "habit", id: h.id } }));
    else if (src === "tasks_done") { const r = v.tasksOn(now); rows = listRows(r ? r.list : [], (x) => ({ label: x.title, done: !!x.done, act: { kind: "task", id: x.id } })); }
    else if (src === "weekly_tasks") rows = listRows(v.weekly().flatMap((w) => w.list.map((x) => ({ x, key: w.key }))), ({ x, key }) => ({ label: x.title, note: key.replace("WEEK ", "Week "), done: !!x.done, act: { kind: "weekly", id: x.id, week: key } }));
    else if (src === "monthly_tasks") rows = listRows((v.cur && v.cur.monthly_tasks) || [], (x) => ({ label: x.title, done: !!x.done, act: { kind: "monthly", id: x.id } }));
    else if (src === "streaks") rows = series({ ...tile, type: "bar" }, v, now).map((p) => ({ label: p.label, value: `${p.value}d`, done: false }));
    return { kind: "list", rows, month: v.cur ? v.cur.id : null };
  }

  const api = { SOURCES, TYPES, SIZES, RANGES, DEFAULTS, compute, defaultTitle };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.TilesLogic = api;
})(typeof window !== "undefined" ? window : globalThis);
