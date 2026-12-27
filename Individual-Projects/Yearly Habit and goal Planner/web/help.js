/* Hover help for every workable thing. SOP: architecture/25_help_tips.md
   Follows the usual tooltip pattern: appears after the pointer rests ~1.2 s or on keyboard focus,
   stays while you move onto it, hides on leave, blur, Esc, scroll, click or a new target. Off on touch screens. */
(() => {
  const MAP = window.HelpMap || [];
  const DELAY = 1200;
  const enabled = () => localStorage.getItem("nap_help") !== "off";
  const canHover = window.matchMedia && window.matchMedia("(hover: hover)").matches;
  let tip = null, timer = null, target = null, savedTitle = null;

  const find = (el) => {
    for (let n = el; n && n.nodeType === 1 && n !== document.body; n = n.parentElement) {
      if (n.closest && n.closest("#helpTip")) return null;
      for (const r of MAP) if (n.matches(r.sel)) return { rule: r, el: n };
    }
    return null;
  };

  function hide() {
    clearTimeout(timer);
    if (tip) { tip.remove(); tip = null; }
    if (target) { target.removeAttribute("aria-describedby"); if (savedTitle !== null) target.setAttribute("title", savedTitle); }
    target = null; savedTitle = null;
  }

  function show(hit) {
    hide();
    target = hit.el;
    tip = document.createElement("div");
    tip.id = "helpTip";
    tip.setAttribute("role", "tooltip");
    tip.innerHTML = `<b>${escapeHtml(hit.rule.title)}</b><span>${escapeHtml(hit.rule.text)}</span>`;
    document.body.append(tip);
    target.setAttribute("aria-describedby", "helpTip");
    const r = target.getBoundingClientRect(), t = tip.getBoundingClientRect();
    let x = Math.min(Math.max(8, r.left + r.width / 2 - t.width / 2), innerWidth - t.width - 8);
    let y = r.bottom + 10;
    if (y + t.height > innerHeight - 8) y = Math.max(8, r.top - t.height - 10);
    tip.style.left = `${x}px`; tip.style.top = `${y}px`;
    tip.classList.add("on");
  }

  function arm(el, delay) {
    clearTimeout(timer);
    const hit = find(el);
    if (!hit || !enabled()) { if (!(tip && el.closest && el.closest("#helpTip"))) hide(); return; }
    if (hit.el === target) return;
    hide();
    if (hit.el.hasAttribute("title")) { savedTitle = hit.el.getAttribute("title"); hit.el.removeAttribute("title"); target = hit.el; }   // no double tooltip
    timer = setTimeout(() => show(hit), delay);
  }

  if (canHover) {
    document.addEventListener("pointerover", (e) => {
      if (e.pointerType === "touch") return;
      if (e.target.closest && e.target.closest("#helpTip")) { clearTimeout(timer); return; }   // pointer moved onto the tip: keep it
      arm(e.target, DELAY);
    });
    document.addEventListener("pointerout", (e) => {
      const to = e.relatedTarget;
      if (to && to.closest && (to.closest("#helpTip") || (target && target.contains(to)))) return;
      hide();
    });
  }
  document.addEventListener("focusin", (e) => { if (e.target.matches && e.target.matches(":focus-visible")) arm(e.target, 500); });
  document.addEventListener("focusout", hide);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") hide(); }, true);
  document.addEventListener("pointerdown", hide, true);
  document.addEventListener("scroll", hide, true);
  document.addEventListener("dragstart", hide, true);

  /* A switch in the Appearance menu. */
  const menu = window.showThemeModal;
  window.showThemeModal = function () {
    menu.apply(this, arguments);
    const box = document.querySelector("#modalBody > div");
    if (!box) return;
    box.insertAdjacentHTML("beforeend", `<label class="x-check" style="margin-top:14px"><input type="checkbox" id="helpToggle" ${enabled() ? "checked" : ""}/> Show a short help tip when I rest the pointer on something</label>`);
    $("#helpToggle").onchange = (e) => { localStorage.setItem("nap_help", e.target.checked ? "on" : "off"); if (!e.target.checked) hide(); };
  };
})();
