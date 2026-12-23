/* The app look (SOP 14d): sidebar badges and the Next up card. Loads after the dashboard script. */
(() => {
  const bar = document.querySelector(".topbar");
  const next = document.createElement("button");
  next.type = "button";
  next.className = "sp-next";
  next.hidden = true;
  next.innerHTML = `<span></span><b></b><small></small>`;
  bar.insertBefore(next, bar.querySelector(".topbar-right"));
  next.onclick = () => switchView("today");

  const badge = (view, n) => {
    const tab = document.querySelector(`.nav-tab[data-view="${view}"]`);
    if (n) tab.dataset.badge = n;
    else delete tab.dataset.badge;
  };

  function shell() {
    if (!state.data) return;
    const date = todayIso();
    const month = (state.data.months || []).find((m) => m.id === date.slice(0, 7));
    const tasks = month ? (month.tasks_by_date || {})[date] || [] : [];
    const open = tasks.filter((t) => !t.done);
    badge("today", open.length);
    badge("week", month ? Object.values(month.weekly_tasks || {}).flat().filter((t) => !t.done).length : 0);

    const habits = month ? month.habits || [] : [];
    const habit = habits.find((h) => h.days[Number(date.slice(8)) - 1] !== 1);
    const item = open[0] ? ["Next up · task", open[0].title] : habit ? ["Next up · habit", habit.name] : null;
    next.hidden = !item;
    if (!item) return;
    next.children[0].textContent = item[0];
    next.children[1].textContent = item[1];
    next.children[2].textContent = open.length > 1 ? `${open.length - 1} more task${open.length === 2 ? "" : "s"} today` : "Open Today";
  }

  // Focus layout: the right cards must not sit inside anything that scrolls, or Safari clips them away (SOP 14d).
  // Everything else in Today goes into its own scroller, and the cards move beside it on wide screens.
  const today = document.getElementById("view-today");
  const rail = window.NAP_DASH === "focus" && today.querySelector(":scope > .t-grid > .t-rail");
  if (rail) {
    const grid = rail.parentElement;
    const scroll = document.createElement("div");
    scroll.className = "sp-scroll";
    scroll.append(...today.childNodes);
    today.append(scroll);
    today.classList.add("sp-split");
    const wide = window.matchMedia("(min-width: 1280px)");
    const place = () => (wide.matches ? today : grid).append(rail);
    wide.addEventListener("change", place);
    place();
  }

  // On wide screens the main pane scrolls, not the page: start each tab at its top.
  const go = window.switchView;
  window.switchView = function (v) {
    if (v !== state.activeView) document.querySelectorAll(".main-content, .sp-scroll").forEach((s) => (s.scrollTop = 0));
    go.apply(this, arguments);
  };

  // Every render and every instant click (SOP 12) goes through renderAll.
  const base = window.renderAll;
  window.renderAll = function () {
    base.apply(this, arguments);
    shell();
  };
})();
