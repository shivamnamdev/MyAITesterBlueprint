/* Yearly plan mindmap in the Year tab. SOP: architecture/20_year_plan.md */
(() => {
  const ROW = 52, NODE_H = 38, GAP_X = 60, MIN_R = 68, MAX_R = 118, PAD = 26, MAX_W = 250, MIN_ZOOM = 0.6;
  const FONT = '"Anton", "Oswald", "Bebas Neue", "Arial Narrow", Impact, sans-serif';   // self-hosted, web/fonts (OFL)
  const esc = (s) => escapeHtml(String(s == null ? "" : s));
  let ROOT_R = MIN_R, ROOT_FONT = 26;   // set per draw from the title, so a long name stays on one line
  const year = () => selectedYear();
  const plan = () => (state.data.yearplans || {})[String(year())] || { title: "", nodes: [] };
  /* default title: "<First name>'s 2027 Focus" when signed in (cloud), else "2027 Focus".
     Plans saved with a default title ("2027 Plan", "2027 Action Plan", or "2027 Focus", which the server stores on the first edit) show the personal one. */
  const owner = () => ((window.Auth && Auth.name) || "").trim().split(/\s+/)[0];
  const defaultTitle = () => (owner() ? `${owner()}'s ${year()} Focus` : `${year()} Focus`);
  const planTitle = (p) => (!p.title || [`${year()} Plan`, `${year()} Action Plan`, `${year()} Focus`].includes(p.title) ? defaultTitle() : p.title);
  let focus = null, focusYear = null;   // bubbles view: the open area (null = the whole plan), in memory only
  const mode = () => (localStorage.getItem("nap_planview") === "tree" ? "tree" : "bubbles");
  const nodeById = (id) => plan().nodes.find((n) => n.id === id);
  const kids = (id) => plan().nodes.filter((n) => n.parent === id);
  const goalOf = (n) => (n.goal_id ? (state.data.goals || []).find((g) => g.id === n.goal_id) : null);

  /* folded branches are remembered per device, per year */
  const foldKey = (id) => `${year()}:${id}`;
  const folds = () => { try { return JSON.parse(localStorage.getItem("nap_planfold")) || {}; } catch { return {}; } };
  const setFold = (id, folded) => localStorage.setItem("nap_planfold", JSON.stringify({ ...folds(), [foldKey(id)]: folded }));
  const isFolded = (id) => !!folds()[foldKey(id)];

  const ctx = document.createElement("canvas").getContext("2d");
  const textWidth = (text, size = 15) => {
    ctx.font = `400 ${size}px ${FONT}`;
    return ctx.measureText(text).width;
  };
  /* The circle grows until the longest word (e.g. "ALEXANDRIA'S") fits on one line; past MAX_R the lettering shrinks instead. */
  function fitRoot(title, maxR = MAX_R) {
    const longest = Math.max(...title.toUpperCase().split(/\s+/).map((w) => textWidth(w, 26) + w.length * 1.2));
    const need = (longest + 40) / 2 * 1.15;   // lines near the rim have less room than the middle line
    ROOT_R = Math.min(maxR, Math.max(Math.min(MIN_R, maxR), Math.ceil(need)));
    ROOT_FONT = need > maxR ? Math.max(12, Math.floor(26 * (maxR / need))) : 26;
  }
  const progress = (g) => {
    const done = g.steps.filter((s) => s.done).length;
    return { done, total: g.steps.length, achieved: g.status === "✓ Achieved", pct: g.status === "✓ Achieved" ? 100 : g.steps.length ? Math.round((done / g.steps.length) * 100) : 0 };
  };
  const label = (n) => { const g = goalOf(n); return g ? g.title : n.title; };
  const widthOf = (n, depth) => {
    const g = goalOf(n), text = depth === 1 ? label(n).toUpperCase() : label(n);   // areas are shown in capitals
    const extra = g ? 110 : 90;   // padding, gaps, edit button and plus (or the progress badge)
    return Math.min(MAX_W, Math.ceil(textWidth(text) * 1.04 + text.length * (depth === 1 ? 1 : 0.5)) + extra);
  };

  /* ---------- layout: a balanced tree, left and right of the centre ---------- */
  function build(n, depth) {
    const children = isFolded(n.id) ? [] : kids(n.id);
    return { n, depth, w: widthOf(n, depth), hasKids: kids(n.id).length > 0, kids: children.map((c) => build(c, depth + 1)) };
  }
  const leaves = (o) => (o.kids.length ? o.kids.reduce((s, k) => s + leaves(k), 0) : 1);

  function layout() {
    const areas = kids(null).map((a) => build(a, 1));
    const total = areas.reduce((s, a) => s + leaves(a), 0);
    const right = [], left = [];
    let acc = 0;
    areas.forEach((a) => { (acc + leaves(a) / 2 <= total / 2 ? right : left).push(a); acc += leaves(a); });   // by the area's midpoint, so two areas always split
    const items = [], links = [];
    const side = (list, dir) => {
      const colW = [];
      const measure = (o) => { colW[o.depth] = Math.max(colW[o.depth] || 0, o.w); o.kids.forEach(measure); };
      list.forEach(measure);
      const start = [];
      let at = ROOT_R + GAP_X;
      for (let d = 1; d < colW.length; d++) { start[d] = at; at += colW[d] + GAP_X; }
      let cursor = 0;
      const place = (o) => {
        o.kids.forEach(place);
        o.y = o.kids.length ? (o.kids[0].y + o.kids[o.kids.length - 1].y) / 2 : (cursor += ROW) - ROW / 2;
        o.x = dir > 0 ? start[o.depth] : -start[o.depth] - o.w;
        items.push(o);
      };
      list.forEach(place);
      const height = cursor;
      const shift = (o) => { o.y -= height / 2; o.kids.forEach(shift); };
      list.forEach(shift);
      const link = (from, o) => {
        const x1 = from ? (dir > 0 ? from.x + from.w : from.x) : dir * ROOT_R, y1 = from ? from.y : 0;
        const x2 = dir > 0 ? o.x : o.x + o.w, mid = (x1 + x2) / 2;
        links.push({ d: `M${x1} ${y1}C${mid} ${y1} ${mid} ${o.y} ${x2} ${o.y}` });
        o.kids.forEach((k) => link(o, k));
      };
      list.forEach((o) => link(null, o));
      return { height, extent: list.length ? at - GAP_X : ROOT_R };
    };
    const r = side(right, 1), l = side(left, -1);
    return { items, links, right: r.extent, left: l.extent, height: Math.max(r.height, l.height, 300) };
  }

  /* ---------- drawing ---------- */
  const pill = (o, cx, cy) => {
    const n = o.n, g = goalOf(n), p = g ? progress(g) : null;
    const style = `left:${Math.round(cx + o.x)}px;top:${Math.round(cy + o.y - NODE_H / 2)}px;width:${o.w}px;${p ? `--pct:${p.pct}%;` : ""}`;
    const folded = o.hasKids && !o.kids.length;
    const badge = p ? `<span class="yp-badge${p.achieved ? " ok" : ""}">${p.achieved ? "✓" : p.total ? `${p.done}/${p.total}` : "·"}</span>` : "";
    return `<div class="yp-node d${Math.min(o.depth, 3)}${g ? " yp-goal" : ""}${folded ? " yp-folded" : ""}" style="${style}">
      <button type="button" class="yp-name" ${g ? `data-yp-goal="${esc(g.id)}"` : o.hasKids ? `data-yp-fold="${esc(n.id)}"` : `data-yp-edit="${esc(n.id)}"`} title="${esc(label(n))}">${esc(label(n))}</button>
      ${badge}${folded ? `<span class="yp-more" aria-hidden="true">${kids(n.id).length}</span>` : ""}
      <button type="button" class="yp-mini" data-yp-edit="${esc(n.id)}" aria-label="Edit ${esc(label(n))}">✎</button>
      ${g ? "" : `<button type="button" class="yp-mini yp-plus" data-yp-add="${esc(n.id)}" aria-label="Add under ${esc(label(n))}">＋</button>`}
    </div>`;
  };

  const stageNote = (p, hasLife) => {
    const here = focus ? nodeById(focus) : null;
    if (here ? kids(focus).length : p.nodes.length) return "";
    return `<div class="yp-empty"><p>Tap ＋ under the centre to add ${here ? "the first branch here" : "your first area"}${!here && hasLife ? ", or start from your life plan" : ""}.</p>${!here && hasLife ? `<button type="button" class="btn-sort" data-yp-copy>Copy areas from my Life Plan</button>` : ""}</div>`;
  };

  function draw() {
    const box = $("#yearPlan");
    if (!box) return;
    const y = year(), p = plan(), m = mode();
    if (focusYear !== y) { focus = null; focusYear = y; }
    if (focus && !nodeById(focus)) focus = null;
    const hasLife = ((state.data.goalmap || {}).nodes || []).some((n) => n.parent === null);
    const goalsDone = p.nodes.filter((n) => goalOf(n)).map((n) => progress(goalOf(n)));
    const sub = goalsDone.length ? `${goalsDone.filter((g) => g.achieved).length}/${goalsDone.length} goals achieved` : `What will you do in ${y}? Add the next step`;
    const sw = (v, t) => `<button type="button" data-yp-view="${v}" class="${m === v ? "on" : ""}" aria-pressed="${m === v}">${t}</button>`;
    box.innerHTML = `
      <div class="bento-head"><span class="bento-label">✦ ${y} FOCUS</span>
        <span class="yp-head-r"><span class="bento-sub">${esc(sub)}</span><span class="yp-switch" role="group" aria-label="View">${sw("bubbles", "Bubbles")}${sw("tree", "Tree")}</span></span></div>
      <div class="yp-stage"></div>`;
    const stage = box.querySelector(".yp-stage");
    if (m === "tree") drawTree(stage, p, hasLife); else drawBubbles(stage, p, hasLife);
  }

  function drawTree(stage, p, hasLife) {
    fitRoot(planTitle(p));
    const L = layout();
    const W = PAD * 2 + L.left + L.right, H = PAD * 2 + L.height;
    const cx = PAD + L.left, cy = PAD + L.height / 2;
    stage.innerHTML = `<div class="yp-scroll"><div class="yp-canvas" style="width:${W}px;height:${H}px">
        <svg width="${W}" height="${H}" aria-hidden="true"><g transform="translate(${cx} ${cy})">${L.links.map((k) => `<path d="${k.d}"/>`).join("")}</g></svg>
        <button type="button" class="yp-root" data-yp-edit="root" style="left:${cx - ROOT_R}px;top:${cy - ROOT_R}px;width:${ROOT_R * 2}px;height:${ROOT_R * 2}px;font-size:${ROOT_FONT}px"><span>${esc(planTitle(p))}</span></button>
        <button type="button" class="yp-root-plus" data-yp-add="root" aria-label="Add an area" style="left:${cx - 14}px;top:${cy + ROOT_R - 12}px">＋</button>
        ${L.items.map((o) => pill(o, cx, cy)).join("")}
      </div></div>${stageNote(p, hasLife)}`;
    const scroll = stage.querySelector(".yp-scroll"), canvas = stage.querySelector(".yp-canvas");
    const zoom = Math.max(MIN_ZOOM, Math.min(1, (scroll.clientWidth || W) / W));
    canvas.style.zoom = zoom;
    scroll.scrollLeft = Math.max(0, (scroll.scrollWidth - scroll.clientWidth) / 2);
  }

  /* ---------- bubbles: circles around the centre ---------- */
  const subline = (n) => {
    const g = goalOf(n);
    if (g) { const p = progress(g); return p.achieved ? "Achieved" : p.total ? `${p.done}/${p.total} steps` : "No steps yet"; }
    const k = kids(n.id);
    if (!k.length) return "Open to start";
    if (k.every((c) => c.goal_id)) return `${k.length} goal${k.length > 1 ? "s" : ""}`;
    return `${k.length} branch${k.length > 1 ? "es" : ""}`;
  };

  function drawBubbles(stage, p, hasLife) {
    const W = Math.max(280, stage.clientWidth || 600);
    const here = focus ? nodeById(focus) : null;
    const items = kids(focus);
    const N = items.length;
    fitRoot(here ? label(here) : planTitle(p), Math.max(56, Math.min(MAX_R, Math.round(W * 0.17))));
    let d = W >= 900 ? 132 : W >= 640 ? 120 : W >= 440 ? 104 : 80;
    d = Math.max(72, d - Math.max(0, N - 10) * 3);
    const gap = 14, clear = ROOT_R + d / 2 + 26;
    const rx = Math.max(clear, (W - d) / 2 - 10);
    const a0 = N === 2 ? Math.PI : -Math.PI / 2;   // two areas sit left and right of the centre
    const spots = (ry) => items.map((_, i) => { const a = a0 + (2 * Math.PI * i) / N; return { x: rx * Math.cos(a), y: ry * Math.sin(a) }; });
    const fits = (pts) => pts.every((a, i) => Math.hypot(a.x, a.y) >= clear && pts.every((b, j) => j <= i || Math.hypot(a.x - b.x, a.y - b.y) >= d + gap));
    let ry = N <= 2 ? 0 : Math.round(rx * 0.5);
    while (N && !fits(spots(ry)) && ry < 1200) ry += 12;
    const top = here ? 46 : 0;
    /* a ring that would stretch into a tall tower (many areas, narrow pane) becomes rows under the centre instead */
    const grid = N > 5 && ry > Math.max(rx * 1.3, 260);
    let pts, H, cx = W / 2, cy, lines = "";
    if (grid) {
      const cols = Math.max(1, Math.floor((W - 16 + gap) / (d + gap))), rows = Math.ceil(N / cols);
      cy = top + 12 + ROOT_R + 8;
      pts = items.map((_, i) => { const r = Math.floor(i / cols), cnt = Math.min(cols, N - r * cols); return { x: (i % cols - (cnt - 1) / 2) * (d + gap), y: ROOT_R + 40 + d / 2 + r * (d + gap) }; });
      H = Math.round(cy + ROOT_R + 40 + rows * (d + gap) + 6);
    } else {
      pts = spots(ry);
      const inner = Math.max(2 * (ry + d / 2), 2 * ROOT_R + 70);
      H = Math.round(top + 24 + inner); cy = top + 12 + inner / 2;
      lines = pts.map((o) => {
        const len = Math.hypot(o.x, o.y), ux = o.x / len, uy = o.y / len, r0 = ROOT_R - 2, r1 = len - d / 2 + 2;
        return `<line x1="${(cx + ux * r0).toFixed(1)}" y1="${(cy + uy * r0).toFixed(1)}" x2="${(cx + ux * r1).toFixed(1)}" y2="${(cy + uy * r1).toFixed(1)}"/>`;
      }).join("");
    }
    const avail = d * 0.76, big = d > 110 ? 18 : 16;
    const bubble = (n, i) => {
      const g = goalOf(n), pr = g ? progress(g) : null, o = pts[i];
      const name = label(n).toUpperCase();
      const longest = Math.max(...name.split(/\s+/).map((w) => textWidth(w, 15) + w.length * 0.8));
      const fs = Math.max(11, Math.min(big, Math.floor((15 * avail) / longest)));
      const open = g ? `data-yp-goal="${esc(g.id)}"` : `data-yp-open="${esc(n.id)}"`;
      return `<div class="yp-bub${g ? " yp-goal" : ""}" style="left:${Math.round(cx + o.x - d / 2)}px;top:${Math.round(cy + o.y - d / 2)}px;width:${d}px;height:${d}px;${pr ? `--pct:${pr.pct}%;` : ""}animation-delay:${i * 40}ms">
        <button type="button" class="yp-bub-main" ${open} aria-label="${esc(label(n))}, ${esc(subline(n))}"><span class="yp-bub-name" style="font-size:${fs}px">${esc(label(n))}</span><span class="yp-bub-sub">${esc(subline(n))}</span></button>
        <span class="yp-bub-n" aria-hidden="true">${i + 1}</span>
        <button type="button" class="yp-bub-edit" data-yp-edit="${esc(n.id)}" aria-label="Edit ${esc(label(n))}">✎</button>
      </div>`;
    };
    const crumb = here ? `<button type="button" class="yp-back" data-yp-back>‹ Back</button><span class="yp-crumb">${esc(year())}${(function path(n) { const par = n.parent ? nodeById(n.parent) : null; return (par ? path(par) : "") + " › " + esc(label(n)); })(here)}</span>` : "";
    const id = here ? esc(here.id) : "root";
    stage.innerHTML = `<div class="yp-bubbles" style="height:${H}px">
        ${crumb}
        <svg width="${W}" height="${H}" aria-hidden="true">${lines}</svg>
        <button type="button" class="yp-root" data-yp-edit="${id}" style="left:${cx - ROOT_R}px;top:${cy - ROOT_R}px;width:${ROOT_R * 2}px;height:${ROOT_R * 2}px;font-size:${ROOT_FONT}px"><span>${esc(here ? label(here) : planTitle(p))}</span></button>
        <button type="button" class="yp-root-plus" data-yp-add="${id}" aria-label="Add inside ${esc(here ? label(here) : "the plan")}" style="left:${cx - 14}px;top:${cy + ROOT_R - 12}px">＋</button>
        ${items.map(bubble).join("")}
      </div>${stageNote(p, hasLife)}`;
  }

  /* ---------- changes ---------- */
  async function send(path, body) {
    try {
      const res = await api(path, "POST", body);
      state.data = res.data;
      renderAll();
      return true;
    } catch (err) { showToast(err.message || "Could not save"); return false; }
  }
  const op = (body) => send("/api/yearplan", { year: year(), ...body });
  const unfold = (id) => { if (id && id !== "root") setFold(id, false); };

  function onSubmit(form, fn) {
    $(form).onsubmit = async (e) => {
      e.preventDefault();
      const button = e.submitter || e.target.querySelector("[type=submit]");
      button.disabled = true;
      try { await fn(e.submitter); } finally { button.disabled = false; }
    };
  }

  function openAdd(parentId) {
    const parent = parentId === "root" ? null : nodeById(parentId);
    const taken = new Set(plan().nodes.map((n) => n.goal_id).filter(Boolean));
    const free = (state.data.goals || []).filter((g) => !taken.has(g.id));
    openModal(parent ? `Add under ${label(parent)}` : `Add to ${planTitle(plan())}`, `
      <form id="ypAdd" class="gm-form"><label for="ypAddInput">Name</label>
        <input class="input" id="ypAddInput" maxlength="60" required autocomplete="off"/>
        <div class="gm-inline"><button class="btn-sort" type="submit" value="branch">Add branch</button><button class="btn-sort" type="submit" value="goal">Add as a new goal</button></div></form>
      ${free.length ? `<form id="ypPick" class="gm-form"><label for="ypPickSel">Or put an existing goal here</label>
        <div class="gm-inline"><select class="input" id="ypPickSel">${free.map((g) => `<option value="${esc(g.id)}">${esc(g.title)}</option>`).join("")}</select><button class="btn-sort" type="submit">Add</button></div></form>` : ""}`);
    const pid = parent ? parent.id : null;
    onSubmit("#ypAdd", async (who) => {
      const title = $("#ypAddInput").value.trim();
      if (!title) return;
      unfold(pid);
      const ok = who && who.value === "goal"
        ? await send("/api/goal/add", { title, plan_year: year(), plan_parent: pid })
        : await op({ op: "add", parent: pid, title });
      if (ok) closeModal();
    });
    if ($("#ypPick")) onSubmit("#ypPick", async () => { unfold(pid); if (await op({ op: "add", parent: pid, goal_id: $("#ypPickSel").value })) closeModal(); });
    setTimeout(() => $("#ypAddInput") && $("#ypAddInput").focus(), 30);
  }

  function openEdit(id) {
    if (id === "root") {
      openModal(planTitle(plan()), `<form id="ypName" class="gm-form"><label for="ypNameInput">Rename the centre</label>
        <div class="gm-inline"><input class="input" id="ypNameInput" maxlength="60" required value="${esc(planTitle(plan()))}"/><button class="btn-sort" type="submit">Save</button></div></form>`);
      onSubmit("#ypName", async () => { if (await op({ op: "rename", id: "root", title: $("#ypNameInput").value })) closeModal(); });
      return;
    }
    const n = nodeById(id), g = n && goalOf(n);
    if (!n) return closeModal();
    const confirmDelete = () => {
      openModal(g ? "Remove from plan" : "Delete branch", `<p>${g ? `Take <b>${esc(label(n))}</b> off the ${year()} plan? The goal itself is kept in Goals.` : `Delete <b>${esc(n.title)}</b> and everything under it? Goals on it are kept in Goals.`}</p>
        <div class="gm-inline"><button type="button" class="btn-sort" id="ypYes">${g ? "Remove" : "Delete"}</button><button type="button" class="pill-act" id="ypNo">Cancel</button></div>`);
      $("#ypYes").onclick = async () => { if (await op({ op: "delete", id })) closeModal(); };
      $("#ypNo").onclick = () => openEdit(id);
    };
    if (g) {
      openModal(g.title, `<div class="gm-inline"><button type="button" class="btn-sort" id="ypGoal">Edit goal</button><button type="button" class="pill-act" id="ypDel">Remove from plan…</button></div>`);
      $("#ypGoal").onclick = () => window.editGoal(g.id);
      $("#ypDel").onclick = confirmDelete;
      return;
    }
    openModal(n.title, `<form id="ypName" class="gm-form"><label for="ypNameInput">Rename</label>
      <div class="gm-inline"><input class="input" id="ypNameInput" maxlength="60" required value="${esc(n.title)}"/><button class="btn-sort" type="submit">Save</button></div></form>
      <div class="gm-inline"><button type="button" class="btn-sort" id="ypSub">Add under it</button><button type="button" class="pill-act" id="ypDel">Delete branch…</button></div>`);
    onSubmit("#ypName", async () => { if (await op({ op: "rename", id, title: $("#ypNameInput").value })) closeModal(); });
    $("#ypSub").onclick = () => openAdd(id);
    $("#ypDel").onclick = confirmDelete;
  }

  function addYear() {
    const next = Math.min(2100, Math.max(...yearChoices()) + 1);
    openModal("Add a year", `<form id="ypYear" class="gm-form"><label for="ypYearInput">Year</label>
      <div class="gm-inline"><input class="input" id="ypYearInput" type="number" min="2000" max="2100" required value="${next}"/><button class="btn-sort" type="submit">Open</button></div></form>`);
    onSubmit("#ypYear", async () => {
      const y = Number($("#ypYearInput").value);
      if (!(y >= 2000 && y <= 2100)) return showToast("Year must be between 2000 and 2100");
      localStorage.setItem("nap_year", String(y));
      closeModal();
      renderYear();
    });
  }

  $("#yearsStack").addEventListener("click", (e) => {
    const el = e.target.closest("button");
    if (!el) return;
    const d = el.dataset;
    if (d.ypView) { localStorage.setItem("nap_planview", d.ypView === "tree" ? "tree" : "bubbles"); draw(); }
    else if (d.ypOpen) { focus = d.ypOpen; draw(); }
    else if ("ypBack" in d) { const n = focus && nodeById(focus); focus = n && n.parent ? n.parent : null; draw(); }
    else if (d.yearPick) { localStorage.setItem("nap_year", d.yearPick); renderYear(); }
    else if ("yearAdd" in d) addYear();
    else if (d.ypFold) { setFold(d.ypFold, !isFolded(d.ypFold)); draw(); }
    else if (d.ypGoal) window.editGoal(d.ypGoal);
    else if (d.ypEdit) openEdit(d.ypEdit);
    else if (d.ypAdd) openAdd(d.ypAdd);
    else if ("ypCopy" in d) op({ op: "copy_life" });
  });

  if (document.fonts && document.fonts.load) document.fonts.load(`15px ${FONT}`).then(() => { if (state.data && state.activeView === "year") draw(); });

  const base = window.renderYear;
  window.renderYear = () => { base(); draw(); };
  let width = 0;
  new ResizeObserver(([entry]) => {
    const w = Math.round(entry.contentRect.width);
    if (w && w !== width) { width = w; if (state.data && state.activeView === "year") draw(); }
  }).observe($("#view-year"));
})();
