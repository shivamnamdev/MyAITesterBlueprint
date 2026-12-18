/* Start a new month. SOP: architecture/05_start_new_month.md */
(() => {
  const idOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  const labelOf = (id) => new Date(+id.slice(0, 4), +id.slice(5) - 1, 1).toLocaleString("en-US", { month: "short", year: "numeric" });
  const exists = (id) => (state.data.months || []).some((m) => m.id === id);

  function offered() {
    const now = new Date();
    const cur = idOf(now), next = idOf(new Date(now.getFullYear(), now.getMonth() + 1, 1));
    if (!exists(cur)) return cur;
    return exists(next) ? null : next;
  }

  function open(id) {
    const source = (state.data.months || []).filter((m) => m.id < id).sort((a, b) => a.id.localeCompare(b.id)).pop();
    if (!source) {  // nothing earlier to carry over: the month starts empty and habits are added afterwards (SOP 05)
      openModal(`Start ${labelOf(id)}`, `
        <p class="nm-note">There is no earlier month to copy from, so ${labelOf(id)} starts empty. Add your own habits and tasks once it is ready.</p>
        <button class="btn-sort nm-go" id="nmGo">Start ${labelOf(id)}</button>`);
      $("#nmGo").onclick = async () => {
        $("#nmGo").disabled = true;
        try {
          const res = await api("/api/month/start", "POST", { month_id: id });
          state.data = res.data;
          state.selectedMonthId = id;
          closeModal();
          renderAll();
          showToast(`${labelOf(id)} is ready. Add your first habit with + Add Habit.`);
        } catch (err) {
          $("#nmGo").disabled = false;
          showToast(err.message);
        }
      };
      return;
    }
    const openItems = (source.monthly_tasks || []).filter((t) => !t.done).length;
    openModal(`Start ${labelOf(id)}`, `
      <p class="nm-note">Pick the habits to bring over from ${escapeHtml(source.label)}. They start with no ticks, and ${escapeHtml(source.label)} stays as it is.</p>
      <label class="nm-row nm-all"><input type="checkbox" id="nmAll" checked /> <b>All habits</b><span id="nmCount"></span></label>
      <div class="nm-list">
        ${source.habits.map((h) => `<label class="nm-row"><input type="checkbox" class="nm-habit" value="${escapeHtml(h.id)}" checked /> ${escapeHtml(h.name)}</label>`).join("")}
      </div>
      ${openItems ? `<label class="nm-row nm-carry"><input type="checkbox" id="nmCarry" checked /> Also bring the ${openItems} unfinished item${openItems === 1 ? "" : "s"} from The List</label>` : ""}
      <button class="btn-sort nm-go" id="nmGo">Start ${labelOf(id)}</button>
    `);
    const boxes = $$(".nm-habit");
    const sync = () => {
      const n = boxes.filter((b) => b.checked).length;
      $("#nmCount").textContent = `${n} of ${boxes.length}`;
      $("#nmAll").checked = n === boxes.length;
      $("#nmAll").indeterminate = n > 0 && n < boxes.length;
    };
    $("#nmAll").onchange = (e) => { boxes.forEach((b) => (b.checked = e.target.checked)); sync(); };
    boxes.forEach((b) => (b.onchange = sync));
    sync();
    $("#nmGo").onclick = async () => {
      $("#nmGo").disabled = true;
      try {
        const res = await api("/api/month/start", "POST", {
          month_id: id,
          habit_ids: boxes.filter((b) => b.checked).map((b) => b.value),
          carry_list: $("#nmCarry")?.checked ?? false,
        });
        state.data = res.data;
        state.selectedMonthId = id;
        closeModal();
        renderAll();
        showToast(`${labelOf(id)} is ready`);
      } catch (err) {
        $("#nmGo").disabled = false;
        showToast(err.message);
      }
    };
  }

  function openAddMonth() {
    openModal("Add a month", `
      <p class="nm-note">Pick any month to add, for example to back-fill an earlier one. Months that already exist are not changed.</p>
      <div class="form-group"><label for="nmPick">Month</label>
        <input class="input" id="nmPick" type="month" min="2020-01" max="2035-12" placeholder="YYYY-MM" value="${idOf(new Date())}" /></div>
      <div class="auth-msg" id="nmPickMsg" role="alert"></div>
      <button class="btn-sort nm-go" id="nmPickGo">Continue</button>`);
    $("#nmPickGo").onclick = () => {
      const v = $("#nmPick").value.trim();
      if (!/^20(2\d|3[0-5])-(0[1-9]|1[0-2])$/.test(v)) { $("#nmPickMsg").textContent = "Enter a month between 2020-01 and 2035-12."; return; }
      if (exists(v)) { state.selectedMonthId = v; closeModal(); renderAll(); showToast(`${labelOf(v)} already exists, opened it.`); return; }
      closeModal();
      open(v);
    };
  }
  window.openAddMonth = openAddMonth;
  window.openStartOffered = () => { const id = offered(); id ? open(id) : openAddMonth(); };

  window.renderNewMonthEntries = () => {
    const id = offered();
    ["#weekMonthPills", "#monthPills"].forEach((sel) => {
      const bar = $(sel);
      bar.querySelectorAll(".nm-pill").forEach((p) => p.remove());
      if (id) {
        const b = document.createElement("button");
        b.className = "month-pill nm-pill";
        b.textContent = `+ Start ${labelOf(id)}`;
        b.onclick = () => open(id);
        bar.appendChild(b);
      }
      const add = document.createElement("button");
      add.className = "month-pill nm-pill nm-add";
      add.textContent = "+ Add month";
      add.onclick = openAddMonth;
      bar.appendChild(add);
    });

    const banner = $("#todayNewMonth");
    const now = new Date();
    const left = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
    const missing = id === idOf(now);
    banner.hidden = !id || !(missing || left <= 15);
    if (banner.hidden) return;
    banner.innerHTML = `
      <span>${missing ? `<b>${labelOf(id)} isn't set up yet.</b> Start it to track habits today.` : `<b>${labelOf(id)} is coming up.</b> Set it up now and it'll be waiting on the 1st.`}</span>
      <button type="button">Start ${labelOf(id)} →</button>`;
    banner.querySelector("button").onclick = () => open(id);
  };
})();
