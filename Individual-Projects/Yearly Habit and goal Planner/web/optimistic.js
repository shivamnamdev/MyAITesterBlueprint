/* Local twins of the server's toggle handlers (SOP 12). Mutates `data` in place and returns true when it handled the request. */
(function (root) {
  const month = (data, id) => (data.months || []).find((m) => m.id === id);
  const flip = (t) => { t.done = !t.done; return true; };

  const handlers = {
    "/api/habit/toggle"(data, b) {
      const m = month(data, b.month_id);
      const h = m && (m.habits || []).find((x) => x.id === b.habit_id);
      const i = b.day_index;
      if (!h || !Number.isInteger(i) || i < 0 || i >= h.days.length) return false;
      h.days[i] = h.days[i] === 1 ? 0 : 1;
      return true;
    },
    "/api/task/toggle"(data, b) {
      const m = month(data, b.month_id);
      const t = m && ((m.tasks_by_date || {})[b.date] || []).find((x) => x.id === b.task_id);
      return t ? flip(t) : false;
    },
    "/api/weekly_task/toggle"(data, b) {
      const m = month(data, b.month_id);
      const t = m && ((m.weekly_tasks || {})[b.week_key] || []).find((x) => x.id === b.task_id);
      return t ? flip(t) : false;
    },
    "/api/monthly_task/toggle"(data, b) {
      const m = month(data, b.month_id);
      const t = m && (m.monthly_tasks || []).find((x) => x.id === b.task_id);
      return t ? flip(t) : false;
    },
    "/api/quest/toggle"(data, b) {
      const q = (data.side_quests || []).find((x) => x.id === String(b.quest_id || ""));
      if (!q || !b.date) return false;
      const dates = q.completed_dates || (q.completed_dates = []);
      const at = dates.indexOf(String(b.date));
      if (at >= 0) dates.splice(at, 1); else dates.push(String(b.date));
      return true;
    },
    "/api/goal/update"(data, b) {
      const keys = Object.keys(b).filter((k) => k !== "goal_id").sort().join(",");
      if (keys !== "toggle_step_id" && keys !== "status") return false; // anything richer goes to the server
      const g = (data.goals || []).find((x) => x.id === b.goal_id);
      if (!g) return false;
      if (keys === "status") { g.status = b.status; return true; }
      const s = (g.steps || []).find((x) => x.id === b.toggle_step_id);
      return s ? flip(s) : false;
    },
  };

  function apply(data, path, body) {
    const h = handlers[path];
    return !!(h && data && body && h(data, body));
  }

  const api = { apply, paths: Object.keys(handlers) };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Optimistic = api;
})(typeof window !== "undefined" ? window : globalThis);
