/* Today: "My tiles" dashboard. SOP: architecture/14c_my_tiles.md
   The user builds their own board: each tile is {id, type, source, size, range, title?, param?} saved in vitals.prefs.tiles.
   What a tile shows comes from tiles_logic.js (pure, tested); this file only draws it and edits the list. */
(() => {
  const L = window.TilesLogic;
  const esc = escapeHtml;
  const host = document.createElement("div");
  host.id = "todayTilesHost";
  $("#view-today").appendChild(host);

  let editing = false;
  const prefs = () => ((state.data.vitals || {}).prefs) || {};
  const tiles = () => (Array.isArray(prefs().tiles) ? prefs().tiles : L.DEFAULTS.map((t) => ({ ...t })));
  const TYPE_NAME = { kpi: "Number", line: "Line chart", bar: "Bar chart", ring: "Progress ring", list: "List" };
  const SIZE_NAME = { s: "Small", m: "Medium", w: "Wide" };
  const RANGE_NAME = { 7: "Last 7 days", 14: "Last 14 days", 30: "Last 30 days" };
  const fmt = (v) => (Number.isInteger(v) ? String(v) : String(Math.round(v * 10) / 10));

  // ---- charts -------------------------------------------------------------
  function niceMax(v) {
    if (v <= 1) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    return [1, 2, 5, 10].map((m) => m * p).find((m) => m >= v);
  }

  function smooth(pts, lo, hi) {
    const f = (n) => n.toFixed(1), cl = (v) => Math.min(hi, Math.max(lo, v));
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, cl(p1[1] + (p2[1] - p0[1]) / 6)];
      const c2 = [p2[0] - (p3[0] - p1[0]) / 6, cl(p2[1] - (p3[1] - p1[1]) / 6)];
      d += ` C${f(c1[0])} ${f(c1[1])} ${f(c2[0])} ${f(c2[1])} ${f(p2[0])} ${f(p2[1])}`;
    }
    return d;
  }

  // Charts are drawn at the tile's real pixel width so text is never scaled.
  let W = 320;
  const H = 150, PL = 30, PR = 8, PT = 16, PB = 24, BASE = H - PB;
  function tileWidth(size) {
    const vw = window.innerWidth, cols = vw > 1100 ? 4 : vw > 640 ? 2 : 1;
    const span = Math.min(cols, { s: 1, m: 2, w: 4 }[size] || 1);
    const col = (host.clientWidth - 16 * (cols - 1)) / cols;
    return Math.max(220, Math.round(col * span + 16 * (span - 1) - 38));
  }

  function axes(yMax, pts, unit, percent, labelEvery) {
    const y = (v) => PT + (1 - v / yMax) * (BASE - PT);
    const suffix = percent ? "%" : "";
    const grid = (yMax <= 1 ? [0, yMax] : [0, yMax / 2, yMax]).map((t) => `<line x1="${PL}" x2="${W - PR}" y1="${y(t).toFixed(1)}" y2="${y(t).toFixed(1)}" class="tt-gl"/><text x="${PL - 6}" y="${(y(t) + 3).toFixed(1)}" text-anchor="end" class="tt-ax">${fmt(t)}${suffix}</text>`).join("");
    const x = (i) => PL + ((i + 0.5) * (W - PL - PR)) / pts.length;
    const labels = pts.map((p, i) => ((pts.length - 1 - i) % labelEvery ? "" : `<text x="${x(i).toFixed(1)}" y="${H - 7}" text-anchor="middle" class="tt-ax">${esc(String(p.label).slice(0, 9))}</text>`)).join("");
    return { y, x, grid, labels };
  }

  function lineChart(r, id) {
    const pts = r.points, have = pts.filter((p) => p.value != null);
    if (!have.length) return `<div class="tt-empty">No data in this range yet.</div>`;
    const yMax = r.percent ? 100 : niceMax(Math.max(...have.map((p) => p.value)));
    const a = axes(yMax, pts, r.unit, r.percent, pts.length <= 7 ? 1 : pts.length <= 14 ? 2 : 5);
    const runs = [];
    pts.forEach((p, i) => {
      if (p.value == null) return;
      const last = runs[runs.length - 1], xy = [a.x(i), a.y(p.value)];
      if (last && last.end === i - 1) { last.pts.push(xy); last.end = i; } else runs.push({ pts: [xy], end: i });
    });
    const paths = runs.filter((q) => q.pts.length > 1).map((q) => {
      const d = smooth(q.pts, PT, BASE), s = q.pts[0], e = q.pts[q.pts.length - 1];
      return `<path d="${d} L${e[0].toFixed(1)} ${BASE} L${s[0].toFixed(1)} ${BASE} Z" fill="url(#g-${id})"/><path d="${d}" class="tt-line"/>`;
    }).join("");
    const dots = pts.map((p, i) => (p.value == null ? "" : `<circle cx="${a.x(i).toFixed(1)}" cy="${a.y(p.value).toFixed(1)}" r="${i === pts.length - 1 ? 4.5 : 2.8}" class="tt-dot ${i === pts.length - 1 ? "now" : ""}"><title>${esc(p.label)}: ${fmt(p.value)}${r.percent ? "%" : r.unit ? " " + r.unit : ""}</title></circle>`)).join("");
    return `<svg class="tt-svg" viewBox="0 0 ${W} ${H}" role="img"><defs><linearGradient id="g-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent);stop-opacity:.5"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient></defs>${a.grid}${paths}${dots}${a.labels}</svg>`;
  }

  function barChart(r) {
    const pts = r.points, have = pts.filter((p) => p.value != null);
    if (!have.length) return `<div class="tt-empty">Nothing to show yet.</div>`;
    const yMax = niceMax(Math.max(...have.map((p) => p.value)));
    const a = axes(yMax, pts, r.unit, false, pts.length <= 8 ? 1 : pts.length <= 14 ? 2 : 5);
    const bw = Math.max(3, Math.min(34, ((W - PL - PR) / pts.length) * 0.62));
    const bars = pts.map((p, i) => {
      if (p.value == null) return "";
      const top = a.y(p.value), h = Math.max(p.value > 0 ? 2 : 0, BASE - top);
      const val = pts.length <= 10 && p.value > 0 ? `<text x="${a.x(i).toFixed(1)}" y="${(top - 4).toFixed(1)}" text-anchor="middle" class="tt-bv">${fmt(p.value)}</text>` : "";
      return `<rect x="${(a.x(i) - bw / 2).toFixed(1)}" y="${(BASE - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="4" class="tt-bar ${i === pts.length - 1 ? "now" : ""}"><title>${esc(p.label)}: ${fmt(p.value)}</title></rect>${val}`;
    }).join("");
    return `<svg class="tt-svg" viewBox="0 0 ${W} ${H}" role="img">${a.grid}${bars}${a.labels}</svg>`;
  }

  function ring(r) {
    const pct = r.goal ? Math.min(100, Math.round(((r.value || 0) / r.goal) * 100)) : 0;
    const R = 42, C = 2 * Math.PI * R;
    return `<div class="tt-ring">
      <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="${R}" class="tt-rbg"/>${pct ? `<circle cx="50" cy="50" r="${R}" class="tt-rfg" stroke-dasharray="${C.toFixed(1)}" stroke-dashoffset="${(C * (1 - pct / 100)).toFixed(1)}" transform="rotate(-90 50 50)"/>` : ""}</svg>
      <div class="tt-rtxt"><b>${r.goal ? pct : "–"}<i>%</i></b><span>${r.value == null ? "–" : fmt(r.value)} / ${r.goal == null ? "–" : fmt(r.goal)}${r.unit ? " " + esc(r.unit) : ""}</span></div>
    </div>${r.sub ? `<div class="tt-note">${esc(r.sub)}</div>` : ""}`;
  }

  function list(r) {
    if (!r.rows.length) return `<div class="tt-empty">${r.month ? "Nothing here yet." : "No sheet for this month yet."}</div>`;
    return `<div class="tt-rows">${r.rows.map((x) => `
      <div class="tt-row ${x.done ? "done" : ""}">
        ${x.act ? `<button class="tt-chk ${x.done ? "done" : ""}" data-act="toggle" data-kind="${x.act.kind}" data-id="${esc(x.act.id)}" ${x.act.week ? `data-week="${esc(x.act.week)}"` : ""} aria-label="${x.done ? "Mark not done" : "Mark done"}">✓</button>` : ""}
        <span class="tt-rl clip" title="${esc(x.label)}">${esc(x.label)}</span>
        ${x.note || x.value ? `<small>${esc(x.note || x.value)}</small>` : ""}
      </div>`).join("")}</div>`;
  }

  function body(t, r) {
    W = tileWidth(t.size);
    if (r.kind === "error") return `<div class="tt-empty">${esc(r.message)}</div>`;
    if (r.kind === "kpi") return `<div class="tt-kpi"><b>${r.value == null ? "–" : fmt(r.value)}<small>${esc(r.unit || "")}</small></b><span>${esc(r.sub || "")}</span></div>`;
    if (r.kind === "ring") return ring(r);
    if (r.kind === "line") return lineChart(r, t.id);
    if (r.kind === "bar") return barChart(r);
    return list(r);
  }

  // ---- page ---------------------------------------------------------------
  function render() {
    const now = new Date(), all_ = tiles(), hr = now.getHours();
    const list_ = editing ? all_ : all_.filter((t) => !t.hidden);
    const hiddenCount = all_.length - all_.filter((t) => !t.hidden).length;
    const greet = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
    const name = window.Auth && Auth.name ? `, ${esc(Auth.name)}` : "";
    const keep = {};
    host.querySelectorAll(".tt-tile[data-id] .tt-rows").forEach((el) => { keep[el.closest(".tt-tile").dataset.id] = el.scrollTop; });
    host.innerHTML = `
      <div class="tt-head">
        <div><h1>${greet}${name}</h1><div class="tt-sub">${esc(now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" }))} · ${all_.length - hiddenCount} tile${all_.length - hiddenCount === 1 ? "" : "s"}${hiddenCount ? ` (${hiddenCount} hidden)` : ""}</div></div>
        <div class="tt-actions">
          ${editing ? `<button class="tt-pill" data-act="reset">Reset</button>` : ""}
          <button class="tt-pill ${editing ? "on" : ""}" data-act="edit-toggle" aria-pressed="${editing}">${editing ? "Done" : "Edit tiles"}</button>
          <button class="tt-pill hot" data-act="add">+ Add tile</button>
        </div>
      </div>
      <div class="tt-grid">
        ${list_.map((t, i) => `
          <section class="tt-tile ${editing ? "editing" : ""} ${t.hidden ? "is-hidden" : ""}" data-id="${esc(t.id)}" data-size="${t.size}">
            <header class="tt-top">
              <span class="tt-title clip">${esc(L.defaultTitle(t))}</span>
              ${editing ? `<span class="tt-ctl">
                <button data-act="up" aria-label="Move earlier" ${i === 0 ? "disabled" : ""}>↑</button>
                <button data-act="down" aria-label="Move later" ${i === list_.length - 1 ? "disabled" : ""}>↓</button>
                <button data-act="size" aria-label="Change size" title="Size: ${SIZE_NAME[t.size]}">${t.size.toUpperCase()}</button>
                <button data-act="edit" aria-label="Edit tile">✎</button>
                <button data-act="dup" aria-label="Duplicate tile" title="Duplicate">⧉</button>
                <button data-act="hide" aria-label="${t.hidden ? "Show tile" : "Hide tile"}" title="${t.hidden ? "Show" : "Hide"}">${t.hidden ? "◉" : "◌"}</button>
                <button data-act="remove" aria-label="Remove tile">×</button></span>` : ""}
            </header>
            ${body(t, L.compute(t, state.data, now))}
          </section>`).join("") || `<div class="tt-empty tt-none">No tiles yet. Press “+ Add tile”.</div>`}
      </div>`;
    host.querySelectorAll(".tt-tile[data-id]").forEach((el) => { const r = el.querySelector(".tt-rows"); if (r && keep[el.dataset.id]) r.scrollTop = keep[el.dataset.id]; });
  }

  async function save(next) {
    const v = state.data.vitals || (state.data.vitals = {});
    v.prefs = { ...(v.prefs || {}), tiles: next };
    render();
    try { await api("/api/vitals", "POST", { prefs: { tiles: next } }); }
    catch (err) {
      showToast(err.message);
      try { state.data = await api("/api/data"); } catch { /* offline: keep what is shown */ }
      render();
    }
  }

  const find = (el) => el.closest(".tt-tile") && el.closest(".tt-tile").dataset.id;
  const move = (id, by) => {
    const a = tiles(), i = a.findIndex((t) => t.id === id), j = i + by;
    if (i < 0 || j < 0 || j >= a.length) return;
    [a[i], a[j]] = [a[j], a[i]];
    save(a);
  };

  async function toggle(d) {
    const mid = todayIso().slice(0, 7), date = todayIso();
    const calls = {
      habit: ["/api/habit/toggle", { month_id: mid, habit_id: d.id, day_index: new Date().getDate() - 1 }],
      task: ["/api/task/toggle", { month_id: mid, date, task_id: d.id }],
      weekly: ["/api/weekly_task/toggle", { month_id: mid, week_key: d.week, task_id: d.id }],
      monthly: ["/api/monthly_task/toggle", { month_id: mid, task_id: d.id }],
    };
    if (!calls[d.kind]) return;
    try { await act(...calls[d.kind]); } catch (err) { showToast(err.message); }
  }

  // ---- add / edit dialog ----------------------------------------------------
  function openTileModal(tile) {
    const t = tile || { id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, type: "kpi", source: "habits_done", size: "s", range: "7" };
    const month = (state.data.months || []).find((m) => m.id === todayIso().slice(0, 7));
    const habits = [...new Set(((month && month.habits) || []).map((h) => h.name))];
    const opt = (v, label, cur) => `<option value="${esc(v)}" ${String(v) === String(cur) ? "selected" : ""}>${esc(label)}</option>`;
    openModal(tile ? "Edit tile" : "Add tile", `
      <div class="form-group"><label>Data</label><select class="input" id="tlSource">${Object.entries(L.SOURCES).map(([k, s]) => opt(k, s.label, t.source)).join("")}</select></div>
      <div class="form-group" id="tlHabitRow"><label>Habit</label><select class="input" id="tlHabit">${habits.map((h) => opt(h, h, t.param)).join("") || `<option value="">No habits this month</option>`}</select></div>
      <div class="form-group"><label>Show as</label><select class="input" id="tlType"></select></div>
      <div class="form-group" id="tlRangeRow"><label>Range</label><select class="input" id="tlRange">${L.RANGES.map((r) => opt(r, RANGE_NAME[r], t.range)).join("")}</select></div>
      <div class="form-group"><label>Size</label><select class="input" id="tlSize">${L.SIZES.map((s) => opt(s, SIZE_NAME[s], t.size)).join("")}</select></div>
      <div class="form-group"><label>Title (optional)</label><input class="input" id="tlTitle" maxlength="40" placeholder="Default name" value="${esc(t.title || "")}" /></div>
      <button class="btn-sort" id="tlSave" type="button">${tile ? "Save tile" : "Add tile"}</button>`);
    const src = $("#tlSource"), type = $("#tlType");
    const sync = () => {
      const meta = L.SOURCES[src.value], keep = meta.types.includes(type.value) ? type.value : meta.types.includes(t.type) ? t.type : meta.types[0];
      type.innerHTML = meta.types.map((k) => opt(k, TYPE_NAME[k], keep)).join("");
      $("#tlHabitRow").style.display = meta.param ? "" : "none";
      const series = (type.value === "line" || type.value === "bar") && src.value !== "weekly_tasks" && src.value !== "streaks";
      $("#tlRangeRow").style.display = series ? "" : "none";
    };
    src.onchange = sync; type.onchange = sync; sync();
    $("#tlSave").onclick = () => {
      const next = { id: t.id, type: type.value, source: src.value, size: $("#tlSize").value, range: $("#tlRange").value };
      const title = $("#tlTitle").value.trim();
      if (title) next.title = title;
      if (L.SOURCES[next.source].param) {
        next.param = $("#tlHabit").value;
        if (!next.param) return showToast("Pick a habit first");
      }
      const a = tiles(), i = a.findIndex((x) => x.id === t.id);
      if (i >= 0) a[i] = next; else a.push(next);
      closeModal();
      save(a);
    };
  }

  host.addEventListener("click", (e) => {
    const b = e.target.closest("[data-act]");
    if (!b || b.disabled) return;
    const id = find(b), a = b.dataset.act;
    if (a === "edit-toggle") { editing = !editing; render(); }
    else if (a === "add") openTileModal(null);
    else if (a === "reset") save(L.DEFAULTS.map((t) => ({ ...t })));
    else if (a === "up") move(id, -1);
    else if (a === "down") move(id, 1);
    else if (a === "size") save(tiles().map((t) => (t.id === id ? { ...t, size: L.SIZES[(L.SIZES.indexOf(t.size) + 1) % L.SIZES.length] } : t)));
    else if (a === "edit") openTileModal(tiles().find((t) => t.id === id));
    else if (a === "dup") {
      const a2 = tiles(), i = a2.findIndex((t) => t.id === id);
      if (i < 0 || a2.length >= 24) return a2.length >= 24 ? showToast("24 tiles is the limit") : undefined;
      const copy = { ...a2[i], id: `t${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}` };
      if (copy.title) copy.title = `${copy.title} copy`.slice(0, 40);
      a2.splice(i + 1, 0, copy);
      save(a2);
    }
    else if (a === "hide") save(tiles().map((t) => { if (t.id !== id) return t; const { hidden, ...rest } = t; return hidden ? rest : { ...rest, hidden: true }; }));
    else if (a === "remove") save(tiles().filter((t) => t.id !== id));
    else if (a === "toggle") toggle(b.dataset);
  });

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { if (state.data && state.activeView === "today") render(); }, 150);
  });

  window.renderToday = render;
})();
