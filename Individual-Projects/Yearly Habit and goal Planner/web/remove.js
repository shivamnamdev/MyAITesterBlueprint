/* Removing things. SOP: architecture/06_removing_items.md */
(() => {
  const gone = async (url, body) => {
    const res = await api(url, "POST", body);   // failures surface through the unhandledrejection toast
    state.data = res.data;
    renderAll();
    showToast("Removed");
  };

  function confirmRemove(title, html, run) {
    openModal(title, `
      <div class="confirm-text">${html}</div>
      <div class="confirm-actions">
        <button class="pill-act" type="button" id="rmCancel">Cancel</button>
        <button class="btn-danger" type="button" id="rmGo">Remove</button>
      </div>`);
    $("#rmCancel").onclick = closeModal;
    $("#rmGo").onclick = async () => {
      $("#rmGo").disabled = true;
      try { await run(); } finally { closeModal(); }
    };
    $("#rmCancel").focus();
  }

  const findMonth = (id) => (state.data.months || []).find((m) => m.id === id);

  window.removeTask = (mid, date, tid) => gone("/api/task/delete", { month_id: mid, date, task_id: tid });
  window.removeWeeklyTask = (mid, wk, tid) => gone("/api/weekly_task/delete", { month_id: mid, week_key: wk, task_id: tid });
  window.removeMonthlyTask = (mid, tid) => gone("/api/monthly_task/delete", { month_id: mid, task_id: tid });
  window.removeGoalStep = (gid, sid) => gone("/api/goal/update", { goal_id: gid, remove_step_id: sid });

  window.removeHabit = (mid, hid) => {
    const m = findMonth(mid), h = m && m.habits.find((x) => x.id === hid);
    if (!h) return;
    const ticks = h.days.reduce((a, b) => a + b, 0);
    confirmRemove("Remove habit?", `
      <b>${escapeHtml(h.name)}</b> will be removed from ${escapeHtml(m.label)}${ticks ? `, along with its ${ticks} tick${ticks === 1 ? "" : "s"}` : ""}.
      <small>Other months keep this habit. It won't come back when you merge from Excel.</small>`,
      () => gone("/api/habit/delete", { month_id: mid, habit_id: hid }));
  };

  window.removeGoal = (gid) => {
    const g = (state.data.goals || []).find((x) => x.id === gid);
    if (!g) return;
    const n = (g.steps || []).length;
    confirmRemove("Remove goal?", `
      <b>${escapeHtml(g.title)}</b>${n ? ` and its ${n} step${n === 1 ? "" : "s"}` : ""} will be removed.
      <small>It won't come back when you merge from Excel.</small>`,
      () => gone("/api/goal/delete", { goal_id: gid, today: todayIso() }));
  };

  window.removeQuest = (qid) => {
    const q = (state.data.side_quests || []).find((x) => x.id === qid);
    if (!q) return;
    const n = (q.completed_dates || []).length;
    confirmRemove("Remove side quest?", `
      <b>${escapeHtml(q.title)}</b> will be removed${n ? `, along with its ${n} completion${n === 1 ? "" : "s"}` : ""}.`,
      () => gone("/api/quest/delete", { quest_id: qid }));
  };
})();
