/* Today: "bring your own dashboard" host. SOP: architecture/14b_custom_dashboard.md
   The user's HTML runs in a sandboxed iframe (no cookies, no access to this page, no network). It can only
   (1) receive a read-only snapshot of today and (2) ask for a short allow-list of actions, by postMessage. */
(() => {
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const findMonth = (id) => (state.data.months || []).find((m) => m.id === id) || null;
  const CSP = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; media-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'";
  const LIMITS = { water: [0, 12], sleep: [0, 16], move: [0, 600], reading: [0, 2000] };
  const LEVELS = {
    mood: ["Rough", "Low", "Okay", "Good", "Great"],
    energy: ["Empty", "Low", "Steady", "High", "Full"],
  };
  const DEVICE_KEYS = ["steps", "sleep_h", "move_min", "active_kcal", "resting_hr", "hrv_ms", "weight_kg", "mindful_min"];

  const host = document.createElement("div");
  host.id = "todayCustomHost";
  $("#view-today").appendChild(host);

  function ctx() {
    const now = new Date(), date = iso(now), month = findMonth(date.slice(0, 7));
    return {
      now, date, month, monthId: date.slice(0, 7),
      raw: ((state.data.vitals || {}).days || {})[date] || {},
      habits: month ? month.habits || [] : [],
      tasks: month ? (month.tasks_by_date || {})[date] || [] : [],
    };
  }

  function streak(name, now, dayIdx) {
    const doneOn = (d) => {
      const m = findMonth(iso(d).slice(0, 7));
      const h = m && m.habits.find((x) => x.name === name);
      return !!h && h.days[d.getDate() - 1] === 1;
    };
    let d = doneOn(now) ? now : addDays(now, -1), n = 0;
    while (doneOn(d)) { n++; d = addDays(d, -1); }
    return n;
  }

  // What the dashboard may see. Numbers and titles only: no tokens, no other days' notes.
  function snapshot() {
    const { now, date, raw, habits, tasks } = ctx(), idx = now.getDate() - 1;
    const dev = raw.device && typeof raw.device === "object" ? raw.device : {};
    const eff = (k, dk) => (raw[k] != null ? raw[k] : typeof dev[dk] === "number" ? dev[dk] : null);
    const quests = (state.data.side_quests || []).map((q) => ({ id: q.id, title: q.title, xp: Number(q.xp) || 0, done: (q.completed_dates || []).includes(date) }));
    const hs = habits.map((h) => ({ id: h.id, name: h.name, done: h.days[idx] === 1, streak: streak(h.name, now, idx) }));
    const ts = tasks.map((t) => ({ id: t.id, title: t.title, done: !!t.done }));
    const total = hs.length + ts.length + quests.length;
    const done = hs.filter((x) => x.done).length + ts.filter((x) => x.done).length + quests.filter((x) => x.done).length;
    const days = (state.data.vitals || {}).days || {};
    return {
      v: 1, date, name: (window.Auth && Auth.name) || null,
      theme: { accent: getComputedStyle(document.body).getPropertyValue("--accent").trim(), light: document.body.dataset.theme === "light" },
      score: { done, total, percent: total ? Math.round((done / total) * 100) : 0 },
      habits: hs, tasks: ts, quests,
      vitals: { water: raw.water ?? 0, sleep: eff("sleep", "sleep_h"), move: eff("move", "move_min") ?? 0, reading: raw.reading ?? 0, mood: raw.mood || null, energy: raw.energy || null },
      sleep_7d: Array.from({ length: 7 }, (_, i) => {
        const d = addDays(now, i - 6), r = days[iso(d)] || {}, dv = r.device && typeof r.device === "object" ? r.device : {};
        return { date: iso(d), hours: r.sleep != null ? r.sleep : typeof dv.sleep_h === "number" ? dv.sleep_h : null };
      }),
      device: Object.fromEntries(DEVICE_KEYS.filter((k) => typeof dev[k] === "number").map((k) => [k, dev[k]])),
    };
  }

  let frame = null, mounted = null;

  function send() {
    if (frame && frame.contentWindow) frame.contentWindow.postMessage({ nap: 1, type: "snapshot", data: snapshot() }, "*");
  }

  function mount() {
    const c = ((state.data.vitals || {}).prefs || {}).custom_dashboard;
    if (!c || !c.html) {
      frame = null; mounted = null;
      host.innerHTML = `<div class="tc-empty">No custom dashboard is saved. Open the 🎨 menu to add one, or pick another dashboard.</div>`;
      return;
    }
    if (frame && mounted === c.html) return;
    host.innerHTML = "";
    frame = document.createElement("iframe");
    frame.className = "tc-frame";
    frame.title = c.name || "My dashboard";
    frame.setAttribute("sandbox", "allow-scripts"); // deliberately no allow-same-origin, allow-top-navigation, allow-popups or allow-forms
    frame.setAttribute("referrerpolicy", "no-referrer");
    frame.srcdoc = `<!doctype html><meta http-equiv="Content-Security-Policy" content="${CSP}">` + c.html;
    frame.addEventListener("load", send);
    host.appendChild(frame);
    mounted = c.html;
  }

  const stamps = [];
  const allowed = () => {
    const now = Date.now();
    while (stamps.length && now - stamps[0] > 1000) stamps.shift();
    if (stamps.length >= 10) return false; // a runaway page cannot hammer the server
    stamps.push(now);
    return true;
  };
  const call = async (url, body) => {
    try { await act(url, body); } catch (err) { showToast(err.message); }
  };
  const isId = (v) => typeof v === "string" && v.length > 0 && v.length <= 80;

  // The whole write surface of a custom dashboard.
  function perform(action, p) {
    const c = ctx();
    if (!c.month) return showToast("No sheet for this month yet");
    switch (action) {
      case "toggle_task":
        return isId(p.id) && call("/api/task/toggle", { month_id: c.monthId, date: c.date, task_id: p.id });
      case "toggle_habit":
        return isId(p.id) && call("/api/habit/toggle", { month_id: c.monthId, habit_id: p.id, day_index: c.now.getDate() - 1 });
      case "toggle_quest":
        return isId(p.id) && call("/api/quest/toggle", { quest_id: p.id, date: c.date });
      case "add_task": {
        const title = typeof p.title === "string" ? p.title.trim().slice(0, 200) : "";
        return title && call("/api/task/add", { month_id: c.monthId, date: c.date, title });
      }
      case "set_vital": {
        const { key, value } = p;
        if (LIMITS[key] && Number.isFinite(value)) return call("/api/vitals", { date: c.date, [key]: Math.min(LIMITS[key][1], Math.max(LIMITS[key][0], value)) });
        if (LEVELS[key] && LEVELS[key].includes(value)) return call("/api/vitals", { date: c.date, [key]: value });
        return;
      }
    }
  }

  window.addEventListener("message", (e) => {
    if (!frame || e.source !== frame.contentWindow) return; // only our own iframe
    const m = e.data;
    if (!m || m.nap !== 1 || typeof m.type !== "string") return;
    if (m.type === "ready") return send();
    if (m.type === "action" && typeof m.action === "string" && allowed()) perform(m.action, m.payload && typeof m.payload === "object" ? m.payload : {});
  });

  window.renderToday = () => { mount(); send(); };
})();
