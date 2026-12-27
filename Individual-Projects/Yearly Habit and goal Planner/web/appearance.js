/* Appearance: 12 colour styles and your own blurred picture. SOP: architecture/23_appearance.md
   Wraps the 🎨 menu (showThemeModal); loads after dash_sync.js. */
(() => {
  const esc = escapeHtml;
  const THEMES = [
    ["orange", "Obsidian Orange", "#ff5a1f", "#1b1411", "#46281c"], ["pink", "Neon Magenta", "#ff2e93", "#1b0f1a", "#4a1a43"],
    ["blue", "Electric Blue", "#3b82f6", "#0e1522", "#1d3a66"], ["green", "Cyber Emerald", "#10b981", "#0e1a15", "#1a4a36"],
    ["light", "Warm Paper Light", "#e2552b", "#f3ece1", "#e4d8c4"],
    ["ocean", "Midnight Ocean", "#31c2ff", "#071827", "#0f4a6e", 1], ["forest", "Forest Dusk", "#8fd16a", "#0d170e", "#2c4a24", 1],
    ["sunset", "Sunset Rose", "#ff7e6b", "#241018", "#7a2f45", 1], ["aurora", "Aurora", "#7cf2c9", "#0a1330", "#2b2468", 1],
    ["graphite", "Graphite", "#c0c8d8", "#101216", "#2b2f38", 1], ["lavender", "Lavender", "#a48cff", "#14102b", "#3e3282", 1],
    ["gold", "Gold", "#f2b63d", "#17120a", "#52410f", 1],
  ];
  const SAMPLES = ["https://picsum.photos/id/1018/1600/900", "https://picsum.photos/id/1043/1600/900", "https://picsum.photos/id/1036/1600/900", "https://picsum.photos/id/1039/1600/900"];
  const BAD_LINK = "That link is not a direct picture. Open the picture on its own and copy its image address, or try a sample below.";
  const probe = (url) => new Promise((ok) => { const i = new Image(); i.referrerPolicy = "no-referrer"; i.onload = () => ok(true); i.onerror = () => { const j = new Image(); j.referrerPolicy = "origin"; j.onload = () => ok(true); j.onerror = () => ok(false); j.src = url; }; i.src = url; });
  const prefs = () => (state.data && state.data.vitals && state.data.vitals.prefs) || {};

  /* ---- picture layer ---- */
  let layer = null, dim = null;
  function clearBg() { if (layer) { layer.remove(); dim.remove(); layer = dim = null; } }
  function paintBg(bg, onFail) {
    if (!bg || !bg.url) return clearBg();
    // Some sites refuse a request with no referrer, so a failed first try is repeated once with the origin only.
    const attempt = (policy) => {
      const img = new Image();
      img.referrerPolicy = policy;
      img.onload = () => {
        if (!layer) { layer = document.createElement("div"); layer.id = "napBg"; dim = document.createElement("div"); dim.id = "napBgDim"; document.body.append(layer, dim); }
        layer.style.backgroundImage = `url(${JSON.stringify(bg.url)})`;
        layer.style.filter = `blur(${bg.blur}px) saturate(1.1)`;
        dim.style.background = `rgba(5, 6, 14, ${bg.dim / 100})`;
      };
      img.onerror = () => { if (policy === "no-referrer") attempt("origin"); else { clearBg(); if (onFail) onFail(); } };
      img.src = bg.url;
    };
    attempt("no-referrer");
  }
  const cached = () => { try { return JSON.parse(localStorage.getItem("nap_bg")); } catch { return null; } };
  let saved = cached();
  paintBg(saved);   // before the data arrives, so there is no flash

  const renderAll0 = window.renderAll;
  window.renderAll = function () {
    const bg = prefs().background || null;
    if (state.data && JSON.stringify(bg) !== JSON.stringify(saved)) {
      saved = bg;
      localStorage.setItem("nap_bg", JSON.stringify(bg));
      paintBg(bg);
    }
    return renderAll0.apply(this, arguments);
  };

  /* ---- the menu ---- */
  function applyTheme(id) {
    localStorage.setItem("nap_theme", id);
    if (id === "orange") document.body.removeAttribute("data-theme"); else document.body.setAttribute("data-theme", id);
    document.querySelectorAll(".ap-sw").forEach((b) => { b.classList.toggle("on", b.dataset.theme === id); const em = b.querySelector("em"); if (em) em.remove(); if (b.dataset.theme === id) b.querySelector("span").insertAdjacentHTML("beforeend", "<em>✓</em>"); });
  }

  function build() {
    const box = document.querySelector("#modalBody > div");
    if (!box) return;
    $("#modalTitle").textContent = "Appearance";
    document.querySelector("#modalBackdrop .modal").classList.add("modal-wide");
    const cur = localStorage.getItem("nap_theme") || "orange";
    box.querySelectorAll('.eq-btn[onclick^="setTheme"]').forEach((b) => b.remove());
    const bg = saved || { url: "", blur: 18, dim: 35 };
    const grid = document.createElement("div");
    grid.innerHTML = `<div class="ap-grid">${THEMES.map((t) => `<button type="button" class="ap-sw ${t[0] === cur ? "on" : ""}" data-theme="${t[0]}" style="--c:${t[2]}"><i style="background:radial-gradient(ellipse at 20% 0%,${t[4]},${t[3]})"></i><span>${t[1]}${t[0] === cur ? "<em>✓</em>" : ""}</span></button>`).join("")}</div>
      <div class="bento-sub" style="margin:18px 0 8px;font-weight:800;letter-spacing:.08em">YOUR OWN PICTURE</div>
      <input class="input" id="apUrl" type="url" inputmode="url" maxlength="600" placeholder="https://… link to any public picture" value="${esc(bg.url)}" style="width:100%"/>
      <div class="ap-row"><span>Blur</span><b id="apBlurV">${bg.blur} px</b></div><input class="ap-range" id="apBlur" type="range" min="0" max="40" value="${bg.blur}"/>
      <div class="ap-row"><span>Darken so text stays readable</span><b id="apDimV">${bg.dim}%</b></div><input class="ap-range" id="apDim" type="range" min="0" max="80" value="${bg.dim}"/>
      <div class="ap-samples"><span>Samples</span>${SAMPLES.map((u, i) => `<button type="button" class="ap-sample" data-url="${u}" style="background-image:url(${u.replace("/1600/900", "/160/90")})" aria-label="Sample picture ${i + 1}"></button>`).join("")}</div>
      <div style="display:flex;gap:8px;margin-top:14px"><button type="button" class="btn-sort" id="apUse" style="margin:0;width:auto">Use this picture</button><button type="button" class="pill-act" id="apOff">Remove</button></div>
      <div style="font-size:11.5px;opacity:.65;margin-top:10px;line-height:1.45">Any public image link (http or https). Your browser loads it from that site, so that site can see your visit.</div>`;
    box.prepend(...grid.childNodes);
    box.addEventListener("click", (e) => {
      const b = e.target.closest(".ap-sw"); if (b) applyTheme(b.dataset.theme);
      const sm = e.target.closest(".ap-sample"); if (sm) { $("#apUrl").value = sm.dataset.url; preview(); }
    });
    const read = () => ({ url: $("#apUrl").value.trim(), blur: Number($("#apBlur").value), dim: Number($("#apDim").value) });
    const preview = () => { $("#apBlurV").textContent = `${$("#apBlur").value} px`; $("#apDimV").textContent = `${$("#apDim").value}%`; const v = read(); if (v.url) paintBg(v, () => showToast(BAD_LINK)); };
    ["apBlur", "apDim"].forEach((id) => ($(`#${id}`).oninput = preview));
    $("#apUrl").onchange = preview;
    $("#apUse").onclick = async () => {
      const v = read();
      if (!v.url) return showToast("Paste a picture link first");
      if (!(await probe(v.url))) return showToast(BAD_LINK);
      try { const res = await api("/api/vitals", "POST", { prefs: { background: v } }); state.data = res.data; saved = v; localStorage.setItem("nap_bg", JSON.stringify(v)); paintBg(v); showToast("Picture set"); }
      catch (err) { showToast(err.message || "Could not save"); }
    };
    $("#apOff").onclick = async () => {
      try { const res = await api("/api/vitals", "POST", { prefs: { background: null } }); state.data = res.data; saved = null; localStorage.removeItem("nap_bg"); clearBg(); $("#apUrl").value = ""; showToast("Picture removed"); }
      catch (err) { showToast(err.message || "Could not save"); }
    };
  }
  const menu = window.showThemeModal;
  window.showThemeModal = function () { menu.apply(this, arguments); build(); };

  /* An unsaved preview goes back to the saved picture when the menu closes. */
  const close = window.closeModal;
  window.closeModal = function () { const r = close.apply(this, arguments); paintBg(saved); return r; };
})();
