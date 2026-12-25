/* Sign in with Google for the cloud app (SOP 08). Local mode: /api/config says cloud:false and this does nothing. */
(function () {
  const KEY = "nap_session";
  const GIS = "https://accounts.google.com/gsi/client";
  let cfg = { cloud: false };
  let session = null;

  const save = (s) => { session = s; s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function loadGoogle() {
    if (window.google?.accounts?.id) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = GIS; s.async = true;
      s.onload = resolve;
      s.onerror = () => reject(new Error("Could not load Google sign-in. Check your connection."));
      document.head.appendChild(s);
    });
  }

  async function exchange(credential) {
    const res = await fetch("/api/auth/google", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ credential }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(json.error || "Sign-in failed");
    save({ access_token: json.token, expires_at: json.expires_at, email: json.email, name: json.name || "" });
    location.reload();
  }

  async function showLogin(notice) {
    document.body.classList.add("auth-locked");
    let el = document.getElementById("authOverlay");
    if (!el) { el = document.createElement("div"); el.id = "authOverlay"; document.body.appendChild(el); }
    el.innerHTML = `
      <div class="auth-card">
        <div class="auth-brand">✦ NOT ANOTHER PLANNER</div>
        <h2>Sign in</h2>
        <p class="auth-sub">Your planner is private to your Google account.</p>
        <div id="authGoogle" class="auth-google"></div>
        <div class="auth-msg" id="authMsg" role="alert">${notice ? esc(notice) : ""}</div>
      </div>`;
    const msg = (t) => { const m = document.getElementById("authMsg"); if (m) m.textContent = t; };
    try {
      await loadGoogle();
      google.accounts.id.initialize({
        client_id: cfg.google_client_id,
        auto_select: false,
        callback: (r) => exchange(r.credential).catch((e) => msg(e.message)),
      });
      google.accounts.id.renderButton(document.getElementById("authGoogle"), { theme: "filled_black", size: "large", text: "signin_with", width: 300 });
    } catch (e) {
      msg(e.message);
    }
  }

  const Auth = {
    get cloud() { return cfg.cloud; },
    get email() { return session?.email || ""; },
    get name() { return session?.name || cfg.user_name || ""; },   // cloud: the Google first name; local: the computer account's
    header() { return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}; },
    /** Resolves when the user may use the app. In cloud mode with no valid session it shows the login screen and never resolves. */
    async ready() {
      try {
        const res = await fetch("/api/config");
        cfg = res.ok ? await res.json() : { cloud: false };
      } catch { cfg = { cloud: false }; }
      if (!cfg.cloud) return;
      session = load();
      if (session && session.expires_at <= Math.floor(Date.now() / 1000)) { save(null); showLogin("Your session ended. Please sign in again."); return new Promise(() => {}); }
      if (!session) { showLogin(); return new Promise(() => {}); }
      const btn = document.getElementById("btnSignOut");
      if (btn) { btn.hidden = false; btn.title = `Signed in as ${session.email}. Click to sign out.`; btn.onclick = Auth.signOut; }
    },
    /** Called by api() on a 401: the session is gone, show the login screen. */
    expired() { save(null); showLogin("Your session ended. Please sign in again."); },
    signOut() {
      save(null);
      try { window.google?.accounts?.id?.disableAutoSelect(); } catch { /* not loaded */ }
      location.reload();
    },
  };
  window.Auth = Auth;
})();
