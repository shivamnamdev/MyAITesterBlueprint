/* Gentle 3D tilt for Today's glass cards (SOP 14). Mouse only; off for touch and reduced motion. */
(() => {
  const fine = matchMedia("(hover: hover) and (pointer: fine)");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const SKIP = new Set(["todayHero", "todayTiles"]);
  let cur = null;

  const reset = (el) => {
    el.classList.remove("t-tilt");
    el.style.removeProperty("--rx");
    el.style.removeProperty("--ry");
  };

  document.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse" || !fine.matches || calm.matches) return;
    const card = e.target.closest ? e.target.closest("#view-today .t-card") : null;
    if (card !== cur) {
      if (cur) reset(cur);
      cur = card && !SKIP.has(card.id) ? card : null;
    }
    if (!cur) return;
    const r = cur.getBoundingClientRect();
    const max = r.width > 600 ? 1.2 : 2.6; // wide cards tilt less so text stays crisp
    const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
    cur.classList.add("t-tilt");
    cur.style.setProperty("--ry", (px * max * 2).toFixed(2) + "deg");
    cur.style.setProperty("--rx", (-py * max * 2).toFixed(2) + "deg");
  });
  document.documentElement.addEventListener("pointerleave", () => { if (cur) { reset(cur); cur = null; } });
})();
