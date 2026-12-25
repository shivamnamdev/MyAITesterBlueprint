/* Today view. SOP: architecture/04_today_view.md */
(() => {
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    spark: svg('<path d="M12 3c1 5 4 8 9 9-5 1-8 4-9 9-1-5-4-8-9-9 5-1 8-4 9-9z"/>'),
    target: svg('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>'),
    clock: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    drop: svg('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>'),
    moon: svg('<path d="M20 14.5A8 8 0 1 1 9.500 4a6.500 6.500 0 0 0 10.500 10.500z"/>'),
    move: svg('<path d="M3 18l6-8 4 5 4-9 4 6"/>'),
    loop: svg('<path d="M20 11a8 8 0 0 0-14-4L4 9m0-5v5h5M4 13a8 8 0 0 0 14 4l2-2m0 5v-5h-5"/>'),
    book: svg('<path d="M12 6c-2-2-5-2-9-1.500V19c4-.500 7-.500 9 1.500 2-2 5-2 9-1.500V4.500C17 4 14 4 12 6zv14"/>'),
    pulse: svg('<path d="M3 12h4l3-7 4 14 3-7h4"/>'),
    list: svg('<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>'),
    flame: svg('<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-5 3-6 0 2 1 3 2 3 0-3-1-5 1-8z"/>'),
    pen: svg('<path d="M4 20l4-1L19 8l-3-3L5 16l-1 4zM14 7l3 3"/>'),
    compass: svg('<circle cx="12" cy="12" r="9"/><path d="M15.500 8.500l-2 5-5 2 2-5z"/>'),
    bolt: svg('<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>'),
    mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4"/>'),
    check: svg('<path d="M5 12.500l4.500 4.500L19 7.500"/>'),
  };

  const esc = escapeHtml;
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const findMonth = (id) => (state.data.months || []).find((m) => m.id === id) || null;

  function ctx() {
    const now = new Date();
    const date = iso(now);
    const month = findMonth(date.slice(0, 7));
    const raw = ((state.data.vitals || {}).days || {})[date] || {};
    return {
      now, date, month, raw,
      dayIdx: now.getDate() - 1,
      habits: month ? month.habits || [] : [],
      tasks: month ? (month.tasks_by_date || {})[date] || [] : [],
    };
  }

  async function post(url, body) {
    try {
      return await act(url, body); // toggles are instant, everything else waits for the server (SOP 12)
    } catch (err) {
      showToast(err.message);
      return null;
    }
  }
  const vital = (payload) => post("/api/vitals", { date: todayIso(), ...payload });

  function card(id, icon, label, right, body) {
    $(id).innerHTML = `
      <div class="t-head">
        <span class="t-icon">${ICON[icon]}</span>
        <span class="t-label">${label}</span>
        <span class="t-meta">${right}</span>
      </div>${body}`;
  }

  const chk = (done, act, attrs = "") =>
    `<button class="t-chk ${done ? "done" : ""}" data-act="${act}" ${attrs} aria-label="${done ? "Mark not done" : "Mark done"}">${ICON.check}</button>`;

  function ring(percent, size, big, small, unit = "") {
    const r = size / 2 - 7, c = 2 * Math.PI * r;
    const off = c * (1 - Math.min(100, Math.max(0, percent)) / 100);
    return `
      <div class="t-ring" style="width:${size}px;height:${size}px">
        <svg viewBox="0 0 ${size} ${size}">
          <circle class="t-ring-bg" cx="${size / 2}" cy="${size / 2}" r="${r}"/>
          ${percent > 0 ? `<circle class="t-ring-fg" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>` : ""}
        </svg>
        <div class="t-ring-txt"><b>${big}<i>${unit}</i></b><span>${small}</span></div>
      </div>`;
  }

  function parseTime(title) {
    const m = title.match(/\b(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*([ap])\.?m\b\.?/i);
    if (!m) return null;
    const h = (parseInt(m[1], 10) % 12) + (m[3].toLowerCase() === "p" ? 12 : 0);
    return { mins: h * 60 + parseInt(m[2] || "0", 10), label: `${parseInt(m[1], 10)}${m[2] && m[2] !== "00" ? ":" + m[2] : ""}${m[3].toLowerCase()}m` };
  }

  function currentStreak(name, now) {
    const doneOn = (d) => {
      const m = findMonth(iso(d).slice(0, 7));
      const h = m && m.habits.find((x) => x.name === name);
      return !!h && h.days[d.getDate() - 1] === 1;
    };
    let d = doneOn(now) ? now : addDays(now, -1), n = 0;
    while (doneOn(d)) { n++; d = addDays(d, -1); }
    return n;
  }

  function top3Items(c) {
    const saved = c.raw.top3;
    if (!Array.isArray(saved)) return c.tasks.slice(0, 3).map((t) => ({ id: t.id, title: t.title, done: t.done }));
    // Keep custom priorities (id "p-…") and links to tasks that still exist today.
    return saved.filter((x) => String(x.id).startsWith("p-") || c.tasks.some((k) => k.id === x.id)).map((x) => {
      const t = c.tasks.find((k) => k.id === x.id);
      return t ? { id: t.id, title: t.title, done: t.done } : x;
    });
  }

  const LEVELS = {
    mood: ["Rough", "Low", "Okay", "Good", "Great"],
    energy: ["Empty", "Low", "Steady", "High", "Full"],
  };

  // Device numbers (SOP 13): vitals.days[d].device = { steps, sleep_h, move_min, ... }.
  const DEVICE_FOR = { sleep: "sleep_h", move: "move_min" };
  const deviceOf = (raw) => (raw && typeof raw.device === "object" && raw.device) || {};
  function effective(raw, k) {
    if (raw[k] != null) return raw[k];
    const v = deviceOf(raw)[DEVICE_FOR[k]];
    return typeof v === "number" ? v : null;
  }
  const fromDevice = (raw, k) => (raw[k] == null && effective(raw, k) != null ? `<span class="t-from-device">from device</span>` : "");

  const DEVICE_TILES = [
    ["steps", "Steps", (v) => v.toLocaleString()], ["resting_hr", "Resting HR", (v) => `${v} bpm`],
    ["hrv_ms", "HRV", (v) => `${v} ms`], ["active_kcal", "Active", (v) => `${v} kcal`],
    ["weight_kg", "Weight", (v) => `${v} kg`], ["mindful_min", "Mindful", (v) => `${v} min`],
    ["sleep_h", "Slept", (v) => `${v} h`], ["move_min", "Moved", (v) => `${v} min`],
  ];
  function agoText(isoStr) {
    const mins = Math.max(0, Math.round((Date.now() - new Date(isoStr).getTime()) / 60000));
    if (!Number.isFinite(mins)) return "";
    return mins < 2 ? "just now" : mins < 90 ? `${mins} min ago` : mins < 2880 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`;
  }
  function renderDevice(raw) {
    const dev = deviceOf(raw);
    const tiles = DEVICE_TILES.filter(([k]) => typeof dev[k] === "number");
    const right = tiles.length ? `${esc(dev.source || "device")} · ${agoText(dev.updated_at)}` : "";
    const staleH = window.DayLogic ? DayLogic.deviceStaleHours(state.data, Date.now()) : null;
    const stale = staleH === null ? "" : `<div class="t-dev-stale">Last synced ${staleH >= 48 ? `${Math.floor(staleH / 24)} d` : `${staleH} h`} ago. Check the automation on your phone.</div>`;
    card("#todayDevice", "move", "DEVICE", right, `
      ${stale}
      ${tiles.length ? `<div class="t-dev-grid">${tiles.map(([k, label, fmt]) => `<div class="t-dev-tile"><b>${fmt(dev[k])}</b><span>${label}</span></div>`).join("")}</div>`
        : `<div class="t-empty">Nothing from a phone or watch yet. Connect one and today's steps, sleep and heart rate show up here.</div>`}
      <button class="t-btn ${tiles.length ? "ghost" : "hot"}" data-act="device-connect" style="margin-top:10px">${tiles.length ? "Manage devices" : "Connect a device"}</button>`);
  }

  // View state that survives re-renders (not saved to the server).
  let sleepDays = 7;
  let planOpenOnly = false;

  // Smooth curve through points (Catmull-Rom converted to cubic Béziers).
  function smooth(pts, lo, hi) {
    const f = (n) => n.toFixed(1), cl = (v) => Math.min(hi, Math.max(lo, v));
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, cl(p1[1] + (p2[1] - p0[1]) / 6)];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, cl(p2[1] - (p3[1] - p1[1]) / 6)];
      d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
    }
    return d;
  }

  // Sleep area chart. Only nights that were logged are drawn; a gap stays a gap.
  function sleepChart(nights) {
    const W = 560, H = 210, L = 36, R = 12, T = 30, B = 28, base = H - B;
    const vals = nights.filter((n) => n.h != null).map((n) => n.h);
    if (!vals.length) return `<div class="t-chart-empty">Log last night's sleep and the curve starts here.</div>`;
    const yMax = Math.max(12, Math.ceil(Math.max(...vals)));
    const x = (i) => L + (nights.length === 1 ? 0 : (i * (W - L - R)) / (nights.length - 1));
    const y = (h) => T + (1 - h / yMax) * (base - T);
    const runs = [];
    nights.forEach((n, i) => {
      if (n.h == null) return;
      const last = runs[runs.length - 1];
      if (last && last.end === i - 1) { last.pts.push([x(i), y(n.h)]); last.end = i; } else runs.push({ pts: [[x(i), y(n.h)]], end: i });
    });
    const paths = runs.filter((r) => r.pts.length > 1).map((r) => {
      const d = smooth(r.pts, T, base), a = r.pts[0], b = r.pts[r.pts.length - 1];
      return `<path d="${d} L${b[0].toFixed(1)} ${base} L${a[0].toFixed(1)} ${base} Z" fill="url(#tSleepFill)"/><path d="${d}" class="t-line-path"/>`;
    }).join("");
    let peak = -1;
    nights.forEach((n, i) => { if (n.h != null && (peak < 0 || n.h > nights[peak].h)) peak = i; });
    const dots = nights.map((n, i) => n.h == null ? "" :
      `<circle cx="${x(i).toFixed(1)}" cy="${y(n.h).toFixed(1)}" r="${i === nights.length - 1 ? 5 : 3}" class="t-pt ${i === nights.length - 1 ? "now" : ""}"><title>${n.h}h</title></circle>`).join("");
    const px = x(peak), py = y(nights[peak].h);
    const bx = Math.min(W - 24, Math.max(L + 4, px));
    const bubble = `<g class="t-peak"><rect x="${(bx - 22).toFixed(1)}" y="${(py - 30).toFixed(1)}" width="44" height="20" rx="7"/><text x="${bx.toFixed(1)}" y="${(py - 16).toFixed(1)}" text-anchor="middle">${nights[peak].h}h</text></g>`;
    const grid = [0, 4, 8, 12, 16].filter((t) => t <= yMax).map((t) =>
      `<line x1="${L}" x2="${W - R}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" class="t-grid-line"/><text x="${L - 8}" y="${(y(t) + 3).toFixed(1)}" text-anchor="end" class="t-axis">${t ? t + "h" : "0"}</text>`).join("");
    const step = nights.length > 8 ? 2 : 1;
    const xl = nights.map((n, i) => (nights.length - 1 - i) % step ? "" :
      `<text x="${x(i).toFixed(1)}" y="${H - 8}" text-anchor="middle" class="t-axis">${step > 1 ? `${n.d.getMonth() + 1}/${n.d.getDate()}` : n.d.toLocaleString("en-US", { weekday: "short" })}</text>`).join("");
    return `<svg class="t-area" viewBox="0 0 ${W} ${H}" role="img" aria-label="Hours slept, last ${nights.length} nights">
      <defs><linearGradient id="tSleepFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent);stop-opacity:.55"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient></defs>
      ${grid}${paths}${bubble}${dots}${xl}</svg>`;
  }

  // 270° gauge. Each part is a coloured arc whose length is its share of everything planned today.
  function gauge(parts, done, total) {
    const S = 190, H = 168, r = 74, C = 2 * Math.PI * r, A = C * 0.75, cx = S / 2, cy = 94;
    let acc = 0;
    const arcs = total ? parts.filter((p) => p.d > 0).map((p) => {
      const len = (A * p.d) / total, seg = `<circle cx="${cx}" cy="${cy}" r="${r}" class="t-g-seg" style="stroke:${p.c}" stroke-dasharray="${Math.max(len - 3, 0.5).toFixed(1)} ${C.toFixed(1)}" stroke-dashoffset="${(-(acc + 1.5)).toFixed(1)}" transform="rotate(135 ${cx} ${cy})"/>`;
      acc += len;
      return seg;
    }).join("") : "";
    return `<div class="t-gauge" style="aspect-ratio:${S}/${H}">
      <svg viewBox="0 0 ${S} ${H}" aria-hidden="true"><circle cx="${cx}" cy="${cy}" r="${r}" class="t-g-track" stroke-dasharray="${A.toFixed(1)} ${C.toFixed(1)}" transform="rotate(135 ${cx} ${cy})"/>${arcs}</svg>
      <div class="t-gauge-txt"><b>${pct(done, total)}<i>%</i></b><span>${total ? `${done} of ${total} done` : "nothing planned"}</span></div>
    </div>`;
  }

  function render() {
    const c = ctx();
    const { now, date, month, raw, habits, tasks, dayIdx } = c;
    const keep = {};
    ["#todayHabits .t-scroll", "#todayPlan .t-scroll", "#todayList .t-scroll"].forEach((s) => { keep[s] = $(s)?.scrollTop || 0; });

    // Hero
    const hDone = habits.filter((h) => h.days[dayIdx] === 1).length;
    const tDone = tasks.filter((t) => t.done).length;
    const hr = now.getHours();
    const greet = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
    const y = now.getFullYear();
    const daysLeft = Math.round((new Date(y + 1, 0, 1) - new Date(y, now.getMonth(), now.getDate())) / 86400000);
    const yearLen = Math.round((new Date(y + 1, 0, 1) - new Date(y, 0, 1)) / 86400000);
    const open = tasks.filter((t) => !t.done);
    const next = !month ? "No sheet for this month yet."
      : open.length ? `Next up: ${esc(open[0].title)}`
      : tasks.length ? "All of today's tasks are done."
      : "Nothing planned yet. Add your first task.";
    const subtitle = [now.toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric" })]
      .concat(month ? [`${open.length} task${open.length === 1 ? "" : "s"} due`, `${habits.length - hDone} habit${habits.length - hDone === 1 ? "" : "s"} to go`] : []).join(" · ");
    $("#todayHero").innerHTML = `
      <div class="t-hero-text">
        <h1 class="t-greet">${greet}${window.Auth?.name ? `, ${escapeHtml(window.Auth.name)}` : ""}</h1>
        <div class="t-sub">${subtitle}</div>
        <div class="t-next">${next}</div>
      </div>
      <div class="t-kpis">
        <div><span>Open tasks</span><b>${open.length}</b></div>
        <div><span>Days to ${y + 1}</span><b>${daysLeft}</b></div>
      </div>`;

    // Top 3
    const top = top3Items(c);
    card("#todayTop3", "target", "TOP 3", `${top.filter((x) => x.done).length}/3`, `
      <div class="t-rows">
        ${top.map((x, i) => `
          <div class="t-row">
            ${chk(x.done, "top3-toggle", `data-i="${i}"`)}
            <span class="t-title ${x.done ? "done" : ""}">${esc(x.title)}</span>
            <button class="t-x" data-act="top3-remove" data-i="${i}" aria-label="Remove from Top 3">×</button>
          </div>`).join("")}
        ${top.length < 3 ? `<input class="t-input slim" data-enter="top3-add" placeholder="+ Add a priority" />` : ""}
      </div>`);

    // Plan
    const dayPart = (at) => (!at ? "Anytime" : at.mins < 720 ? "Morning" : at.mins < 1020 ? "Afternoon" : "Evening");
    const planRows = tasks.map((t) => ({ t, at: parseTime(t.title) }))
      .sort((a, b) => (a.at ? a.at.mins : 1e9) - (b.at ? b.at.mins : 1e9))
      .filter(({ t }) => !(planOpenOnly && t.done));
    const planBody = planRows.map(({ t, at }) => `
      <div class="t-plan-row ${t.done ? "is-done" : ""}">
        <span class="t-ico g-${dayPart(at).toLowerCase()}">${ICON.clock}</span>
        <span class="t-plan-main"><span class="t-title ${t.done ? "done" : ""}">${esc(t.title)}</span><small>${dayPart(at)}</small></span>
        <span class="t-time">${at ? at.label : ""}</span>
        <button class="habit-edit" data-act="task-edit" data-id="${esc(t.id)}" aria-label="Edit task" title="Edit">✎</button>
        <button class="t-x" data-act="task-delete" data-id="${esc(t.id)}" aria-label="Delete task">×</button>
        ${chk(t.done, "task-toggle", `data-id="${esc(t.id)}"`)}
      </div>`).join("");
    const planEmpty = tasks.length ? "Everything open is done. Nice." : "A clear day. Add something below, with a time if it has one.";
    card("#todayPlan", "clock", "TODAY'S PLAN", `
      <span class="t-count">${tDone} of ${tasks.length}</span>
      <button class="t-pill ${planOpenOnly ? "on" : ""}" data-act="plan-filter" aria-pressed="${planOpenOnly}">Open only</button>
      <button class="t-pill hot" data-act="focus-add">+ Add</button>`,
      `<div class="t-scroll">${planBody || `<div class="t-empty">${planEmpty}</div>`}</div>`);

    // Water
    const water = raw.water ?? 0;
    card("#todayWater", "drop", "WATER", "", `
      <div class="t-water">
        <div class="t-glass"><i style="height:${Math.min(100, water / 8 * 100) * 0.9}%"></i></div>
        <div>
          <div class="t-num">${water}<small>/8</small></div>
          <div class="t-drops">${Array.from({ length: 8 }, (_, i) => `<i class="${i < water ? "on" : ""}"></i>`).join("")}</div>
          <div class="t-pm">
            <button data-act="vital" data-k="water" data-d="-1">−</button>
            <button class="hot" data-act="vital" data-k="water" data-d="1">+</button>
          </div>
        </div>
      </div>`);

    // Sleep (typed value wins; otherwise what a connected device sent, SOP 13)
    const sleepNow = effective(raw, "sleep");
    const nights = Array.from({ length: sleepDays }, (_, i) => {
      const d = addDays(now, i - (sleepDays - 1));
      return { d, h: effective(((state.data.vitals || {}).days || {})[iso(d)] || {}, "sleep") };
    });
    const logged = nights.filter((n) => n.h != null);
    const avg = logged.length ? `${sleepDays} night avg ${(logged.reduce((s, n) => s + n.h, 0) / logged.length).toFixed(1)}h` : "no nights logged";
    card("#todaySleep", "moon", "SLEEP", `
      <span class="t-seg" role="group" aria-label="Range">
        ${[7, 14].map((n) => `<button class="${sleepDays === n ? "on" : ""}" data-act="sleep-range" data-n="${n}">${n}D</button>`).join("")}
      </span>`, `
      <div class="t-split">
        <div>
          <div class="t-num xl">${sleepNow ?? "—"}<small>h</small>${fromDevice(raw, "sleep")}</div>
          <div class="t-sub-note">${avg}</div>
        </div>
        <div class="t-pm">
          <button data-act="vital" data-k="sleep" data-d="-0.5" aria-label="Less sleep">−</button>
          <button class="hot" data-act="vital" data-k="sleep" data-d="0.5" aria-label="More sleep">+</button>
        </div>
      </div>
      ${sleepChart(nights)}`);

    // Move
    const move = effective(raw, "move") ?? 0;
    card("#todayMove", "move", "MOVE", "goal 30 min", `${fromDevice(raw, "move")}
      <div class="t-move">
        ${ring(pct(move, 30), 130, move, "min")}
        <div class="t-move-btns">
          <button class="t-btn hot" data-act="vital" data-k="move" data-d="10">+ 10</button>
          <button class="t-btn" data-act="vital" data-k="move" data-d="5">+ 5</button>
          <button class="t-btn ghost" data-act="vital" data-k="move" data-d="-5">Undo</button>
        </div>
      </div>`);

    renderDevice(raw);

    // Habits
    card("#todayHabits", "loop", "HABITS", `${hDone}/${habits.length} today`, `
      <div class="t-scroll t-rows">
        ${habits.map((h) => {
          const done = h.days[dayIdx] === 1;
          const s = currentStreak(h.name, now);
          const mDone = h.days.slice(0, dayIdx + 1).filter((v) => v === 1).length;
          return `
            <div class="t-row t-habit">
              ${chk(done, "habit-toggle", `data-id="${esc(h.id)}"`)}
              <div class="t-hmain">
                <span class="t-title clip" title="${esc(h.name)}">${esc(h.name)}</span>
                <span class="t-hbar"><i style="width:${pct(mDone, dayIdx + 1)}%"></i></span>
                <small>${mDone} of ${dayIdx + 1} days this month</small>
              </div>
              <span class="t-days ${s ? "" : "zero"}">${s}d</span>
              <button class="habit-edit" data-act="habit-edit" data-id="${esc(h.id)}" aria-label="Edit habit" title="Edit name and goal">✎</button>
              <button class="t-x" data-act="habit-remove" data-id="${esc(h.id)}" aria-label="Remove habit">×</button>
            </div>`;
        }).join("") || `<div class="t-empty">No habits for this month.</div>`}
      </div>`);

    // Reading
    const pages = raw.reading ?? 0;
    const book = (state.data.vitals || {}).book || "";
    card("#todayReading", "book", "READING", "", `
      <input class="t-book" data-change="book" value="${esc(book)}" placeholder="What are you reading?" />
      <div class="t-num xl">${pages}<small>/20 pages</small></div>
      <div class="t-bar tall"><i style="width:${pct(pages, 20)}%"></i></div>
      <div class="t-pm">
        <button data-act="vital" data-k="reading" data-d="-1">−</button>
        <button class="hot" data-act="vital" data-k="reading" data-d="1">+</button>
        <button class="wide" data-act="vital" data-k="reading" data-d="5">+5</button>
      </div>`);

    // Check-in
    const scale = (key, name) => `
      <div class="t-scale-label">${name} · ${raw[key] || "not set"}</div>
      <div class="t-scale">
        ${LEVELS[key].map((v, i) => `
          <button class="${raw[key] === v ? "on" : ""}" data-act="level" data-k="${key}" data-v="${v}">
            <span class="t-sig">${[0, 1, 2, 3, 4].map((b) => `<i style="height:${b <= i ? 5 + b * 3 : 3}px"></i>`).join("")}</span>${v}
          </button>`).join("")}
      </div>`;
    card("#todayCheckin", "pulse", "CHECK-IN", "", scale("mood", "Mood") + scale("energy", "Energy"));

    // The list
    const list = month ? month.monthly_tasks || [] : [];
    const listSorted = [...list].sort((a, b) => Number(a.done) - Number(b.done));
    card("#todayList", "list", "THE LIST", `${list.filter((t) => !t.done).length} open`, `
      <div class="t-scroll t-rows">
        ${listSorted.map((t) => `
          <div class="t-row">
            ${chk(t.done, "list-toggle", `data-id="${esc(t.id)}"`)}
            <span class="t-title ${t.done ? "done" : ""}">${esc(t.title)}</span>
            <button class="habit-edit" data-act="list-edit" data-id="${esc(t.id)}" aria-label="Edit task" title="Edit">✎</button>
            <button class="t-x" data-act="list-remove" data-id="${esc(t.id)}" aria-label="Remove from the list">×</button>
          </div>`).join("") || `<div class="t-empty">Things to get to this month, no date needed.</div>`}
      </div>
      <input class="t-input slim" data-enter="list-add" placeholder="+ Add to the list" />`);

    // Streaks
    const best = habits.map((h) => ({ name: h.name, s: currentStreak(h.name, now) }))
      .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 5);
    const reps = (state.data.months || []).reduce((a, m) => a + m.habits.reduce((b, h) => b + h.days.reduce((x, v) => x + v, 0), 0), 0);
    card("#todayStreaks", "flame", "STREAKS", `${reps.toLocaleString("en-US")} reps all time`, `
      <div class="t-sub-note">Longest running chains, in days</div>
      <div class="t-rank">
        ${best.map((x) => `<div class="t-rank-row"><span class="clip" title="${esc(x.name)}">${esc(x.name)}</span><i><u style="width:${pct(x.s, best[0].s)}%"></u></i><b>${x.s}d</b></div>`).join("") || `<div class="t-empty">Tick a habit to start a chain.</div>`}
      </div>`);

    // One line
    const past = Object.entries((state.data.vitals || {}).days || {})
      .filter(([d, v]) => d < date && v.one_line).sort().reverse().slice(0, 3);
    card("#todayLine", "pen", "ONE LINE A DAY", "", `
      <textarea class="t-input t-line" data-change="one_line" placeholder="What mattered most today?">${esc(raw.one_line || "")}</textarea>
      <div class="t-past">${past.map(([d, v]) => `<div><span>${d.slice(5)}</span>${esc(v.one_line)}</div>`).join("")}</div>`);

    // Year
    card("#todayYear", "compass", String(y), "", `
      <div class="t-word-label">My word for the year</div>
      <div class="t-word">${esc(yearProfile(y).word)}</div>
      <div class="t-word-sub">${esc(yearProfile(y).tagline)}</div>
      <button class="t-btn" data-act="open-year">Open Year →</button>`);

    // Side quests
    const quests = state.data.side_quests || [];
    const qDone = quests.filter((q) => (q.completed_dates || []).includes(date)).length;
    card("#todayQuests", "bolt", "SIDE QUESTS", `${qDone}/${quests.length} today`, `
      <div class="t-quests">
        ${quests.length ? "" : `<div class="t-empty">No side quests.</div>`}
        ${quests.map((q) => {
          const on = (q.completed_dates || []).includes(date);
          return `<span class="t-quest ${on ? "on" : ""}"><button data-act="quest" data-id="${esc(q.id)}">${on ? "✓" : "+"} ${esc(q.title)} <b>${Number(q.xp) || 0} XP</b></button><button class="t-x" data-act="quest-remove" data-id="${esc(q.id)}" aria-label="Remove side quest">×</button></span>`;
        }).join("")}
      </div>`);

    // Score gauge: share of today's habits, tasks and side quests that are done.
    const parts = [
      { k: "Habits", d: hDone, n: habits.length, c: "var(--accent)" },
      { k: "Tasks", d: tDone, n: tasks.length, c: "var(--t-c2)" },
      { k: "Side quests", d: qDone, n: quests.length, c: "var(--t-c3)" },
    ];
    const totN = parts.reduce((a, p) => a + p.n, 0), totD = parts.reduce((a, p) => a + p.d, 0);
    card("#todayScore", "target", "TODAY'S SCORE", `<span class="t-count">today</span>`, `
      ${gauge(parts, totD, totN)}
      <div class="t-legend">
        ${parts.map((p) => `<div><i style="background:${p.c}"></i><span>${p.k}</span><b>${p.d}/${p.n}</b></div>`).join("")}
      </div>
      <button class="t-cta" data-act="focus-clear">Clear your head</button>`);

    // Tile strip: one glance at every number, each jumps to its card.
    const topDone = top.filter((x) => x.done).length;
    const sleepV = effective(raw, "sleep"), moveV = effective(raw, "move") ?? 0;
    const tileData = [
      { to: "todayTop3", icon: "target", label: "Top 3", n: top.length, sub: `${topDone} of ${top.length || 3} done`, ok: top.length > 0 && topDone === top.length },
      { to: "todayWater", icon: "drop", label: "Water", n: water, sub: "of 8 glasses", ok: water >= 8 },
      { to: "todaySleep", icon: "moon", label: "Sleep", n: sleepV ?? "–", sub: "hours", ok: sleepV != null && sleepV >= 7 },
      { to: "todayMove", icon: "move", label: "Move", n: moveV, sub: "of 30 min", ok: moveV >= 30 },
      { to: "todayReading", icon: "book", label: "Reading", n: pages, sub: "of 20 pages", ok: pages >= 20 },
      { to: "todayCheckin", icon: "pulse", label: "Mood", n: raw.mood ? LEVELS.mood.indexOf(raw.mood) + 1 : "–", sub: raw.mood || "not set", ok: false },
      { to: "todayStreaks", icon: "flame", label: "Streak", n: best[0] ? best[0].s : 0, sub: best[0] && best[0].s === 1 ? "day" : "days", ok: false },
    ];
    $("#todayTiles").innerHTML = tileData.map((t) => `
      <button class="t-tile ${t.ok ? "ok" : ""}" data-act="jump" data-to="${t.to}" title="Go to ${t.label}">
        <span class="t-tile-ico">${ICON[t.icon]}<em>${t.n}</em></span>
        <span class="t-tile-label">${t.label}</span>
        <span class="t-tile-sub">${t.sub}</span>
      </button>`).join("");

    Object.entries(keep).forEach(([s, v]) => { const el = $(s); if (el) el.scrollTop = v; });
  }

  const LIMITS = { water: [0, 12], sleep: [0, 16], move: [0, 600], reading: [0, 2000] };
  const monthId = () => todayIso().slice(0, 7);

  const actions = {
    "task-toggle": (el) => post("/api/task/toggle", { month_id: monthId(), date: todayIso(), task_id: el.dataset.id }),
    "task-delete": (el) => post("/api/task/delete", { month_id: monthId(), date: todayIso(), task_id: el.dataset.id }),
    "habit-toggle": (el) => post("/api/habit/toggle", { month_id: monthId(), habit_id: el.dataset.id, day_index: new Date().getDate() - 1 }),
    "list-toggle": (el) => post("/api/monthly_task/toggle", { month_id: monthId(), task_id: el.dataset.id }),
    "task-edit": (el) => editTask("task", monthId(), el.dataset.id, todayIso()),
    "list-edit": (el) => editTask("monthly_task", monthId(), el.dataset.id),
    "habit-edit": (el) => editHabit(monthId(), el.dataset.id),
    "habit-remove": (el) => removeHabit(monthId(), el.dataset.id),
    "list-remove": (el) => removeMonthlyTask(monthId(), el.dataset.id),
    "quest-remove": (el) => removeQuest(el.dataset.id),
    "quest": (el) => post("/api/quest/toggle", { quest_id: el.dataset.id, date: todayIso() }),
    "level": (el) => vital({ [el.dataset.k]: el.dataset.v }),
    "open-year": () => switchView("year"),
    "plan-filter": () => { planOpenOnly = !planOpenOnly; render(); },
    "sleep-range": (el) => { sleepDays = Number(el.dataset.n) || 7; render(); },
    "focus-add": () => $("#inlineTaskAdd").focus(),
    "focus-clear": () => { const t = $("#clearInput"); t.scrollIntoView({ behavior: "smooth", block: "center" }); t.focus({ preventScroll: true }); },
    "jump": (el) => {
      const t = $(`#${el.dataset.to}`);
      if (!t) return;
      t.scrollIntoView({ behavior: "smooth", block: "center" });
      t.classList.remove("t-flash"); void t.offsetWidth; t.classList.add("t-flash");
    },
    "device-connect": () => openDeviceModal(),
    "vital": (el) => {
      const k = el.dataset.k, d = Number(el.dataset.d), cur = effective(ctx().raw, k);
      // First tap on an unlogged night starts at a sensible 7h instead of 0.5h.
      const next = k === "sleep" && cur == null ? 7 : (cur ?? 0) + d;
      vital({ [k]: Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], next)) });
    },
    "top3-toggle": (el) => {
      const c = ctx(), items = top3Items(c), x = items[el.dataset.i];
      if (!x) return;
      if (c.tasks.some((t) => t.id === x.id)) return post("/api/task/toggle", { month_id: monthId(), date: c.date, task_id: x.id });
      x.done = !x.done;
      vital({ top3: items });
    },
    "top3-remove": (el) => {
      const items = top3Items(ctx());
      items.splice(Number(el.dataset.i), 1);
      vital({ top3: items });
    },
  };

  const enters = {
    "top3-add": (title) => vital({ top3: [...top3Items(ctx()), { id: `p-${Date.now()}`, title, done: false }] }),
    "list-add": (title) => post("/api/monthly_task/add", { month_id: monthId(), title }),
    "task-add": (title) => post("/api/task/add", { month_id: monthId(), date: todayIso(), title }),
  };

  const COMMAND = /^(done|complete|check|finish|energy|feeling|roll\s?over|move unfinished|add\s+(task|habit)|schedule|todo|quest)\b/i;

  window.runClearHead = async (rawText) => {
    const typed = rawText == null;
    const text = (typed ? $("#clearInput").value : rawText)
      .split(/[;\n]+/).map((l) => l.trim()).filter(Boolean)
      .map((l) => (COMMAND.test(l) ? l : `add task: ${l}`)).join("\n");
    if (!text) return;
    if (!ctx().month) return showToast("No sheet for this month yet");
    const res = await post("/api/command", { text, month_id: monthId(), today: todayIso() });
    if (!res) return;
    if (typed) $("#clearInput").value = "";
    showToast((res.logs || []).join(" • ") || "Sorted!");
  };

  const root = $("#view-today");
  root.addEventListener("click", (e) => {
    const el = e.target.closest("[data-act]");
    if (el && actions[el.dataset.act]) actions[el.dataset.act](el);
  });
  root.addEventListener("keydown", async (e) => {
    const key = e.target.dataset?.enter;
    if (e.key !== "Enter" || e.isComposing || !key) return;
    const input = e.target, title = input.value.trim();
    if (!title) return;
    input.value = "";
    if (!(await enters[key](title))) input.value = title;
  });
  root.addEventListener("change", (e) => {
    const key = e.target.dataset?.change;
    if (key) vital({ [key]: e.target.value.trim() });
  });
  $("#micIcon").innerHTML = ICON.mic;
  $("#clearIcon").innerHTML = ICON.spark;

  window.renderToday = render;
})();
