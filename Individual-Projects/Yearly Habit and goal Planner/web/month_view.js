/* Month view: calendar + habit matrix panels with the sliding tabs. SOP: architecture/07_month_view.md */
(function () {
  const L = window.MonthLogic;
  const parts = (month) => { const [y, m] = month.id.split("-").map(Number); return { y, m }; };

  function taskRow(month, dKey, t) {
    return `
      <div class="cal-task" draggable="true" data-tid="${t.id}" data-date="${dKey}" data-mid="${month.id}">
        <button class="circle-chk ${t.done ? "done" : ""}" type="button" aria-label="Toggle" onclick="toggleTask('${month.id}','${dKey}','${t.id}')">✓</button>
        <span class="row-title ${t.done ? "done" : ""}">${escapeHtml(t.title)}</span>
        <span class="cal-acts"><button class="habit-edit" type="button" aria-label="Edit task" title="Edit" onclick="editTask('task','${month.id}','${t.id}','${dKey}')">✎</button><button class="rm-btn" type="button" aria-label="Remove" title="Remove" onclick="removeTask('${month.id}','${dKey}','${t.id}')">×</button></span>
      </div>`;
  }

  window.renderMonthCalendar = function (month) {
    const { y, m } = parts(month);
    const tbd = month.tasks_by_date || {};
    const prefix = `${month.id}-`;
    const today = todayIso();

    $("#monthCalTitle").textContent = `${month.label.toUpperCase()} — DAILY TASKS CALENDAR`;
    $("#monthCalWeekdays").innerHTML = L.SHORT.map((d, i) => `<div class="${i >= 5 ? "wk-end" : ""}">${d.toUpperCase()}</div>`).join("");

    let inMonthTasks = 0;
    $("#monthCalGrid").innerHTML = L.calendarWeeks(y, m).flat().map((day, col) => {
      if (day === null) return `<div class="cal-tile cal-blank" aria-hidden="true"></div>`;
      const dKey = `${prefix}${String(day).padStart(2, "0")}`;
      const list = tbd[dKey] || [];
      inMonthTasks += list.length;
      const done = list.filter((t) => t.done).length;
      const cls = ["cal-tile", col >= 5 ? "wk-end" : "", dKey === today ? "is-today" : ""].join(" ");
      return `
        <div class="${cls}" data-date="${dKey}">
          <div class="cal-tile-head"><span class="cal-num">${day}</span><span class="cal-count">${list.length ? `${done}/${list.length}` : ""}</span><button class="cal-add" type="button" aria-label="Add a task on ${dKey}" title="Add a task" onclick="openCalAdd('${month.id}','${dKey}',this)">+</button></div>
          <div class="cal-tile-body">${list.map((t) => taskRow(month, dKey, t)).join("")}</div>
        </div>`;
    }).join("");
    $("#monthCalLabel").textContent = `${inMonthTasks} task${inMonthTasks === 1 ? "" : "s"} this month`;

    const outside = Object.entries(tbd).filter(([k, v]) => !k.startsWith(prefix) && v.length);
    const outCount = outside.reduce((a, [, v]) => a + v.length, 0);
    $("#monthCalOutside").innerHTML = outside.length ? `
      <details class="cal-outside">
        <summary>${outCount} task${outCount === 1 ? "" : "s"} in this sheet ${outCount === 1 ? "is" : "are"} dated outside ${escapeHtml(month.label)}</summary>
        ${outside.map(([dKey, list]) => `
          <div class="cal-outside-day"><strong>${escapeHtml(dKey)}</strong>${list.map((t) => taskRow(month, dKey, t)).join("")}</div>`).join("")}
      </details>` : "";
  };

  /* Drag a task onto another day. The server keeps the task's done state. SOP 07 */
  let dragging = null;
  const clearOver = () => document.querySelectorAll(".cal-tile.drop-over").forEach((t) => t.classList.remove("drop-over"));
  document.addEventListener("dragstart", (e) => {
    const row = e.target.closest && e.target.closest(".cal-task[data-tid]");
    if (!row) return;
    dragging = { mid: row.dataset.mid, date: row.dataset.date, tid: row.dataset.tid };
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", row.textContent.trim());
    row.classList.add("dragging");
  });
  document.addEventListener("dragend", () => { dragging = null; clearOver(); document.querySelectorAll(".cal-task.dragging").forEach((r) => r.classList.remove("dragging")); });
  document.addEventListener("dragover", (e) => {
    const tile = dragging && e.target.closest && e.target.closest(".cal-tile[data-date]");
    clearOver();
    if (!tile || tile.dataset.date === dragging.date) return;
    e.preventDefault();
    tile.classList.add("drop-over");
  });
  document.addEventListener("drop", async (e) => {
    const tile = dragging && e.target.closest && e.target.closest(".cal-tile[data-date]");
    if (!tile) return;
    e.preventDefault();
    const d = dragging; dragging = null; clearOver();
    if (tile.dataset.date === d.date) return;
    try {
      const res = await api("/api/task/move", "POST", { month_id: d.mid, date: d.date, task_id: d.tid, to_date: tile.dataset.date });
      state.data = res.data;
      renderAll();
      showToast(`Moved to ${tile.dataset.date.slice(5).replace("-", "/")}`);
    } catch (err) { showToast(err.message || "Could not move that task"); }
  });

  window.openCalAdd = function (monthId, dKey, btn) {
    const tile = btn.closest(".cal-tile");
    if (tile.querySelector(".cal-add-input")) { tile.querySelector(".cal-add-input").focus(); return; }
    const input = document.createElement("input");
    input.className = "plan-inline-add cal-add-input";
    input.placeholder = "New task, Enter to add";
    input.setAttribute("aria-label", `New task for ${dKey}`);
    tile.querySelector(".cal-tile-body").prepend(input);
    input.focus();
    input.onkeydown = async (e) => {
      if (e.key === "Escape") { input.remove(); return; }
      if (e.key !== "Enter") return;
      const title = input.value.trim();
      if (!title) return;
      input.disabled = true;
      try {
        const res = await api("/api/task/add", "POST", { month_id: monthId, date: dKey, title });
        state.data = res.data;
        renderAll();
      } catch (err) {
        input.disabled = false;
        showToast(err.message);
      }
    };
  };

  window.renderMonthMatrix = function (month) {
    const { y, m } = parts(month);
    const n = month.days_in_month;
    $("#matrixTitle").textContent = `${month.label.toUpperCase()} — DAY HABIT MATRIX`;
    const groups = L.weekGroups(n);
    const weekRow = groups.map((g) => `<th class="wk-group" colspan="${g.end - g.start + 1}">WEEK ${g.n}</th>`).join("");
    const letterRow = Array.from({ length: n }, (_, i) => {
      const d = i + 1, idx = L.weekdayIndex(y, m, d);
      return `<th class="wd ${idx >= 5 ? "wk-end" : ""}" title="${L.WEEKDAYS[idx]}">${L.LETTERS[idx]}</th>`;
    }).join("");
    const numRow = Array.from({ length: n }, (_, i) => {
      const idx = L.weekdayIndex(y, m, i + 1);
      return `<th class="${idx >= 5 ? "wk-end" : ""}" title="${L.WEEKDAYS[idx]}">${i + 1}</th>`;
    }).join("");
    const rows = (month.habits || []).map((h) => {
      const done = h.days.reduce((a, b) => a + b, 0);
      const rate = pct(done, h.goal);
      return `
        <tr>
          <td class="col-habit"><span class="rm-wrap"><span class="rm-name">${escapeHtml(h.name)}</span><button class="habit-edit" type="button" aria-label="Edit habit" title="Edit name and goal" onclick="editHabit('${month.id}','${h.id}')">✎</button><button class="rm-btn" type="button" aria-label="Remove" title="Remove" onclick="removeHabit('${month.id}','${h.id}')">×</button></span></td>
          ${h.days.map((v, dIdx) => `<td><button class="day-cell ${v === 1 ? "done" : ""}" type="button" onclick="toggleHabit('${month.id}','${h.id}',${dIdx})">✓</button></td>`).join("")}
          <td><strong>${done}/${h.goal}</strong></td>
          <td class="col-rate"><span class="rate-bar ${L.band(rate)}" title="${rate}% of goal"><i style="width:${Math.min(100, rate)}%"></i></span><strong>${rate}%</strong></td>
        </tr>`;
    }).join("");
    const empty = (month.habits || []).length ? "" : `<tr><td class="col-habit" colspan="${n + 3}" style="padding:22px 12px">
        <b>No habits yet.</b> <span class="bento-sub">Add the habits you want to track this month.</span>
        <button class="btn-sort" type="button" style="margin-left:10px" onclick="showAddHabitModal()">+ Add Habit</button></td></tr>`;
    const prog = L.dailyProgress(month.habits || [], n);
    const today = todayIso();
    $("#dailyProgress").innerHTML = `<div class="dp-title">DAILY PERCENTAGE PROGRESS</div><div class="dp-bars" style="--n:${n}">${prog.map((p) => {
      const dKey = `${month.id}-${String(p.day).padStart(2, "0")}`;
      if (dKey > today) return `<div class="dp-col is-future" title="Day ${p.day} · not reached yet"><span class="dp-pct">–</span></div>`;
      return `<div class="dp-col ${dKey === today ? "is-today" : ""}" title="Day ${p.day} · ${p.done}/${p.total} habits · ${p.pct}%"><span class="dp-bar ${L.band(p.pct)}" style="height:${p.pct}%"></span><span class="dp-pct">${p.pct}%</span></div>`;
    }).join("")}</div>`;
    $("#habitMatrix").innerHTML = `<thead>
      <tr><th class="col-habit" rowspan="3">HABIT</th>${weekRow}<th rowspan="3">GOAL</th><th rowspan="3" class="col-rate">%</th></tr>
      <tr>${letterRow}</tr><tr>${numRow}</tr></thead><tbody>${rows}${empty}</tbody>`;
  };

  /* ---- sliding tabs ---- */
  const SUBS = ["calendar", "matrix"];
  const panels = { calendar: "#panelCalendar", matrix: "#panelMatrix" };

  function syncHeight() {
    const vp = $("#monthSlider"), p = $(panels[state.monthSub]);
    if (vp && p) vp.style.height = p.offsetHeight + "px";
  }

  window.setMonthSub = function (sub, focus) {
    if (!SUBS.includes(sub)) sub = "calendar";
    state.monthSub = sub;
    const i = SUBS.indexOf(sub);
    $("#monthSliderTrack").style.transform = `translateX(${-50 * i}%)`;
    $("#monthTabSlider").style.transform = `translateX(${100 * i}%)`;
    SUBS.forEach((s) => {
      const on = s === sub;
      const tab = $(`#monthTabs [data-sub="${s}"]`), panel = $(panels[s]);
      tab.classList.toggle("active", on);
      tab.setAttribute("aria-selected", on ? "true" : "false");
      tab.tabIndex = on ? 0 : -1;
      panel.toggleAttribute("inert", !on);
      panel.setAttribute("aria-hidden", on ? "false" : "true");
    });
    syncHeight();
    if (focus) $(`#monthTabs [data-sub="${sub}"]`).focus();
  };

  function init() {
    $("#monthTabs").addEventListener("click", (e) => {
      const b = e.target.closest("[data-sub]");
      if (b) setMonthSub(b.dataset.sub, false);
    });
    $("#monthTabs").addEventListener("keydown", (e) => {
      const i = SUBS.indexOf(state.monthSub);
      const to = { ArrowRight: (i + 1) % 2, ArrowLeft: (i + 1) % 2, Home: 0, End: 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault();
      setMonthSub(SUBS[to], true);
    });
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(syncHeight);
      Object.values(panels).forEach((s) => ro.observe($(s)));
    }
    window.addEventListener("resize", syncHeight);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
