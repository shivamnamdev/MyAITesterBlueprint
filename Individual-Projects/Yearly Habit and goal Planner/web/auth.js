/* Sign-in for the cloud app (SOP 08). Local mode: /api/config says cloud:false and this does nothing. */
(function () {
  const KEY = "nap_session";
  let cfg = { cloud: false };
  let session = null;

  const save = (s) => { session = s; s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch { return null; } };

  async function gotrue(path, body, token) {
    const res = await fetch(`${cfg.supabase_url}/auth/v1/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: cfg.supabase_anon_key, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body || {}),
    });
    const text = await res.text();
    const json = text ? JSON.parse(text) : {};
    if (!res.ok) throw new Error(json.error_description || json.msg || json.message || "Sign-in failed");
    return json;
  }

  const toSession = (j) => ({
    access_token: j.access_token,
    refresh_token: j.refresh_token,
    expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600),
    email: j.user?.email || "",
  });

  async function refresh() {
    if (!session?.refresh_token) throw new Error("Sign in required");
    const j = await gotrue("token?grant_type=refresh_token", { refresh_token: session.refresh_token });
    save({ ...toSession(j), email: j.user?.email || session.email });
  }

  function showLogin(notice) {
    document.body.classList.add("auth-locked");
    let el = document.getElementById("authOverlay");
    if (!el) {
      el = document.createElement("div");
      el.id = "authOverlay";
      document.body.appendChild(el);
    }
    el.innerHTML = `
      <form class="auth-card" id="authForm" novalidate>
        <div class="auth-brand">✦ NOT ANOTHER PLANNER</div>
        <h2 id="authTitle">Sign in</h2>
        <p class="auth-sub">Your planner is private to your account.</p>
        <label>Email<input id="authEmail" type="email" autocomplete="email" required></label>
        <label>Password<input id="authPass" type="password" autocomplete="current-password" minlength="8" required></label>
        <div class="auth-msg" id="authMsg" role="alert">${notice ? escapeHtmlAuth(notice) : ""}</div>
        <button class="btn-sort auth-go" id="authGo" type="submit">Sign in</button>
        <button class="auth-switch" id="authSwitch" type="button">New here? Create an account</button>
      </form>`;
    let mode = "signin";
    const $a = (id) => document.getElementById(id);
    const setMode = (m) => {
      mode = m;
      $a("authTitle").textContent = m === "signin" ? "Sign in" : "Create your account";
      $a("authGo").textContent = m === "signin" ? "Sign in" : "Sign up";
      $a("authSwitch").textContent = m === "signin" ? "New here? Create an account" : "Have an account? Sign in";
      $a("authPass").autocomplete = m === "signin" ? "current-password" : "new-password";
      $a("authMsg").textContent = "";
    };
    $a("authSwitch").onclick = () => setMode(mode === "signin" ? "signup" : "signin");
    $a("authForm").onsubmit = async (e) => {
      e.preventDefault();
      const email = $a("authEmail").value.trim(), password = $a("authPass").value;
      const msg = (t) => { $a("authMsg").textContent = t; };
      if (!email || !password) return msg("Enter your email and password.");
      if (mode === "signup" && password.length < 8) return msg("Use at least 8 characters for the password.");
      $a("authGo").disabled = true;
      try {
        const j = mode === "signup"
          ? await gotrue("signup", { email, password })
          : await gotrue("token?grant_type=password", { email, password });
        if (!j.access_token) { msg("Check your email to confirm your account, then sign in."); setMode("signin"); $a("authMsg").textContent = "Check your email to confirm your account, then sign in."; return; }
        save(toSession(j));
        location.reload();
      } catch (err) {
        msg(err.message);
      } finally {
        $a("authGo").disabled = false;
      }
    };
    $a("authEmail").focus();
  }

  function escapeHtmlAuth(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  const Auth = {
    get cloud() { return cfg.cloud; },
    get email() { return session?.email || ""; },
    header() { return session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}; },
    /** Resolves when the user may use the app. In cloud mode with no session it shows the login screen and never resolves. */
    async ready() {
      try {
        const res = await fetch("/api/config");
        cfg = res.ok ? await res.json() : { cloud: false };
      } catch { cfg = { cloud: false }; }
      if (!cfg.cloud) return;
      session = load();
      if (session && session.expires_at - Math.floor(Date.now() / 1000) < 60) {
        try { await refresh(); } catch { save(null); }
      }
      if (!session) { showLogin(); return new Promise(() => {}); }
      const btn = document.getElementById("btnSignOut");
      if (btn) { btn.hidden = false; btn.title = `Signed in as ${session.email}. Click to sign out.`; btn.onclick = Auth.signOut; }
    },
    /** Called by api() on a 401: the session is gone, show the login screen. */
    expired() { save(null); showLogin("Your session ended. Please sign in again."); },
    async signOut() {
      try { if (session) await gotrue("logout", {}, session.access_token); } catch { /* signing out locally is enough */ }
      save(null);
      location.reload();
    },
  };
  window.Auth = Auth;
})();
