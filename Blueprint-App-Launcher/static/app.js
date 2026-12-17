const state = {
  apps: [],
  activeTab: "all",
  search: "",
  activeLogAppId: null,
};

const el = {
  container: document.getElementById("appsContainer"),
  search: document.getElementById("searchInput"),
  runningCount: document.getElementById("runningCount"),
  startAllBtn: document.getElementById("startAllBtn"),
  stopAllBtn: document.getElementById("stopAllBtn"),
  logDrawer: document.getElementById("logDrawer"),
  logAppName: document.getElementById("logAppName"),
  logAppFolder: document.getElementById("logAppFolder"),
  logColorDot: document.getElementById("logColorDot"),
  logBody: document.getElementById("logBody"),
  closeLogsBtn: document.getElementById("closeLogsBtn"),
  refreshLogsBtn: document.getElementById("refreshLogsBtn"),
  toast: document.getElementById("toast"),
};

function showToast(msg) {
  el.toast.textContent = msg;
  el.toast.classList.add("show");
  setTimeout(() => el.toast.classList.remove("show"), 2600);
}

async function api(url, method = "GET", body = null) {
  const opts = { method, headers: { "Content-Type": "application/json" } };
  if (body) opts.body = JSON.stringify(body);
  const res = await fetch(url, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Request failed");
  return data;
}

function updateCounts() {
  const main = state.apps.filter((a) => a.tab === "main");
  const ind = state.apps.filter((a) => a.tab === "individual");
  const cli = state.apps.filter((a) => a.kind === "cli");
  const running = state.apps.filter((a) => a.status === "running");

  document.getElementById("count-all").textContent = state.apps.length;
  document.getElementById("count-main").textContent = main.length;
  document.getElementById("count-individual").textContent = ind.length;
  document.getElementById("count-cli").textContent = cli.length;
  el.runningCount.textContent = running.length;
}

function matchesFilter(app) {
  if (state.activeTab === "main" && app.tab !== "main") return false;
  if (state.activeTab === "individual" && app.tab !== "individual") return false;
  if (state.activeTab === "cli" && app.kind !== "cli") return false;

  if (!state.search) return true;
  const q = state.search.toLowerCase();
  return (
    app.name.toLowerCase().includes(q) ||
    app.folder.toLowerCase().includes(q) ||
    app.stack.toLowerCase().includes(q) ||
    String(app.activePort || app.port || "").includes(q)
  );
}

function renderCard(app) {
  const isIndividual = app.tab === "individual";
  const isRunning = app.status === "running";
  const isBlueprint = app.kind === "blueprint";

  const portLabel = app.activePort
    ? `:${app.activePort}${app.portInUseExternal ? " (busy → auto-free on start)" : ""}`
    : app.kind === "cli"
    ? "CLI / Suite"
    : "No Server";

  const openBtn =
    isRunning && app.url
      ? `<a class="btn btn-sm btn-accent" href="${app.url}" target="_blank" rel="noopener">↗ Open ${app.activePort}</a>`
      : "";

  const startStopBtn = isBlueprint
    ? `<button class="btn btn-sm btn-ghost" disabled>Blueprint Only</button>`
    : isRunning
    ? `<button class="btn btn-sm btn-danger" onclick="handleStop('${app.id}')">■ Stop</button>
       <button class="btn btn-sm btn-ghost" onclick="handleRestart('${app.id}')">↻ Restart</button>`
    : `<button class="btn btn-sm btn-accent" onclick="handleStart('${app.id}')">▶ ${
        app.kind === "cli" ? "Run" : "Start"
      }</button>`;

  const logsBtn = !isBlueprint
    ? `<button class="btn btn-sm btn-ghost" onclick="openLogs('${app.id}')">📄 Logs</button>`
    : "";

  return `
    <article class="card ${isIndividual ? "individual-card" : ""}" style="--accent: ${app.color}">
      <div class="card-top">
        <div class="card-title-wrap">
          <h3>${app.name}</h3>
          <span class="folder-pill">📁 ${app.folder}</span>
        </div>
        <span class="status-badge status-${app.status}">${app.status}</span>
      </div>

      <p class="card-desc">${app.description}</p>

      <div class="meta-row">
        <span class="stack-label">${app.stack}</span>
        <div style="display:flex;align-items:center;gap:8px;">
          ${
            isIndividual
              ? `<span class="color-tag"><span class="color-swatch"></span>${app.colorName}</span>`
              : ""
          }
          <span class="port-badge ${app.portInUseExternal ? "conflict" : ""}">${portLabel}</span>
        </div>
      </div>

      <div class="card-actions">
        ${startStopBtn}
        ${openBtn}
        ${logsBtn}
      </div>
    </article>
  `;
}

function render() {
  updateCounts();
  const filtered = state.apps.filter(matchesFilter);

  if (filtered.length === 0) {
    el.container.innerHTML = `<p style="color:var(--muted);padding:24px 0;">No apps match the current tab/filter.</p>`;
    return;
  }

  if (state.activeTab === "all") {
    const mainApps = filtered.filter((a) => a.tab === "main");
    const indApps = filtered.filter((a) => a.tab === "individual");
    let html = "";
    if (mainApps.length) {
      html += `<h2 class="section-heading">📂 Main Projects (Project1 – Project9)</h2>`;
      html += `<div class="grid">${mainApps.map(renderCard).join("")}</div>`;
    }
    if (indApps.length) {
      html += `<h2 class="section-heading">🎨 Individual Projects (Distinct Color per App)</h2>`;
      html += `<div class="grid">${indApps.map(renderCard).join("")}</div>`;
    }
    el.container.innerHTML = html;
  } else {
    el.container.innerHTML = `<div class="grid">${filtered.map(renderCard).join("")}</div>`;
  }
}

async function refreshApps() {
  try {
    const data = await api("/api/apps");
    state.apps = data.apps;
    render();
  } catch (err) {
    console.error(err);
  }
}

window.handleStart = async (id) => {
  try {
    const data = await api(`/api/apps/${id}/start`, "POST");
    showToast(`Started ${data.app.name}${data.app.activePort ? ` on :${data.app.activePort}` : ""}`);
    await refreshApps();
    openLogs(id);
  } catch (err) {
    showToast(`Error: ${err.message}`);
  }
};

window.handleStop = async (id) => {
  try {
    const data = await api(`/api/apps/${id}/stop`, "POST");
    showToast(`Stopped ${data.app.name}`);
    await refreshApps();
  } catch (err) {
    showToast(`Error: ${err.message}`);
  }
};

window.handleRestart = async (id) => {
  try {
    const data = await api(`/api/apps/${id}/restart`, "POST");
    showToast(`Restarted ${data.app.name}`);
    await refreshApps();
    openLogs(id);
  } catch (err) {
    showToast(`Error: ${err.message}`);
  }
};

window.openLogs = async (id) => {
  state.activeLogAppId = id;
  const app = state.apps.find((a) => a.id === id);
  if (app) {
    el.logAppName.textContent = app.name;
    el.logAppFolder.textContent = app.folder;
    el.logColorDot.style.background = app.color;
  }
  el.logDrawer.classList.remove("hidden");
  await fetchActiveLogs();
};

async function fetchActiveLogs() {
  if (!state.activeLogAppId) return;
  try {
    const data = await api(`/api/apps/${state.activeLogAppId}/logs`);
    el.logBody.textContent = data.logs.length ? data.logs.join("\n") : "[hub] No log output yet.";
    el.logBody.scrollTop = el.logBody.scrollHeight;
  } catch (err) {
    el.logBody.textContent = `Failed to load logs: ${err.message}`;
  }
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.activeTab = btn.dataset.tab;
    render();
  });
});

el.search.addEventListener("input", (e) => {
  state.search = e.target.value.trim();
  render();
});

el.startAllBtn.addEventListener("click", async () => {
  try {
    showToast("Starting all web apps on conflict-free ports...");
    await api("/api/apps/start-all-web", "POST");
    await refreshApps();
    showToast("All web apps started.");
  } catch (err) {
    showToast(`Error: ${err.message}`);
  }
});

el.stopAllBtn.addEventListener("click", async () => {
  try {
    await api("/api/apps/stop-all", "POST");
    await refreshApps();
    showToast("All running apps stopped.");
  } catch (err) {
    showToast(`Error: ${err.message}`);
  }
});

el.closeLogsBtn.addEventListener("click", () => {
  state.activeLogAppId = null;
  el.logDrawer.classList.add("hidden");
});

el.refreshLogsBtn.addEventListener("click", fetchActiveLogs);

refreshApps();
setInterval(() => {
  refreshApps();
  if (state.activeLogAppId) fetchActiveLogs();
}, 2500);

