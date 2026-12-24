/* Repeating actions in the goal editor: they become habits and tasks. SOP: architecture/18_goal_actions.md */
(() => {
  const esc = (s) => escapeHtml(String(s == null ? "" : s));
  const LABEL = { daily: "Daily habit", weekly: "Every week", monthly: "Every month", yearly: "Every year" };
  const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function progress(a) {
    const [year, month] = todayIso().split("-");
    const id = `${year}-${a.freq === "yearly" ? String(a.month).padStart(2, "0") : month}`;
    const m = (state.data.months || []).find((x) => x.id === id);
    if (!m) return a.freq === "yearly" ? "" : "starts when you start this month";
    const habit = m.habits.find((h) => h.action_id === a.id);
    if (habit) return `${habit.days.filter((d) => d === 1).length}/${habit.goal} days this month`;
    const tasks = [...(m.monthly_tasks || []), ...Object.values(m.weekly_tasks || {}).flat()].filter((t) => t.action_id === a.id);
    if (!tasks.length) return "not in this month";
    return `${tasks.filter((t) => t.done).length}/${tasks.length} done`;
  }

  const when = (a) => LABEL[a.freq] + (a.freq === "yearly" ? ` in ${MONTHS[a.month - 1]}` : "");

  window.goalActionsHtml = (g) => `<div class="gm-form"><label>Habits and tasks (they repeat)</label>
      ${(g.actions || []).map((a) => `<div class="gm-action">
        <div class="gm-inline"><input class="input" data-atitle="${esc(a.id)}" maxlength="120" aria-label="Action" value="${esc(a.title)}"/>
          ${a.freq === "daily" ? `<input class="input gm-days" type="number" min="1" max="31" data-adays="${esc(a.id)}" aria-label="Days a month" placeholder="All" value="${esc(a.days)}"/>` : ""}
          <button type="button" class="rm-btn" data-adel="${esc(a.id)}" aria-label="Remove">✕</button></div>
        <small class="bento-sub">${when(a)} · ${progress(a)}</small></div>`).join("")}
    </div>
    <form id="gaAdd" class="gm-form"><div class="gm-inline">
      <input class="input" id="gaTitle" maxlength="120" required placeholder="e.g. Walk 30 minutes"/>
      <select class="input" id="gaFreq" aria-label="How often">${Object.entries(LABEL).map(([v, l]) => `<option value="${v}">${l}</option>`).join("")}</select>
      <input class="input gm-days" type="number" min="1" max="31" id="gaDays" aria-label="Days a month" placeholder="Days/month"/>
      <select class="input" id="gaMonth" aria-label="Month" hidden>${MONTHS.map((m, i) => `<option value="${i + 1}">${m}</option>`).join("")}</select>
      <button class="btn-sort" type="submit">Add</button></div></form>`;

  window.bindGoalActions = (g, reopen) => {
    const run = async (body) => {
      const res = await api("/api/goal/action", "POST", { goal_id: g.id, today: todayIso(), ...body });
      state.data = res.data;
      renderAll();
    };
    $("#gaFreq").onchange = () => { $("#gaDays").hidden = $("#gaFreq").value !== "daily"; $("#gaMonth").hidden = $("#gaFreq").value !== "yearly"; };
    $("#gaAdd").onsubmit = async (e) => {
      e.preventDefault();
      const button = e.target.querySelector("[type=submit]");
      button.disabled = true;
      try {
        await run({ op: "add", title: $("#gaTitle").value, freq: $("#gaFreq").value, days: $("#gaDays").value, month: $("#gaMonth").value });
        showToast("Added to your planner");
        reopen();
      } finally { button.disabled = false; }
    };
    /* saved on leaving the box, without a redraw, so the next tap still lands */
    $$("#modalBody [data-atitle]").forEach((i) => (i.onchange = () => { if (i.value.trim()) run({ op: "update", action_id: i.dataset.atitle, title: i.value }); }));
    $$("#modalBody [data-adays]").forEach((i) => (i.onchange = () => run({ op: "update", action_id: i.dataset.adays, days: i.value })));
    $$("#modalBody [data-adel]").forEach((b) => (b.onclick = () => {
      const a = g.actions.find((x) => x.id === b.dataset.adel);
      openModal("Remove action", `<p>Stop <b>${esc(a.title)}</b>? Unticked habits and tasks from this month on are removed. Ticked ones are kept.</p>
        <div class="gm-inline"><button type="button" class="btn-sort" id="gaYes">Remove</button><button type="button" class="pill-act" id="gaNo">Cancel</button></div>`);
      $("#gaYes").onclick = async () => { await run({ op: "delete", action_id: a.id }); reopen(); };
      $("#gaNo").onclick = reopen;
    }));
  };
})();
