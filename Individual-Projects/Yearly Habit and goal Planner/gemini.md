# Project Constitution (`gemini.md`) — Yearly Habit and Goal Planner

> **Status:** APPROVED (Phase 1 Complete)

## 1. Architectural Invariants
- Follow **B.L.A.S.T.** & **A.N.T.** 3-layer architecture:
  - `architecture/` — Technical SOPs (updated before code changes).
  - `tools/` — Deterministic, atomic Python scripts (zero external dependencies required: Python 3 stdlib `zipfile`, `xml.etree.ElementTree`, `json`, `http.server`).
  - `data/` — Local persistent JSON store (`data/planner_data.json`) seeded from `Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx`.
  - `web/` — Interactive multi-view SPA dashboard: `index.html`, `styles.css`, `app.js` (shared + Week/Year/Month/Goals), `auth.js` (cloud sign-in), `month_view.js` + `month_logic.js` (Month calendar, matrix, sliding tabs, pure calendar maths), `today.js` + `today.css` (Today), `glass.js` + `glass.css` (the app-wide glass look, SOP 14d), `glass_dock.js` (the floating top bar, SOP 14d), `new_month.js`, `remove.js`, `manifest.json`, `sw.js`.
  - `tests/` — `unittest` suites for the tools and the API (`python3 -m unittest discover -s tests`).
- **Source-of-Truth Rule:** The original `.xlsx` file is **read-only** and must NEVER be modified or overwritten. Initial seed comes from `.xlsx`; all interactive edits persist locally to `data/planner_data.json` with atomic file writes. Optional "Sync / Re-import from Excel" merges from `.xlsx` on user trigger (there is no reset).
- **No Guessed Logic:** All percentages, streaks, top-10 consistent habits, weekly/monthly task completion rates, and goal progress are computed deterministically from raw completion arrays. An unlogged vital is `0` / `—`, never a placeholder.
- **Today Is Local And Month-Pinned:** "Today" is the local calendar date (never UTC). The Today view and command bar read and write only today's month, never a fallback month.
- **Nothing Is Overwritten Or Resurrected:** `parse_workbook.py` refuses to overwrite existing data; `/api/sync/excel` only merges; items the user deletes are tombstoned in `deleted` and never re-merged from Excel.
- **Everything Addable Is Removable** (SOP 06). Removing data that cannot be re-added cheaply (habits, goals, quests) asks for confirmation.
- **Failures Are Visible:** A failed request shows a message; it never fails silently.

## 2. Behavioral Rules (Goal-Driven "Not Another Planner" UX)
- **Theme:** One look everywhere (SOP 14d): floating glass panels, a sidebar and a blurred room. Only the colour palette changes: Orange (default), Pink, Blue, Green, Warm Paper Light, via the theme button, saved in `localStorage`.
- **Five Views (tabs):**
  - **Today:** hero date and completion ring, "Clear your head" command bar, Top 3, Today's Plan (grouped by a time written in the title), Water / Sleep / Move, all of this month's habits with 7-day trail and current streak, Reading, Mood and Energy check-in, The List (monthly tasks), Streaks, One line a day, the year card, and Side Quests.
  - **Week:** month selector, `SELECT WEEK` filter (`ALL`, `WEEK 1`..`WEEK 5`, `OTHERS`), summary ring and one column of weekly tasks per week.
  - **Year:** the current calendar year (falls back to the latest year with data): word of the year, 8-area life wheel (1–10), radar and a day-by-day heatmap.
  - **Month (SOP 07):** month selector; row 1 = Daily Summary, Daily Habit Consistency Wave, Daily Tasks; row 2 = Monthly Tasks, `<MON YYYY> — Monthly Tasks` checklist, `<MON YYYY> — Monthly Accomplishment`; then two sliding tabs. **Daily Tasks Calendar** is a true Monday-first month grid (day 1 sits in its real weekday column, so a Sunday start is the 7th tile). **Day Habit Matrix** shows Top 10 most and least consistent side by side, then the matrix with `WEEK 1..5`, a weekday-letter row (as in the workbook) and the day numbers; click a cell to toggle `0`/`1`.
  - **Goals:** the 5 Areas of Life, goal cards with status cycling (`✕ Not Started` → `○ In Progress` → `✓ Achieved`), reward, deadline and checkable steps.
- **New Month:** a month that is not in the workbook is created from the previous one (SOP 05).
- **Conversational Command Bar:** a plain line becomes a task for today; recognised prefixes are `done:`, `add task:`, `add habit:`, `energy:`, `quest:`, `roll over` (SOP 03).
- **Instant Feedback:** progress rings, streak chains and chart updates on every click.

## 3. JSON Data Schema (`data/planner_data.json`)
```json
{
  "meta": {
    "version": "1.0",
    "source_file": "Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx",
    "last_synced_at": "ISO-8601 timestamp",
    "last_updated_at": "ISO-8601 timestamp"
  },
  "months": [
    {
      "id": "2026-01",
      "sheet_name": "Jan 2026 Habit Tracker",
      "label": "Jan 2026",
      "year": 2026,
      "month": 1,
      "days_in_month": 31,
      "habits": [
        {
          "id": "h-1",
          "index": 1,
          "name": "Wake up at 6:30 AM - 7:30 AM",
          "goal": 31,
          "days": [0, 1, 0, "... (length = days_in_month)"]
        }
      ],
      "tasks_by_date": {
        "2026-01-01": [
          { "id": "t-1", "title": "Wake up at 6:30 am", "done": true }
        ]
      },
      "weekly_tasks": {
        "WEEK 1": [{ "id": "2026-01-wt1", "title": "Learn Claude for certification", "done": false }],
        "WEEK 2": [], "WEEK 3": [], "WEEK 4": [], "WEEK 5": [], "OTHERS": []
      },
      "monthly_tasks": [
        { "id": "2026-01-mt1", "title": "Health Improvement | Diet | Exercise", "done": false }
      ],
      "notes": "Free text from the sheet (may be empty)"
    }
  ],
  "finances": { "2026-12": { "income": { "projected": 0, "real": 0 }, "expenditure": {}, "saving": {} } },
  "goalmap": { "title": "Life Plan", "nodes": [ { "id": "gm-1", "parent": null, "title": "Health" } ] },
  "yearplans": { "2027": { "title": "2027 Focus", "nodes": [ { "id": "yp-1", "parent": null, "title": "Health" }, { "id": "yp-2", "parent": "yp-1", "title": "Run a half marathon", "goal_id": "g-1" } ] } },
  "goals": [
    {
      "id": "g-1",
      "node_id": "gm-1",
      "term": "long",
      "actions": [ { "id": "ga-1", "title": "Walk", "freq": "daily", "days": 20, "month": null, "since": "2026-12" } ],
      "title": "PAY OFF CREDIT CARD DEBT",
      "area": "💰 Finances",
      "reward": "Go on a weekend getaway",
      "status": "○ In Progress",
      "deadline": "2025-01-01",
      "steps": [
        { "id": "s-1", "text": "Emergency Fund Upto 3 Lakh", "done": false }
      ]
    }
  ],
  "areas_of_life": [
    "💰 Finances",
    "💼 Career",
    "📈 Personal Growth",
    "❤️ Health & Wellness",
    "👯‍♀️ Relationships"
  ],
  "vitals": {
    "book": "Atomic Habits",
    "word_of_year": "STEADY",
    "word_tagline": "Small things, done every day.",
    "life_wheel": { "Body": 6 },
    "years": { "2026": { "word": "STEADY", "tagline": "Small things, done every day.", "life_wheel": { "Body": 6 } } },
    "days": {
      "2026-12-17": {
        "water": 5, "sleep": 7.5, "move": 20, "reading": 10,
        "mood": "Good", "energy": "Steady", "one_line": "",
        "top3": [{ "id": "p-1", "title": "Call the bank", "done": false }]
      }
    }
  },
  "deleted": {
    "habits": ["2026-12|Make the bed"],
    "tasks": ["2026-12-17|Pay at all ends"],
    "goals": ["PAY OFF CREDIT CARD DEBT"]
  },
  "energy_logs": {
    "2026-12-17": "beast"
  },
  "side_quests": [
    {
      "id": "q-1",
      "title": "10-Minute Walk",
      "xp": 25,
      "kind": "daily",
      "completed_dates": []
    }
  ]
}
```

**Schema notes**
- `energy_logs` (command bar / `POST /api/energy`: `low|steady|high|beast`) and `vitals.days[d].energy` (Today's Check-in card: `Empty|Low|Steady|High|Full`) are two separate stores and are not synced. Known duplication.
- `deleted` and `vitals.book` are absent until first used.
- Dates are local `YYYY-MM-DD`. Month ids are `YYYY-MM`.
- **Device data (SOP 13).** `vitals.days[d].device` is optional and written only by `POST /api/ingest`; manual fields are never overwritten by it. Shape:
  `{"source": "apple-health", "updated_at": "ISO", "steps": 8421, "sleep_h": 7.2, "move_min": 34, "active_kcal": 410, "resting_hr": 58, "hrv_ms": 62.5, "weight_kg": 71.3, "mindful_min": 10}` (every metric optional; ranges in `tools/device_ingest.py`).
  Today shows `vitals.days[d].sleep` / `.move` when set, otherwise `device.sleep_h` / `device.move_min`, marked "from device".
- **Device tokens are NOT in the planner document** (so `/api/data` can never leak them). Cloud: Redis `habit-planner:devtok:<sha256>` = user id (empty = revoked) and `habit-planner:devtoks:<uid>` = JSON list of `{id, label, hash, created, last_used?}` (`last_used` ISO time of the last accepted push). Rate counter: `habit-planner:devrate:<sha256>` = `{"w": hour number, "n": pushes}` (SOP 13 phase 1). Local: `data/device_tokens.json` with the same two maps. Only the SHA-256 of a token is stored; the token (`nap_` + 43 url-safe chars) is shown once.
- **Dashboard choice (SOP 14).** `vitals.prefs` is optional and written only through `POST /api/vitals {"prefs": {...}}` (validated in `tools/dashboard_prefs.py`):
  `{"dashboard": "classic|focus|tiles|custom", "custom_dashboard": {"name": "My dashboard", "html": "<!doctype html>…"}, "tiles": [{"id": "t1", "type": "bar", "source": "habit", "param": "Make the bed", "size": "m", "range": "14", "title": "optional", "hidden": true}]}` (`tiles` = SOP 14c, max 24, validated field by field). `html` is capped at 100 KB and is only ever shown in a sandboxed iframe (SOP 14b). `custom_dashboard: null` removes it and a selected `custom` falls back to `classic`. Absent = `classic`. The browser keeps a copy in `localStorage.nap_dash` for first paint; the account value wins on load.

- **Important days (SOP 21).** Top-level `events` (absent until first used): `[{"id": "ev-3fa9c2d1", "title": "Priya's birthday", "kind": "birthday|festival|other", "yearly": true, "dates": ["03-14"]}]`. Yearly events store `MM-DD` dates (`02-29` allowed), one-off events store `YYYY-MM-DD`. 1 to 10 dates each, titles 1 to 60 characters, at most 200 events. Written only through `POST /api/event` (`tools/events.py`).
- **Challenges (SOP 22).** Top-level `challenges` (absent until first used): `[{"id": "ch-3fa9c2d1", "title": "Alcohol-free", "icon": "🍃", "days": 30, "level": "easy|steady|bold", "started": "2026-12-16", "done_dates": ["2026-12-16"]}]`. `days` 1 to 365, at most 20 challenges, `done_dates` are unique valid dates not after tomorrow. Progress is `len(done_dates) / days`; a missed day never resets it. Written only through `POST /api/challenge` (`tools/challenges.py`).
- **Journal and quote (SOP 24).** The journal is the existing `vitals.days[d].one_line` (no new field). `vitals.prefs.quote` is optional: `{"text": "…"}` (1 to 200 characters), the user's own quote of the day; absent means the built-in daily quote.
- **Appearance (SOP 23).** `vitals.prefs.background` is optional: `{"url": "https://…", "blur": 0-40, "dim": 0-80}`. `url` must be http or https, at most 600 characters, with no spaces, quotes, brackets or backslashes. The colour style (theme) stays in this browser only (`localStorage.nap_theme`).

- `challenges` ops also include `edit` {id, title?, days?, level?, icon?, started?}: keeps `done_dates`.
- `POST /api/task/move` {month_id, date, task_id, to_date}: moves a dated task to another day of the same month.

## 4. Maintenance Log
- `2026-12-16`: Initialized constitution during Protocol 0.
- `2026-12-16`: Finalized JSON Data Schema and Behavioral Rules after Phase 1 Discovery.
- `2026-12-17`: Added Flow & Gamification extensions (`energy_logs`, `side_quests`, conversational command bar, task rollover, medals, PWA).
- `2026-12-17`: Rebuilt Today view (`web/today.js`, `web/today.css`, SOP 04); documented `vitals` schema incl. new `vitals.book`. Today view and command bar are pinned to the local current month.
- `2026-12-18`: Month view redesigned (SOP 07): new tile order, Monday-first calendar, sliding Calendar / Habit Matrix tabs, weekday letters in the matrix. No schema change.
- `2026-12-18`: Daily-task dates are now taken from header position (Sept sheet has text dates, Nov/Dec sheets still hold Oct serials), and Excel merge moves out-of-month rows to the right month (SOP 01). No schema change.
- `2026-12-18`: Month and Week tabs open on today's month (else latest earlier month) instead of Jan 2026 (SOP 07).
- `2026-12-18`: Cloud multi-user (SOP 08): Google sign-in, our own signed 7-day session token, and one Upstash Redis hash per user (`habit-planner:v1:<user id>`: `v` version, `d` the document from section 3, zlib+base64). No change to the document schema. First design used Supabase Auth and was dropped because its accounts are shared across a project's apps.
- `2026-12-18`: Cloud code built (not deployed): `tools/store.py` (FileStore, UpstashStore), `tools/session.py` (Google check, session tokens), `PLANNER_MODE=cloud` in `server.py`, `web/auth.js`, `api/index.py`, `vercel.json`, `tools/import_user_data.py`. Rules: in cloud mode every data endpoint needs a valid session (401), the user id comes only from the verified token, a stale save is a 409, Excel sync is 404.
- `2026-12-18`: Everything addable in the app (SOP 07): Week/Month show a Start-month card when there is no month, `+ Add month` for any month 2020-2035 (a month with nothing earlier starts empty), a `+` on every calendar day for daily tasks, empty-state `+ Add Habit`. Server now rejects a daily task dated outside its month and a weekly task whose week is not `WEEK 1..5`/`OTHERS`.
- `2026-12-17`: Added new-month creation (SOP 05). Months may now exist that are not in the workbook; they use the same month schema.
- `2026-12-18`: Added removal of every addable item (SOP 06). Deleting an Excel-origin habit, daily task or goal records a tombstone in `deleted` so Merge from Excel does not re-add it.
- `2026-12-22`: Added `vitals.prefs` (dashboard choice and one custom dashboard, SOP 14/14b). Additive, no migration.
- `2026-12-25`: Added `yearplans` (a mindmap per year, SOP 20). Top level, so it never touches the SOP 10 `vitals.years` legacy fields. A node with `goal_id` is a leaf that shows that goal's steps. Additive, no migration.
- `2026-12-25`: Year plan default title is now "<year> Action Plan" (old "<year> Plan" is shown as the new default). Display only, no migration.
- `2026-12-25`: Year plan default title is "<year> Focus" (shown as "<First name>'s <year> Focus" when signed in). Older defaults are shown as the new one. Display only, no migration.
- `2026-12-27`: Added top-level `events` and `challenges`, and `vitals.prefs.quote` / `vitals.prefs.background` (SOPs 21 to 24). All additive, no migration.
- 2026-12-27: Journal and Important days sit under the tiles, quote moved to the side panel, challenges editable, Month drag and drop, events merged into the Annual day grid, hover help tips (SOP 25).
