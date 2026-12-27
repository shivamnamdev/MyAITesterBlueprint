/* Today: journal upgrade, quote of the day, challenges, important days. SOPs: architecture/21 to 24.
   Works with every dashboard that has the shared cards (Focus and Classic). Needs app.js globals. */
(() => {
  const L = window.ExtrasLogic;
  const esc = escapeHtml;
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    pen: svg('<path d="M4 20l4-1L19 8l-3-3L5 16l-1 4zM14 7l3 3"/>'),
    spark: svg('<path d="M12 3c1 5 4 8 9 9-5 1-8 4-9 9-1-5-4-8-9-9 5-1 8-4 9-9z"/>'),
    mic: svg('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4"/>'),
    flag: svg('<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>'),
    cal: svg('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/>'),
  };
  const head = (icon, label, meta) => `<div class="t-head"><span class="t-icon">${ICON[icon]}</span><span class="t-label">${label}</span><span class="t-meta">${meta || ""}</span></div>`;
  const today = () => todayIso();
  const data = () => state.data || {};
  const prefs = () => (data().vitals && data().vitals.prefs) || {};
  const post = async (path, body) => {
    try { const res = await api(path, "POST", body); state.data = res.data; renderAll(); return true; }
    catch (err) { showToast(err.message || "Could not save"); return false; }
  };
  const dot = '<span class="ev-dot" aria-hidden="true"></span>';
  const fmtDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  const when = (n) => (n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : n < 0 ? `${-n} days ago` : `in ${n} days`);

  /* ---------- journal: One line for today ---------- */
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let listening = null;   // the active recogniser, while the mic is on

  function journal() {
    const el = document.getElementById("todayLine");
    if (!el || listening) return;
    const days = (data().vitals || {}).days || {};
    const year = new Date().getFullYear(), date = today();
    const counts = L.monthCounts(days, year), max = Math.max(1, ...counts), mo = new Date().getMonth();
    const past = Object.entries(days).filter(([d, v]) => d < date && v.one_line).sort().reverse().slice(0, 3);
    const html = `${head("pen", "One line for today - Journal", `${L.daysWritten(days, year)} days written in ${year}`)}
      <div class="x-line">
        <textarea class="t-input t-line" data-change="one_line" placeholder="What mattered most today?">${esc((days[date] || {}).one_line || "")}</textarea>
        ${SR ? `<button type="button" class="x-mic" data-x="mic" aria-label="Speak instead" title="Speak instead">${ICON.mic}</button>` : ""}
      </div>
      <div class="x-months" title="Days written each month">${counts.map((n, i) => `<div class="${i === mo ? "now" : ""}"><i style="height:${Math.max(6, Math.round((n / max) * 100))}%"></i><span>${"JFMAMJJASOND"[i]}</span></div>`).join("")}</div>
      <div class="t-past">${past.map(([d, v]) => `<div><span>${d.slice(5)}</span>${esc(v.one_line)}</div>`).join("")}</div>`;
    if (el.dataset.xj === html && el.querySelector(".x-line")) return;   // unchanged and still ours
    if (document.activeElement && el.contains(document.activeElement) && document.activeElement.tagName === "TEXTAREA") return;   // never rewrite while typing
    el.innerHTML = html;
    el.dataset.xj = html;
  }

  function toggleMic(btn) {
    const ta = document.querySelector("#todayLine textarea");
    if (!ta) return;
    if (listening) { listening.stop(); return; }
    if (!localStorage.getItem("nap_mic_note")) {
      localStorage.setItem("nap_mic_note", "1");
      showToast("Your browser turns speech into text on its maker's servers.");
    }
    const rec = new SR();
    rec.lang = navigator.language || "en-US";
    rec.interimResults = true;
    rec.continuous = true;
    const base = ta.value ? ta.value.replace(/\s*$/, " ") : "";
    let finalText = "";
    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t; else interim += t;
      }
      ta.value = (base + finalText + interim).slice(0, 500);
    };
    const finish = () => {
      listening = null;
      btn.classList.remove("on");
      btn.title = "Speak instead";
      ta.value = ta.value.trim();
      ta.dispatchEvent(new Event("change", { bubbles: true }));   // saves like a typed line
    };
    rec.onend = finish;
    rec.onerror = (e) => { if (e.error === "not-allowed" || e.error === "service-not-allowed") showToast("Allow the microphone to speak your line."); };
    listening = rec;
    btn.classList.add("on");
    btn.title = "Listening… tap to stop";
    try { rec.start(); } catch { finish(); }
  }

  /* ---------- quote of the day ---------- */
  let shift = 0;
  function quote() {
    const nav = document.querySelector(".topbar .nav-tabs");
    if (!nav || !state.data) return;
    let el = document.getElementById("sideQuote");
    if (!el) { el = document.createElement("div"); el.id = "sideQuote"; nav.after(el); }
    const own = (prefs().quote || {}).text;
    const text = own || L.quoteFor(today(), shift);
    set(el, `<p>${esc(text)}</p><div class="sq-acts"><button type="button" data-x="quote-next" title="Show another line" aria-label="Another quote">↻</button><button type="button" data-x="quote-own" title="${own ? "Change my line" : "Use my own line"}" aria-label="Use my own quote">✎</button></div>`);
  }
  function ownQuoteModal() {
    const own = (prefs().quote || {}).text || "";
    openModal("Your quote of the day", `<form id="xQuoteForm" class="gm-form"><label for="xQuoteText">Shown instead of the built-in quote</label>
      <textarea class="input" id="xQuoteText" maxlength="200" rows="3" style="width:100%">${esc(own)}</textarea>
      <div class="gm-inline"><button class="btn-sort" type="submit">Save</button>${own ? `<button class="pill-act" type="button" id="xQuoteClear">Back to built-in quotes</button>` : ""}</div></form>`);
    $("#xQuoteForm").onsubmit = async (e) => {
      e.preventDefault();
      const text = $("#xQuoteText").value.trim();
      if (await post("/api/vitals", { prefs: { quote: text ? { text } : null } })) closeModal();
    };
    if ($("#xQuoteClear")) $("#xQuoteClear").onclick = async () => { if (await post("/api/vitals", { prefs: { quote: null } })) closeModal(); };
    setTimeout(() => $("#xQuoteText") && $("#xQuoteText").focus(), 30);
  }

  /* ---------- challenges ---------- */
  const PRESETS = [
    { icon: "🌿", title: "Alcohol-free weekdays", days: 14, level: "steady", cat: "Health" },
    { icon: "🍃", title: "Alcohol-free", days: 30, level: "bold", cat: "Health" },
    { icon: "🌅", title: "7-day morning routine", days: 7, level: "easy", cat: "Habits" },
    { icon: "🚶", title: "21-day daily walk", days: 21, level: "steady", cat: "Health" },
    { icon: "💸", title: "30-day no-spend streak", days: 30, level: "bold", cat: "Money" },
    { icon: "📵", title: "Phone-free evenings", days: 14, level: "steady", cat: "Mind" },
    { icon: "📖", title: "Read 15 pages daily", days: 21, level: "easy", cat: "Mind" },
    { icon: "🧘", title: "10 minutes of quiet each day", days: 14, level: "easy", cat: "Mind" },
    { icon: "💧", title: "Eight glasses of water", days: 14, level: "easy", cat: "Health" },
    { icon: "🏦", title: "Save something every day", days: 21, level: "steady", cat: "Money" },
  ];
  const LEVEL = { easy: "Easy", steady: "Steady", bold: "Bold" };
  const bar = (s) => `<div class="x-bar"><i style="width:${s.pct}%"></i></div>`;
  const active = () => (data().challenges || []);

  function challengeRow(c, compact) {
    const s = L.challengeStats(c, today());
    return `<div class="x-ch">
      <div class="x-ch-top"><b>${esc(c.icon)} ${esc(c.title)}</b><span>${s.done} of ${s.total} days</span></div>
      ${bar(s)}
      <div class="x-ch-foot"><span>${s.finished ? "Finished. Well done." : `${s.left} to go${s.streak > 1 ? ` · ${s.streak} day streak` : ""}`}</span>
        ${s.finished ? `<button type="button" class="t-btn ghost" data-x="ch-del" data-id="${esc(c.id)}">Remove</button>`
          : `<button type="button" class="t-btn ${s.doneToday ? "" : "hot"}" data-x="ch-done" data-id="${esc(c.id)}">${s.doneToday ? "✓ Done today" : "Done today"}</button>`}
        <button type="button" class="t-x" data-x="ch-edit" data-id="${esc(c.id)}" aria-label="Edit challenge" title="Edit">✎</button>
        ${compact ? "" : `<button type="button" class="t-x" data-x="ch-del" data-id="${esc(c.id)}" aria-label="Remove challenge">×</button>`}</div></div>`;
  }
  function challenges() {
    const el = host("todayChallenges");
    if (!el) return;
    const list = active();
    const body = list.length
      ? list.slice(0, 3).map((c) => challengeRow(c, true)).join("") + (list.length > 3 ? `<div class="t-foot">+${list.length - 3} more</div>` : "")
      : `<div class="t-empty">No challenge yet. Try alcohol-free, a 21-day walk or a no-spend month.</div>`;
    set(el, `${head("flag", "Challenges", list.length ? `${list.length} active` : "")}<div class="x-chs">${body}</div><div class="x-btns"><button type="button" class="t-btn hot" data-x="ch-browse">${list.length ? "Browse" : "Start one"}</button></div>`);
  }
  let chCat = "All";
  function challengePopup() {
    const cats = ["All", "Health", "Mind", "Money", "Habits"];
    const list = active();
    const shown = PRESETS.filter((p) => chCat === "All" || p.cat === chCat);
    openModal("Challenges", `
      <div class="x-chips">${cats.map((c) => `<button type="button" class="x-chip ${c === chCat ? "on" : ""}" data-x="ch-cat" data-cat="${c}">${c}</button>`).join("")}</div>
      ${list.length ? `<div class="x-chs wide">${list.map((c) => challengeRow(c, false)).join("")}</div>` : ""}
      <div class="bento-sub x-sub">START A NEW ONE</div>
      ${shown.map((p, i) => `<div class="x-pre"><span class="x-pre-ic">${p.icon}</span><div><b>${esc(p.title)}</b><small>${p.days} days</small></div><span class="x-tag ${p.level}">${LEVEL[p.level]}</span><button type="button" class="pill-act" data-x="ch-start" data-i="${PRESETS.indexOf(p)}">Start</button></div>`).join("")}
      <div class="bento-sub x-sub">MAKE YOUR OWN</div>
      <form id="xChForm" class="gm-form"><div class="gm-inline"><input class="input" id="xChName" maxlength="60" placeholder="Name" required style="flex:2"/><input class="input" id="xChDays" type="number" min="1" max="365" value="21" required style="width:84px"/>
        <select class="input" id="xChLevel"><option value="easy">Easy</option><option value="steady" selected>Steady</option><option value="bold">Bold</option></select><button class="btn-sort" type="submit">Start</button></div></form>`);
    document.querySelector("#modalBackdrop .modal").classList.add("modal-wide");
    $("#xChForm").onsubmit = async (e) => {
      e.preventDefault();
      const ok = await post("/api/challenge", { op: "start", title: $("#xChName").value, days: Number($("#xChDays").value), level: $("#xChLevel").value });
      if (ok) challengePopup();
    };
  }

  function challengeEditModal(id) {
    const c = active().find((x) => x.id === id);
    if (!c) return;
    const fromPopup = $("#modalBackdrop").classList.contains("open");
    openModal("Edit challenge", `<form id="xChEdit" class="gm-form">
      <label for="xEName">Name</label><input class="input" id="xEName" maxlength="60" required value="${esc(c.title)}"/>
      <div class="gm-inline"><div><label for="xEIcon">Icon</label><input class="input" id="xEIcon" maxlength="4" value="${esc(c.icon)}" style="width:72px;text-align:center"/></div>
        <div><label for="xEDays">Days</label><input class="input" id="xEDays" type="number" min="1" max="365" required value="${c.days}" style="width:90px"/></div>
        <div><label for="xELevel">Level</label><select class="input" id="xELevel">${Object.entries(LEVEL).map(([k, v]) => `<option value="${k}" ${k === c.level ? "selected" : ""}>${v}</option>`).join("")}</select></div></div>
      <div class="x-sub-note">Your ticked days stay as they are.</div>
      <div class="gm-inline"><button class="btn-sort" type="submit">Save</button><button class="pill-act" type="button" id="xEBack">Cancel</button></div></form>`);
    const back = () => (fromPopup ? challengePopup() : closeModal());
    $("#xEBack").onclick = back;
    $("#xChEdit").onsubmit = async (e) => {
      e.preventDefault();
      if (await post("/api/challenge", { op: "edit", id, title: $("#xEName").value, icon: $("#xEIcon").value, days: Number($("#xEDays").value), level: $("#xELevel").value })) back();
    };
  }

  /* ---------- important days ---------- */
  function days() {
    const el = host("todayDays");
    if (!el) return;
    const events = data().events || [];
    const up = L.upcoming(events, today(), 90, 2);
    const list = up.slice(0, 4).map((u) => `<div class="x-day">${dot}<span class="x-day-n"><b>${esc(u.event.title)}</b><small>${fmtDate(u.date)}</small></span><em>${when(u.inDays)}</em></div>`).join("");
    set(el, `${head("cal", "Important days", up.length ? "90 days" : "")}
      <div class="x-days">${list || `<div class="t-empty">Add birthdays and festivals so they stand out on your calendar.</div>`}</div>
      <div class="x-btns"><button type="button" class="t-btn hot" data-x="ev-add">＋ Add important day</button>${events.length ? `<button type="button" class="t-btn ghost" data-x="ev-manage">Manage</button>` : ""}</div>`);
  }
  function eventAddModal() {
    openModal("Add an important day", `<form id="xEvForm" class="gm-form">
      <label for="xEvName">Name</label><input class="input" id="xEvName" maxlength="60" required autocomplete="off" placeholder="Priya's birthday"/>
      <label>Kind</label><div class="x-chips" id="xEvKind">${["birthday", "festival", "other"].map((k, i) => `<button type="button" class="x-chip ${i === 0 ? "on" : ""}" data-kind="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div>
      <label>Date(s)</label><div id="xEvDates"><input class="input x-d" type="date" required/></div>
      <button type="button" class="pill-act" id="xEvMore">＋ another date</button>
      <label class="x-check"><input type="checkbox" id="xEvYearly" checked/> Repeats every year</label>
      <div class="gm-inline"><button class="btn-sort" type="submit">Save</button></div></form>`);
    let kind = "birthday";
    $("#xEvKind").onclick = (e) => { const b = e.target.closest("[data-kind]"); if (!b) return; kind = b.dataset.kind; $("#xEvKind").querySelectorAll(".x-chip").forEach((c) => c.classList.toggle("on", c === b)); };
    $("#xEvMore").onclick = () => { if ($("#xEvDates").children.length < 10) $("#xEvDates").insertAdjacentHTML("beforeend", '<input class="input x-d" type="date" required/>'); };
    $("#xEvForm").onsubmit = async (e) => {
      e.preventDefault();
      const yearly = $("#xEvYearly").checked;
      const dates = [...document.querySelectorAll("#xEvDates .x-d")].map((i) => (yearly ? i.value.slice(5) : i.value)).filter(Boolean);
      if (await post("/api/event", { op: "add", title: $("#xEvName").value, kind, yearly, dates })) closeModal();
    };
    setTimeout(() => $("#xEvName") && $("#xEvName").focus(), 30);
  }
  function eventManageModal() {
    const events = data().events || [];
    openModal("Important days", events.length ? events.map((e) => `<div class="x-pre">${dot}<div><b>${esc(e.title)}</b><small>${e.kind} · ${e.yearly ? "every year" : "once"} · ${e.dates.join(", ")}</small></div><span></span><button type="button" class="pill-act" data-x="ev-del" data-id="${esc(e.id)}">Delete</button></div>`).join("") : `<p>Nothing yet.</p>`);
  }

  /* ---------- plumbing ---------- */
  function host(id) {
    let el = document.getElementById(id);
    if (el) return el;
    const parent = document.querySelector("#view-today .t-more") || document.querySelector("#view-today .t-grid");
    if (!parent) return null;
    el = document.createElement("div");
    el.className = "t-card";
    el.id = id;
    parent.appendChild(el);
    return el;
  }
  /* Journal and important days sit right under the tiles, then the plan (Focus); under the greeting in Classic. */
  function arrange() {
    const line = document.getElementById("todayLine"), ev = host("todayDays");
    if (!line || !ev) return;
    const tiles = document.getElementById("todayTiles"), hero = document.getElementById("todayHero");
    const anchor = tiles || hero;
    if (!anchor || line.previousElementSibling === anchor && ev.previousElementSibling === line) return;
    anchor.after(line);
    line.after(ev);
    const plan = document.getElementById("todayPlanCard");
    if (plan && tiles) ev.after(plan);
  }
  const set = (el, html) => { if (el.dataset.xh !== html) { el.innerHTML = html; el.dataset.xh = html; } };

  let busy = false;
  function sidebar() { if (!busy) { busy = true; try { quote(); } finally { busy = false; } } }
  const renderAll0 = window.renderAll;
  window.renderAll = function () { const r = renderAll0.apply(this, arguments); sidebar(); return r; };
  function paint() {
    if (busy || !state.data || state.activeView !== "today" || !document.getElementById("todayLine")) return;
    if (window.NAP_DASH !== "focus" && window.NAP_DASH !== "classic") return;   // My tiles and custom dashboards have their own cards
    busy = true;
    try { arrange(); journal(); challenges(); days(); } finally { busy = false; }
  }
  const view = document.getElementById("view-today");
  let queued = false;
  if (view) new MutationObserver(() => { if (!queued) { queued = true; queueMicrotask(() => { queued = false; paint(); }); } }).observe(view, { childList: true, subtree: true });
  const base = window.renderToday;
  if (base) window.renderToday = function () { const r = base.apply(this, arguments); paint(); return r; };

  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-x]");
    if (!b) return;
    const k = b.dataset.x, id = b.dataset.id;
    if (k === "mic") toggleMic(b);
    else if (k === "quote-next") { shift++; sidebar(); }
    else if (k === "quote-own") ownQuoteModal();
    else if (k === "ch-browse") challengePopup();
    else if (k === "ch-cat") { chCat = b.dataset.cat; challengePopup(); }
    else if (k === "ch-start") { const p = PRESETS[Number(b.dataset.i)]; if (await post("/api/challenge", { op: "start", title: p.title, days: p.days, level: p.level, icon: p.icon })) challengePopup(); }
    else if (k === "ch-done") { await post("/api/challenge", { op: "done", id }); if ($("#modalBackdrop").classList.contains("open")) challengePopup(); }
    else if (k === "ch-edit") challengeEditModal(id);
    else if (k === "ch-del") { await post("/api/challenge", { op: "delete", id }); if ($("#modalBackdrop").classList.contains("open")) challengePopup(); }
    else if (k === "ev-add") eventAddModal();
    else if (k === "ev-manage") eventManageModal();
    else if (k === "ev-del") { if (await post("/api/event", { op: "delete", id })) eventManageModal(); }
  });
})();
