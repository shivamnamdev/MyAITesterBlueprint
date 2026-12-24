/* Monthly money inside the Goals tab. SOP: architecture/19_finances.md */
(() => {
  const FIELDS = [["income", "Income", 1], ["expenditure", "Expenditure", -1], ["saving", "Saving", 1]];
  const KINDS = ["projected", "real"];
  let month = null; // "2026-12"
  let queue = Promise.resolve(), waiting = 0;

  const stored = (id, field, kind) => state.data.finances?.[id]?.[field]?.[kind];
  /* the typed value; a blank saving is income minus expenditure when both are there */
  function value(id, field, kind) {
    const v = stored(id, field, kind);
    if (v !== undefined || field !== "saving") return v;
    const income = stored(id, "income", kind), spent = stored(id, "expenditure", kind);
    return income === undefined || spent === undefined ? undefined : Math.round((income - spent) * 100) / 100;
  }
  const show = (n) => (n === undefined ? "—" : n.toLocaleString(undefined, { maximumFractionDigits: 2 }));
  const name = (id, opts) => new Date(+id.slice(0, 4), +id.slice(5) - 1, 1).toLocaleDateString("en-US", opts);
  const shift = (id, by) => { const d = new Date(+id.slice(0, 4), +id.slice(5) - 1 + by, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
  const yearIds = () => Array.from({ length: 12 }, (_, i) => `${month.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`);
  const total = (field, kind) => { const all = yearIds().map((id) => value(id, field, kind)).filter((v) => v !== undefined); return all.length ? all.reduce((a, b) => a + b, 0) : undefined; };

  /* everything that is worked out, refreshed without touching the boxes being typed in */
  function figures(box) {
    for (const [field, , good] of FIELDS) {
      const p = value(month, field, "projected"), r = value(month, field, "real"), cell = box.querySelector(`[data-diff="${field}"]`);
      const d = p === undefined || r === undefined ? undefined : Math.round((r - p) * 100) / 100;
      cell.textContent = d === undefined ? "—" : (d > 0 ? "+" : "") + show(d);
      cell.className = !d ? "" : d * good > 0 ? "fin-good" : "fin-bad";
    }
    for (const kind of KINDS) {
      const input = box.querySelector(`input[data-field="saving"][data-kind="${kind}"]`), v = stored(month, "saving", kind) === undefined ? value(month, "saving", kind) : undefined;
      input.placeholder = v === undefined ? "" : show(v);
    }
    box.querySelector(".fin-year tbody").innerHTML = yearIds().map((id) => `<tr class="${id === month ? "active" : ""}"><th><button type="button" data-month="${id}">${name(id, { month: "short" })}</button></th>
      ${KINDS.map((k) => `<td>${show(value(id, "saving", k))}</td>`).join("")}</tr>`).join("");
    box.querySelector(".fin-year tfoot").innerHTML = FIELDS.map(([field, label]) => `<tr><th>${label}</th>${KINDS.map((k) => `<td>${show(total(field, k))}</td>`).join("")}</tr>`).join("");
  }

  function save(box, input) {
    const { field, kind } = input.dataset, id = month;
    if (input.validity.badInput) return showToast("Enter a number");
    const body = { month_id: id, field, kind, value: input.value };
    /* show it at once; the server's copy replaces ours when the last save has answered */
    const all = (state.data.finances ||= {}), figuresFor = ((all[id] ||= {})[field] ||= {});
    if (input.value === "") delete figuresFor[kind];
    else figuresFor[kind] = Number(input.value);
    figures(box);
    waiting++;
    queue = queue.then(async () => {
      try {
        const res = await api("/api/finance", "POST", body);
        if (waiting === 1) state.data = res.data;
      } catch (err) {
        showToast(err.message);
        state.data = await api("/api/data");
        window.drawFinance();
      } finally {
        waiting--;
        if (!waiting && !box.hidden) figures(box);
      }
    });
  }

  window.drawFinance = () => {
    const box = $("#financeView");
    month = month || todayIso().slice(0, 7);
    box.innerHTML = `
      <div class="fin-head">
        <button type="button" class="pill-act" data-step="-1" aria-label="Previous month">‹</button>
        <input type="month" class="input" id="finMonth" min="2000-01" max="2099-12" value="${month}" aria-label="Month"/>
        <button type="button" class="pill-act" data-step="1" aria-label="Next month">›</button>
      </div>
      <table class="fin-table"><thead><tr><th>${name(month, { month: "long", year: "numeric" })}</th><th>Projected</th><th>Real</th><th>Difference</th></tr></thead>
        <tbody>${FIELDS.map(([field, label]) => `<tr><th>${label}</th>${KINDS.map((kind) => `<td><input class="input" type="number" inputmode="decimal" step="any"${field === "saving" ? "" : ' min="0"'} data-field="${field}" data-kind="${kind}" aria-label="${kind} ${label}" value="${stored(month, field, kind) ?? ""}"/></td>`).join("")}<td data-diff="${field}"></td></tr>`).join("")}</tbody></table>
      <p class="bento-sub">A grey saving figure is income minus expenditure. Type over it to use your own.</p>
      <div class="bento-sub fin-title">${month.slice(0, 4)} · saving by month, and the year's totals</div>
      <table class="fin-table fin-year"><thead><tr><th></th><th>Projected</th><th>Real</th></tr></thead><tbody></tbody><tfoot></tfoot></table>`;
    figures(box);
  };

  const box = $("#financeView");
  box.addEventListener("change", (e) => {
    if (e.target.id === "finMonth") { if (e.target.value) { month = e.target.value; window.drawFinance(); } }
    else if (e.target.dataset.field) save(box, e.target);
  });
  box.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.dataset.field) e.target.blur(); });
  box.addEventListener("click", (e) => {
    const el = e.target.closest("button");
    if (!el) return;
    month = el.dataset.step ? shift(month, +el.dataset.step) : el.dataset.month || month;
    window.drawFinance();
  });
})();
