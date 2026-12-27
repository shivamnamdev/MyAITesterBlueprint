/* Important days on the Month calendar and a year heatmap on Annual. SOP: architecture/21_important_days.md */
(() => {
  const L = window.ExtrasLogic;
  const esc = escapeHtml;
  const events = () => (state.data && state.data.events) || [];

  /* Month: a dot and the name on each important day. */
  const monthBase = window.renderMonthCalendar;
  if (monthBase) {
    window.renderMonthCalendar = function (month) {
      const r = monthBase.apply(this, arguments);
      document.querySelectorAll("#monthCalGrid .cal-tile[data-date]").forEach((tile) => {
        const list = L.eventsOn(events(), tile.dataset.date);
        if (!list.length) return;
        tile.querySelector(".cal-tile-head").insertAdjacentHTML("beforeend", `<span class="ev-dot" title="${esc(list.map((e) => e.title).join(", "))}"></span>`);
        tile.insertAdjacentHTML("beforeend", `<div class="ev-nm">${list.map((e) => esc(e.title)).join(" · ")}</div>`);
      });
      const sub = document.getElementById("monthCalLabel");
      if (sub && events().length) sub.insertAdjacentHTML("beforeend", ' · <span class="ev-dot" aria-hidden="true"></span> important day');
      return r;
    };
  }

  /* Annual: the existing day grid gets the same dot, and the day popup lists the day's events. */
  const yearBase = window.renderYear;
  if (yearBase) {
    window.renderYear = function () {
      const r = yearBase.apply(this, arguments);
      document.querySelectorAll("#yearsStack .yd-cell[data-date]").forEach((cell) => {
        const list = L.eventsOn(events(), cell.dataset.date);
        if (!list.length) return;
        cell.classList.add("has-ev");
        cell.title += ` · ${list.map((e) => e.title).join(", ")}`;
      });
      const label = document.querySelector("#yearsStack .year-days-grid");
      const head = label && label.parentElement.querySelector(".bento-head .bento-sub");
      if (head && events().length) head.insertAdjacentHTML("beforeend", ' · <span class="ev-dot" aria-hidden="true"></span> important day');
      return r;
    };
  }
  const popupBase = window.dayPopupHtml;
  if (popupBase) {
    window.dayPopupHtml = function (iso) {
      const html = popupBase.apply(this, arguments);
      const list = L.eventsOn(events(), iso);
      if (!list.length) return html;
      const block = `<div class="day-events">${list.map((e) => `<div><span class="ev-dot" aria-hidden="true"></span><b>${esc(e.title)}</b><small>${esc(e.kind)}${e.yearly ? " · every year" : ""}</small></div>`).join("")}</div>`;
      return block + html;
    };
  }
})();
