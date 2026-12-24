/* Editing habits (name, monthly goal) and task titles. SOP: architecture/15_edit_habit_and_tablets.md */
(() => {
  /* kind: "task" (key = date), "weekly_task" (key = week) or "monthly_task" */
  window.editTask = (kind, mid, tid, key) => {
    const m = (state.data.months || []).find((x) => x.id === mid) || {};
    const list = kind === "task" ? (m.tasks_by_date || {})[key] : kind === "weekly_task" ? (m.weekly_tasks || {})[key] : m.monthly_tasks;
    const t = (list || []).find((x) => x.id === tid);
    if (!t) return;
    openModal("Edit task", `
      <form id="teForm">
        <div class="form-group"><label for="teTitle">Task</label><input class="input" id="teTitle" maxlength="300" required /></div>
        <button class="btn-sort" id="teSave" type="submit">Save</button>
      </form>`);
    $("#teTitle").value = t.title;
    $("#teTitle").focus();
    $("#teForm").onsubmit = async (e) => {
      e.preventDefault();
      const title = $("#teTitle").value.trim();
      if (!title) return;
      $("#teSave").disabled = true;
      try {
        const res = await api(`/api/${kind}/update`, "POST", { month_id: mid, task_id: tid, date: key, week_key: key, title });
        state.data = res.data;
        closeModal();
        renderAll();
        showToast("Saved");
      } catch (err) {
        $("#teSave").disabled = false;
        showToast(err.message);
      }
    };
  };

  window.editHabit = (mid, hid) => {
    const m = (state.data.months || []).find((x) => x.id === mid), h = m && m.habits.find((x) => x.id === hid);
    if (!h) return;
    const days = m.days_in_month;
    openModal("Edit habit", `
      <form id="heForm">
        <div class="form-group"><label for="heName">Name</label><input class="input" id="heName" maxlength="120" required /></div>
        <div class="form-group"><label for="heGoal">Days to do it in ${escapeHtml(m.label)}</label>
          <input class="input" id="heGoal" type="number" inputmode="numeric" min="1" max="${days}" placeholder="Every day (${days})" />
          <small class="bento-sub">Leave blank for every day. Other months keep their own number.</small></div>
        <label class="he-all"><input type="checkbox" id="heAll" checked /> Rename it in every month (keeps your streak)</label>
        <button class="btn-sort" id="heSave" type="submit">Save</button>
      </form>`);
    $("#heName").value = h.name;
    $("#heGoal").value = h.goal >= days ? "" : h.goal;
    $("#heForm").onsubmit = async (e) => {
      e.preventDefault();
      const name = $("#heName").value.trim();
      if (!name) return;
      $("#heSave").disabled = true;
      try {
        const res = await api("/api/habit/update", "POST", { month_id: mid, habit_id: hid, name, goal: $("#heGoal").value, all_months: $("#heAll").checked });
        state.data = res.data;
        closeModal();
        renderAll();
        showToast("Saved");
      } catch (err) {
        $("#heSave").disabled = false;
        showToast(err.message);
      }
    };
  };
})();
