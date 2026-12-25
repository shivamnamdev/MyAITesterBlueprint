/* NOT ANOTHER PLANNER // Yearly Habit & Goal OS */
const state = {
  data: null,
  activeView: "today",
  selectedMonthId: "2026-01", // replaced by today's month once data loads (init)
  weekSelect: "ALL",
  monthSub: "calendar",
};

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

const LIFE_AREAS = ["Body", "Mind", "Work", "Money", "Family", "Love", "Fun", "Growth"];
const MOODS = ["Rough", "Low", "Okay", "Good", "Great"];
const ENERGIES = ["Empty", "Low", "Steady", "High", "Full"];

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function showToast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.remove("show"), 2200);
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

// Saves must reach the server one at a time, in click order: it refuses a save whose version moved (SOP 12).
let postTail = Promise.resolve();
function api(url, method = "GET", body = null) {
  if (method === "GET") return rawApi(url, method, body);
  const run = postTail.then(() => rawApi(url, method, body));
  postTail = run.catch(() => {});
  return run;
}

async function rawApi(url, method = "GET", body = null) {
  const opts = { method, headers: { ...(window.Auth ? Auth.header() : {}) } };
  if (body) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(url, opts);
  } catch {
    throw new Error("Can't reach the planner server. Is it running?");
  }
  const json = await res.json();
  if (res.status === 401 && window.Auth?.cloud) {
    Auth.expired();
    throw new Error("Please sign in again");
  }
  if (json.error === "Unknown endpoint") throw new Error("The planner server is running old code. Restart it and reload this page.");
  if (!res.ok) throw new Error(json.error || "Request failed");
  return json;
}

/* Instant clicks (SOP 12): toggles change the screen first, the save follows in the background. */
const inflight = { n: 0, error: null, last: null };
const contentOf = (d) => { const { meta, ...rest } = d || {}; return JSON.stringify(rest); };

async function settle() {
  const { error, last } = inflight;
  inflight.error = null;
  inflight.last = null;
  if (error) {
    showToast(`${String(error.message).replace(/\.?$/, ".")} The planner was reloaded from your saved data.`);
    try { state.data = await api("/api/data"); } catch { /* still offline: keep what is on screen */ }
    renderAll();
  } else if (last) {
    const changed = contentOf(last) !== contentOf(state.data);
    state.data = last;
    if (changed) renderAll();
  }
}

async function act(path, body) {
  if (!(window.Optimistic && Optimistic.apply(state.data, path, body))) {
    const res = await api(path, "POST", body); // not a plain toggle: wait for the server as before
    state.data = res.data;
    renderAll();
    return res;
  }
  renderAll();
  inflight.n++;
  try {
    const res = await api(path, "POST", body);
    inflight.last = res.data;
    return res;
  } catch (err) {
    inflight.error = inflight.error || err;
  } finally {
    if (--inflight.n === 0) await settle();
  }
}
window.act = act;

// Most buttons call api() from an async handler; show the failure instead of doing nothing.
window.addEventListener("unhandledrejection", (e) => {
  showToast(e.reason?.message || "Something went wrong");
});

function pct(n, d) {
  return d ? Math.min(100, Math.round((n / d) * 100)) : 0;
}

function computeStreak(days) {
  let best = 0, cur = 0;
  for (const d of days) {
    if (d === 1) { cur++; if (cur > best) best = cur; }
    else cur = 0;
  }
  return best;
}

function getMonthForDate(isoDate) {
  const mid = isoDate.slice(0, 7);
  return state.data.months.find((m) => m.id === mid)
    || state.data.months.find((m) => m.id === state.selectedMonthId)
    || state.data.months[state.data.months.length - 1];
}

function getDayVitals(isoDate) {
  const v = state.data.vitals || {};
  const d = (v.days || {})[isoDate] || {};
  return {
    water: d.water ?? 5,
    sleep: d.sleep ?? 7.5,
    move: d.move ?? 20,
    reading: d.reading ?? 10,
    mood: d.mood ?? "Good",
    energy: d.energy ?? "Steady",
    one_line: d.one_line ?? "",
    top3: d.top3 ?? null,
  };
}

async function saveVitals(payload) {
  const res = await api("/api/vitals", "POST", { date: todayIso(), ...payload });
  state.data = res.data;
  renderAll();
}

function svgRing(percent, size = 76, label = "today") {
  const r = (size / 2) - 7;
  const c = 2 * Math.PI * r;
  const off = c - (Math.min(100, Math.max(0, percent)) / 100) * c;
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="flex-shrink:0">
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="6"/>
      <circle cx="${size/2}" cy="${size/2}" r="${r}" fill="none" stroke="var(--accent)" stroke-width="6"
        stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off.toFixed(1)}"
        transform="rotate(-90 ${size/2} ${size/2})" />
      <text x="${size/2}" y="${size/2 + 2}" text-anchor="middle" fill="var(--text-primary)" font-size="16" font-weight="900">${percent}%</text>
      <text x="${size/2}" y="${size/2 + 14}" text-anchor="middle" fill="var(--text-muted)" font-size="8.5">${label}</text>
    </svg>
  `;
}

/* ==================== RENDER WEEK (EXCEL WEEKLY TASKS - IMAGE 1) ==================== */
function renderWeek() {
  const months = state.data.months || [];
  const month = months.find((m) => m.id === state.selectedMonthId) || months[0];
  $("#view-week").classList.toggle("is-empty", !month);
  if (!month) {
    $("#weekMonthPills").innerHTML = "";
    $("#weeklySummaryCard").innerHTML = emptyPlannerHtml("weekly");
    $("#weekly6Col").innerHTML = "";
    return;
  }

  $("#weekMonthPills").innerHTML = months.map((m) => `
    <button class="month-pill ${m.id === month.id ? "active" : ""}" onclick="selectMonth('${m.id}')">${m.label}</button>
  `).join("");

  const wt = month.weekly_tasks || {};
  const allWeeks = ["WEEK 1", "WEEK 2", "WEEK 3", "WEEK 4", "WEEK 5", "OTHERS"];
  const activeWeeks = state.weekSelect === "ALL" ? allWeeks : [state.weekSelect];

  let total = 0, done = 0;
  for (const w of activeWeeks) {
    const list = wt[w] || [];
    total += list.length;
    done += list.filter((t) => t.done).length;
  }
  const inc = total - done;
  const p = pct(done, total);

  $("#weeklySummaryCard").innerHTML = `
    <div class="bento-head"><span class="bento-label">▦ WEEKLY TASKS</span><span class="bento-sub">${month.label}</span></div>
    <div class="form-group" style="margin-bottom:14px">
      <label>SELECT WEEK</label>
      <select class="input" id="weekSelectDrop">
        <option value="ALL" ${state.weekSelect === "ALL" ? "selected" : ""}>ALL</option>
        ${allWeeks.map((w) => `<option value="${w}" ${state.weekSelect === w ? "selected" : ""}>${w}</option>`).join("")}
      </select>
    </div>
    <div style="display:grid;place-items:center;margin:10px 0">
      ${svgRing(p, 128, "weekly")}
    </div>
    <table class="metric-table">
      <thead><tr><th>METRIC</th><th style="text-align:right">COUNT</th></tr></thead>
      <tbody>
        <tr><td>% Completed</td><td>${p}%</td></tr>
        <tr><td>Completed</td><td>${done}</td></tr>
        <tr><td>Incomplete</td><td>${inc}</td></tr>
        <tr><td>Total Tasks</td><td>${total}</td></tr>
      </tbody>
    </table>
  `;
  $("#weekSelectDrop").onchange = (e) => { state.weekSelect = e.target.value; renderWeek(); };

  $("#weekly6Col").innerHTML = allWeeks.map((w) => {
    const list = wt[w] || [];
    const wDone = list.filter((t) => t.done).length;
    const wp = pct(wDone, list.length);
    const dimmed = state.weekSelect !== "ALL" && state.weekSelect !== w ? "opacity:0.35" : "";
    return `
      <div class="wk-col" style="${dimmed}">
        <div class="wk-col-title">${w}</div>
        <div class="wk-col-pct">
          <span>${wp}%</span>
          <div class="thin-bar" style="flex:1"><div class="thin-bar-fill" style="width:${wp}%"></div></div>
        </div>
        <div class="wk-col-list">
          ${list.map((t) => `
            <div class="check-row" style="padding:5px 0;font-size:11.5px">
              <div class="check-left">
                <button class="circle-chk ${t.done ? "done" : ""}" style="width:16px;height:16px;font-size:9px" onclick="toggleWeeklyTask('${month.id}','${w}','${t.id}')">✓</button>
                <span class="row-title ${t.done ? "done" : ""}" title="${escapeHtml(t.title)}">${escapeHtml(t.title)}</span><button class="habit-edit" type="button" aria-label="Edit task" title="Edit" onclick="editTask('weekly_task','${month.id}','${t.id}','${w}')">✎</button><button class="rm-btn" type="button" aria-label="Remove" title="Remove" onclick="removeWeeklyTask('${month.id}','${w}','${t.id}')">×</button>
              </div>
            </div>
          `).join("") || `<div class="bento-sub" style="text-align:center;margin-top:16px">No tasks</div>`}
        </div>
        <input class="plan-inline-add" style="padding:5px 8px;font-size:11px;margin-top:8px"
          placeholder="+ Add to ${w}" onkeydown="if(event.key==='Enter') addWeeklyTask('${month.id}','${w}',this)" />
        <div class="wk-col-foot">TOTAL TASKS &nbsp; ${wDone} / ${list.length}</div>
      </div>
    `;
  }).join("");
}

window.toggleWeeklyTask = (mid, wk, tid) => act("/api/weekly_task/toggle", { month_id: mid, week_key: wk, task_id: tid });

window.addWeeklyTask = async (mid, wk, inputEl) => {
  const title = inputEl.value.trim();
  if (!title) return;
  const res = await api("/api/weekly_task/add", "POST", { month_id: mid, week_key: wk, title });
  state.data = res.data;
  inputEl.value = "";
  renderAll();
};

/* ==================== RENDER YEAR TAB: every year, newest first (SOP 10) ==================== */
const DEFAULT_WHEEL = { Body: 6, Mind: 7, Work: 8, Money: 6, Family: 7, Love: 8, Fun: 4, Growth: 7 };
const DEFAULT_WORD = "STEADY";
const DEFAULT_TAGLINE = "Small things, done every day.";

function plannerYears() {
  const years = [...new Set((state.data.months || []).map((m) => m.year))].sort((a, b) => b - a);
  return years.length ? years : [new Date().getFullYear()];
}

// The year that owns the old flat word/wheel fields: most months wins, a tie goes to the later year.
function legacyYear() {
  const counts = {};
  for (const m of state.data.months || []) counts[m.year] = (counts[m.year] || 0) + 1;
  const ys = Object.keys(counts).map(Number);
  if (!ys.length) return new Date().getFullYear();
  return ys.sort((a, b) => counts[b] - counts[a] || b - a)[0];
}

function yearProfile(year) {
  const vitals = state.data.vitals || {};
  const own = (vitals.years || {})[String(year)];
  if (own) return { word: own.word || DEFAULT_WORD, tagline: own.tagline ?? DEFAULT_TAGLINE, wheel: own.life_wheel || {} };
  if (year === legacyYear() && (vitals.word_of_year || vitals.life_wheel)) {
    return { word: vitals.word_of_year || DEFAULT_WORD, tagline: vitals.word_tagline ?? DEFAULT_TAGLINE, wheel: vitals.life_wheel || {} };
  }
  return { word: DEFAULT_WORD, tagline: DEFAULT_TAGLINE, wheel: {} };
}
window.yearProfile = yearProfile;

function yearStats(year) {
  const ms = (state.data.months || []).filter((m) => m.year === year);
  const cells = [];
  let activeDays = 0, ticks = 0, slots = 0;
  for (const m of ms) {
    for (let d = 0; d < m.days_in_month; d++) {
      const done = m.habits.reduce((acc, h) => acc + (h.days[d] || 0), 0);
      const r = m.habits.length ? done / m.habits.length : 0;
      ticks += done; slots += m.habits.length;
      if (r > 0) activeDays++;
      const cls = r === 0 ? "" : r < 0.35 ? "l1" : r < 0.7 ? "l2" : "l3";
      const iso = `${m.year}-${String(m.month).padStart(2, "0")}-${String(d + 1).padStart(2, "0")}`;
      cells.push(`<button type="button" class="yd-cell ${cls}" data-date="${iso}" title="${m.label} Day ${d + 1}: ${Math.round(r * 100)}% (click for the day)" aria-label="${iso}"></button>`);
    }
  }
  return { months: ms.length, activeDays, pct: slots ? Math.round((ticks / slots) * 100) : 0, cells };
}

/* One year at a time (SOP 20): chips pick it; a year with a plan but no months still gets a chip. */
function yearChoices() {
  const years = new Set(plannerYears());
  Object.keys(state.data.yearplans || {}).forEach((y) => years.add(Number(y)));
  const picked = Number(localStorage.getItem("nap_year"));
  if (picked >= 2000 && picked <= 2100) years.add(picked);
  return [...years].sort((a, b) => b - a);
}
function selectedYear() {
  const years = yearChoices(), picked = Number(localStorage.getItem("nap_year")), now = new Date().getFullYear();
  return years.includes(picked) ? picked : years.includes(now) ? now : years[0];
}
window.selectedYear = selectedYear;

function renderYear() {
  const chosen = selectedYear();
  const chips = `<div class="year-chips" role="group" aria-label="Year">${yearChoices().map((y) =>
    `<button type="button" class="pill-act year-chip${y === chosen ? " active" : ""}" data-year-pick="${y}">${y}</button>`).join("")}<button type="button" class="pill-act year-chip" data-year-add aria-label="Add a year">＋ Year</button></div>`;
  $("#yearsStack").innerHTML = chips + [chosen].map((year) => {
    const p = yearProfile(year);
    const lw = { ...DEFAULT_WHEEL, ...p.wheel };
    const st = yearStats(year);
    const avg = (LIFE_AREAS.reduce((s, a) => s + (lw[a] ?? 6), 0) / LIFE_AREAS.length).toFixed(1);
    const bars = LIFE_AREAS.map((area) => {
      const val = lw[area] ?? 6;
      const pips = Array.from({ length: 10 }, (_, i) =>
        `<span class="seg-pip ${i < val ? "on" : ""}" onclick="setWheel(${year}, '${area}', ${i + 1})"></span>`).join("");
      return `<div class="wheel-row"><div class="wheel-row-head"><span>${area}</span><span>${val}</span></div><div class="seg-bar">${pips}</div></div>`;
    }).join("");
    return `
    <section class="year-section" data-year="${year}">
      <div class="year-section-head">
        <h2>${year}</h2>
        <span>${st.months} ${st.months === 1 ? "month" : "months"} tracked · ${st.activeDays} active days · ${st.pct}% of habits done</span>
      </div>
      <div class="bento yp-card" id="yearPlan"></div>
      <div class="year-top-grid">
        <div style="display:flex;flex-direction:column;gap:14px">
          <div class="bento bento-glow year-word-card">
            <div class="bento-head">
              <span class="bento-label">◎ MY WORD FOR ${year}</span>
              <button class="chip-mini" onclick="editWordOfYear(${year})">✎ Edit</button>
            </div>
            <div class="word-display">${escapeHtml(p.word)}</div>
            <div class="bento-sub">${escapeHtml(p.tagline)}</div>
          </div>
          <div class="bento">
            <div class="bento-head"><span class="bento-label">✦ RATE EACH AREA, 1 TO 10</span><span class="bento-sub">Click segments to update</span></div>
            <div class="wheel-bars-grid">${bars}</div>
          </div>
        </div>
        <div class="bento">
          <div class="bento-head"><span class="bento-label">◎ LIFE WHEEL</span><span class="bento-sub">avg ${avg}</span></div>
          <div class="life-wheel-svg">${lifeWheelSvg(lw)}</div>
        </div>
      </div>
      <div class="bento" style="margin-top:14px">
        <div class="bento-head"><span class="bento-label">▦ ${year} IN DAYS</span><span class="bento-sub">${st.activeDays} active days</span></div>
        <div class="year-days-grid">${st.cells.join("")}</div>
      </div>
    </section>`;
  }).join("");
}

/* ---------- Day popup from the Year heat map (SOP 11) ---------- */
const MOOD_LEVELS = ["Low", "Okay", "Good", "Great"];
function dayTitle(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${MonthLogic.weekdayName(y, m, d)} ${d} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1]} ${y}`;
}

function deviceBlock(f) {
  const rows = [["Steps", f.steps === null ? null : f.steps.toLocaleString("en-US")], ["Resting HR", f.restingHr === null ? null : `${f.restingHr} bpm`],
    ["HRV", f.hrv === null ? null : `${f.hrv} ms`], ["Active energy", f.activeKcal === null ? null : `${f.activeKcal} kcal`],
    ["Weight", f.weightKg === null ? null : `${f.weightKg} kg`], ["Mindful", f.mindful === null ? null : `${f.mindful} min`]].filter(([, v]) => v !== null);
  if (!rows.length && !f.sleepFromDevice && !f.moveFromDevice) return "";
  return `<h4>From your device${f.deviceSource ? ` (${escapeHtml(f.deviceSource)})` : ""}</h4>
    <div class="day-kv">${rows.map(([k, v]) => `<span>${k}</span><b>${escapeHtml(v)}</b>`).join("")}</div>`;
}

function dayPopupHtml(iso, mode) {
  const f = DayLogic.dayFacts(state.data, iso);
  const cmp = DayLogic.compareYears(state.data, iso);
  const e = escapeHtml;
  const tile = (label, value, sub = "") => `<div class="day-tile"><span>${label}</span><b>${value}</b>${sub ? `<small>${sub}</small>` : ""}</div>`;
  const list = (items, empty) => items.length ? `<ul class="day-list">${items.join("")}</ul>` : `<div class="day-empty">${empty}</div>`;
  const mark = (done) => `<span class="day-mark ${done ? "on" : ""}">${done ? "✓" : "·"}</span>`;
  const na = (v, u) => (v === null ? "–" : `${v}${u}`);

  let body;
  if (!f.hasData && !f.habitsTotal) {
    body = `<div class="day-empty">Nothing recorded for this day.</div>`;
  } else if (mode === "summary") {
    body = `<div class="day-tiles">
      ${tile("Day score", f.score === null ? "–" : `${f.score}%`)}
      ${tile("Habits", f.habitsTotal ? `${f.habitsDone}/${f.habitsTotal}` : "–")}
      ${tile("Tasks", f.tasksTotal ? `${f.tasksDone}/${f.tasksTotal}` : "–")}
      ${tile("Top 3", f.top3.length ? `${f.top3Done}/${f.top3.length}` : "–")}
      ${tile("Water", na(f.water, ""), "glasses")}
      ${tile("Sleep", na(f.sleep, ""), f.sleepFromDevice ? "hours · from device" : "hours")}
      ${tile("Movement", na(f.move, ""), f.moveFromDevice ? "min · from device" : "min")}
      ${f.steps !== null ? tile("Steps", f.steps.toLocaleString("en-US"), "from device") : ""}
      ${f.restingHr !== null ? tile("Resting HR", String(f.restingHr), "bpm · from device") : ""}
      ${tile("Reading", na(f.reading, ""), "pages")}
      ${tile("Mood", e(f.mood || "–"))}
      ${tile("Energy", e(f.energy || "–"))}
      ${tile("Side quests", String(f.quests.length))}
    </div>${f.oneLine ? `<div class="day-line">“${e(f.oneLine)}”</div>` : ""}`;
  } else {
    body = `
      <h4>Habits</h4>${list(f.habits.map((h) => `<li>${mark(h.done)}<span class="${h.done ? "" : "dim"}">${e(h.name)}</span></li>`), "No habits tracked this month.")}
      <h4>Tasks</h4>${list(f.tasks.map((t) => `<li>${mark(t.done)}<span class="${t.done ? "" : "dim"}">${e(t.title)}</span></li>`), "No tasks that day.")}
      <h4>Top 3</h4>${list(f.top3.map((t) => `<li>${mark(t.done)}<span>${e(t.text)}</span></li>`), "No Top 3 set.")}
      <h4>Body and mind</h4>
      <div class="day-kv"><span>Water</span><b>${na(f.water, " glasses")}</b><span>Sleep</span><b>${na(f.sleep, " h")}</b><span>Movement</span><b>${na(f.move, " min")}</b><span>Reading</span><b>${na(f.reading, " pages")}</b><span>Mood</span><b>${e(f.mood || "–")}</b><span>Energy</span><b>${e(f.energy || "–")}</b></div>
      ${deviceBlock(f)}
      <h4>Side quests</h4>${list(f.quests.map((q) => `<li>${mark(true)}<span>${e(q)}</span></li>`), "None completed.")}
      <h4>One line</h4>${f.oneLine ? `<div class="day-line">“${e(f.oneLine)}”</div>` : `<div class="day-empty">No note.</div>`}`;
  }

  const [, mm, dd] = iso.split("-");
  const cols = cmp.columns;
  const compare = cols.length < 2
    ? `<div class="day-empty">No other year has ${dd}/${mm} yet. Next year this will show how today compares.</div>`
    : `<div class="day-compare-wrap"><table class="day-compare">
        <thead><tr><th></th>${cols.map((c) => `<th class="${c.iso === iso ? "cur" : ""}"><button type="button" data-day-open="${c.iso}">${c.year}</button></th>`).join("")}</tr></thead>
        <tbody>${cmp.rows.map((r) => `<tr><th>${r.label}</th>${r.cells.map((c, i) => `<td class="${cols[i].iso === iso ? "cur" : ""}">${e(c.text)}${c.trend ? `<i class="trend ${c.trend}" title="vs the year before">${c.trend === "up" ? "▲" : "▼"}</i>` : ""}</td>`).join("")}</tr>`).join("")}
          <tr><th>One line</th>${cols.map((c) => `<td class="oneline ${c.iso === iso ? "cur" : ""}">${c.oneLine ? e(c.oneLine) : "–"}</td>`).join("")}</tr>
        </tbody></table></div><div class="day-hint">▲ ▼ compare with the year before. Click a year to open that day.</div>`;

  return `
    <div class="day-toggle" role="tablist">
      <button type="button" class="${mode === "summary" ? "on" : ""}" data-day-mode="summary">Summary</button>
      <button type="button" class="${mode === "detail" ? "on" : ""}" data-day-mode="detail">Detail</button>
    </div>
    <div class="day-body">${body}</div>
    <h4 class="day-h-compare">On ${dd}/${mm} in other years</h4>${compare}`;
}

function openDayDetail(iso, mode) {
  const m = mode || state.dayPopupMode || "summary";
  state.dayPopupMode = m;
  openModal(dayTitle(iso), dayPopupHtml(iso, m));
  $("#modalBackdrop").querySelector(".modal").classList.add("modal-wide");
  $("#modalBody").dataset.day = iso;
}
window.openDayDetail = openDayDetail;

document.addEventListener("click", (ev) => {
  const cell = ev.target.closest(".yd-cell[data-date]");
  if (cell) return openDayDetail(cell.dataset.date);
  const mode = ev.target.closest("[data-day-mode]");
  if (mode && $("#modalBody").dataset.day) return openDayDetail($("#modalBody").dataset.day, mode.dataset.dayMode);
  const open = ev.target.closest("[data-day-open]");
  if (open) return openDayDetail(open.dataset.dayOpen);
});

function lifeWheelSvg(lw) {
  const S = 280, cx = 140, cy = 140, R = 96;
  const n = LIFE_AREAS.length;
  const rings = [0.25, 0.5, 0.75, 1].map((scale) => {
    const pts = LIFE_AREAS.map((_, i) => {
      const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
      return `${cx + Math.cos(ang) * R * scale},${cy + Math.sin(ang) * R * scale}`;
    }).join(" ");
    return `<polygon points="${pts}" fill="none" stroke="rgba(255,255,255,0.1)" stroke-width="1"/>`;
  }).join("");

  const axes = LIFE_AREAS.map((area, i) => {
    const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
    const x2 = cx + Math.cos(ang) * R;
    const y2 = cy + Math.sin(ang) * R;
    const lx = cx + Math.cos(ang) * (R + 20);
    const ly = cy + Math.sin(ang) * (R + 20);
    return `
      <line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" stroke="rgba(255,255,255,0.08)"/>
      <text x="${lx}" y="${ly + 3}" text-anchor="middle" fill="var(--text-muted)" font-size="9.5" font-weight="700">${area.toUpperCase()}</text>
    `;
  }).join("");

  const polyPts = LIFE_AREAS.map((area, i) => {
    const val = (lw[area] ?? 6) / 10;
    const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
    return `${cx + Math.cos(ang) * R * val},${cy + Math.sin(ang) * R * val}`;
  }).join(" ");

  const dots = LIFE_AREAS.map((area, i) => {
    const val = (lw[area] ?? 6) / 10;
    const ang = (Math.PI * 2 * i) / n - Math.PI / 2;
    return `<circle cx="${cx + Math.cos(ang) * R * val}" cy="${cy + Math.sin(ang) * R * val}" r="3.5" fill="var(--accent)"/>`;
  }).join("");

  return `
    <svg viewBox="0 0 ${S} ${S}" style="width:100%;max-width:300px;display:block;margin:0 auto">
      ${rings}${axes}
      <polygon points="${polyPts}" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2"/>
      ${dots}
    </svg>
  `;
}

window.setWheel = (year, area, val) => saveVitals({ year, life_wheel: { [area]: val } });

window.editWordOfYear = (year) => {
  const p = yearProfile(year);
  openModal(`Edit Word for ${year}`, `
    <div class="form-group"><label>Word</label><input class="input" id="wordIn" value="${escapeHtml(p.word)}" /></div>
    <div class="form-group"><label>Tagline</label><input class="input" id="tagIn" value="${escapeHtml(p.tagline)}" /></div>
    <button class="btn-sort" id="saveWordBtn">Save</button>
  `);
  $("#saveWordBtn").onclick = async () => {
    await saveVitals({ year, word_of_year: $("#wordIn").value, word_tagline: $("#tagIn").value });
    closeModal();
  };
};

function emptyPlannerHtml(kind) {
  const what = kind === "weekly" ? "weekly tasks" : "daily tasks, monthly tasks and habits";
  return `
    <div class="bento-head"><span class="bento-label">NO MONTH YET</span></div>
    <p class="bento-sub" style="margin:6px 0 14px;line-height:1.5">Start a month to add ${what}. You can also add any earlier month to back-fill.</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn-sort" type="button" onclick="openStartOffered()">Start this month</button>
      <button class="pill-act" type="button" onclick="openAddMonth()">+ Add month</button>
    </div>`;
}

/* ==================== RENDER MONTH (EXCEL MONTHLY DASHBOARD - IMAGE 2) ==================== */
function renderMatrix() {
  const months = state.data.months || [];
  const month = months.find((m) => m.id === state.selectedMonthId) || months[0];
  $("#view-matrix").classList.toggle("is-empty", !month);
  if (!month) {
    $("#monthPills").innerHTML = "";
    $("#monthDailySummaryCard").innerHTML = emptyPlannerHtml("monthly");
    ["#monthAreaChartCard", "#monthDailyTasksDonut", "#monthTasksDonut", "#monthTasksChecklistCard", "#monthAccomplishmentDonut",
     "#monthTop10Card", "#monthLeast10Card", "#monthCalGrid", "#monthCalWeekdays", "#monthCalOutside", "#habitMatrix"].forEach((s) => ($(s).innerHTML = ""));
    return;
  }

  $("#monthPills").innerHTML = months.map((m) => `
    <button class="month-pill ${m.id === month.id ? "active" : ""}" onclick="selectMonth('${m.id}')">${m.label}</button>
  `).join("");

  const habits = month.habits || [];
  let hDone = 0, hGoal = 0;
  const dailyDoneCounts = Array.from({ length: month.days_in_month }, () => 0);
  const habitStats = habits.map((h) => {
    const done = h.days.reduce((a, b) => a + b, 0);
    h.days.forEach((v, i) => { if (v === 1) dailyDoneCounts[i]++; });
    hDone += done;
    hGoal += h.goal || month.days_in_month;
    return { name: h.name, done, goal: h.goal, rate: pct(done, h.goal) };
  });
  const hRate = pct(hDone, hGoal);

  // 1. Daily Summary Donut
  $("#monthDailySummaryCard").innerHTML = `
    <div class="bento-head"><span class="bento-label">DAILY SUMMARY</span><span class="bento-sub">${hDone} / ${hGoal}</span></div>
    <div style="display:grid;place-items:center;margin:8px 0">${svgRing(hRate, 110, "habits")}</div>
    <table class="metric-table">
      <tbody>
        <tr><td>% Completed</td><td>${hRate}%</td></tr>
        <tr><td>Completed</td><td>${hDone}</td></tr>
        <tr><td>Incomplete</td><td>${Math.max(0, hGoal - hDone)}</td></tr>
        <tr><td>Active Habits</td><td>${habits.length}</td></tr>
      </tbody>
    </table>
  `;

  // 2. Daily Area/Wave Chart (Days 1..N)
  const W = 540, H = 170, padL = 12, padR = 12, padT = 16, padB = 26;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const pts = dailyDoneCounts.map((cnt, i) => {
    const r = habits.length ? cnt / habits.length : 0;
    const x = padL + (i / Math.max(1, month.days_in_month - 1)) * plotW;
    const y = padT + plotH - r * plotH;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const areaPts = `${padL},${padT + plotH} ${pts.join(" ")} ${padL + plotW},${padT + plotH}`;
  $("#monthAreaChartCard").innerHTML = `
    <div class="bento-head">
      <span class="bento-label">DAILY HABIT CONSISTENCY WAVE (${month.label.toUpperCase()})</span>
      <span class="bento-sub">Week 1 – Week 5</span>
    </div>
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">
      <polygon points="${areaPts}" fill="var(--accent-soft)" />
      <polyline fill="none" stroke="var(--accent)" stroke-width="2.5" points="${pts.join(" ")}" />
      ${dailyDoneCounts.map((cnt, i) => {
        const x = padL + (i / Math.max(1, month.days_in_month - 1)) * plotW;
        return (i % 3 === 0 || i === month.days_in_month - 1)
          ? `<text x="${x}" y="${H - 6}" text-anchor="middle" fill="var(--text-muted)" font-size="9">${i + 1}</text>`
          : "";
      }).join("")}
    </svg>
  `;

  // 3. Top 10 Most Consistent Habits
  const top10 = [...habitStats].sort((a, b) => b.rate - a.rate || b.done - a.done).slice(0, 10);
  $("#monthTop10Card").innerHTML = `
    <div class="bento-head"><span class="bento-label">TOP 10 MOST CONSISTENT</span><span class="bento-sub">%</span></div>
    ${top10.map((h, i) => `
      <div class="rank-row">
        <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${i + 1}. ${escapeHtml(h.name)}</span>
        <strong style="color:var(--accent)">${h.rate}%</strong>
      </div>
    `).join("") || `<div class="bento-sub">No habits</div>`}
  `;

  // 4. Daily Tasks Donut & Monthly Accomplishment Donut
  const tbd = month.tasks_by_date || {};
  let dtTotal = 0, dtDone = 0;
  for (const lst of Object.values(tbd)) {
    dtTotal += lst.length;
    dtDone += lst.filter((t) => t.done).length;
  }
  const dtRate = pct(dtDone, dtTotal);
  const overallRate = Math.round((hRate + dtRate) / (dtTotal ? 2 : 1));

  $("#monthDailyTasksDonut").innerHTML = `
    <div class="bento-head"><span class="bento-label">DAILY TASKS</span></div>
    <div style="display:grid;place-items:center;margin:6px 0">${svgRing(dtRate, 102, "tasks")}</div>
    <table class="metric-table">
      <tbody>
        <tr><td>% Completed</td><td>${dtRate}%</td></tr>
        <tr><td>Completed</td><td>${dtDone}</td></tr>
        <tr><td>Incomplete</td><td>${dtTotal - dtDone}</td></tr>
        <tr><td>Total Tasks</td><td>${dtTotal}</td></tr>
      </tbody>
    </table>
  `;

  $("#monthAccomplishmentDonut").innerHTML = `
    <div class="bento-head"><span class="bento-label">${month.label.toUpperCase()} — MONTHLY ACCOMPLISHMENT</span></div>
    <div style="display:grid;place-items:center;margin:6px 0">${svgRing(overallRate, 102, "overall")}</div>
    <table class="metric-table">
      <tbody>
        <tr><td>Overall Progress</td><td>${overallRate}%</td></tr>
        <tr><td>Dominance</td><td>${hRate >= dtRate ? "Habits" : "Tasks"}</td></tr>
      </tbody>
    </table>
  `;

  renderMonthCalendar(month);

  // 6. Monthly Tasks Donut + 2-Col Checklist + Least 10 Consistent
  const mTasks = month.monthly_tasks || [];
  const mtDone = mTasks.filter((t) => t.done).length;
  const mtRate = pct(mtDone, mTasks.length);

  $("#monthTasksDonut").innerHTML = `
    <div class="bento-head"><span class="bento-label">MONTHLY TASKS</span></div>
    <div style="display:grid;place-items:center;margin:8px 0">${svgRing(mtRate, 102, "monthly")}</div>
    <table class="metric-table">
      <tbody>
        <tr><td>% Completed</td><td>${mtRate}%</td></tr>
        <tr><td>Completed</td><td>${mtDone}</td></tr>
        <tr><td>Incomplete</td><td>${mTasks.length - mtDone}</td></tr>
        <tr><td>Total Tasks</td><td>${mTasks.length}</td></tr>
      </tbody>
    </table>
  `;

  $("#monthTasksChecklistCard").innerHTML = `
    <div class="bento-head">
      <span class="bento-label">${month.label.toUpperCase()} — MONTHLY TASKS</span>
      <span class="bento-sub">${mtDone} / ${mTasks.length}</span>
    </div>
    <div class="mt-2col">
      ${mTasks.map((t) => `
        <div class="check-row" style="padding:5px 0;font-size:12px">
          <div class="check-left">
            <button class="circle-chk ${t.done ? "done" : ""}" style="width:16px;height:16px;font-size:9px" onclick="toggleMonthlyTask('${month.id}','${t.id}')">✓</button>
            <span class="row-title ${t.done ? "done" : ""}">${escapeHtml(t.title)}</span><button class="habit-edit" type="button" aria-label="Edit task" title="Edit" onclick="editTask('monthly_task','${month.id}','${t.id}')">✎</button><button class="rm-btn" type="button" aria-label="Remove" title="Remove" onclick="removeMonthlyTask('${month.id}','${t.id}')">×</button>
          </div>
        </div>
      `).join("") || `<div class="bento-sub">No monthly tasks in Excel for ${month.label}.</div>`}
    </div>
    <input class="plan-inline-add" placeholder="+ Add monthly task and press Enter" onkeydown="if(event.key==='Enter') addMonthlyTask('${month.id}', this)" />
  `;

  const least10 = [...habitStats].sort((a, b) => a.rate - b.rate || a.done - b.done).slice(0, 10);
  $("#monthLeast10Card").innerHTML = `
    <div class="bento-head"><span class="bento-label">TOP 10 LEAST CONSISTENT</span><span class="bento-sub">%</span></div>
    ${least10.map((h, i) => `
      <div class="rank-row">
        <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${i + 1}. ${escapeHtml(h.name)}</span>
        <strong style="color:var(--text-muted)">${h.rate}%</strong>
      </div>
    `).join("") || `<div class="bento-sub">No habits</div>`}
  `;

  renderMonthMatrix(month);
  setMonthSub(state.monthSub || "calendar", false);
}

window.toggleMonthlyTask = (mid, tid) => act("/api/monthly_task/toggle", { month_id: mid, task_id: tid });

window.addMonthlyTask = async (mid, inputEl) => {
  const title = inputEl.value.trim();
  if (!title) return;
  const res = await api("/api/monthly_task/add", "POST", { month_id: mid, title });
  state.data = res.data;
  inputEl.value = "";
  renderAll();
};

window.selectMonth = (mid) => { state.selectedMonthId = mid; renderAll(); };

function renderGoals() {
  const goals = state.data.goals || [];
  $("#goalsGrid").innerHTML = goals.map((g) => {
    const done = g.steps.filter((s) => s.done).length;
    const p = pct(done, g.steps.length);
    return `
      <div class="bento">
        <div class="bento-head">
          <div>
            <div style="font-weight:900;font-size:16px">${escapeHtml(g.title)}</div>
            <div class="bento-sub">${escapeHtml(g.area)} • 🏆 ${escapeHtml(g.reward || "Reward")}</div>
          </div>
          <div class="rm-group"><button class="habit-edit" type="button" aria-label="Edit goal" title="Edit" onclick="editGoal('${g.id}')">✎</button><button class="chip-mini" onclick="cycleGoalStatus('${g.id}')">${escapeHtml(g.status)}</button><button class="rm-btn" type="button" aria-label="Remove" title="Remove" onclick="removeGoal('${g.id}')">×</button></div>
        </div>
        <div class="thin-bar" style="margin:8px 0"><div class="thin-bar-fill" style="width:${p}%"></div></div>
        <div class="bento-sub" style="margin-bottom:8px">${done}/${g.steps.length} steps (${p}%)</div>
        ${g.steps.map((s) => `
          <div class="check-row">
            <div class="check-left">
              <button class="circle-chk ${s.done ? "done" : ""}" onclick="toggleGoalStep('${g.id}','${s.id}')">✓</button>
              <span class="row-title ${s.done ? "done" : ""}">${escapeHtml(s.text)}</span><button class="rm-btn" type="button" aria-label="Remove" title="Remove" onclick="removeGoalStep('${g.id}','${s.id}')">×</button>
            </div>
          </div>
        `).join("")}
      </div>
    `;
  }).join("");
}

/* ==================== ACTIONS & MODALS ==================== */
window.toggleHabit = (monthId, habitId, dayIndex) => act("/api/habit/toggle", { month_id: monthId, habit_id: habitId, day_index: dayIndex });

window.toggleTask = (monthId, date, taskId) => act("/api/task/toggle", { month_id: monthId, date, task_id: taskId });

window.toggleQuest = async (questId) => {
  showToast("Quest updated");
  return act("/api/quest/toggle", { quest_id: questId, date: todayIso() });
};

window.toggleGoalStep = (goalId, stepId) => act("/api/goal/update", { goal_id: goalId, toggle_step_id: stepId });

window.cycleGoalStatus = async (goalId) => {
  const order = ["✕ Not Started", "○ In Progress", "✓ Achieved"];
  const g = state.data.goals.find((x) => x.id === goalId);
  const next = order[(order.indexOf(g.status) + 1) % order.length];
  return act("/api/goal/update", { goal_id: goalId, status: next });
};

function openModal(title, html) {
  $("#modalTitle").textContent = title;
  $("#modalBody").innerHTML = html;
  $("#modalBackdrop").classList.add("open");
}
function closeModal() {
  $("#modalBackdrop").classList.remove("open");
  $("#modalBackdrop").querySelector(".modal").classList.remove("modal-wide");
  delete $("#modalBody").dataset.day;
}

function showThemeModal() {
  const cur = localStorage.getItem("nap_theme") || "orange";
  const themes = [
    { id: "orange", name: "🔥 Obsidian Orange (Default)" },
    { id: "pink", name: "💖 Neon Magenta" },
    { id: "blue", name: "💙 Electric Blue" },
    { id: "green", name: "💚 Cyber Emerald" },
    { id: "light", name: "☀️ Warm Paper Light" },
  ];
  const dash = window.NAP_DASH || "focus";
  const dashboards = [
    { id: "focus", name: "◎ Focus — header, tiles, sleep chart, score (default)" },
    { id: "classic", name: "▦ Classic — a flat card grid" },
  ];
  openModal("Choose Theme", `<div style="display:flex;flex-direction:column;gap:8px">
    ${themes.map((t) => `<button class="eq-btn ${cur === t.id ? "active" : ""}" style="padding:11px;font-size:13px" onclick="setTheme('${t.id}')">${t.name}</button>`).join("")}
    <div class="bento-sub" style="margin:10px 0 0;font-weight:800;letter-spacing:.08em">TODAY DASHBOARD</div>
    ${dashboards.map((d) => `<button class="eq-btn ${dash === d.id ? "active" : ""}" style="padding:11px;font-size:13px" onclick="setDashboard('${d.id}')">${d.name}</button>`).join("")}
  </div>`);
}

window.setTheme = (id) => {
  localStorage.setItem("nap_theme", id);
  if (id === "orange") document.body.removeAttribute("data-theme");
  else document.body.setAttribute("data-theme", id);
  closeModal();
};

window.setDashboard = (id) => {
  if (id === (window.NAP_DASH || "focus")) return closeModal();
  localStorage.setItem("nap_dash", id);
  location.reload(); // the dashboards are separate scripts; only one runs at a time (SOP 14)
};

function showSyncModal() {
  openModal("Sync & Portable Export", `
    <div style="display:flex;flex-direction:column;gap:10px">
      <button class="btn-sort" style="margin:0;text-align:center" id="btnMergeExcel">⟳ Merge New Items from Excel</button>
      <button class="pill-act" id="btnExportJson">⬇ Download JSON Backup</button>
      <button class="pill-act" id="btnExportHtml">📦 Export Standalone Single-File HTML</button>
    </div>
  `);
  if (Auth.cloud) $("#btnMergeExcel").remove();  // the workbook is not part of the cloud app
  else $("#btnMergeExcel").onclick = async () => {
    const res = await api("/api/sync/excel", "POST", { mode: "merge" });
    state.data = res.data;
    closeModal();
    showToast("Merged from Excel");
    renderAll();
  };
  $("#btnExportJson").onclick = () => {
    const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `planner_backup_${todayIso()}.json`;
    a.click();
  };
  $("#btnExportHtml").onclick = () => {
    const snap = JSON.stringify(state.data).replace(/<\//g, "<\\/");
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Not Another Planner Snapshot</title></head><body style="background:#07080a;color:#f4f5f7;font-family:sans-serif;padding:24px"><h1>Not Another Planner Snapshot</h1><pre>${escapeHtml(JSON.stringify(state.data, null, 2))}</pre><script>window.__PLANNER_DATA__=${snap};</script></body></html>`;
    const blob = new Blob([html], { type: "text/html" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `not_another_planner_${todayIso()}.html`;
    a.click();
  };
}

function showAddHabitModal() {
  openModal("Add Habit", `
    <div class="form-group"><label>Name</label><input class="input" id="newHabitName" placeholder="e.g. Read 20 pages"/></div>
    <div class="form-group"><label>Days to do it this month (blank = every day)</label><input class="input" id="newHabitGoal" type="number" min="1" placeholder="Every day"/></div>
    <button class="btn-sort" id="saveHabitBtn">Add Habit</button>
  `);
  $("#saveHabitBtn").onclick = async () => {
    const name = $("#newHabitName").value.trim();
    if (!name) return;
    const res = await api("/api/habit/add", "POST", { month_id: state.selectedMonthId, name, goal: parseInt($("#newHabitGoal").value, 10) || undefined });
    state.data = res.data;
    closeModal();
    renderAll();
  };
}

function showAddGoalModal() {
  openModal("New Goal", `
    <div class="form-group"><label>Goal Title</label><input class="input" id="newGoalTitle"/></div>
    <div class="form-group"><label>Reward</label><input class="input" id="newGoalReward"/></div>
    <button class="btn-sort" id="saveGoalBtn">Create Goal</button>
  `);
  $("#saveGoalBtn").onclick = async () => {
    const title = $("#newGoalTitle").value.trim();
    if (!title) return;
    const res = await api("/api/goal/add", "POST", { title, reward: $("#newGoalReward").value.trim() });
    state.data = res.data;
    closeModal();
    renderAll();
  };
}

function switchView(v) {
  state.activeView = v;
  document.body.dataset.view = v;
  $$(".nav-tab").forEach((t) => t.classList.toggle("active", t.dataset.view === v));
  $$(".view").forEach((sec) => sec.classList.toggle("active", sec.id === `view-${v}`));
  renderAll();
}

function renderAll() {
  if (!state.data) return;
  if (state.activeView === "today") renderToday();
  if (state.activeView === "week") renderWeek();
  if (state.activeView === "year") renderYear();
  if (state.activeView === "matrix") renderMatrix();
  if (state.activeView === "goals") renderGoals();
  renderNewMonthEntries();
}

function updateClock() {
  const now = new Date();
  $("#clockTime").textContent = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }).toLowerCase();
  $("#clockDate").textContent = now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
}

async function init() {
  const savedTheme = localStorage.getItem("nap_theme");
  if (savedTheme && savedTheme !== "orange") document.body.setAttribute("data-theme", savedTheme);

  updateClock();
  setInterval(updateClock, 30000);

  $$(".nav-tab").forEach((t) => (t.onclick = () => switchView(t.dataset.view)));
  $("#btnThemeModal").onclick = showThemeModal;
  $("#btnSyncModal").onclick = showSyncModal;
  $("#btnSortIt").onclick = () => runClearHead();
  $("#btnAddHabit").onclick = showAddHabitModal;
  $("#btnAddGoal").onclick = showAddGoalModal;
  $("#modalClose").onclick = closeModal;
  $("#modalBackdrop").onclick = (e) => { if (e.target.id === "modalBackdrop") closeModal(); };
  $$("#view-today [data-cmd]").forEach((c) => (c.onclick = () => runClearHead(c.dataset.cmd)));

  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (SpeechRec) {
    $("#btnVoiceCmd").onclick = () => {
      const rec = new SpeechRec();
      rec.onresult = (ev) => { $("#clearInput").value = ev.results[0][0].transcript; runClearHead(); };
      rec.start();
      showToast("Listening...");
    };
  } else {
    $("#btnVoiceCmd").style.display = "none";
  }

  await Auth.ready();
  state.data = await api("/api/data");
  state.selectedMonthId = MonthLogic.defaultMonthId((state.data.months || []).map((m) => m.id), todayIso()) || state.selectedMonthId;
  renderAll();
}

// Wait for today.js (loaded after this file) to register renderToday.
window.addEventListener("DOMContentLoaded", () => {
  init().catch((err) => { console.error(err); showToast("Failed to load data"); });
});
