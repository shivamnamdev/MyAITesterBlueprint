/* The floating top bar (SOP 14d): sidebar, history, view settings, search, reload, link, new task, tabs. */
(() => {
  const VIEWS = [["today", "today", "☀", "Today"], ["week", "week", "▦", "Week"], ["matrix", "month", "▤", "Month"], ["year", "year", "◎", "Annual"], ["goals", "goals", "⚑", "Life"]];
  const PALETTES = [["orange", "Obsidian Orange", "#d08a58"], ["pink", "Neon Magenta", "#b9739c"], ["blue", "Electric Blue", "#c4a07a"], ["green", "Cyber Emerald", "#6fa486"], ["light", "Warm Paper Light", "#d9cec1"]];
  const slug = (v) => (VIEWS.find((x) => x[0] === v) || VIEWS[0])[1];
  const fromHash = () => (VIEWS.find((x) => `#${x[1]}` === location.hash) || [])[0];
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const btn = (id, label, icon, extra = "") => `<button type="button" class="sp-ico" data-do="${id}" title="${label}" aria-label="${label}" ${extra}>${icon}</button>`;

  // Icon and label apart, so the collapsed sidebar can keep just the icon.
  VIEWS.forEach(([view, , icon, label]) => {
    const tab = document.querySelector(`.nav-tab[data-view="${view}"]`);
    tab.innerHTML = `<i aria-hidden="true">${icon}</i><span>${label}</span>`;
    tab.title = label;
  });

  const dock = document.createElement("div");
  dock.className = "sp-dock";
  dock.setAttribute("role", "toolbar");
  dock.setAttribute("aria-label", "Planner toolbar");
  dock.innerHTML = `
    ${btn("side", "Collapse or expand the sidebar", svg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M9 5v14"/>'))}
    ${btn("back", "Back", svg('<path d="M15 5l-7 7 7 7"/>'), "disabled")}
    ${btn("forward", "Forward", svg('<path d="M9 5l7 7-7 7"/>'), "disabled")}
    <div class="sp-addr">
      <button type="button" class="sp-ico sp-aa" data-do="view" title="View settings" aria-label="View settings" aria-expanded="false">Aa</button>
      <button type="button" class="sp-url" data-do="search" title="Search tasks, habits and goals"></button>
      <input class="sp-find" placeholder="Search tasks, habits, goals" aria-label="Search tasks, habits and goals" hidden />
      ${btn("reload", "Reload your data", svg('<path d="M20 11a8 8 0 1 0-2 6M20 5v6h-6"/>'))}
    </div>
    ${btn("link", "Copy link to this tab", svg('<path d="M12 15V3m0 0L8 7m4-4l4 4M6 11H5v10h14V11h-1"/>'))}
    ${btn("new", "New task (N)", svg('<path d="M12 5v14M5 12h14"/>'))}
    ${btn("tabs", "All tabs", svg('<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 4H7a3 3 0 0 0-3 3v9"/>'), 'aria-expanded="false"')}
    <div class="sp-pop" hidden></div>`;
  document.body.appendChild(dock);

  const el = (s) => dock.querySelector(s);
  const pop = el(".sp-pop");
  const find = el(".sp-find");
  const url = el(".sp-url");
  const trail = [state.activeView];
  let at = 0;
  let open = null;
  let hits = [];
  let pick = 0;

  function address() {
    const lock = location.protocol === "https:" ? svg('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>') : "";
    url.innerHTML = `${lock}<span>${escapeHtml(location.host)}</span><small>/${slug(state.activeView)}</small>`;
    el('[data-do="back"]').disabled = at === 0;
    el('[data-do="forward"]').disabled = at === trail.length - 1;
  }

  function mark() {
    history.replaceState(null, "", `${location.pathname}${location.search}#${slug(state.activeView)}`);
    address();
  }

  let walking = false;
  const go = window.switchView;
  window.switchView = function (v) {
    const moved = v !== state.activeView;
    go.apply(this, arguments);
    if (moved && !walking) {
      trail.splice(at + 1, trail.length, v);
      at = trail.length - 1;
    }
    mark();
  };

  function step(by) {
    if (!trail[at + by]) return;
    at += by;
    walking = true;
    switchView(trail[at]);
    walking = false;
  }

  // Open the tab named in the address once the data is there.
  let wanted = fromHash();
  const render = window.renderAll;
  window.renderAll = function () {
    render.apply(this, arguments);
    if (!wanted || !state.data) return;
    const v = wanted;
    wanted = null;
    if (v === state.activeView) return;
    trail[at] = v; // where the visit began, not a step taken
    walking = true;
    switchView(v);
    walking = false;
  };
  window.addEventListener("hashchange", () => { const v = fromHash(); if (v && v !== state.activeView) switchView(v); });

  function show(name, html, side) {
    open = name;
    pop.innerHTML = html;
    pop.hidden = false;
    pop.style.left = side === "left" ? "110px" : side === "middle" ? "150px" : "";
    pop.style.right = side === "right" ? "0" : "";
    dock.querySelectorAll("[aria-expanded]").forEach((b) => b.setAttribute("aria-expanded", b.dataset.do === name));
  }

  function hide() {
    open = null;
    pop.hidden = true;
    find.hidden = true;
    find.value = "";
    url.hidden = false;
    dock.querySelectorAll("[aria-expanded]").forEach((b) => b.setAttribute("aria-expanded", "false"));
  }

  function viewSettings() {
    const theme = localStorage.getItem("nap_theme") || "orange";
    const curve = document.body.dataset.curve || "curved";
    show("view", `
      <div class="sp-head">COLOUR</div>
      ${PALETTES.map(([id, name, c]) => `<button type="button" class="sp-row ${id === theme ? "on" : ""}" data-theme-id="${id}"><span class="sp-swatch" style="background:${c}"></span><b>${name}</b>${id === theme ? "<em>✓</em>" : ""}</button>`).join("")}
      <div class="sp-head">CURVE</div>
      <div class="sp-curves">${["flat", "curved", "deep"].map((c) => `<button type="button" class="${c === curve ? "on" : ""}" data-curve-id="${c}">${c[0].toUpperCase()}${c.slice(1)}</button>`).join("")}</div>
      <button type="button" class="sp-row" data-do="settings"><b>All settings</b></button>`, "left");
  }

  function tabs() {
    show("tabs", VIEWS.map(([view, , icon, label], i) => `<button type="button" class="sp-row ${view === state.activeView ? "on" : ""}" data-go="${view}"><span>${icon}</span><b>${label}</b><small>⌥${i + 1}</small></button>`).join(""), "right");
  }

  // Everything searchable, from the data already on screen. Tasks nearest to today come first.
  function index() {
    const out = [];
    const d = state.data || {};
    const months = [...(d.months || [])].sort((a, b) => b.id.localeCompare(a.id));
    const inMonth = (m, view) => () => { state.selectedMonthId = m.id; switchView(view); renderAll(); };
    const seen = new Set();
    const away = (day) => Math.abs(Date.parse(day) - Date.parse(todayIso()));
    months.flatMap((m) => Object.entries(m.tasks_by_date || {}))
      .sort((a, b) => away(a[0]) - away(b[0]))
      .forEach(([day, list]) => list.forEach((t) => out.push({ text: t.title, kind: `Task · ${day}`, go: () => openDayDetail(day, "detail") })));
    months.forEach((m) => {
      Object.values(m.weekly_tasks || {}).flat().forEach((t) => out.push({ text: t.title, kind: `Week task · ${m.label || m.id}`, go: inMonth(m, "week") }));
      (m.monthly_tasks || []).forEach((t) => out.push({ text: t.title, kind: `Month task · ${m.label || m.id}`, go: inMonth(m, "matrix") }));
      (m.habits || []).forEach((h) => {
        if (seen.has(h.name)) return;
        seen.add(h.name);
        out.push({ text: h.name, kind: `Habit · ${m.label || m.id}`, go: inMonth(m, "matrix") });
      });
    });
    (d.goals || []).forEach((g) => out.push({ text: g.title, kind: "Goal", go: () => switchView("goals") }));
    return out;
  }

  let all = [];
  function results() {
    const q = find.value.trim().toLowerCase();
    hits = q ? all.filter((x) => String(x.text).toLowerCase().includes(q)).slice(0, 8) : [];
    pick = Math.min(pick, Math.max(hits.length - 1, 0));
    if (!q) { pop.hidden = true; return; }
    show("search", hits.length
      ? hits.map((x, i) => `<button type="button" class="sp-row ${i === pick ? "on" : ""}" data-hit="${i}"><b>${escapeHtml(x.text)}</b><small>${escapeHtml(x.kind)}</small></button>`).join("")
      : `<div class="sp-head">NOTHING FOUND</div>`, "middle");
  }

  function search() {
    hide();
    all = index();
    pick = 0;
    url.hidden = true;
    find.hidden = false;
    find.focus();
  }

  function choose(i) {
    const hit = hits[i];
    if (!hit) return;
    hide();
    find.blur();
    hit.go();
  }

  find.addEventListener("input", () => { pick = 0; results(); });
  find.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); choose(pick); }
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && hits.length) {
      e.preventDefault();
      pick = (pick + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % hits.length;
      results();
    }
  });

  function newTask() {
    openModal("New task", `
      <div class="form-group"><label>Task</label><input class="input" id="dockTaskTitle" placeholder="e.g. 5pm Call the bank"/></div>
      <div class="form-group"><label>Day</label><input class="input" id="dockTaskDate" type="date" value="${todayIso()}"/></div>
      <button class="btn-sort" id="dockTaskSave">Add task</button>`);
    const save = async () => {
      const title = $("#dockTaskTitle").value.trim();
      const date = $("#dockTaskDate").value;
      if (!title || !date) return showToast("Give the task a name and a day");
      const month = date.slice(0, 7);
      if (!(state.data.months || []).some((m) => m.id === month)) return showToast("That month has no sheet yet");
      $("#dockTaskSave").disabled = true;
      try {
        await act("/api/task/add", { month_id: month, date, title });
        closeModal();
        showToast("Task added");
      } catch (err) {
        $("#dockTaskSave").disabled = false;
        showToast(err.message);
      }
    };
    $("#dockTaskSave").onclick = save;
    $("#dockTaskTitle").onkeydown = (e) => { if (e.key === "Enter") save(); };
    $("#dockTaskTitle").focus();
  }

  async function reload(button) {
    if (inflight.n) return showToast("Still saving, try again in a moment");
    button.classList.add("spin");
    try {
      const data = await api("/api/data");
      if (!inflight.n) state.data = data; // a click made meanwhile wins
      renderAll();
      showToast("Reloaded");
    } catch (err) {
      showToast(err.message);
    } finally {
      button.classList.remove("spin");
    }
  }

  async function copyLink() {
    mark();
    try {
      await navigator.clipboard.writeText(location.href);
      showToast("Link copied");
    } catch {
      showToast(location.href);
    }
  }

  function sidebar(narrow) {
    document.body.classList.toggle("sp-narrow", narrow);
  }

  dock.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    e.stopPropagation(); // the list is redrawn below, so the outside-click check must not see it
    const d = b.dataset;
    if (d.hit) return choose(Number(d.hit));
    if (d.go) { hide(); return switchView(d.go); }
    if (d.themeId) { setTheme(d.themeId); return viewSettings(); }
    if (d.curveId) {
      localStorage.setItem("nap_curve", d.curveId);
      document.body.dataset.curve = d.curveId;
      return viewSettings();
    }
    if (d.do === "view" || d.do === "tabs") {
      if (open === d.do) return hide();
      hide();
      return d.do === "view" ? viewSettings() : tabs();
    }
    if (d.do === "search") return search();
    hide();
    if (d.do === "side") {
      const narrow = !document.body.classList.contains("sp-narrow");
      localStorage.setItem("nap_side", narrow ? "narrow" : "wide");
      sidebar(narrow);
    }
    if (d.do === "back") step(-1);
    if (d.do === "forward") step(1);
    if (d.do === "reload") reload(b);
    if (d.do === "link") copyLink();
    if (d.do === "new") newTask();
    if (d.do === "settings") showThemeModal();
  });
  document.addEventListener("click", (e) => { if (!dock.contains(e.target)) hide(); });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && (open || !find.hidden)) { hide(); find.blur(); return; }
    if (document.body.classList.contains("auth-locked") || $("#modalBackdrop").classList.contains("open")) return;
    if (e.ctrlKey || e.metaKey || e.repeat || e.target.closest("input, textarea, select, [contenteditable]")) return;
    const n = e.altKey ? VIEWS[Number((e.code.match(/^Digit([1-9])$/) || [])[1]) - 1] : null;
    if (n) { e.preventDefault(); hide(); return switchView(n[0]); }
    if (!e.altKey && e.code === "KeyN" && state.data) { e.preventDefault(); hide(); newTask(); }
  });

  sidebar(localStorage.getItem("nap_side") === "narrow");
  document.body.dataset.curve = localStorage.getItem("nap_curve") || "curved";
  address();
})();
