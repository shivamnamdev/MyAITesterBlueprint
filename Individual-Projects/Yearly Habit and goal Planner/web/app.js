/* NOT ANOTHER PLANNER // Yearly Habit & Goal OS */
const state = {
  data: null,
  activeView: "today",
  selectedMonthId: "2026-01",
  weekSelect: "ALL",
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

async function api(url, method = "GET", body = null) {
  const opts = { method, headers: {} };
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
  if (json.error === "Unknown endpoint") throw new Error("The planner server is running old code. Restart it and reload this page.");
  if (!res.ok) throw new Error(json.error || "Request failed");
  return json;
}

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
  if (!month) return;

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
                <span class="row-title ${t.done ? "done" : ""}" title="${escapeHtml(t.title)}">${escapeHtml(t.title)}</span><button class="rm-btn" type="button" aria-label="Remove" title="Remove" onclick="removeWeeklyTask('${month.id}','${w}','${t.id}')">×</button>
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

window.toggleWeeklyTask = async (mid, wk, tid) => {
  const res = await api("/api/weekly_task/toggle", "POST", { month_id: mid, week_key: wk, task_id: tid });
  state.data = res.data;
  renderAll();
};

window.addWeeklyTask = async (mid, wk, inputEl) => {
  const title = inputEl.value.trim();
  if (!title) return;
  const res = await api("/api/weekly_task/add", "POST", { month_id: mid, week_key: wk, title });
  state.data = res.data;
  inputEl.value = "";
  renderAll();
};

/* ==================== RENDER 2026 / YEAR + LIFE WHEEL ==================== */
function displayYear() {
  const cur = new Date().getFullYear();
  const years = (state.data.months || []).map((m) => m.year).filter((y) => y <= cur);
  return years.length ? Math.max(...years) : cur;
}

function renderYear() {
  const year = displayYear();
  $("#yearDaysYear").textContent = year;
  const vitals = state.data.vitals || {};
  const word = vitals.word_of_year || "STEADY";
  const tagline = vitals.word_tagline || "Small things, done every day.";
  const lw = vitals.life_wheel || { Body: 6, Mind: 7, Work: 8, Money: 6, Family: 7, Love: 8, Fun: 4, Growth: 7 };

  $("#wordYearCard").innerHTML = `
    <div class="bento-head">
      <span class="bento-label">◎ MY WORD FOR ${year}</span>
      <button class="chip-mini" onclick="editWordOfYear()">✎ Edit</button>
    </div>
    <div class="word-display">${escapeHtml(word)}</div>
    <div class="bento-sub">${escapeHtml(tagline)}</div>
  `;

  $("#wheelBarsGrid").innerHTML = LIFE_AREAS.map((area) => {
    const val = lw[area] ?? 6;
    const pips = Array.from({ length: 10 }, (_, i) =>
      `<span class="seg-pip ${i < val ? "on" : ""}" onclick="setWheel('${area}', ${i + 1})"></span>`
    ).join("");
    return `
      <div class="wheel-row">
        <div class="wheel-row-head"><span>${area}</span><span>${val}</span></div>
        <div class="seg-bar">${pips}</div>
      </div>
    `;
  }).join("");

  const avg = (LIFE_AREAS.reduce((s, a) => s + (lw[a] ?? 6), 0) / LIFE_AREAS.length).toFixed(1);
  $("#wheelAvgLabel").textContent = `avg ${avg}`;
  renderLifeWheelRadar(lw);

  // Year in days
  const yearMonths = (state.data.months || []).filter((m) => m.year === year);
  const cells = [];
  let activeDays = 0;
  for (const m of yearMonths) {
    for (let d = 0; d < m.days_in_month; d++) {
      const done = m.habits.reduce((acc, h) => acc + (h.days[d] || 0), 0);
      const r = m.habits.length ? done / m.habits.length : 0;
      if (r > 0) activeDays++;
      const cls = r === 0 ? "" : r < 0.35 ? "l1" : r < 0.7 ? "l2" : "l3";
      cells.push(`<div class="yd-cell ${cls}" title="${m.label} Day ${d + 1}: ${Math.round(r * 100)}%"></div>`);
    }
  }
  $("#yearDaysLabel").textContent = `${activeDays} active days`;
  $("#yearDaysGrid").innerHTML = cells.join("");
}

function renderLifeWheelRadar(lw) {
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

  $("#lifeWheelSvg").innerHTML = `
    <svg viewBox="0 0 ${S} ${S}" style="width:100%;max-width:300px;display:block;margin:0 auto">
      ${rings}${axes}
      <polygon points="${polyPts}" fill="var(--accent-soft)" stroke="var(--accent)" stroke-width="2"/>
      ${dots}
    </svg>
  `;
}

window.setWheel = (area, val) => saveVitals({ life_wheel: { [area]: val } });

window.editWordOfYear = () => {
  const vitals = state.data.vitals || {};
  openModal(`Edit Word for ${displayYear()}`, `
    <div class="form-group"><label>Word</label><input class="input" id="wordIn" value="${escapeHtml(vitals.word_of_year || "STEADY")}" /></div>
    <div class="form-group"><label>Tagline</label><input class="input" id="tagIn" value="${escapeHtml(vitals.word_tagline || "Small things, done every day.")}" /></div>
    <button class="btn-sort" id="saveWordBtn">Save</button>
  `);
  $("#saveWordBtn").onclick = async () => {
    await saveVitals({ word_of_year: $("#wordIn").value, word_tagline: $("#tagIn").value });
    closeModal();
  };
};

/* ==================== RENDER MONTH (EXCEL MONTHLY DASHBOARD - IMAGE 2) ==================== */
function renderMatrix() {
  const months = state.data.months || [];
  const month = months.find((m) => m.id === state.selectedMonthId) || months[0];
  if (!month) return;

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
    <div class="bento-head"><span class="bento-label">MONTHLY ACCOMPLISHMENT</span></div>
    <div style="display:grid;place-items:center;margin:6px 0">${svgRing(overallRate, 102, "overall")}</div>
    <table class="metric-table">
      <tbody>
        <tr><td>Overall Progress</td><td>${overallRate}%</td></tr>
        <tr><td>Dominance</td><td>${hRate >= dtRate ? "Habits" : "Tasks"}</td></tr>
      </tbody>
    </table>
  `;

  // 5. Day-by-Day Calendar Task Grid
  const calEntries = Object.entries(tbd);
  $("#monthCalLabel").textContent = `${calEntries.length} scheduled days`;
  $("#monthCalGrid").innerHTML = calEntries.map(([dKey, list]) => {
    const done = list.filter((t) => t.done).length;
    return `
      <div class="cal-day-box">
        <div>
          <div class="cal-day-head">${dKey}</div>
          ${list.map((t) => `
            <div class="check-row" style="padding:4px 0;font-size:11.5px">
              <div class="check-left">
                <button class="circle-chk ${t.done ? "done" : ""}" style="width:15px;height:15px;font-size:9px" onclick="toggleTask('${month.id}','${dKey}','${t.id}')">✓</button>
                <span class="row-title ${t.done ? "done" : ""}">${escapeHtml(t.title)}</span><button class="rm-btn" type="button" aria-label="Remove" title="Remove" onclick="removeTask('${month.id}','${dKey}','${t.id}')">×</button>
              </div>
            </div>
          `).join("") || `<div class="bento-sub">No tasks</div>`}
        </div>
        <div class="cal-day-foot">TOTAL TASKS &nbsp; ${done} / ${list.length}</div>
      </div>
    `;
  }).join("") || `<div class="bento-sub">No daily calendar tasks logged for ${month.label}.</div>`;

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
            <span class="row-title ${t.done ? "done" : ""}">${escapeHtml(t.title)}</span><button class="rm-btn" type="button" aria-label="Remove" title="Remove" onclick="removeMonthlyTask('${month.id}','${t.id}')">×</button>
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

  // 7. Full 31-Day Habit Matrix
  $("#matrixTitle").textContent = `${month.label.toUpperCase()} — 31-DAY HABIT MATRIX`;
  const dayHeaders = Array.from({ length: month.days_in_month }, (_, i) => `<th>${i + 1}</th>`).join("");
  const rows = month.habits.map((h) => {
    const done = h.days.reduce((a, b) => a + b, 0);
    const rate = pct(done, h.goal);
    return `
      <tr>
        <td class="col-habit"><span class="rm-wrap"><span class="rm-name">${escapeHtml(h.name)}</span><button class="rm-btn" type="button" aria-label="Remove" title="Remove" onclick="removeHabit('${month.id}','${h.id}')">×</button></span></td>
        ${h.days.map((v, dIdx) => `<td><button class="day-cell ${v === 1 ? "done" : ""}" onclick="toggleHabit('${month.id}','${h.id}',${dIdx})">✓</button></td>`).join("")}
        <td><strong>${done}/${h.goal}</strong></td>
        <td><strong>${rate}%</strong></td>
      </tr>
    `;
  }).join("");
  $("#habitMatrix").innerHTML = `<thead><tr><th class="col-habit">HABIT</th>${dayHeaders}<th>GOAL</th><th>%</th></tr></thead><tbody>${rows}</tbody>`;
}

window.toggleMonthlyTask = async (mid, tid) => {
  const res = await api("/api/monthly_task/toggle", "POST", { month_id: mid, task_id: tid });
  state.data = res.data;
  renderAll();
};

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
          <div class="rm-group"><button class="chip-mini" onclick="cycleGoalStatus('${g.id}')">${escapeHtml(g.status)}</button><button class="rm-btn" type="button" aria-label="Remove" title="Remove" onclick="removeGoal('${g.id}')">×</button></div>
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
window.toggleHabit = async (monthId, habitId, dayIndex) => {
  const res = await api("/api/habit/toggle", "POST", { month_id: monthId, habit_id: habitId, day_index: dayIndex });
  state.data = res.data;
  renderAll();
};

window.toggleTask = async (monthId, date, taskId) => {
  const res = await api("/api/task/toggle", "POST", { month_id: monthId, date, task_id: taskId });
  state.data = res.data;
  renderAll();
};

window.toggleQuest = async (questId) => {
  const res = await api("/api/quest/toggle", "POST", { quest_id: questId, date: todayIso() });
  state.data = res.data;
  showToast("Quest updated");
  renderAll();
};

window.toggleGoalStep = async (goalId, stepId) => {
  const res = await api("/api/goal/update", "POST", { goal_id: goalId, toggle_step_id: stepId });
  state.data = res.data;
  renderAll();
};

window.cycleGoalStatus = async (goalId) => {
  const order = ["✕ Not Started", "○ In Progress", "✓ Achieved"];
  const g = state.data.goals.find((x) => x.id === goalId);
  const next = order[(order.indexOf(g.status) + 1) % order.length];
  const res = await api("/api/goal/update", "POST", { goal_id: goalId, status: next });
  state.data = res.data;
  renderAll();
};

function openModal(title, html) {
  $("#modalTitle").textContent = title;
  $("#modalBody").innerHTML = html;
  $("#modalBackdrop").classList.add("open");
}
function closeModal() { $("#modalBackdrop").classList.remove("open"); }

function showThemeModal() {
  const cur = localStorage.getItem("nap_theme") || "orange";
  const themes = [
    { id: "orange", name: "🔥 Obsidian Orange (Default)" },
    { id: "pink", name: "💖 Neon Magenta" },
    { id: "blue", name: "💙 Electric Blue" },
    { id: "green", name: "💚 Cyber Emerald" },
    { id: "light", name: "☀️ Warm Paper Light" },
  ];
  openModal("Choose Theme", `<div style="display:flex;flex-direction:column;gap:8px">
    ${themes.map((t) => `<button class="eq-btn ${cur === t.id ? "active" : ""}" style="padding:11px;font-size:13px" onclick="setTheme('${t.id}')">${t.name}</button>`).join("")}
  </div>`);
}

window.setTheme = (id) => {
  localStorage.setItem("nap_theme", id);
  if (id === "orange") document.body.removeAttribute("data-theme");
  else document.body.setAttribute("data-theme", id);
  closeModal();
};

function showSyncModal() {
  openModal("Sync & Portable Export", `
    <div style="display:flex;flex-direction:column;gap:10px">
      <button class="btn-sort" style="margin:0;text-align:center" id="btnMergeExcel">⟳ Merge New Items from Excel</button>
      <button class="pill-act" id="btnExportJson">⬇ Download JSON Backup</button>
      <button class="pill-act" id="btnExportHtml">📦 Export Standalone Single-File HTML</button>
    </div>
  `);
  $("#btnMergeExcel").onclick = async () => {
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
    <div class="form-group"><label>Monthly Goal</label><input class="input" id="newHabitGoal" type="number" value="30"/></div>
    <button class="btn-sort" id="saveHabitBtn">Add Habit</button>
  `);
  $("#saveHabitBtn").onclick = async () => {
    const name = $("#newHabitName").value.trim();
    if (!name) return;
    const res = await api("/api/habit/add", "POST", { month_id: state.selectedMonthId, name, goal: parseInt($("#newHabitGoal").value, 10) || 30 });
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
  $("#yearTab").textContent = `◎ ${displayYear()}`;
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

  state.data = await api("/api/data");
  renderAll();
}

// Wait for today.js (loaded after this file) to register renderToday.
window.addEventListener("DOMContentLoaded", () => {
  init().catch((err) => { console.error(err); showToast("Failed to load data"); });
});
