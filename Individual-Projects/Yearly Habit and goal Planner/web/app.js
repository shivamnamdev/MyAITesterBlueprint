/* APEX // Yearly Habit & Goal Command Center */
const state = {
  data: null,
  activeView: "yearly",
  yearRange: "2026",
  selectedMonthId: "2026-01",
  monthlyMode: "both",
  weekFilter: "ALL",
};

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function showToast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => t.classList.remove("show"), 2200);
}

async function api(url, method = "GET", body = null) {
  const opts = { method, headers: {} };
  if (body) {
    opts.headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(url, opts);
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Request failed");
  return json;
}

function pct(num, den) {
  if (!den) return 0;
  return Math.round((num / den) * 100);
}

function computeStreak(days) {
  let best = 0;
  let cur = 0;
  for (const d of days) {
    if (d === 1) {
      cur++;
      if (cur > best) best = cur;
    } else {
      cur = 0;
    }
  }
  // trailing streak from last non-zero or end
  let current = 0;
  for (let i = days.length - 1; i >= 0; i--) {
    if (days[i] === 1) current++;
    else if (current > 0) break;
  }
  return { current, best };
}

function monthHabitStats(month) {
  const habits = month.habits || [];
  let completed = 0;
  let goalTotal = 0;
  for (const h of habits) {
    completed += h.days.reduce((a, b) => a + b, 0);
    goalTotal += h.goal || month.days_in_month;
  }
  const dailyRates = [];
  for (let d = 0; d < month.days_in_month; d++) {
    if (!habits.length) {
      dailyRates.push(0);
    } else {
      const doneToday = habits.reduce((acc, h) => acc + (h.days[d] || 0), 0);
      dailyRates.push(Math.round((doneToday / habits.length) * 100));
    }
  }
  const rate = goalTotal ? Math.min(100, Math.round((completed / goalTotal) * 100)) : 0;
  return { completed, goalTotal, rate, dailyRates };
}

function monthTaskStats(month) {
  const tbd = month.tasks_by_date || {};
  let total = 0;
  let done = 0;
  for (const list of Object.values(tbd)) {
    total += list.length;
    done += list.filter((t) => t.done).length;
  }
  return { total, done, rate: pct(done, total) };
}

function svgRing(percent, color = "var(--emerald)") {
  const r = 25;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.min(100, Math.max(0, percent)) / 100) * c;
  return `
    <svg class="ring-wrap" viewBox="0 0 64 64">
      <circle cx="32" cy="32" r="${r}" fill="none" stroke="#1e2430" stroke-width="6" />
      <circle cx="32" cy="32" r="${r}" fill="none" stroke="${color}" stroke-width="6"
        stroke-linecap="round" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${offset.toFixed(1)}"
        transform="rotate(-90 32 32)" />
      <text x="32" y="36" text-anchor="middle" fill="#f3f5f9" font-size="13" font-weight="800">${percent}%</text>
    </svg>
  `;
}

/* ==================== RENDER YEARLY ==================== */
function renderYearly() {
  const months = state.data.months.filter((m) =>
    state.yearRange === "2026" ? m.year === 2026 : true
  );

  let habitDone = 0, habitGoal = 0, taskDone = 0, taskTotal = 0;
  for (const m of months) {
    const hs = monthHabitStats(m);
    const ts = monthTaskStats(m);
    habitDone += hs.completed;
    habitGoal += hs.goalTotal;
    taskDone += ts.done;
    taskTotal += ts.total;
  }
  const habitPct = habitGoal ? Math.min(100, Math.round((habitDone / habitGoal) * 100)) : 0;
  const taskPct = pct(taskDone, taskTotal);

  const goals = state.data.goals || [];
  const goalsAchieved = goals.filter((g) => g.status.includes("Achieved")).length;
  const goalsPct = pct(goalsAchieved, goals.length);

  // Best month
  let bestMonth = months[0];
  let bestRate = -1;
  for (const m of months) {
    const r = monthHabitStats(m).rate;
    if (r > bestRate) {
      bestRate = r;
      bestMonth = m;
    }
  }

  $("#yearlyKpiGrid").innerHTML = `
    <div class="kpi-card ${habitPct >= 70 ? "good" : ""}">
      <div>
        <div class="kpi-label">Habit Execution</div>
        <div class="kpi-value">${habitDone.toLocaleString()}</div>
        <div class="kpi-meta">Target: ${habitGoal.toLocaleString()} reps (${habitGoal - habitDone} gap)</div>
      </div>
      ${svgRing(habitPct, habitPct >= 70 ? "var(--emerald)" : "var(--crimson)")}
    </div>
    <div class="kpi-card ${taskPct >= 70 ? "good" : ""}">
      <div>
        <div class="kpi-label">Tasks Crushed</div>
        <div class="kpi-value">${taskDone} / ${taskTotal}</div>
        <div class="kpi-meta">${taskTotal - taskDone} tasks remaining</div>
      </div>
      ${svgRing(taskPct, taskPct >= 70 ? "var(--emerald)" : "var(--amber)")}
    </div>
    <div class="kpi-card ${goalsPct >= 50 ? "good" : ""}">
      <div>
        <div class="kpi-label">Goals Achieved</div>
        <div class="kpi-value">${goalsAchieved} / ${goals.length}</div>
        <div class="kpi-meta">Push to close active targets</div>
      </div>
      ${svgRing(goalsPct, "var(--amber)")}
    </div>
    <div class="kpi-card good">
      <div>
        <div class="kpi-label">Peak Month</div>
        <div class="kpi-value">${bestMonth ? bestMonth.label : "-"}</div>
        <div class="kpi-meta">${bestRate}% habit adherence</div>
      </div>
      ${svgRing(Math.max(0, bestRate), "var(--emerald)")}
    </div>
  `;

  // Update topbar urgency pill
  const remaining = Math.max(0, habitGoal - habitDone);
  $("#urgencyBanner").textContent = remaining > 0
    ? `🔥 ${remaining.toLocaleString()} REPS TO TARGET`
    : "🏆 TARGET CRUSHED";

  // Trend SVG Chart
  renderYearlyTrendChart(months);

  // Top 10 Consistent Habits across selected range
  const agg = {};
  for (const m of months) {
    for (const h of m.habits) {
      if (!agg[h.name]) agg[h.name] = { name: h.name, done: 0, goal: 0 };
      agg[h.name].done += h.days.reduce((a, b) => a + b, 0);
      agg[h.name].goal += h.goal || m.days_in_month;
    }
  }
  const top10 = Object.values(agg)
    .map((x) => ({ ...x, rate: x.goal ? Math.min(100, Math.round((x.done / x.goal) * 100)) : 0 }))
    .sort((a, b) => b.rate - a.rate || b.done - a.done)
    .slice(0, 10);

  $("#yearlyTopHabits").innerHTML = top10.length
    ? top10.map((h, i) => `
      <div class="lb-row">
        <div class="lb-rank">#${i + 1}</div>
        <div>
          <div style="font-weight:700">${escapeHtml(h.name)}</div>
          <div class="lb-bar-wrap"><div class="lb-bar" style="width:${h.rate}%"></div></div>
        </div>
        <div class="lb-pct ${h.rate >= 75 ? "accent-emerald" : h.rate >= 40 ? "accent-amber" : "accent-crimson"}">${h.rate}%</div>
      </div>
    `).join("")
    : `<p class="card-sub">No habits found.</p>`;

  // Heatmap
  $("#yearlyHeatmap").innerHTML = months.map((m) => {
    const hs = monthHabitStats(m);
    const cells = hs.dailyRates.map((r, idx) => {
      const lv = r === 0 ? "lv0" : r < 30 ? "lv1" : r < 60 ? "lv2" : r < 85 ? "lv3" : "lv4";
      return `<div class="hm-cell ${lv}" title="${m.label} Day ${idx + 1}: ${r}%"></div>`;
    }).join("");
    return `
      <div class="hm-month" onclick="jumpToMonth('${m.id}')">
        <div class="hm-month-title">${m.label.toUpperCase()} (${hs.rate}%)</div>
        <div class="hm-cells">${cells}</div>
      </div>
    `;
  }).join("");
}

function renderYearlyTrendChart(months) {
  const container = $("#yearlyTrendChart");
  if (!months.length) {
    container.innerHTML = "";
    return;
  }
  const W = 680, H = 240, padL = 36, padR = 16, padT = 18, padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const step = plotW / months.length;

  let bars = "";
  let linePts = [];
  let labels = "";

  months.forEach((m, i) => {
    const hs = monthHabitStats(m).rate;
    const ts = monthTaskStats(m).rate;
    const cx = padL + i * step + step / 2;
    const barW = Math.min(22, step * 0.48);
    const barH = (hs / 100) * plotH;
    const yBar = padT + plotH - barH;
    const yLine = padT + plotH - (ts / 100) * plotH;

    bars += `<rect x="${cx - barW / 2}" y="${yBar}" width="${barW}" height="${barH}" rx="4" fill="url(#gradEmerald)" opacity="0.9">
      <title>${m.label}: ${hs}% Habits</title></rect>`;
    linePts.push(`${cx},${yLine}`);
    labels += `<text x="${cx}" y="${H - 10}" text-anchor="middle" fill="#8b94a8" font-size="10" font-weight="700">${m.label.slice(0, 3)}</text>`;
  });

  const gridLines = [0, 25, 50, 75, 100].map((v) => {
    const y = padT + plotH - (v / 100) * plotH;
    return `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#252b38" stroke-dasharray="3,3"/>
            <text x="${padL - 6}" y="${y + 3}" text-anchor="end" fill="#8b94a8" font-size="10">${v}%</text>`;
  }).join("");

  container.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">
      <defs>
        <linearGradient id="gradEmerald" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#00e676"/>
          <stop offset="100%" stop-color="#007e43"/>
        </linearGradient>
      </defs>
      ${gridLines}
      ${bars}
      <polyline fill="none" stroke="#ff9f0a" stroke-width="2.5" points="${linePts.join(" ")}" />
      ${linePts.map((pt, i) => {
        const [x, y] = pt.split(",");
        const ts = monthTaskStats(months[i]).rate;
        return `<circle cx="${x}" cy="${y}" r="4" fill="#ff9f0a" stroke="#090b0f" stroke-width="1.5"><title>${months[i].label}: ${ts}% Tasks</title></circle>`;
      }).join("")}
      ${labels}
    </svg>
  `;
}

window.jumpToMonth = function (monthId) {
  state.selectedMonthId = monthId;
  switchView("monthly");
};

/* ==================== RENDER MONTHLY ==================== */
function renderMonthly() {
  const months = state.data.months;
  let month = months.find((m) => m.id === state.selectedMonthId) || months[0];
  if (!month) return;
  state.selectedMonthId = month.id;

  $("#monthPills").innerHTML = months.map((m) => `
    <button class="month-pill ${m.id === month.id ? "active" : ""}" data-mid="${m.id}">
      ${m.label}
    </button>
  `).join("");
  $$("#monthPills .month-pill").forEach((btn) => {
    btn.onclick = () => {
      state.selectedMonthId = btn.dataset.mid;
      renderMonthly();
    };
  });

  const parts = month.label.split(" ");
  $("#monthlyTitle").innerHTML = `${parts[0].toUpperCase()} <span class="accent-crimson">${parts[1]}</span>`;

  const hs = monthHabitStats(month);
  const ts = monthTaskStats(month);

  // Best streak in month
  let topStreak = 0;
  for (const h of month.habits) {
    const s = computeStreak(h.days).best;
    if (s > topStreak) topStreak = s;
  }

  $("#monthlyKpiGrid").innerHTML = `
    <div class="kpi-card ${hs.rate >= 70 ? "good" : ""}">
      <div>
        <div class="kpi-label">Habit Score</div>
        <div class="kpi-value">${hs.completed} / ${hs.goalTotal}</div>
        <div class="kpi-meta">${Math.max(0, hs.goalTotal - hs.completed)} reps left</div>
      </div>
      ${svgRing(hs.rate, hs.rate >= 70 ? "var(--emerald)" : "var(--crimson)")}
    </div>
    <div class="kpi-card ${ts.rate >= 70 ? "good" : ""}">
      <div>
        <div class="kpi-label">Daily Tasks</div>
        <div class="kpi-value">${ts.done} / ${ts.total}</div>
        <div class="kpi-meta">${ts.total - ts.done} open tasks</div>
      </div>
      ${svgRing(ts.rate, "var(--amber)")}
    </div>
    <div class="kpi-card good">
      <div>
        <div class="kpi-label">Best Streak</div>
        <div class="kpi-value">🔥 ${topStreak}d</div>
        <div class="kpi-meta">Longest unbroken chain</div>
      </div>
    </div>
    <div class="kpi-card">
      <div>
        <div class="kpi-label">Active Habits</div>
        <div class="kpi-value">${month.habits.length}</div>
        <div class="kpi-meta">${month.days_in_month} days in cycle</div>
      </div>
    </div>
  `;

  // Mode visibility
  const showHabits = state.monthlyMode === "both" || state.monthlyMode === "habits";
  const showTasks = state.monthlyMode === "both" || state.monthlyMode === "tasks";
  $("#monthlyChartCard").style.display = showHabits ? "block" : "none";
  $("#monthlyHabitsCard").style.display = showHabits ? "block" : "none";
  $("#monthlyTasksCard").style.display = showTasks ? "block" : "none";

  if (showHabits) {
    renderMonthlyDailyChart(month, hs.dailyRates);
    renderHabitMatrix(month);
  }
  if (showTasks) {
    renderTasksGrid(month);
  }
}

function renderMonthlyDailyChart(month, dailyRates) {
  const W = 900, H = 155, padL = 32, padR = 10, padT = 12, padB = 24;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const step = plotW / month.days_in_month;

  let bars = "";
  let labels = "";
  dailyRates.forEach((r, i) => {
    const barW = Math.max(8, step * 0.68);
    const x = padL + i * step + (step - barW) / 2;
    const h = (r / 100) * plotH;
    const y = padT + plotH - h;
    const fill = r >= 75 ? "#00e676" : r >= 40 ? "#ff9f0a" : "#ff3b30";
    bars += `<rect x="${x}" y="${y}" width="${barW}" height="${Math.max(2, h)}" rx="3" fill="${fill}" opacity="0.9">
      <title>Day ${i + 1}: ${r}%</title></rect>`;
    if ((i + 1) % 2 === 1 || month.days_in_month <= 28) {
      labels += `<text x="${x + barW / 2}" y="${H - 6}" text-anchor="middle" fill="#8b94a8" font-size="9">${i + 1}</text>`;
    }
  });

  $("#monthlyDailyChart").innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto">
      <line x1="${padL}" y1="${padT + plotH * 0.25}" x2="${W - padR}" y2="${padT + plotH * 0.25}" stroke="#252b38" stroke-dasharray="3,3"/>
      <line x1="${padL}" y1="${padT + plotH * 0.5}" x2="${W - padR}" y2="${padT + plotH * 0.5}" stroke="#252b38" stroke-dasharray="3,3"/>
      ${bars}
      ${labels}
    </svg>
  `;
}

function renderHabitMatrix(month) {
  const dayHeaders = Array.from({ length: month.days_in_month }, (_, i) => `<th>${i + 1}</th>`).join("");
  const rows = month.habits.map((h) => {
    const doneCount = h.days.reduce((a, b) => a + b, 0);
    const rate = Math.min(100, Math.round((doneCount / (h.goal || month.days_in_month)) * 100));
    const { best } = computeStreak(h.days);
    const cells = h.days.map((v, dIdx) => `
      <td>
        <button class="day-cell ${v === 1 ? "done" : ""}"
          onclick="toggleHabit('${month.id}','${h.id}',${dIdx})"
          title="${escapeHtml(h.name)} • Day ${dIdx + 1}">✓</button>
      </td>
    `).join("");

    return `
      <tr>
        <td class="col-habit">
          <div class="habit-name-wrap">
            <span>${escapeHtml(h.name)}</span>
            <button class="habit-del" onclick="deleteHabit('${month.id}','${h.id}')" title="Delete habit">✕</button>
          </div>
        </td>
        ${cells}
        <td><strong>${doneCount}/${h.goal}</strong></td>
        <td class="${rate >= 75 ? "accent-emerald" : rate >= 40 ? "accent-amber" : "accent-crimson"}"><strong>${rate}%</strong></td>
        <td><span class="streak-badge">🔥${best}</span></td>
      </tr>
    `;
  }).join("");

  $("#habitMatrix").innerHTML = `
    <thead>
      <tr>
        <th class="col-habit">HABIT</th>
        ${dayHeaders}
        <th>GOAL</th>
        <th>%</th>
        <th>STREAK</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  `;
}

function renderTasksGrid(month) {
  const tbd = month.tasks_by_date || {};
  const entries = Object.entries(tbd).filter(([dateStr]) => {
    if (state.weekFilter === "ALL") return true;
    const day = parseInt(dateStr.split("-")[2], 10);
    const wk = Math.ceil(day / 7);
    return String(wk) === state.weekFilter;
  });

  if (!entries.length) {
    $("#tasksGrid").innerHTML = `<p class="card-sub">No tasks in this view. Click <strong>+ Add Task</strong> to schedule an action.</p>`;
    return;
  }

  $("#tasksGrid").innerHTML = entries.map(([dateStr, list]) => {
    const done = list.filter((t) => t.done).length;
    const items = list.map((t) => `
      <div class="task-item">
        <button class="task-check ${t.done ? "done" : ""}" onclick="toggleTask('${month.id}','${dateStr}','${t.id}')">✓</button>
        <span class="task-title ${t.done ? "done" : ""}">${escapeHtml(t.title)}</span>
        <button class="task-del" onclick="deleteTask('${month.id}','${dateStr}','${t.id}')" title="Remove">✕</button>
      </div>
    `).join("");
    return `
      <div class="day-task-card">
        <div class="day-task-head">
          <span class="day-task-date">${dateStr}</span>
          <span class="day-task-count">${done} / ${list.length}</span>
        </div>
        ${items || '<div class="card-sub">No tasks</div>'}
      </div>
    `;
  }).join("");
}

/* ==================== RENDER GOALS ==================== */
function renderGoals() {
  const areas = state.data.areas_of_life || [];
  const goals = state.data.goals || [];

  $("#areasGrid").innerHTML = areas.map((area) => {
    const inArea = goals.filter((g) => g.area === area);
    const achieved = inArea.filter((g) => g.status.includes("Achieved")).length;
    const p = pct(achieved, inArea.length);
    return `
      <div class="area-card">
        <div class="area-title">${escapeHtml(area)}</div>
        <div class="card-sub">${achieved} / ${inArea.length} goals achieved</div>
        <div class="area-bar"><div class="area-bar-fill" style="width:${p}%"></div></div>
        <div class="kpi-meta">${p}% complete</div>
      </div>
    `;
  }).join("");

  $("#goalsGrid").innerHTML = goals.map((g) => {
    const stepsDone = g.steps.filter((s) => s.done).length;
    const stepPct = pct(stepsDone, g.steps.length);
    const cls = g.status.includes("Achieved") ? "achieved" : g.status.includes("Progress") ? "progress" : "";
    const stepsHtml = g.steps.map((s) => `
      <div class="task-item">
        <button class="task-check ${s.done ? "done" : ""}" onclick="toggleGoalStep('${g.id}','${s.id}')">✓</button>
        <span class="task-title ${s.done ? "done" : ""}">${escapeHtml(s.text)}</span>
      </div>
    `).join("");

    return `
      <div class="goal-card">
        <div class="goal-top">
          <div>
            <div class="goal-title">${escapeHtml(g.title)}</div>
            <div class="goal-area">${escapeHtml(g.area)}</div>
          </div>
          <button class="status-btn ${cls}" onclick="cycleGoalStatus('${g.id}')">${escapeHtml(g.status)}</button>
        </div>
        <div class="goal-meta">
          <span class="reward-tag">🏆 Reward: ${escapeHtml(g.reward || "None")}</span>
          <span>⏳ Deadline: ${escapeHtml(g.deadline || "TBD")}</span>
        </div>
        <div class="area-bar"><div class="area-bar-fill" style="width:${stepPct}%"></div></div>
        <div class="kpi-meta">${stepsDone} / ${g.steps.length} steps (${stepPct}%)</div>
        <div class="goal-steps">
          ${stepsHtml}
          <div class="step-add-row">
            <input class="input" id="step-in-${g.id}" placeholder="Add action step..." />
            <button class="btn btn-ghost btn-sm" onclick="addGoalStep('${g.id}')">+ Step</button>
          </div>
        </div>
      </div>
    `;
  }).join("");
}

/* ==================== INTERACTIVE ACTIONS ==================== */
window.toggleHabit = async (monthId, habitId, dayIndex) => {
  const res = await api("/api/habit/toggle", "POST", { month_id: monthId, habit_id: habitId, day_index: dayIndex });
  state.data = res.data;
  renderAll();
};

window.deleteHabit = async (monthId, habitId) => {
  if (!confirm("Delete this habit from the month?")) return;
  const res = await api("/api/habit/delete", "POST", { month_id: monthId, habit_id: habitId });
  state.data = res.data;
  showToast("Habit removed");
  renderAll();
};

window.toggleTask = async (monthId, date, taskId) => {
  const res = await api("/api/task/toggle", "POST", { month_id: monthId, date, task_id: taskId });
  state.data = res.data;
  renderAll();
};

window.deleteTask = async (monthId, date, taskId) => {
  const res = await api("/api/task/delete", "POST", { month_id: monthId, date, task_id: taskId });
  state.data = res.data;
  showToast("Task deleted");
  renderAll();
};

window.toggleGoalStep = async (goalId, stepId) => {
  const res = await api("/api/goal/update", "POST", { goal_id: goalId, toggle_step_id: stepId });
  state.data = res.data;
  renderAll();
};

window.addGoalStep = async (goalId) => {
  const input = $(`#step-in-${goalId}`);
  const text = input.value.trim();
  if (!text) return;
  const res = await api("/api/goal/update", "POST", { goal_id: goalId, add_step_text: text });
  state.data = res.data;
  showToast("Step added");
  renderAll();
};

window.cycleGoalStatus = async (goalId) => {
  const order = ["✕ Not Started", "○ In Progress", "✓ Achieved"];
  const g = state.data.goals.find((x) => x.id === goalId);
  const idx = order.indexOf(g.status);
  const next = order[(idx + 1) % order.length];
  const res = await api("/api/goal/update", "POST", { goal_id: goalId, status: next });
  state.data = res.data;
  showToast(`Goal marked: ${next}`);
  renderAll();
};

/* ==================== MODALS ==================== */
function openModal(title, html) {
  $("#modalTitle").textContent = title;
  $("#modalBody").innerHTML = html;
  $("#modalBackdrop").classList.add("open");
}
function closeModal() {
  $("#modalBackdrop").classList.remove("open");
}

function showAddHabitModal() {
  openModal("Add New Habit", `
    <div class="form-group">
      <label>Habit Name</label>
      <input class="input" id="newHabitName" placeholder="e.g. 45-min Deep Work" />
    </div>
    <div class="form-group">
      <label>Monthly Target (Days)</label>
      <input class="input" id="newHabitGoal" type="number" min="1" max="31" value="30" />
    </div>
    <button class="btn btn-primary" id="submitHabitBtn">Lock In Habit</button>
  `);
  $("#submitHabitBtn").onclick = async () => {
    const name = $("#newHabitName").value.trim();
    const goal = parseInt($("#newHabitGoal").value, 10) || 30;
    if (!name) return;
    const res = await api("/api/habit/add", "POST", { month_id: state.selectedMonthId, name, goal });
    state.data = res.data;
    closeModal();
    showToast("Habit added!");
    renderAll();
  };
}

function showAddTaskModal() {
  const m = state.data.months.find((x) => x.id === state.selectedMonthId);
  const defaultDate = `${m.year}-${String(m.month).padStart(2, "0")}-01`;
  openModal("Schedule Daily Task", `
    <div class="form-group">
      <label>Date</label>
      <input class="input" id="newTaskDate" type="date" value="${defaultDate}" />
    </div>
    <div class="form-group">
      <label>Task Title</label>
      <input class="input" id="newTaskTitle" placeholder="e.g. Complete Playwright Module 3" />
    </div>
    <button class="btn btn-primary" id="submitTaskBtn">Add Task</button>
  `);
  $("#submitTaskBtn").onclick = async () => {
    const date = $("#newTaskDate").value;
    const title = $("#newTaskTitle").value.trim();
    if (!date || !title) return;
    const res = await api("/api/task/add", "POST", { month_id: state.selectedMonthId, date, title });
    state.data = res.data;
    closeModal();
    showToast("Task scheduled!");
    renderAll();
  };
}

function showAddGoalModal() {
  const opts = (state.data.areas_of_life || []).map((a) => `<option value="${escapeHtml(a)}">${escapeHtml(a)}</option>`).join("");
  openModal("Create New Goal", `
    <div class="form-group"><label>Goal Title</label><input class="input" id="newGoalTitle" placeholder="e.g. CRACK SENIOR AI QA ROLE" /></div>
    <div class="form-group"><label>Area of Life</label><select class="input" id="newGoalArea">${opts}</select></div>
    <div class="form-group"><label>Reward</label><input class="input" id="newGoalReward" placeholder="e.g. Weekend trip" /></div>
    <div class="form-group"><label>Deadline</label><input class="input" id="newGoalDeadline" type="date" value="2026-12-31" /></div>
    <div class="form-group"><label>Action Steps (one per line)</label><textarea class="input" id="newGoalSteps" rows="3" placeholder="Step 1&#10;Step 2"></textarea></div>
    <button class="btn btn-primary" id="submitGoalBtn">Launch Goal</button>
  `);
  $("#submitGoalBtn").onclick = async () => {
    const title = $("#newGoalTitle").value.trim();
    if (!title) return;
    const res = await api("/api/goal/add", "POST", {
      title,
      area: $("#newGoalArea").value,
      reward: $("#newGoalReward").value.trim(),
      deadline: $("#newGoalDeadline").value,
      steps: $("#newGoalSteps").value.split("\n"),
    });
    state.data = res.data;
    closeModal();
    showToast("Goal launched!");
    renderAll();
  };
}

function showSyncModal() {
  openModal("Optional Excel Sync & Local Backup", `
    <p class="card-sub" style="margin-bottom:14px">
      Your edits are stored locally in <code>data/planner_data.json</code>. The original <code>.xlsx</code> file is never modified.
    </p>
    <div style="display:flex;flex-direction:column;gap:10px">
      <button class="btn btn-primary" id="btnMergeExcel">⟳ Merge New Items from Excel (Keep Local Edits)</button>
      <button class="btn btn-ghost" id="btnExportJson">⬇ Download Local JSON Backup</button>
      <button class="btn btn-ghost" style="border-color:var(--crimson);color:var(--crimson)" id="btnResetExcel">⚠ Reset All Data from Excel</button>
    </div>
  `);
  $("#btnMergeExcel").onclick = async () => {
    const res = await api("/api/sync/excel", "POST", { mode: "merge" });
    state.data = res.data;
    closeModal();
    showToast("Merged new items from Excel");
    renderAll();
  };
  $("#btnResetExcel").onclick = async () => {
    if (!confirm("Reset all local changes back to the Excel snapshot?")) return;
    const res = await api("/api/sync/excel", "POST", { mode: "reset" });
    state.data = res.data;
    closeModal();
    showToast("Reset complete");
    renderAll();
  };
  $("#btnExportJson").onclick = () => {
    const blob = new Blob([JSON.stringify(state.data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `planner_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    showToast("Backup downloaded");
  };
}

function escapeHtml(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/* ==================== ROUTING & INIT ==================== */
function switchView(view) {
  state.activeView = view;
  $$(".nav-tab").forEach((t) => t.classList.toggle("active", t.dataset.view === view));
  $$(".view").forEach((v) => v.classList.toggle("active", v.id === `view-${view}`));
  renderAll();
}

function renderAll() {
  if (!state.data) return;
  if (state.activeView === "yearly") renderYearly();
  if (state.activeView === "monthly") renderMonthly();
  if (state.activeView === "goals") renderGoals();
}

async function init() {
  $$(".nav-tab").forEach((t) => (t.onclick = () => switchView(t.dataset.view)));

  $$("#yearFilterGroup .toggle-btn").forEach((b) => {
    b.onclick = () => {
      $$("#yearFilterGroup .toggle-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.yearRange = b.dataset.range;
      renderYearly();
    };
  });

  $$("#monthlyModeGroup .toggle-btn").forEach((b) => {
    b.onclick = () => {
      $$("#monthlyModeGroup .toggle-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.monthlyMode = b.dataset.mode;
      renderMonthly();
    };
  });

  $$("#weekFilterGroup .toggle-btn").forEach((b) => {
    b.onclick = () => {
      $$("#weekFilterGroup .toggle-btn").forEach((x) => x.classList.remove("active"));
      b.classList.add("active");
      state.weekFilter = b.dataset.week;
      renderMonthly();
    };
  });

  $("#btnAddHabit").onclick = showAddHabitModal;
  $("#btnAddTask").onclick = showAddTaskModal;
  $("#btnAddGoal").onclick = showAddGoalModal;
  $("#btnSyncModal").onclick = showSyncModal;
  $("#modalClose").onclick = closeModal;
  $("#modalBackdrop").onclick = (e) => {
    if (e.target.id === "modalBackdrop") closeModal();
  };

  state.data = await api("/api/data");
  renderAll();
}

init().catch((err) => {
  console.error(err);
  showToast("Failed to load planner data");
});

