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

  /* Annual: every day of the selected year, one square each. */
  const C = 17;   // cell pitch in the SVG's own units; the SVG scales to its container
  function heat(year) {
    const cells = L.yearCells(year);
    const today = todayIso();
    const act = cells.map((c) => (c.iso <= today ? L.activity(state.data, c.iso) : 0));
    const max = Math.max(1, ...act);
    const cols = Math.max(...cells.map((c) => c.col)) + 1;
    const rects = cells.map((c, i) => {
      const lv = L.level(act[i], max), ev = L.eventsOn(events(), c.iso);
      const name = new Date(`${c.iso}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" });
      const tip = `${name}${c.iso <= today ? ` · ${act[i]} done` : ""}${ev.length ? ` · ${ev.map((e) => e.title).join(", ")}` : ""}`;
      const x = c.col * C, y = c.row * C;
      return `<g><title>${esc(tip)}</title><rect class="hm-l${c.iso > today ? " fut" : lv}" x="${x}" y="${y}" width="14" height="14" rx="3"/>${ev.length ? `<circle class="hm-dot" cx="${x + 7}" cy="${y + 7}" r="4"/>` : ""}</g>`;
    }).join("");
    const done = act.reduce((a, b) => a + b, 0);
    return `<div class="bento" id="yearHeat">
      <div class="bento-head"><span class="bento-label">EVERY DAY OF ${year}</span><span class="bento-sub">${done} things done${events().length ? ' · <span class="ev-dot" aria-hidden="true"></span> important day' : ""}</span></div>
      <svg class="hm" viewBox="0 0 ${cols * C - 3} ${7 * C - 3}" role="img" aria-label="Activity for every day of ${year}">${rects}</svg>
      <div class="hm-key"><span>less</span>${[0, 1, 2, 3, 4].map((n) => `<i class="hm-l${n}"></i>`).join("")}<span>more</span></div>
    </div>`;
  }
  const yearBase = window.renderYear;
  if (yearBase) {
    window.renderYear = function () {
      const r = yearBase.apply(this, arguments);
      const chips = document.querySelector("#yearsStack .year-chips");
      if (chips && state.data) chips.insertAdjacentHTML("afterend", heat(selectedYear()));
      return r;
    };
  }
})();
