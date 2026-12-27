# Progress Log — Yearly Habit and Goal Planner

## 2026-12-16
- **Phase 0 & 1:** Read `BLAST.md`, inspected `Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx`, initialized memory files, collected user Discovery answers, and finalized `gemini.md` schema & behavioral rules.
- **Phase 2 (Link):** Built `tools/parse_workbook.py` (zero-dependency Python stdlib `.xlsx` parser). Verified extraction: **13 months (`Dec 2025`–`Dec 2026`), 377 habit rows, 1,129 daily tasks, 2 goals** -> `data/planner_data.json`.
- **Phase 3 (Architect):** Wrote `architecture/01_excel_ingestion.md` and `architecture/02_dashboard_server.md`. Built `tools/server.py` with atomic JSON persistence and full CRUD + optional Excel sync API.
- **Phase 4 (Stylize):** Built aggressive-theme multi-view interactive SPA (`web/index.html`, `web/styles.css`, `web/app.js`) with Yearly Command, Monthly Arena, Goals War Room, SVG charts, and Sync/Backup modal.
- **Phase 5 (Trigger):** Added `start.sh` and updated `/Users/shivamnamdev/Learning/MyAITesterBlueprint/EXECUTION_STEPS.md`.

## 2026-12-17
- **Flow & Gamification Upgrade:** Added `architecture/03_flow_and_gamification.md`, `tools/command_parser.py`, PWA (`web/manifest.json`, `web/sw.js`), Conversational Quick-Command Bar (text + optional voice), Daily Energy Check-In, 1-click Unfinished Task Rollover, Side Quests & 7-Day Sprints, and Trophy & Medal Vault.
- **Verification:** `py_compile` and in-memory `execute_command` verification passed (`ALL_FLOW_CHECKS_PASSED`).
- **UI Redesign (Midnight Space Glassmorphism):** Updated `web/styles.css` and `web/app.js` to match `yanny.space/planner` visual language—deep midnight space ambient gradients, frosted-glass pill navigation & conversational Flow bar, 7-day sprint progress dots, and 3D-style floating glass medal orbs.
- **Unified Cockpit UX (`notanotheragency.ai/planner-c` inspired):** Added default `Cockpit` tab with Live Execution Scorekeeper (`0–100` + `S/A/B/C/D` grade), 4-quadrant all-in-one screen (Today's Habits, Today/Week Tasks, Annual Goals, Energy & Side Quests), `🎨 Theme` personalizer (`Midnight Glass`, `Aggressive Crimson`, `Cyber Emerald`, `Stealth Carbon`), and `Export Standalone Single-File HTML` in Sync/Backup.
- **Exact Screenshot Bento Redesign:** Rebuilt `web/index.html`, `web/styles.css`, and `web/app.js` + added `POST /api/vitals` in `tools/server.py` to match the attached *Not Another Planner* screenshots: dotted dark bento grid with fiery orange glow, `DEC` hero date + `% today` ring, `CLEAR YOUR HEAD` (`Sort it ->`), `TOP 3`, `TODAY'S PLAN` (`MORNING/AFTERNOON/EVENING`), `WATER` glass cup, `SLEEP` 7-bar, `MOVE` ring, `HABITS` 7-day dot trails, `READING`, `CHECK-IN` equalizer bars, `Week` 7-column board, `2026` (`STEADY` + 8-area 10-segment sliders + Life Wheel Radar SVG + 365-day grid), and 5 exact themes (Orange, Pink, Blue, Green, Light).
- **Excel Weekly & Monthly Views:** Extended `tools/parse_workbook.py` & `tools/server.py` to extract and persist `weekly_tasks` (`WEEK 1..5, OTHERS`) and `monthly_tasks` for all 13 months, and rebuilt `▦ Week` (6-column board + Donut + `SELECT WEEK` filter) and `▤ Month` (`DAILY SUMMARY` donut, Daily Consistency Wave Chart, `TOP 10 MOST/LEAST CONSISTENT`, `DAILY TASKS` & `MONTHLY ACCOMPLISHMENT` donuts, Day-by-Day Calendar Task Grid, `MONTHLY TASKS` 2-col checklist, and 31-Day Habit Matrix).

## 2026-12-17 — Today view rebuild
- New bento Today dashboard in `web/today.js` + `web/today.css`; SOP in `architecture/04_today_view.md`.
- Removed placeholder vitals, fake sleep history, and the fallback that showed other days' tasks as today's.
- Fixed: command bar / roll over wrote to the month selected in other tabs (default Jan 2026).
- Fixed: today's date was computed in UTC.
- Fixed: roll over included rows dated outside the month.
- Verified in headless Chrome against a copy of the data (38 checks, incl. "no other month modified").

## 2026-12-17 — Start new month
- Added "Start <month>" flow: `tools/month_manager.py`, `POST /api/month/start`, `web/new_month.js`; SOP in `architecture/05_start_new_month.md`.
- Year view follows the current year instead of being hardcoded to 2026.
- Verified against a copy of the data, including a simulated Jan 1, 2027 clock (22 checks).

## 2026-12-17 — Overwrite protection
- `tools/parse_workbook.py` refuses to run from the CLI when `data/planner_data.json` already exists.
- Removed `reset` mode from `POST /api/sync/excel`; only `merge` is accepted.

## 2026-12-18 — Removing items
- Everything addable is now removable: habits, daily/weekly/monthly tasks, goals, goal steps, side quests (SOP 06, `web/remove.js`).
- Habits, goals and quests ask for confirmation; the rest remove immediately.
- Deleted Excel-origin items are tombstoned in `data.deleted` so Merge from Excel does not bring them back.
- Fixed: deleting every side quest re-seeded the defaults.
- Verified with real mouse clicks against a copy of the data (31 checks).

## 2026-12-18 — BLAST audit fixes
- `gemini.md`: full month schema (`weekly_tasks`, `monthly_tasks`, `notes`), refreshed behavioral rules and invariants, schema notes.
- `architecture/02_dashboard_server.md`: complete endpoint reference (was missing weekly task add/toggle, health, vitals, command, energy, month start, rollover).
- `task_plan.md` and `findings.md` brought up to date; Vercel deployment planned (Phase 5b) and its constraints recorded, not started.
- Added `tests/` (57 `unittest` tests) and verified they catch 13 re-introduced bugs.
- Still open: original Discovery answers were never recorded; see `task_plan.md` Open items.

## Month view redesign (2026-12-18)
- SOP `architecture/07_month_view.md` written first. New `web/month_logic.js` (pure maths) and `web/month_view.js`; `index.html`, `app.js`, `styles.css` updated.
- Tiles: Daily Summary / Consistency Wave / Daily Tasks, then Monthly Tasks / `<MON YYYY> — Monthly Tasks` / `<MON YYYY> — Monthly Accomplishment`. Two sliding tabs: Daily Tasks Calendar (Monday-first, real weekday offset) and Day Habit Matrix (Top 10 most / least, WEEK row, weekday letters, day numbers).
- Tests: `tests/month_logic.test.js` (node), `tests/test_js_logic.py`, `tests/test_weekday_header_matches_excel.py` (letters equal the workbook's row 11 for every sheet). Real-click Chrome check of tile order, day-1 column for Jan/Feb/Nov/Dec 2026, toggle/remove, slider, keyboard, no overflow, no JS errors.
- Bug found by the browser check: `overflow:hidden` let focus/scroll-into-view shift the slider sideways; fixed with `overflow:clip`.

## Sept / Nov / Dec daily tasks missing (2026-12-18)
- Cause: Sept date headers are text (`1 -Sept`), skipped by the numeric-serial check; Nov and Dec headers still hold October serials, so their tasks were filed under `2026-10-DD` and never showed in those months.
- Fix: SOP 01 updated first; `parse_workbook.py` reads dates by header position (`is_day_header`); `server.repair_misdated_tasks` runs inside `merge_from_excel`. New `tests/test_parse_workbook_dates.py` (9 tests). Dry run on a copy of the live data: Sept 74, Nov 81, Dec 26 tasks, none outside their month. Live data not touched; run Excel merge to apply.

## Default month (2026-12-18)
- Month and Week tabs now open on today's month: `MonthLogic.defaultMonthId` (node-tested) applied once in `init()`. Checked in Chrome: Dec 2026 pill active on both tabs.

## Cloud multi-user build (2026-12-18, branch feat/habit-planner-cloud)
- Built without credentials. Auth switched from Supabase to Google sign-in plus Upstash Redis storage (user's decision; Supabase accounts are shared across a project's apps).
- Code: `tools/store.py`, `tools/session.py`, `tools/env_loader.py`, cloud mode in `server.py` (`/api/auth/google`, `/api/config`, 401/409/503, Excel sync 404), `web/auth.js` + sign-out button, empty-planner Start month, `api/index.py`, `vercel.json`, `.vercelignore`, `tools/import_user_data.py <email>`.
- Tests: `tests/fake_cloud.py` (fake Google token check and Upstash), `test_session.py`, `test_cloud.py`, `test_cloud_deploy.py`, empty-planner month tests. Local mode unchanged. Browser run with a stubbed Google button: login screen hides the planner, sign-in, empty planner, Start month, add habit, sign-out, a second user sees nothing of the first, first user's data persists, tampered and expired sessions return to login.
- Bugs the tests caught: Start month refused on an empty planner (`new_month.js`); a non-string token raised a TypeError instead of a 401 (`session.py`).
- Not yet verified against the real services: real Google sign-in, real Upstash Lua scripts, Vercel's Python runtime. Next: user supplies the credentials listed in `task_plan.md` Phase 5b.

## First deploy (2026-12-18)
- Vercel project `habit-planner` created; env vars (`GOOGLE_CLIENT_ID`, `SESSION_SECRET`, `UPSTASH_REDIS_REST_URL/TOKEN`) set for production and preview, secrets stored as sensitive. Live at https://habit-planner-amber.vercel.app.
- Upstash checked for real: round trip, Unicode, stale-save rejection. Live API checked with minted sessions for two throwaway users (deleted afterwards): isolation holds, tampered tokens 401, `/data/*` and `/tools/*` are 404.
- Vercel's CLI connected the GitHub repo to the project; disconnecting needs the user's approval (pushes to the repo would otherwise trigger builds of the repo root).
- Pending: Google authorised origin, real Google sign-in test, data import, sign-up policy.

## Add data without the spreadsheet (2026-12-18)
- Report: on the deployed portal there was no way to add weekly or monthly data. A new cloud user had no month, so Week and Month rendered blank tiles and the add boxes never appeared.
- Fix (SOP 05 and 07 first): Start-month card on empty Week/Month, `+ Add month` for any month, `+` per calendar day, empty-state Add Habit, input validation on `/api/task/add` and `/api/weekly_task/add`. `start_month` no longer fails when nothing earlier exists.
- Checked with real clicks as a new cloud user: start month, monthly task, daily task from a calendar tile, habit, weekly tasks in WEEK 2 and OTHERS, back-fill 2026-06, existing and out-of-range months.

## Tutorial video (2026-12-18)
- SOP 09 written first. `tools/tutorial/` holds a fictional sample planner, a fake Google + Upstash backend, and `make_tutorial.mjs`, which drives the real app in headless Chrome and renders 23 narrated scenes (about 4.5 min, 1080p) to `.tmp/tutorial/habit-planner-tutorial.mp4` plus `captions.vtt`. No real data is used.
- Found while preparing it: the Today greeting was hard-coded to the owner's name and the default side quests were the owner's personal ones. The greeting now uses the Google first name; the defaults are generic. Tests added (124 pass).
- Needs a production deploy for the live site to pick those fixes up.

## Year tab: every year, newest first (2026-12-21)
- Question: what happens to 2026 once Jan 2027 is started? The tab showed one year only (`max month year <= today's year`), so 2026 detail would drop out of the tab when the calendar turned, and the word and life wheel were global, so 2027 edits would overwrite 2026.
- Fix (SOP 10 first): tab renamed **Year**, one section per year with months, newest first. Word, tagline and life wheel are stored per year in `vitals.years`; old flat fields belong to the legacy year (most months) and are moved on the first per-year write. `tools/year_profiles.py` + `/api/vitals {year}`.
- Checked in a scratch copy with Jan 2027 started: 2027 above 2026, edits to 2027 leave 2026 unchanged, Today shows the current year's word. Tests added.

## Year heat map: day popup and same-day comparison (2026-12-21)
- Request: click a day colour on the Year tab for that day's dashboard (summary / detail toggle) and compare the same date across years.
- SOP 11 first. `web/day_logic.js` (pure, JS unit tests) + popup in `web/app.js`. Each square is a button; the popup has a Summary/Detail toggle and a table of the same date in every year (newest first, ▲/▼ against the year before, click a year to open that day). Read-only, no new storage.
- Checked with real clicks on sample data plus a second year: popup, toggle, jump to 2025, close, empty day.

## Tutorial re-rendered with the day popup (2026-12-22)
- Added Dec 2025 to the sample planner and a "day-popup" scene (summary, detail, same day in earlier years); the Year scene now matches the per-year layout. 24 scenes, about 4.8 min.
- Found while recording: in the long day popup the close button scrolled out of reach. The popup header is now sticky.

## Performance: function region (2026-12-22)
- Symptom: every click felt slow on the deployed app.
- Finding: Upstash answers in ~16 ms from India but the Vercel function ran in `iad1` (US East, the default), so each request paid two transatlantic database round trips (load + save) before replying.
- Fix: `"regions": ["bom1"]` in `vercel.json` to run the function next to the database. Verify with the `x-vercel-id` header on `/api/health` (should read `bom1::bom1::…`).
- Not done yet: optimistic UI (update the screen before the server replies) and sending only changed data instead of the full planner on each action.

## BYOD phase 0: device ingest into Today (2026-12-22, SOP 13)
- `POST /api/ingest` with a personal device key (`nap_…`, hashed at rest, outside the planner document) writes steps, sleep_h, move_min, active_kcal, resting_hr, hrv_ms, weight_kg, mindful_min into `vitals.days[date].device`. Manual values are never overwritten; Today shows the typed value, else the device value with a "from device" badge.
- `GET /api/devices`, `POST /api/devices/create|revoke` (signed-in user only). Max 5 keys, shown once, revocable. Body cap 8 KB; dates must be within 14 days back and at most tomorrow.
- UI: Device card on Today (full-width row) and a "Connect a device" modal (`web/devices.js`) with a curl and iOS Shortcut recipe.
- Tests: `tests/test_device_ingest.py` (13: validation, token store, local API, cloud isolation between users, session token ≠ device token). Checked in headless Chrome on a scratch copy: empty card, push, tiles, sleep/move fallback, typed value wins, key shown once.
- Not done (later phases): Capacitor app with HealthKit / Health Connect, widgets, Fitbit/Garmin/Oura OAuth, rate limiting per key, device data in the Year day popup, a "last synced" warning when a device goes quiet.
- 2026-12-22: Today dashboard restyled (header + tile strip, sleep area chart, streak ranking, score gauge, right rail). SOP 04 Layout section.
- 2026-12-22: Month matrix gets the workbook's daily percentage bar chart and a progress bar per habit (SOP 07). `MonthLogic.dailyProgress` and `band`, 2 node tests.
## Instant clicks (2026-12-22, SOP 12)
- Toggles (habit day, task, weekly/monthly task, side quest, goal step/status) now update the screen first and save in the background.
- `api()` queues every non-GET request so saves reach the server one at a time (it rejects a save whose version moved).
- On failure the app shows the error and reloads `/api/data`.
- New: `web/optimistic.js`, `tests/optimistic.test.js`, `tests/test_optimistic_parity.py` (JS result must equal the real server's result for every covered path). Suite: 136 tests OK.
- Browser check (scratch copy, server slowed to 1.5 s per save): a click changed the cell within 30 ms; three rapid clicks sent three ordered saves and the screen matched the server afterwards; a forced server error rolled the cell back with a message.
- Not optimistic yet: vitals (water, mood, Top 3), adds, deletes, commands.
- 2026-12-22: Today dashboards (SOP 14): **Classic** (the original grid, default) and **Focus** (the restyle), chosen from the 🎨 menu per browser; `nap_dash` in localStorage, page reloads on switch. Cause of the change: the Focus page structure had slipped into `index.html` in the BYOD commit ahead of its script; Classic now flattens it back.
- 2026-12-22: BYOD phase 1 (SOP 13): 60 pushes/hour per key (429 + Retry-After), `last_used` per key, stale-sync warning (>36 h) on the Device card in both dashboards, device numbers in the Year day popup (+ Steps / Resting HR comparison rows), Android recipe. +6 Python and +2 node tests. Still to do: native HealthKit / Health Connect app, widgets, Fitbit/Garmin/Oura OAuth.
- 2026-12-22: Depth styling + tilt (SOP 04), dashboard choice saved to account and bring-your-own dashboard in a sandboxed iframe (SOP 14/14b).
- 2026-12-22: My tiles dashboard: user-built number/line/bar/ring/list tiles from habits, tasks and vitals (SOP 14c).
- 2026-12-23: Floating glass look for the whole portal (SOP 14d), palettes only change colour. Focus is now the default Today layout; other layouts stay. First built as a separate Spatial dashboard; user wanted it app-wide.
- 2026-12-23: Look matched to the reference geometry (codexrui admin-dashboard-v30, measured, no code copied): one fixed window, sidebar hinged and folded 18°, right cards folded -18°, main pane scrolls. Checked at 1440/1280/1180/390, no page errors.

## 2026-12-23: side margins and floating top bar (SOP 14d)
- Side margins are 6% of the screen width (34px to 130px).
- New `web/glass_dock.js`: sidebar collapse, back/forward, view settings (colour, curve), search, reload, copy link, new task, all tabs. Shown at 1100px and wider; tabs are kept in the address hash.
- Checked in headless Chrome on sample data; 155 tests pass. Safari not tested.

## 2026-12-23: right cards missing in Safari (SOP 14d)
- Reported on the live site: the right side was empty on Today. Likely cause: Safari clipping fixed cards inside the scrolling pane (not reproducible here).
- The cards now sit outside the scroller (`.sp-scroll` in `glass.js`). Checked in Chrome and an off-screen WebKit view.

## 2026-12-23: pane scrollbar (SOP 14d)
- The native scrollbar crossed the rounded corner of the pane. It is replaced by a thin one drawn in `glass.js` that fades out after scrolling and can be dragged.
- Checked in headless Chrome on the Today tab; 155 tests pass.

## 2026-12-23: tutorial re-recorded with the glass look (SOP 09)
- Recorded at 1440x810; the recorder scrolls the panes and fails on covered targets. New top bar scene. 25 scenes, 5.3 min.
- The intro and end title cards had been blank (the sign-in screen hid them); they show now.

## 2026-12-24: edit habits, tablet screens (SOP 15)
- Habits can be renamed and given a new monthly goal (blank = every day): `POST /api/habit/update`, `web/habit_edit.js`, pencil button in the Month matrix and Today lists.
- Tablet fixes in `web/tablet.css`: tabs on their own row up to 1099px, tighter frame and two-column rows on landscape, calendar scrolls sideways instead of breaking words, buttons visible on touch.
- Checked in headless Chrome with touch at 601x962, 800x1200, 1143x640, 1280x720 with sample data (Focus layout). Not checked on a real tablet.

## 2026-12-24: edit tasks, Classic layout on tablets (SOP 15)
- Daily, weekly and monthly task titles can be edited (pencil button): `/api/{task,weekly_task,monthly_task}/update`.
- Classic Today layout used 12 columns on a narrow pane (Water spilled into Sleep at 1280x800); now two columns below 1500px.
- Checked in headless Chrome with sample data: the three task types edit and save; Focus, Tiles and Classic at tablet sizes. Not checked on a real tablet; custom layout not checked.

## 2026-12-24: installable web app (SOP 16)
- New name in the manifest ("Not Another Planner"), icons in `web/icons/`, Apple home-screen tags. No offline support.
- Chrome reports no manifest or installability errors locally. Not yet installed on a real device.

## 2026-12-24: tutorial re-recorded with editing and installing (SOP 09)
- New edit scene (habit name and goal; daily, monthly, weekly tasks) and install title card. 27 scenes, 5.8 min.

## 2026-12-24: goal mindmap, step 1 (SOP 17)
- Goals tab has Cards and Mindmap views: starter map, branches (add, rename, delete), goals on branches with steps. `tools/goalmap.py`, `POST /api/goalmap`, `web/goal_map.js`.
- Checked in headless Chrome with sample data at desktop, tablet and phone sizes; not on a real device. Next: habits and tasks from a goal, then finance numbers.
- Existing goals can be edited (name, reward, deadline, steps) from the card or the map.

## 2026-12-24: habits and tasks from a goal, step 2 (SOP 18)
- Goal actions (daily habit, weekly, monthly, yearly task) create linked items from this month on and in new months. `tools/goal_actions.py`, `POST /api/goal/action`, `web/goal_actions.js`.
- Checked in headless Chrome with sample data; not on a real device. Next: finance numbers.

## 2026-12-24: monthly money, step 3 (SOP 19)
- Goals tab → Money: projected and real income, expenditure, saving per month, with differences and year totals. `tools/finance.py`, `POST /api/finance`, `web/finance.js`.
- Checked in headless Chrome with sample figures; not on a real device.

## 2026-12-25: yearly plan mindmap (SOP 20)
- Year tab shows one year at a time (chips), with a mindmap per year: glowing centre, pill branches, ＋ to add a branch or a goal, goals show steps done. `tools/yearplan.py`, `POST /api/yearplan`, `plan_year`/`plan_parent` on `/api/goal/add`, `web/year_plan.js`, `web/year_plan.css`. Stored in `yearplans`, separate from `vitals.years`.
- Checked in headless Chrome with sample data at 1400 and 700 px wide (add, fold, goal leaf, year chips); not on a real device.

## 2026-12-25: year plan look
- One colour (theme accent) instead of a colour per area; title "<year> Action Plan"; Patrick Hand font self-hosted in `web/fonts/`.
- Centre title is now "<First name>'s <year> Focus", bold and all caps.
- Font changed from Patrick Hand to Anton (serious, condensed). Title never contains a hardcoded name: first name comes from the signed-in user.
- Local mode: `/api/config` returns `user_name` (env `PLANNER_USER_NAME`, else the OS account's full name), so the Focus title shows the first name without a sign-in.
- Centre circle grows with the title so "<Name>'s" never splits across lines.

- Year plan: Bubbles view (circles around the centre, tap to open, Back) added next to the Tree view; switch remembered per device.
- 2026-12-25: Tabs reordered and renamed: Today, Week, Month, Annual (was Year), Life (was Goals). Labels only; view ids and `#` links unchanged (SOP 14d).
- Year plan: a stored "<year> Focus" title (saved by the server on first edit) is treated as the default, so the first name shows again in cloud.

## 2026-12-27 — Journal upgrade, quote, challenges, important days, Appearance
- Schema first (gemini.md), SOPs 21–24, then `tools/events.py`, `tools/challenges.py`, prefs `quote` / `background`, routes `/api/event`, `/api/challenge`.
- Front end: `extras_logic.js`, `today_extras.js` (journal + mic, quote, challenges popup, important days), `days_marks.js` (Month dots, Annual heat map), `appearance.js` (12 styles + own blurred picture), `extras.css`.
- Verified in headless Chrome on a scratch copy at 1400 and 390 px; full unit suite OK. Weather and the rest of the reel ideas are later rounds.

## 2026-12-27 (2) — Layout, edit, drag and drop, help tips
- Journal + Important days on top, quote in the side panel, challenge edit op, task move endpoint and Month drag and drop, events on the existing Annual grid and day popup, picture link retry and samples, hover help (SOP 25). Verified in headless Chrome.
