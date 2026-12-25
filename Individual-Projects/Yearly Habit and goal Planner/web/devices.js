/* Connect a device: personal tokens for /api/ingest (SOP 13). Needs app.js helpers: api, openModal, escapeHtml, showToast, todayIso. */
(function () {
  const esc = escapeHtml;

  function recipe(token) {
    const url = `${location.origin}/api/ingest`;
    const body = `{"date":"${todayIso()}","source":"my-phone","metrics":{"steps":8421,"sleep_h":7.2,"move_min":34}}`;
    return `
      <h4>Try it from a terminal</h4>
      <div class="dev-code">curl -X POST ${esc(url)} \\
  -H "Authorization: Bearer ${esc(token || "YOUR_TOKEN")}" \\
  -H "Content-Type: application/json" \\
  -d '${esc(body)}'</div>
      <h4>iPhone: a Shortcut that runs every evening</h4>
      <p>1. Shortcuts &rarr; Automation &rarr; Time of Day (9 pm, daily).<br>
      2. <b>Find Health Samples</b> (Steps, today) &rarr; <b>Calculate Statistics</b> (Sum). Repeat for Sleep or Exercise if you want them.<br>
      3. <b>Get Contents of URL</b>: URL <code>${esc(url)}</code>, Method POST, header <code>Authorization: Bearer …</code>, JSON body with <code>date</code> (Format Date, yyyy-MM-dd) and <code>metrics</code>.<br>
      </p>
      <h4>Android: HTTP Shortcuts or Tasker</h4>
      <p>1. Install <b>HTTP Shortcuts</b> (free) and make a shortcut: Method POST, URL <code>${esc(url)}</code>.<br>
      2. Header <code>Authorization</code> = <code>Bearer …</code>, header <code>Content-Type</code> = <code>application/json</code>.<br>
      3. Body type JSON: <code>{"source":"android","metrics":{"steps":8421}}</code>. Add a schedule (daily, 9 pm) or a trigger from Tasker / MacroDroid with the value read from Health Connect.<br>
      Each key can push up to 60 times an hour.</p>
      <p>Allowed numbers: steps, sleep_h, move_min, active_kcal, resting_hr, hrv_ms, weight_kg, mindful_min. Anything you type on Today wins over a device value.</p>`;
  }

  function ago(iso) {
    const mins = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
    return mins < 2 ? "just now" : mins < 90 ? `${mins} min ago` : mins < 2880 ? `${Math.round(mins / 60)} h ago` : `${Math.round(mins / 1440)} d ago`;
  }

  function render(tokens, fresh) {
    const rows = tokens.map((t) => `
      <div class="dev-row"><b>${esc(t.label)}</b><small>added ${esc(String(t.created).slice(0, 10))} · ${t.last_used ? `last used ${esc(ago(t.last_used))}` : "never used"}</small>
        <button class="rm-btn" type="button" title="Revoke" aria-label="Revoke ${esc(t.label)}" onclick="revokeDeviceToken('${esc(t.id)}')">×</button></div>`).join("");
    openModal("Connect a device", `
      <div class="dev-modal">
        <p>Your phone or watch gets its own key. It can only send health numbers to Today. It cannot read your planner or sign in as you, and you can revoke it any time.</p>
        ${fresh ? `<p class="dev-warn">Copy this key now. It is shown only once.</p>
          <div class="dev-secret" id="devSecret">${esc(fresh)}</div>
          <button class="t-btn hot" type="button" onclick="copyDeviceKey()">Copy key</button>` : ""}
        ${rows || `<p>No devices connected yet.</p>`}
        <div class="dev-new">
          <input id="devLabel" class="t-input" maxlength="40" placeholder="Name it: My iPhone" />
          <button class="t-btn hot" type="button" onclick="createDeviceToken()">New key</button>
        </div>
        ${recipe(fresh)}
      </div>`);
  }

  async function refresh(fresh) {
    const { tokens } = await api("/api/devices");
    render(tokens, fresh);
  }

  const guard = (fn) => (...a) => fn(...a).catch((err) => showToast(err.message));
  window.openDeviceModal = guard(() => refresh(null));
  window.createDeviceToken = guard(async () => {
    const r = await api("/api/devices/create", "POST", { label: document.getElementById("devLabel").value });
    await refresh(r.token);
  });
  window.revokeDeviceToken = guard(async (id) => {
    if (!confirm("Revoke this key? The device will stop syncing.")) return;
    await api("/api/devices/revoke", "POST", { id });
    await refresh(null);
  });
  window.copyDeviceKey = guard(async () => {
    await navigator.clipboard.writeText(document.getElementById("devSecret").textContent);
    showToast("Key copied");
  });
})();
