/* Goal mindmap inside the Goals tab. SOP: architecture/17_goal_mindmap.md */
(() => {
  const NARROW = 860;
  const STATUSES = ["✕ Not Started", "○ In Progress", "✓ Achieved"];
  const esc = (s) => escapeHtml(String(s == null ? "" : s));
  const map = () => state.data.goalmap || { title: "Life Plan", nodes: [] };
  const goals = () => state.data.goals || [];
  const kids = (id) => map().nodes.filter((n) => n.parent === id);
  const placed = (g) => map().nodes.some((n) => n.id === g.node_id);
  const goalsOn = (id) => goals().filter((g) => g.node_id === id);
  const pathName = (n) => (n.parent ? pathName(map().nodes.find((x) => x.id === n.parent)) + " › " : "") + n.title;
  const view = () => localStorage.getItem("nap_goalview") || (map().nodes.length ? "map" : "cards");

  /* folding: {nodeId: true|false}, only what the user has tapped */
  const folds = () => { try { return JSON.parse(localStorage.getItem("nap_goalfold")) || {}; } catch { return {}; } };
  const isFolded = (n, narrow) => { const f = folds()[n.id]; return f === undefined ? narrow && !n.parent : f; };

  const chip = (g) => {
    const done = g.steps.filter((s) => s.done).length;
    return `<div class="gm-row"><button type="button" class="gm-goal${g.status === STATUSES[2] ? " done" : ""}" data-goal="${esc(g.id)}">
      <span>${esc(g.title)}</span><small>${g.term ? (g.term === "short" ? "Short term" : "Long term") + " · " : ""}${g.status === STATUSES[2] ? "Achieved" : done + "/" + g.steps.length + " steps"}${(g.actions || []).length ? " · " + g.actions.length + " repeating" : ""}</small></button></div>`;
  };

  function branch(n, narrow) {
    const children = kids(n.id), mine = goalsOn(n.id), has = children.length || mine.length, folded = has && isFolded(n, narrow);
    return `<div class="gm-branch${n.parent ? "" : " gm-area"}">
      <div class="gm-label">
        <button type="button" class="gm-node" data-node="${esc(n.id)}">${esc(n.title)}</button>
        ${has ? `<button type="button" class="gm-fold" data-fold="${esc(n.id)}" data-to="${folded ? 0 : 1}" aria-label="${folded ? "Show" : "Hide"} ${esc(n.title)}">${folded ? "▸" : "▾"}</button>` : ""}
      </div>
      ${has && !folded ? `<div class="gm-kids">${mine.map(chip).join("")}${children.map((c) => branch(c, narrow)).join("")}</div>` : ""}
    </div>`;
  }

  /* curved links, measured with offsets so the tilted glass pane does not distort them */
  function links(tree) {
    const at = (el) => { let x = 0, y = 0; for (let e = el; e && e !== tree; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; } return { x, y, w: el.offsetWidth, h: el.offsetHeight }; };
    const curve = (a, b, left) => {
      const x1 = left ? a.x : a.x + a.w, y1 = a.y + a.h / 2, x2 = left ? b.x + b.w : b.x, y2 = b.y + b.h / 2, mid = (x1 + x2) / 2;
      return `<path d="M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}"/>`;
    };
    let d = "";
    const root = at(tree.querySelector(".gm-root"));
    tree.querySelectorAll(".gm-side").forEach((side) => {
      const left = side.classList.contains("gm-left");
      const walk = (from, branchEl) => {
        const node = at(branchEl.querySelector(":scope > .gm-label > .gm-node"));
        d += curve(from, node, left);
        branchEl.querySelectorAll(":scope > .gm-kids > .gm-row > .gm-goal").forEach((g) => (d += curve(node, at(g), left)));
        branchEl.querySelectorAll(":scope > .gm-kids > .gm-branch").forEach((c) => walk(node, c));
      };
      side.querySelectorAll(":scope > .gm-branch").forEach((b) => walk(root, b));
    });
    tree.querySelector("svg").innerHTML = d;
  }

  function draw() {
    const box = $("#goalMap"), showMap = view() === "map";
    $$("#goalViewSwitch [data-goalview]").forEach((b) => b.classList.toggle("active", b.dataset.goalview === view()));
    $("#goalsGrid").hidden = view() !== "cards";
    $("#financeView").hidden = view() !== "money";
    if (view() === "money") drawFinance();
    box.hidden = !showMap;
    if (!showMap || !box.offsetWidth) return;
    const areas = kids(null), loose = goals().filter((g) => !placed(g)), narrow = box.clientWidth < NARROW;
    const scroller = box.querySelector(".gm-scroll"), keep = scroller && box.dataset.narrow === String(narrow) ? [scroller.scrollLeft, scroller.scrollTop] : null;
    box.dataset.narrow = narrow;
    const split = Math.ceil(areas.length / 2);
    const side = (list, cls) => `<div class="gm-side ${cls}">${list.map((n) => branch(n, narrow)).join("")}</div>`;
    const root = `<button type="button" class="gm-node gm-root" data-root>${esc(map().title)}</button>`;
    box.innerHTML = (areas.length
      ? `<p class="bento-sub gm-hint">Tap a name with ＋ to add a goal or a branch. The arrows only show or hide.</p><div class="gm-scroll"><div class="gm-tree${narrow ? " gm-outline" : ""}">${narrow ? root + side(areas, "") : `<svg aria-hidden="true"></svg>${side(areas.slice(0, split), "gm-left")}${root}${side(areas.slice(split), "gm-right")}`}</div></div>`
      : `<div class="gm-empty"><p>Lay your goals out as a mindmap, from your life areas down to each goal.</p>
          <button type="button" class="btn-sort" data-template>Use the starter map</button> <button type="button" class="pill-act" data-root>Start from blank</button></div>`)
      + (loose.length ? `<div class="gm-loose"><div class="bento-sub">Not on the map yet. Tap a goal to choose its branch.</div>${loose.map(chip).join("")}</div>` : "");
    const tree = box.querySelector(".gm-tree");
    if (!tree || narrow) return;
    links(tree);
    const scroll = box.querySelector(".gm-scroll");
    tree.style.zoom = Math.max(0.7, Math.min(1, scroll.clientWidth / (tree.offsetWidth + 8)));
    if (keep) [scroll.scrollLeft, scroll.scrollTop] = keep;
    else scroll.scrollLeft = (scroll.scrollWidth - scroll.clientWidth) / 2;
  }

  async function send(path, body) {
    const res = await api(path, "POST", body);
    state.data = res.data;
    renderAll();
  }
  const op = (body) => send("/api/goalmap", body);

  const branchOptions = (selected) => `<option value="">Not on the map</option>` + map().nodes.map((n) => [pathName(n), n.id]).sort()
    .map(([name, id]) => `<option value="${esc(id)}"${id === selected ? " selected" : ""}>${esc(name)}</option>`).join("");
  const termOptions = (t) => [["", "No term"], ["short", "Short term"], ["long", "Long term"]].map(([v, l]) => `<option value="${v}"${v === (t || "") ? " selected" : ""}>${l}</option>`).join("");

  /* one form in the modal: submit runs fn and disables the button until it answers */
  function onSubmit(form, fn) {
    $(form).onsubmit = async (e) => {
      e.preventDefault();
      const button = e.target.querySelector("[type=submit]");
      button.disabled = true;
      try { await fn(); } finally { button.disabled = false; }
    };
  }
  const nameForm = (id, label, value, button) => `<form id="${id}" class="gm-form"><label for="${id}Input">${label}</label>
    <div class="gm-inline"><input class="input" id="${id}Input" maxlength="60" required value="${esc(value)}"/><button class="btn-sort" type="submit">${button}</button></div></form>`;

  function openBranch(id) {
    const n = map().nodes.find((x) => x.id === id);
    if (!n) return;
    openModal(n.title, `
      <form id="gmGoal" class="gm-form"><label for="gmGoalInput">Add a goal here</label>
        <div class="gm-inline"><input class="input" id="gmGoalInput" maxlength="200" required/><select class="input" id="gmTerm">${termOptions("short")}</select><button class="btn-sort" type="submit">Add goal</button></div></form>
      ${nameForm("gmSub", "Add a branch under it", "", "Add branch")}
      ${nameForm("gmName", "Rename", n.title, "Save")}
      ${/^finances?$/i.test(pathName(n).split(" › ")[0]) ? `<button type="button" class="btn-sort" id="gmMoney">Monthly numbers</button> ` : ""}<button type="button" class="pill-act" id="gmDelete">Delete branch…</button>`);
    if ($("#gmMoney")) $("#gmMoney").onclick = () => { localStorage.setItem("nap_goalview", "money"); closeModal(); renderGoals(); };
    onSubmit("#gmGoal", async () => {
      const title = $("#gmGoalInput").value.trim();
      if (!title) return;
      localStorage.setItem("nap_goalfold", JSON.stringify({ ...folds(), [id]: false }));
      await send("/api/goal/add", { title, node_id: id, term: $("#gmTerm").value });
      closeModal();
    });
    onSubmit("#gmSub", async () => {
      localStorage.setItem("nap_goalfold", JSON.stringify({ ...folds(), [id]: false }));
      await op({ op: "add", parent: id, title: $("#gmSubInput").value });
      closeModal();
    });
    onSubmit("#gmName", async () => { await op({ op: "rename", id, title: $("#gmNameInput").value }); closeModal(); });
    $("#gmDelete").onclick = () => {
      openModal("Delete branch", `<p>Delete <b>${esc(n.title)}</b> and the branches under it? Goals on them are kept, under “Not on the map yet”.</p>
        <div class="gm-inline"><button type="button" class="btn-sort" id="gmYes">Delete</button><button type="button" class="pill-act" id="gmNo">Cancel</button></div>`);
      $("#gmYes").onclick = async () => { await op({ op: "delete", id }); closeModal(); };
      $("#gmNo").onclick = () => openBranch(id);
    };
  }

  function openRoot() {
    openModal(map().title, nameForm("gmSub", "Add a life area", "", "Add") + nameForm("gmName", "Rename the centre", map().title, "Save"));
    onSubmit("#gmSub", async () => { await op({ op: "add", parent: null, title: $("#gmSubInput").value }); closeModal(); });
    onSubmit("#gmName", async () => { await op({ op: "rename", id: "root", title: $("#gmNameInput").value }); closeModal(); });
  }

  /* "+ New Goal" while the map is showing: the same form, with a branch to choose */
  function newGoal() {
    openModal("New Goal", `<form id="gmNew" class="gm-form"><label for="gmNewTitle">Goal</label><input class="input" id="gmNewTitle" maxlength="200" required/>
      <label for="gmNewBranch">Branch</label><select class="input" id="gmNewBranch">${branchOptions("")}</select>
      <label for="gmNewTerm">Term</label><select class="input" id="gmNewTerm">${termOptions("short")}</select>
      <button class="btn-sort" type="submit">Create goal</button></form>`);
    onSubmit("#gmNew", async () => {
      const title = $("#gmNewTitle").value.trim(), node_id = $("#gmNewBranch").value;
      if (!title) return;
      if (node_id) localStorage.setItem("nap_goalfold", JSON.stringify({ ...folds(), ...Object.fromEntries(lineage(node_id).map((i) => [i, false])) }));
      await send("/api/goal/add", { title, node_id, term: $("#gmNewTerm").value });
      closeModal();
    });
  }
  const lineage = (id) => { const n = map().nodes.find((x) => x.id === id); return n ? [n.id, ...lineage(n.parent)] : []; };

  function openGoal(id) {
    const g = goals().find((x) => x.id === id);
    if (!g) return closeModal();
    const iso = !g.deadline || /^\d{4}-\d{2}-\d{2}$/.test(g.deadline);
    openModal("Edit goal", `
      <form id="gmEdit" class="gm-form"><label for="gmTitle">Goal</label><input class="input" id="gmTitle" maxlength="200" required value="${esc(g.title)}"/>
        <label for="gmReward">Reward</label><input class="input" id="gmReward" maxlength="200" value="${esc(g.reward)}"/>
        <label for="gmDeadline">Deadline</label><input class="input" id="gmDeadline" type="${iso ? "date" : "text"}" value="${esc(g.deadline)}"/>
        <button class="btn-sort" type="submit">Save</button></form>
      <div class="gm-inline">
        <select class="input" id="gmStatus" aria-label="Status">${STATUSES.map((s) => `<option${s === g.status ? " selected" : ""}>${s}</option>`).join("")}</select>
        <select class="input" id="gmTerm" aria-label="Term">${termOptions(g.term)}</select>
      </div>
      <div class="gm-form"><label for="gmBranch">Branch</label><select class="input" id="gmBranch">${branchOptions(g.node_id)}</select></div>
      ${goalActionsHtml(g)}
      <div class="gm-form"><label>One-off steps</label>
        ${g.steps.map((s) => `<div class="check-row"><div class="check-left"><button type="button" class="circle-chk ${s.done ? "done" : ""}" data-step="${esc(s.id)}" aria-label="Tick">✓</button>
          <input class="input gm-step${s.done ? " done" : ""}" data-rename="${esc(s.id)}" maxlength="200" aria-label="Step" value="${esc(s.text)}"/></div><button type="button" class="rm-btn" data-unstep="${esc(s.id)}" aria-label="Remove">✕</button></div>`).join("")}
      </div>
      <form id="gmStep" class="gm-inline"><input class="input" id="gmStepInput" maxlength="200" required placeholder="Add a step"/><button class="btn-sort" type="submit">Add</button></form>
      <button type="button" class="pill-act" id="gmRemove">Delete goal…</button>`);
    const update = async (change) => { await act("/api/goal/update", { goal_id: id, ...change }); openGoal(id); };
    onSubmit("#gmEdit", async () => {
      const title = $("#gmTitle").value.trim();
      if (!title) return;
      await send("/api/goal/update", { goal_id: id, title, reward: $("#gmReward").value, deadline: $("#gmDeadline").value });
      showToast("Saved");
      openGoal(id);
    });
    /* a step saves when you leave the box or press Enter; no redraw, so the next tap still lands */
    $$("#modalBody [data-rename]").forEach((i) => {
      i.onchange = () => { if (i.value.trim()) act("/api/goal/update", { goal_id: id, rename_step_id: i.dataset.rename, step_text: i.value }); };
      i.onkeydown = (e) => { if (e.key === "Enter") i.blur(); };
    });
    $("#gmStatus").onchange = (e) => update({ status: e.target.value });
    $("#gmTerm").onchange = (e) => update({ term: e.target.value });
    $("#gmBranch").onchange = (e) => update({ node_id: e.target.value });
    $$("#modalBody [data-step]").forEach((b) => (b.onclick = () => update({ toggle_step_id: b.dataset.step })));
    $$("#modalBody [data-unstep]").forEach((b) => (b.onclick = () => update({ remove_step_id: b.dataset.unstep })));
    onSubmit("#gmStep", () => update({ add_step_text: $("#gmStepInput").value }));
    bindGoalActions(g, () => openGoal(id));
    $("#gmRemove").onclick = () => {
      openModal("Delete goal", `<p>Delete <b>${esc(g.title)}</b> and its steps? Its unticked habits and tasks from this month on go too.</p>
        <div class="gm-inline"><button type="button" class="btn-sort" id="gmYes">Delete</button><button type="button" class="pill-act" id="gmNo">Cancel</button></div>`);
      $("#gmYes").onclick = async () => { await send("/api/goal/delete", { goal_id: id, today: todayIso() }); closeModal(); };
      $("#gmNo").onclick = () => openGoal(id);
    };
  }

  window.editGoal = openGoal;

  $("#goalMap").addEventListener("click", (e) => {
    const el = e.target.closest("button");
    if (!el) return;
    if (el.dataset.fold) {
      localStorage.setItem("nap_goalfold", JSON.stringify({ ...folds(), [el.dataset.fold]: el.dataset.to === "1" }));
      draw();
    } else if (el.dataset.goal) openGoal(el.dataset.goal);
    else if (el.dataset.node) openBranch(el.dataset.node);
    else if ("root" in el.dataset) openRoot();
    else if ("template" in el.dataset) op({ op: "template" });
  });
  $$("#goalViewSwitch [data-goalview]").forEach((b) => (b.onclick = () => { localStorage.setItem("nap_goalview", b.dataset.goalview); renderGoals(); }));

  const cards = window.renderGoals;
  window.renderGoals = () => { cards(); draw(); $("#btnAddGoal").onclick = view() === "map" && map().nodes.length ? newGoal : showAddGoalModal; };
  let width = 0;
  new ResizeObserver(([entry]) => {
    const w = Math.round(entry.contentRect.width);
    if (w && w !== width) { width = w; if (state.data) draw(); }
  }).observe($("#view-goals"));
})();
