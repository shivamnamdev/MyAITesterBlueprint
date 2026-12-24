/* Editing a habit's name and monthly goal. SOP: architecture/15_edit_habit_and_tablets.md */
(() => {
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
