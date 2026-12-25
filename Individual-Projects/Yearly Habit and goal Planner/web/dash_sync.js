/* Dashboards: keep the choice on the account and manage the custom dashboard. SOP: architecture/14_dashboards.md, 14b_custom_dashboard.md
   Loads after the Today script and after app.js (needs state, api, openModal, closeModal, showToast, escapeHtml). */
(() => {
  const KEY = "nap_dash";
  const prefs = () => (state.data && state.data.vitals && state.data.vitals.prefs) || {};
  const AI_PROMPT = [
    "Build ONE self-contained HTML file (inline CSS and JS only, no external requests) for my daily planner dashboard.",
    "It runs in a sandboxed iframe. On load it must send parent.postMessage({nap:1,type:'ready'},'*') and listen for messages {nap:1,type:'snapshot',data}.",
    "data = {date,name,theme:{accent,light},score:{done,total,percent},habits:[{id,name,done,streak}],tasks:[{id,title,done}],quests:[{id,title,xp,done}],vitals:{water,sleep,move,reading,mood,energy},sleep_7d:[{date,hours}],device:{steps,...}}.",
    "To change things send parent.postMessage({nap:1,type:'action',action,payload},'*') with action one of: toggle_task{id}, toggle_habit{id}, toggle_quest{id}, add_task{title}, set_vital{key:'water|sleep|move|reading|mood|energy',value}.",
    "Re-render whenever a new snapshot arrives. Use theme.accent as the accent colour. Make it look great on a dark background.",
  ].join("\n");

  // 1. The account wins over this browser; an older browser-only choice is copied up once.
  const base = window.renderToday;
  let checked = false;
  window.renderToday = function () {
    if (!checked && state.data) {
      checked = true;
      const want = prefs().dashboard;
      if (Object.prototype.hasOwnProperty.call(DASH_FILES, want || "") && want !== window.NAP_DASH && sessionStorage.getItem("nap_dash_sync") !== want) {
        sessionStorage.setItem("nap_dash_sync", want); // guard: never reload twice for the same value
        localStorage.setItem(KEY, want);
        location.reload();
        return;
      }
      if (!want && localStorage.getItem(KEY)) api("/api/vitals", "POST", { prefs: { dashboard: window.NAP_DASH } }).catch(() => {});
    }
    return base.apply(this, arguments);
  };

  // 2. Choosing a dashboard saves it to the account first, then switches (SOP 14 reloads the page).
  const pick = window.setDashboard;
  window.setDashboard = async (id) => {
    if (id === window.NAP_DASH) return closeModal();
    if (id === "custom" && !prefs().custom_dashboard) return window.showCustomDashboardModal();
    try { await api("/api/vitals", "POST", { prefs: { dashboard: id } }); } catch (err) { return showToast(err.message); }
    pick(id);
  };

  // 3. A "bring your own" row under the built-in dashboards in the 🎨 menu.
  const theme = window.showThemeModal;
  window.showThemeModal = function () {
    theme.apply(this, arguments);
    const box = document.querySelector("#modalBody > div");
    if (!box) return;
    const c = prefs().custom_dashboard;
    const tilesBtn = document.createElement("button");
    tilesBtn.className = `eq-btn ${window.NAP_DASH === "tiles" ? "active" : ""}`;
    tilesBtn.style.cssText = "padding:11px;font-size:13px";
    tilesBtn.setAttribute("onclick", "setDashboard('tiles')");
    tilesBtn.textContent = "▥ My tiles — build your own from your data";
    box.appendChild(tilesBtn);
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:8px";
    row.innerHTML = `<button class="eq-btn ${window.NAP_DASH === "custom" ? "active" : ""}" style="flex:1;padding:11px;font-size:13px" onclick="setDashboard('custom')">⬡ ${c ? escapeHtml(c.name) : "Bring your own dashboard"}</button>`
      + (c ? `<button class="eq-btn" style="padding:11px;font-size:13px" onclick="showCustomDashboardModal()">Edit</button>` : "");
    box.appendChild(row);
  };

  // 4. Upload / paste / remove.
  async function save(body, then) {
    try { await api("/api/vitals", "POST", { prefs: body }); } catch (err) { return showToast(err.message); }
    then();
  }

  window.showCustomDashboardModal = function () {
    const c = prefs().custom_dashboard;
    openModal("Bring your own dashboard", `
      <p class="dash-note">Paste or upload one HTML file. It runs in a locked box: it cannot see your login or reach the internet. It only receives today's numbers and can ask for a few actions (tick a task or habit, add a task, log water, sleep, move, reading, mood).</p>
      <div class="form-group"><label>Name</label><input class="input" id="cdName" maxlength="60" placeholder="My dashboard" value="${escapeHtml(c ? c.name : "")}" /></div>
      <div class="form-group"><label>HTML</label><textarea class="input dash-html" id="cdHtml" rows="9" spellcheck="false" placeholder="&lt;!doctype html&gt; …">${escapeHtml(c ? c.html : "")}</textarea></div>
      <div class="dash-actions">
        <input type="file" id="cdFile" accept=".html,text/html" />
        <a class="pill-act" href="/dashboard_starter.html" download="my-dashboard.html">⬇ Starter file</a>
        <button class="pill-act" id="cdPrompt" type="button">⎘ Copy prompt for my AI</button>
      </div>
      <div class="dash-actions">
        <button class="btn-sort" id="cdSave" type="button">Save and use</button>
        ${c ? `<button class="pill-act" id="cdRemove" type="button">Remove</button>` : ""}
      </div>
      <small class="dash-note" id="cdSize"></small>`);
    const html = $("#cdHtml"), size = () => { $("#cdSize").textContent = `${(new Blob([html.value]).size / 1000).toFixed(1)} KB of 100 KB`; };
    html.oninput = size; size();
    $("#cdFile").onchange = async (e) => {
      const f = e.target.files[0];
      if (!f) return;
      html.value = await f.text();
      if (!$("#cdName").value) $("#cdName").value = f.name.replace(/\.html?$/i, "");
      size();
    };
    $("#cdPrompt").onclick = async () => {
      try { await navigator.clipboard.writeText(AI_PROMPT); showToast("Prompt copied"); } catch { showToast("Copy failed"); }
    };
    $("#cdSave").onclick = () => {
      if (!html.value.trim()) return showToast("Paste or upload some HTML first");
      save({ custom_dashboard: { name: $("#cdName").value.trim(), html: html.value }, dashboard: "custom" }, () => {
        localStorage.setItem(KEY, "custom");
        location.reload();
      });
    };
    if (c) $("#cdRemove").onclick = () => save({ custom_dashboard: null }, () => {
      if (window.NAP_DASH === "custom") { localStorage.setItem(KEY, "focus"); location.reload(); } else { closeModal(); showToast("Removed"); }
    });
  };
})();
