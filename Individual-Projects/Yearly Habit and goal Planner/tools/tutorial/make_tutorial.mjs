#!/usr/bin/env node
// Records the tutorial video from the real app. SOP: architecture/09_tutorial_video.md
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const OUT = path.resolve(process.argv[2] || path.join(ROOT, ".tmp", "tutorial"));
const FRAMES = path.join(OUT, "frames"), AUDIO = path.join(OUT, "audio"), SEG = path.join(OUT, "segments");
for (const d of [OUT, FRAMES, AUDIO, SEG]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
const PORT = 18990, DBG = 18991, U = `http://127.0.0.1:${PORT}`;
const VOICE = "Samantha", RATE = 172;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- processes ----------
const fake = spawn("python3", [path.join(ROOT, "tools/tutorial/fake_backend.py"), path.join(OUT, "env.json")], { stdio: "ignore" });
for (let i = 0; i < 50 && !fs.existsSync(path.join(OUT, "env.json")); i++) await sleep(200);
const ENV = JSON.parse(fs.readFileSync(path.join(OUT, "env.json"), "utf8"));
const server = spawn("python3", [path.join(ROOT, "tools/server.py")], { stdio: "ignore", env: { ...process.env, PORT: String(PORT), PYTHONDONTWRITEBYTECODE: "1", ...ENV } });
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ["--headless=new", "--disable-gpu", `--remote-debugging-port=${DBG}`, `--user-data-dir=${path.join(OUT, "chrome")}`, "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
const cleanup = () => { server.kill(); chrome.kill(); fake.kill(); };
process.on("exit", cleanup);

// ---------- CDP ----------
let ws, nextId = 0; const pending = new Map();
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++nextId; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expr) => {
  const r = await send("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(expr.slice(0, 100) + " -> " + JSON.stringify(r.exceptionDetails).slice(0, 800));
  return r.result.value;
};

// ---------- in-page overlays (cursor, caption, cards, fake Google button, fixed clock) ----------
const PAGE_SCRIPT = `(() => {
  const R = Date, base = new R(2026, 11, 18, 9, 5, 0).getTime(), t0 = R.now();
  class FakeDate extends R { constructor(...a) { if (a.length === 0) super(base + (R.now() - t0)); else super(...a); } static now() { return base + (R.now() - t0); } }
  window.Date = FakeDate;
  const css = document.createElement('style');
  css.textContent = \`
   #tutCursor{position:fixed;left:0;top:0;width:26px;height:26px;z-index:2147483000;pointer-events:none;transform:translate(-4px,-3px);filter:drop-shadow(0 2px 3px rgba(0,0,0,.6))}
   #tutRing{position:fixed;width:34px;height:34px;margin:-17px 0 0 -17px;border:3px solid #fff;border-radius:50%;z-index:2147482999;pointer-events:none;opacity:0;box-shadow:0 0 0 3px rgba(255,90,31,.7)}
   #tutCap{position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:2147483001;pointer-events:none;max-width:min(980px,92vw);display:none;align-items:center;gap:14px;padding:10px 20px;border-radius:14px;background:rgba(8,9,12,.88);border:1px solid rgba(255,255,255,.18);backdrop-filter:blur(6px);color:#f4f5f7;font:600 17px -apple-system,Segoe UI,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.5)}
   .sp-url span{font-size:0}.sp-url span::after{content:'habit-planner-amber.vercel.app';font-size:13px}
   #tutCap b{color:#ff5a1f;letter-spacing:.08em;font-size:12px;text-transform:uppercase;white-space:nowrap}
   #tutCard{position:fixed;inset:0;z-index:2147483002;display:none;flex-direction:column;align-items:center;justify-content:center;gap:16px;text-align:center;background:radial-gradient(circle at 30% 20%,#2a1208,#07080a 60%);color:#f4f5f7;font-family:-apple-system,Segoe UI,sans-serif;padding:60px}
   #tutCard h1{margin:0;font:900 64px "Arial Narrow",Impact,sans-serif;letter-spacing:.02em}
   #tutCard h1 span{color:#ff5a1f}
   #tutCard p{margin:0;font-size:24px;color:#a9afbd;max-width:900px;line-height:1.4}
   #tutCard small{font-size:16px;letter-spacing:.2em;color:#ff5a1f;font-weight:800}
  \`;
  const mk = () => {
    if (document.getElementById('tutCursor')) return;
    document.head.appendChild(css);
    // outside <body>: the sign-in screen hides every other child of the body
    document.documentElement.insertAdjacentHTML('beforeend', '<svg id="tutCursor" viewBox="0 0 24 24" style="display:none"><path d="M3 2l16 9-7 2-3 7z" fill="#fff" stroke="#000" stroke-width="1.5" stroke-linejoin="round"/></svg><div id="tutRing"></div><div id="tutCap"><b></b><span></span></div><div id="tutCard"><small></small><h1></h1><p></p></div>');
    const cap = sessionStorage.getItem('tut_cap'); if (cap) { const [a, b] = JSON.parse(cap); window.__tut.caption(a, b); }
    const cur = sessionStorage.getItem('tut_cur'); if (cur) { const [x, y] = JSON.parse(cur); window.__tut.cursor(x, y); }
  };
  window.__tut = {
    pane() { return document.querySelector('#view-today.active .sp-scroll') || document.querySelector('.main-content') || document.documentElement; },
    top(y) { this.pane().scrollTop = y; },
    // Scroll every box around the element until it is comfortably in view. Returns the vertical moves to animate.
    plan(sel) {
      const e = document.querySelector(sel), moves = [];
      if (!e) return null;
      let shift = 0;
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) {
        const c = getComputedStyle(a), box = a.getBoundingClientRect(), r = e.getBoundingClientRect();
        if (/auto|scroll/.test(c.overflowX) && a.scrollWidth > a.clientWidth + 1) {
          const x = r.left + r.width / 2;
          if (x < box.left + 20 || x > box.right - 20) a.scrollLeft += x - (box.left + box.width / 2);
        }
        if (/auto|scroll/.test(c.overflowY) && a.scrollHeight > a.clientHeight + 1) {
          // Only the pane (or a dialog) is measured against the window; a box inside it may still be off screen at this point.
          const y = r.top + r.height / 2 - shift, outer = a.matches('.main-content, .sp-scroll, .modal');
          const lo = box.top + (outer ? 50 : 30), hi = outer ? Math.min(box.bottom, innerHeight - 80) - 30 : box.bottom - 30;
          if (y < lo || y > hi) {
            const to = Math.max(0, Math.min(a.scrollHeight - a.clientHeight, a.scrollTop + y - (lo + hi) / 2));
            shift += to - a.scrollTop;
            a.__tutTo = to; moves.push(a);
          }
        }
      }
      this.moves = moves.map((a) => [a, a.scrollTop, a.__tutTo]);
      return moves.length;
    },
    move(k) { for (const [a, from, to] of this.moves) a.scrollTop = from + (to - from) * k; },
    spot(sel) {
      const e = document.querySelector(sel), r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      return { x, y, clear: !!hit && (e === hit || e.contains(hit) || hit.contains(e)), over: hit ? hit.tagName + '.' + hit.className : 'nothing' };
    },
    caption(label, text) { sessionStorage.setItem('tut_cap', JSON.stringify([label, text])); const c = document.getElementById('tutCap'); if (!c) return; c.querySelector('b').textContent = label; c.querySelector('span').textContent = text; c.style.display = label || text ? 'flex' : 'none'; },
    cursor(x, y) { sessionStorage.setItem('tut_cur', JSON.stringify([x, y])); const c = document.getElementById('tutCursor'); if (!c) return; c.style.display = 'block'; c.style.left = x + 'px'; c.style.top = y + 'px'; },
    ring(x, y, on) { const r = document.getElementById('tutRing'); r.style.left = x + 'px'; r.style.top = y + 'px'; r.style.opacity = on ? 1 : 0; },
    card(kicker, title, sub) { const c = document.getElementById('tutCard'); if (!kicker && !title) { c.style.display = 'none'; sessionStorage.removeItem('tut_card'); return; } c.querySelector('small').textContent = kicker; c.querySelector('h1').innerHTML = title; c.querySelector('p').textContent = sub || ''; c.style.display = 'flex'; sessionStorage.setItem('tut_card', JSON.stringify([kicker, title, sub])); },
  };
  document.addEventListener('DOMContentLoaded', () => { mk(); const k = sessionStorage.getItem('tut_card'); if (k) window.__tut.card(...JSON.parse(k)); });
  // stand-in for Google's sign-in script: a button drawn like Google's that hands the page a credential the fake Google accepts
  window.google = { accounts: { id: {
    initialize(o) { window.__cb = o.callback; },
    renderButton(el) {
      const b = document.createElement('button'); b.id = 'fakeGoogle'; b.type = 'button';
      b.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px 18px;border-radius:999px;border:1px solid #dadce0;background:#fff;color:#3c4043;font:500 15px Roboto,Arial,sans-serif;cursor:pointer';
      b.innerHTML = '<svg width="20" height="20" viewBox="0 0 48 48"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 010-9.4l-7.9-6.1a24 24 0 000 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg><span>Sign in with Google</span>';
      b.onclick = () => window.__cb({ credential: sessionStorage.getItem('tut_who') || 'fake:new' });
      el.appendChild(b);
    },
    disableAutoSelect() {},
  } } };
})();`;

// ---------- frame capture ----------
let frameNo = 0, scene = null, cursorPos = [720, 405];
const snap = async (w = 1) => {
  const r = await send("Page.captureScreenshot", { format: "jpeg", quality: 90 });
  const f = path.join(FRAMES, `${String(frameNo++).padStart(5, "0")}.jpg`);
  fs.writeFileSync(f, Buffer.from(r.data, "base64"));
  scene.frames.push({ f, w });
};
const setCaption = (label, text) => js(`__tut.caption(${JSON.stringify(label)}, ${JSON.stringify(text)})`);
const waitIdle = async (ms = 700) => sleep(ms);
const center = async (sel) => {
  const q = JSON.stringify(sel);
  const n = await js(`__tut.plan(${q})`);
  if (n === null) throw new Error("missing element: " + sel + " | " + (await js("JSON.stringify({ m: state.selectedMonthId, view: state.activeView, modal: document.querySelector('#modalBackdrop').className })")));
  if (n) for (let i = 1; i <= 6; i++) { await js(`__tut.move(${i / 6})`); await sleep(40); await snap(0.05); }
  await sleep(150);
  return js(`__tut.spot(${q})`);
};
const moveTo = async (x, y, steps = 5) => {
  const [x0, y0] = cursorPos;
  for (let i = 1; i <= steps; i++) {
    const k = 1 - Math.pow(1 - i / steps, 3);
    await js(`__tut.cursor(${x0 + (x - x0) * k}, ${y0 + (y - y0) * k})`);
    await snap(0.06);
  }
  cursorPos = [x, y];
};
const T = {
  say: (text) => { scene.say = text; },
  caption: setCaption,
  snap,
  hold: (w = 1) => snap(w),
  card: async (kicker, title, sub, w = 1) => { await js(`__tut.card(${JSON.stringify(kicker)}, ${JSON.stringify(title)}, ${JSON.stringify(sub || "")})`); await sleep(200); await snap(w); },
  clearCard: () => js(`__tut.card('', '', '')`),
  goto: async (url) => { await send("Page.navigate", { url }); await sleep(2600); },
  who: (c) => js(`sessionStorage.setItem('tut_who', ${JSON.stringify(c)})`),
  click: async (sel, { w = 0.7 } = {}) => {
    const p = await center(sel);
    if (!p.clear) throw new Error(`cannot click ${sel}: covered by ${p.over}`);
    await moveTo(p.x, p.y);
    await js(`__tut.ring(${p.x}, ${p.y}, true)`); await snap(0.25);
    for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", clickCount: 1 });
    await sleep(650); await js(`__tut.ring(0, 0, false)`); await snap(w);
  },
  type: async (sel, text, { clear = false, w = 0.7 } = {}) => {
    await T.click(sel, { w: 0.15 });
    if (clear) await js(`document.querySelector(${JSON.stringify(sel)}).select()`);
    for (let i = 0; i < text.length; i += 3) { await send("Input.insertText", { text: text.slice(i, i + 3) }); await sleep(30); await snap(0.1); }
    await snap(w);
  },
  setValue: async (sel, value, { w = 0.7 } = {}) => {  // for controls that cannot be typed into (month picker)
    const p = await center(sel); await moveTo(p.x, p.y);
    await js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); e.value = ${JSON.stringify(value)}; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    await snap(w);
  },
  enter: async (w = 0.8) => {
    for (const type of ["keyDown", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, ...(type === "keyDown" ? { text: "\r" } : {}) });
    await sleep(800); await snap(w);
  },
  blur: async (w = 0.6) => { await js("document.activeElement && document.activeElement.blur()"); await sleep(700); await snap(w); },
  scroll: async (y, w = 0.9) => {
    const start = await js("__tut.pane().scrollTop"), steps = 10;
    for (let s = 1; s <= steps; s++) { await js(`__tut.top(${start + ((y - start) * s) / steps})`); await sleep(35); await snap(0.07); }
    await snap(w);
  },
  tab: async (view) => { await T.click(`.nav-tab[data-view="${view}"]`); await sleep(300); await js("__tut.top(0)"); await snap(0.8); },
  expect: async (cond, msg) => { if (!(await js(cond))) throw new Error("EXPECTATION FAILED: " + msg + " | " + (await js("JSON.stringify({ n: state.data && state.data.months.length, overlay: !!document.querySelector('#authOverlay'), url: location.href })"))); },
};

// ---------- scenes ----------
const scenes = [];
const S = (name, fn) => scenes.push({ name, fn });

S("intro", async () => {
  T.say("Welcome to Not Another Planner, a private planner for your habits, tasks and goals. In this tutorial we will walk through every feature, from signing in to tracking a whole year.");
  await T.goto(U);
  await setCaption("", "");
  await T.card("TUTORIAL", "NOT <span>ANOTHER</span> PLANNER", "Habits, tasks, goals and a whole year in one calm place. A walkthrough of every feature.", 3);
});

S("sign-in", async () => {
  T.say("Open the site and sign in with your Google account. Your planner is private to you. Nobody else can see your data, and there is no new password to remember.");
  await T.clearCard();
  await T.goto(U);
  await setCaption("1. Sign in", "Sign in with Google. Your planner is private to your account.");
  await T.hold(2.5);
  await T.who("fake:new");
  await T.click("#authGoogle button");
  await sleep(2500); await T.expect("!document.querySelector('#authOverlay')", "signed in"); await snap(1.5);
});

S("start-month", async () => {
  T.say("A new account starts empty. On the Today page, press Start to create your first month. Later on, the same button sets up each new month and can carry your habits across.");
  await setCaption("2. Start a month", "A new account starts empty. Press Start to create this month.");
  await T.hold(2);
  await T.click("#todayNewMonth button");
  await T.hold(1.5);
  await T.click("#nmGo");
  await sleep(500); await T.expect("state.data.months.length === 1", "month created"); await snap(1.5);
});

S("habits", async () => {
  T.say("Add the habits you want to track. Open the Month page, choose Day Habit Matrix, and press Add Habit. Give each habit a name and a monthly goal. Then tick the days you did it.");
  await setCaption("3. Add habits", "Month > Day Habit Matrix > Add Habit. Name it, set a monthly goal, tick the days.");
  await T.tab("matrix");
  await T.click("#tabMatrix");
  await T.hold(1.2);
  await T.click("#btnAddHabit");
  await T.type("#newHabitName", "Morning walk");
  await T.type("#newHabitGoal", "25", { clear: true });
  await T.click("#saveHabitBtn");
  await T.click("#btnAddHabit");
  await T.type("#newHabitName", "Read 20 pages");
  await T.type("#newHabitGoal", "20", { clear: true });
  await T.click("#saveHabitBtn");
  for (const n of [2, 3, 4]) await T.click(`#habitMatrix tbody tr:first-child td:nth-child(${n}) .day-cell`, { w: 0.4 });
  await T.click(`#habitMatrix tbody tr:nth-child(2) td:nth-child(3) .day-cell`, { w: 0.4 });
  await T.expect("state.data.months[0].habits.length === 2", "two habits");
  await T.hold(2);
});

S("tasks", async () => {
  T.say("Tasks come in three sizes. Daily tasks go on a calendar day: press the plus on a day and type. Monthly tasks live in the checklist at the top of the Month page. Weekly tasks go in the Week page, in the column for that week.");
  await setCaption("4. Add tasks", "Daily: + on a day. Monthly: the checklist. Weekly: a column on the Week page.");
  await T.click("#tabCalendar");
  await T.hold(1);
  await T.click(`#monthCalGrid [data-date="2026-12-18"] .cal-add`);
  await T.type(`#monthCalGrid [data-date="2026-12-18"] .cal-add-input`, "Call the dentist");
  await T.enter();
  await js("__tut.top(0)"); await T.hold(0.8);
  await T.type("#monthTasksChecklistCard .plan-inline-add", "Renew gym membership");
  await T.enter();
  await T.tab("week");
  await T.type("#weekly6Col .wk-col:nth-child(3) .plan-inline-add", "Plan next week");
  await T.enter();
  await T.expect("state.data.months[0].weekly_tasks['WEEK 3'].length === 1", "weekly task");
  await T.hold(2);
});

S("add-month", async () => {
  T.say("Need an earlier month, or one in the future? Press Add Month, pick any month from 2020 to 2035, and fill it in the same way.");
  await setCaption("5. Add any month", "Add month: back-fill an earlier month or plan ahead.");
  await T.click("#weekMonthPills .nm-add");
  await T.hold(0.8);
  await T.setValue("#nmPick", "2026-10");
  await T.click("#nmPickGo");
  await T.hold(1);
  await T.click("#nmGo");
  await T.expect("state.data.months.length === 2", "second month"); await T.hold(2);
});

S("switch-account", async () => {
  T.say("Now let us look at a planner after a few weeks of use. Sign out at the bottom of the sidebar, and sign in to a busy account.");
  await setCaption("", "");
  await T.click("#btnSignOut"); await sleep(1500);
  await T.card("A FEW WEEKS LATER", "A <span>BUSY</span> PLANNER", "The same app, with a few weeks of habits, tasks and goals filled in.", 3);
  await T.clearCard();
  await T.hold(1);
  await T.who("fake:rich");
  await T.click("#authGoogle button");
  await sleep(2600); await T.expect("state.data.months.length === 4", "busy planner loaded"); await snap(1);
});

S("today", async () => {
  T.say("The Today page is your dashboard. A greeting and what is next, tiles for the day's goals, your sleep and streaks, and on the right, today's score and your habits. The sidebar takes you to every page.");
  await setCaption("6. Today", "Your dashboard: the day at a glance, with score and habits on the right.");
  await T.tab("today");
  await T.hold(3.5);
});

S("top-bar", async () => {
  T.say("On a wide screen there is a bar across the top. It folds the sidebar away, and takes you back and forward between pages. The A A button changes the colour and the tilt of the panels. Click the address to search your tasks, habits and goals. The plus, or the letter N, adds a task for any day. You can also reload, copy a link to the page, and list all pages.");
  await setCaption("7. The top bar", "Sidebar, back, view settings, search, new task and more.");
  await T.click('.sp-dock [data-do="side"]', { w: 1 });
  await T.click('.sp-dock [data-do="side"]');
  await T.tab("week");
  await T.click('.sp-dock [data-do="back"]');
  await T.click('.sp-dock [data-do="view"]', { w: 1 });
  await T.click('.sp-dock [data-curve-id="flat"]', { w: 1 });
  await T.click('.sp-dock [data-curve-id="curved"]');
  await T.click('.sp-dock [data-do="view"]', { w: 0.3 });
  await T.type(".sp-dock .sp-url", "dentist", { w: 1.5 });
  await T.click('.sp-dock [data-hit="0"]', { w: 1.2 });
  await T.click("#modalClose");
  await T.click('.sp-dock [data-do="new"]');
  await T.type("#dockTaskTitle", "Water the garden");
  await T.click("#dockTaskSave");
  await T.expect("state.data.months.some((m) => (m.tasks_by_date['2026-12-18'] || []).some((t) => t.title === 'Water the garden'))", "task from the top bar");
  await T.hold(1);
});

S("clear-head", async () => {
  T.say("Clear your head. Type anything on your mind, one thought per line. A line with a time becomes a scheduled task, a line starting with done marks something finished, and the microphone lets you speak. Press Sort it, and everything lands in the right place.");
  await setCaption("8. Clear your head", "One thought per line. Add a time to schedule it. Then press Sort it.");
  await T.type("#clearInput", "buy flowers\ncall the bank 4pm", { w: 1 });
  await T.click("#btnSortIt");
  await T.hold(1.5);
});

S("plan", async () => {
  T.say("Today's Plan lists your tasks, grouped by the time in the title. Tick a task when it is done, or press the cross to delete it. Add something quickly in the box underneath. Top 3 is for the three things that matter most today.");
  await setCaption("9. Plan and Top 3", "Tick tasks off, add more, and pick your three priorities.");
  await T.click("#todayPlan [data-act=task-toggle]");
  await T.type("#inlineTaskAdd", "Lunch with Sam 1pm");
  await T.enter();
  await T.type("#todayTop3 [data-enter=top3-add]", "Finish the report");
  await T.enter();
  await T.hold(1.2);
});

S("vitals", async () => {
  T.say("Below that are your daily vitals. Tap plus for each glass of water, adjust last night's sleep, and log minutes of movement. Each has a goal, and the sleep card shows your last seven nights.");
  await setCaption("10. Water, sleep, move", "Tap + to log. Each card shows progress toward a daily goal.");
  await T.scroll(360, 0.5);
  await T.click("#todayWater [data-act=vital][data-d='1']");
  await T.click("#todaySleep [data-act=vital][data-d='0.5']");
  await T.click("#todayMove [data-act=vital][data-d='10']");
  await T.hold(1.5);
});

S("habits-today", async () => {
  T.say("Your habits for the month sit on the right, with how many days you have done each one and your current streak. Tick one when you have done it today. The reading card tracks pages and the book you are on.");
  await setCaption("11. Habits and reading", "Tick today's habits and watch the streaks grow. Log your pages.");
  await T.scroll(720, 0.4);
  await T.click("#todayHabits [data-act=habit-toggle]:not(.done)");
  await T.click("#todayReading [data-act=vital][data-d='5']");
  await T.hold(1.5);
});

S("checkin", async () => {
  T.say("Check in with yourself: pick your mood and your energy from five levels. Then write one line about what mattered most today. Past lines are kept just below.");
  await setCaption("12. Check-in", "Mood, energy, and one line a day.");
  await T.click("#todayCheckin [data-k=mood][data-v=Great]");
  await T.click("#todayCheckin [data-k=energy][data-v=High]");
  await T.scroll(1120, 0.3);
  await T.type("#todayLine textarea", "Finished the big report early.");
  await T.blur();
  await T.hold(1);
});

S("list-quests", async () => {
  T.say("The List holds things that are not tied to a day. Streaks shows your longest runs. Side quests are small bonus challenges, from daily wins to seven day sprints, that earn experience points.");
  await setCaption("13. The List, streaks, quests", "Undated to-dos, your best streaks, and bonus side quests.");
  await T.type("#todayList [data-enter=list-add]", "Book a health check");
  await T.enter();
  await T.scroll(1500, 0.5);
  await T.click("#todayQuests [data-act=quest]");
  await T.hold(2);
});

S("week", async () => {
  T.say("The Week page shows weekly tasks in one column per week, plus a column for others. Choose a week from the menu to focus on it, tick tasks off, and watch the ring and percentages update.");
  await setCaption("14. Week", "Weekly tasks by week. Filter with Select Week.");
  await T.tab("week");
  await T.click("#weekly6Col .wk-col:nth-child(2) .circle-chk");
  await js(`(() => { const s = document.querySelector('#weekSelectDrop'); s.value = 'WEEK 2'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(500); await snap(2.5);
  await js(`(() => { const s = document.querySelector('#weekSelectDrop'); s.value = 'ALL'; s.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await sleep(400); await snap(1.5);
});

S("year", async () => {
  T.say("The Year page zooms out. Every year you track gets its own section, newest first. Choose a word for each year, rate the areas of your life on the life wheel, and see every day of the year as a heat map of how much you got done.");
  await setCaption("15. The year", "One section per year, newest first: word, life wheel, daily heat map.");
  await T.tab("year");
  await T.hold(2.5);
  await T.scroll(520, 2.5);
});

S("day-popup", async () => {
  T.say("Every square in the heat map is a button. Click a day to open its dashboard. Summary shows the day at a glance. Switch to Detail for every habit, task and note. And below, the same date in earlier years, with arrows showing whether you did better or worse than the year before.");
  await setCaption("16. Open any day", "Click a square: Summary or Detail, plus the same day in earlier years.");
  await js("__tut.top(420)");
  await T.click('.year-section[data-year="2026"] .yd-cell[data-date="2026-12-18"]');
  await T.expect("document.querySelector('#modalBackdrop').classList.contains('open')", "day popup open");
  await T.hold(2.5);
  await T.click('[data-day-mode="detail"]');
  await T.hold(2);
  await js("document.querySelector('.modal').scrollTo({ top: 400 })"); await sleep(400); await snap(1.5);
  await T.click('[data-day-mode="summary"]');
  for (let y = 0; y <= 420; y += 60) { await js(`document.querySelector('.modal').scrollTo({ top: ${y} })`); await sleep(40); await snap(0.07); }
  await T.hold(2.5);
  await T.click('[data-day-open="2025-12-18"]');
  await T.hold(2.5);
  await T.click("#modalClose");
  await js("__tut.top(0)"); await sleep(300);
});

S("month", async () => {
  T.say("The Month page begins with six tiles: a daily summary, a wave showing how consistent you were each day, your daily tasks, monthly tasks, and the month's overall accomplishment. Below is the daily tasks calendar, where each day sits under its real weekday, starting on Monday. Tick tasks, or press plus to add one.");
  await setCaption("17. Month overview", "Summary tiles, a consistency wave, and a real calendar of your daily tasks.");
  await T.tab("matrix");
  await T.click("#tabCalendar");
  await T.hold(2);
  await T.scroll(620, 0.8);
  await T.click(`#monthCalGrid [data-date="2026-12-17"] .circle-chk`);
  await T.hold(1.5);
});

S("matrix", async () => {
  T.say("Slide across to the Day Habit Matrix. At the top are your ten most and ten least consistent habits. Below, every habit has a row, every day has a column, with the weekday letter above each date. Click a square to tick that day, and see the total and percentage at the end of the row.");
  await setCaption("18. Day habit matrix", "Top 10 most and least consistent, then every habit, every day.");
  await js("__tut.top(0)");
  await T.click("#tabMatrix");
  await T.hold(2);
  await T.scroll(520, 1);
  await T.click("#habitMatrix tbody tr:nth-child(3) td:nth-child(19) .day-cell");
  await T.hold(2);
});

S("edit", async () => {
  T.say("Changed your mind? Press the pencil to edit. A habit can get a new name, and a new number of days for the month. Renaming keeps your streak. Daily, monthly and weekly tasks have the same pencil, so you can reword them without deleting anything.");
  await setCaption("19. Edit anything", "The pencil edits habit names and goals, and daily, monthly and weekly tasks.");
  await js("__tut.top(0)");
  await T.click("#habitMatrix tbody tr:first-child .habit-edit", { w: 1 });
  const name = (await js("document.querySelector('#heName').value")) + " (30 min)";
  await T.type("#heName", name, { clear: true });
  await T.type("#heGoal", "20", { clear: true });
  await T.click("#heSave", { w: 1.2 });
  await T.expect(`state.data.months.some((m) => m.habits.some((h) => h.name === ${JSON.stringify(name)} && h.goal === 20))`, "habit edited");
  const retitle = async (btn, title) => {
    await T.click(btn);
    await T.type("#teTitle", title, { clear: true });
    await T.click("#teSave", { w: 1 });
    await T.expect(`JSON.stringify(state.data.months).includes(${JSON.stringify(title)})`, "task edited: " + title);
  };
  await T.click("#tabCalendar");
  await retitle(`#monthCalGrid [data-date="2026-12-18"] .cal-acts .habit-edit`, "Call the dentist at 3pm");
  await js("__tut.top(0)");
  await retitle("#monthTasksChecklistCard .habit-edit", "Renew the gym membership");
  await T.tab("week");
  await retitle("#weekly6Col .wk-col:nth-child(2) .habit-edit", "Plan the week ahead");
  await T.hold(1.5);
});

S("goals", async () => {
  T.say("Goals are your bigger plans. Each goal has an area of life, a reward, a deadline and steps you tick off. Press the status to move a goal along, or press New Goal to add one.");
  await setCaption("20. Goals", "Steps, rewards and deadlines for the bigger picture.");
  await T.tab("goals");
  await T.hold(1.5);
  await T.click("#goalsGrid .bento:first-child .circle-chk:not(.done)");
  await T.click("#goalsGrid .bento:first-child .chip-mini");
  await T.click("#btnAddGoal");
  await T.type("#newGoalTitle", "Learn to cook");
  await T.type("#newGoalReward", "A cooking class");
  await T.click("#saveGoalBtn");
  await T.hold(2);
});

S("remove", async () => {
  T.say("Everything you add can be removed. Tasks go with one click on the cross. Habits, goals and quests ask you first, so nothing disappears by accident.");
  await setCaption("21. Removing things", "Tasks: one click. Habits, goals and quests: you are asked first.");
  await T.tab("today");
  await T.click("#todayPlan [data-act=task-delete]");
  await T.click("#todayHabits [data-act=habit-remove]");
  await T.hold(2);
  await T.click("#rmCancel");
  await T.hold(1);
});

S("themes", async () => {
  T.say("Make it yours. Appearance, in the sidebar, switches between five colour themes. Sync and export lets you download a backup of all your data, or export the whole planner as a single file you can keep.");
  await setCaption("22. Themes and backup", "Five themes, plus a JSON backup and a single-file export.");
  for (const n of [3, 4, 1]) {  // blue, green, back to the default orange (picking a theme closes the picker)
    await T.click("#btnThemeModal");
    await T.hold(0.8);
    await T.click(`.eq-btn:nth-child(${n})`);
    await T.hold(1.2);
  }
  await T.click("#btnSyncModal");
  await T.hold(2.5);
  await T.click("#modalClose");
});

S("privacy", async () => {
  T.say("Your planner is saved to your Google account on the site, so you can open it from any device. Other people who sign in see only their own planner, never yours. When you are done, press the sign out button.");
  await setCaption("23. Private and synced", "Saved to your account, available on any device. Sign out any time.");
  await T.hold(2.5);
  await T.click("#btnSignOut"); await sleep(1500);
  await T.hold(1.5);
});

S("install", async () => {
  T.say("You can also install it like an app. On an Android phone or tablet, open the site in Chrome, open the menu, and choose Install app. On an iPhone or iPad, open it in Safari, press Share, then Add to Home Screen. It needs an internet connection.");
  await setCaption("", "");
  await T.card("INSTALL IT", "ADD IT TO YOUR <span>HOME SCREEN</span>", "Android: Chrome menu, then Install app.   iPhone or iPad: Safari, Share, then Add to Home Screen.", 4);
});

S("outro", async () => {
  T.say("That is everything: sign in, build your months, track habits, tasks and goals, and review your year. Open the site, sign in with Google, and start your first month today.");
  await setCaption("", "");
  await T.card("THAT'S THE TOUR", "START YOUR <span>FIRST MONTH</span>", "habit-planner-amber.vercel.app   ·   Sign in with Google", 4);
});

// ---------- run ----------
const ffmpeg = (args) => { const r = spawnSync("ffmpeg", ["-y", "-loglevel", "error", ...args], { encoding: "utf8" }); if (r.status !== 0) throw new Error("ffmpeg: " + r.stderr); };
const duration = (f) => parseFloat(spawnSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f], { encoding: "utf8" }).stdout);
const vttTime = (s) => { const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = (s % 60).toFixed(3).padStart(6, "0"); return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${x}`; };

try {
  let t; for (let i = 0; i < 60 && !t; i++) { await sleep(300); try { t = (await (await fetch(`http://127.0.0.1:${DBG}/json`)).json()).find((x) => x.type === "page"); } catch { /* not up yet */ } }
  ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(JSON.stringify(d.error))) : p.res(d.result); } };
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 810, deviceScaleFactor: 4 / 3, mobile: false });
  await send("Page.addScriptToEvaluateOnNewDocument", { source: PAGE_SCRIPT });

  const done = [];
  for (const [i, sc] of scenes.entries()) {
    scene = { name: sc.name, frames: [], say: "" };
    process.stdout.write(`scene ${String(i + 1).padStart(2)} ${sc.name} ... `);
    await sc.fn();
    if (!scene.say || scene.frames.length === 0) throw new Error(`scene ${sc.name} has no narration or no frames`);
    const id = String(i + 1).padStart(2, "0");
    fs.writeFileSync(path.join(AUDIO, `${id}.txt`), scene.say);
    const r = spawnSync("say", ["-v", VOICE, "-r", String(RATE), "-o", path.join(AUDIO, `${id}.aiff`), "--", scene.say]);
    if (r.status !== 0) throw new Error("say failed");
    ffmpeg(["-i", path.join(AUDIO, `${id}.aiff`), "-ar", "44100", "-ac", "2", path.join(AUDIO, `${id}.wav`)]);
    const d = duration(path.join(AUDIO, `${id}.wav`)), total = d + 0.7, sumW = scene.frames.reduce((a, f) => a + f.w, 0);
    // frame list with durations scaled to the narration length
    const lines = scene.frames.map((f) => `file '${f.f}'\nduration ${((f.w / sumW) * total).toFixed(4)}`);
    lines.push(`file '${scene.frames.at(-1).f}'`);
    fs.writeFileSync(path.join(SEG, `${id}.txt`), lines.join("\n"));
    ffmpeg(["-f", "concat", "-safe", "0", "-i", path.join(SEG, `${id}.txt`), "-i", path.join(AUDIO, `${id}.wav`),
      "-vf", "fps=30,scale=1920:1080,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "24", "-c:a", "aac", "-b:a", "128k", "-af", `apad=pad_dur=0.7`, "-t", String(total), path.join(SEG, `${id}.mp4`)]);
    done.push({ id, name: sc.name, say: scene.say, dur: total });
    console.log(`${scene.frames.length} frames, ${total.toFixed(1)}s`);
  }

  fs.writeFileSync(path.join(SEG, "all.txt"), done.map((d) => `file '${path.join(SEG, d.id + ".mp4")}'`).join("\n"));
  const outMp4 = path.join(OUT, "habit-planner-tutorial.mp4");
  ffmpeg(["-f", "concat", "-safe", "0", "-i", path.join(SEG, "all.txt"), "-c", "copy", "-movflags", "+faststart", outMp4]);
  let at = 0, vtt = "WEBVTT\n\n";
  for (const d of done) { vtt += `${vttTime(at)} --> ${vttTime(at + d.dur - 0.2)}\n${d.say}\n\n`; at += d.dur; }
  fs.writeFileSync(path.join(OUT, "captions.vtt"), vtt);
  console.log(`\nDONE ${outMp4}  ${(at / 60).toFixed(1)} min  ${(fs.statSync(outMp4).size / 1048576).toFixed(1)} MB`);
} catch (e) {
  try { const r = await send("Page.captureScreenshot", { format: "png" }); fs.writeFileSync(path.join(OUT, "failure.png"), Buffer.from(r.data, "base64")); } catch { /* best effort */ }
  console.error("\nFAILED:", e.message);
  process.exitCode = 1;
} finally { cleanup(); }
