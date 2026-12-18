# Findings — Yearly Habit and Goal Planner

## 1. Source Spreadsheet Discovery
- **File:** `Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx`
- **Total Sheets:** 15
  1. `Instructions` — Template guide (The Weekly Crew).
  2. `Dec 2025 Habit Tracker` — Monthly tracker (Dec 2025).
  3. `Jan 2026 Habit Tracker` through `Dec 2026 Habit Tracker` — 12 monthly trackers for 2026.
  4. `BONUS Goal Tracker` — Yearly/life goals tracker.

## 2. Monthly Habit & Tasks Tracker Structure (e.g., `Jan 2026 Habit Tracker`)
- **Metadata:** Month (`F7`), Year (`F8`), Overall Monthly Progress (`AP6` / `B49`).
- **Daily Habits (Rows 13–42):**
  - Up to 30 numbered habits (`B13:B42` = index, `C13:C42` = habit name).
  - Daily completion binary values (`1` / `0`) across columns `I` onward (up to 31 days grouped by Week 1..5).
  - Per-habit monthly `GOAL` (`AO13:AO42`) and `PERCENTAGE` (`AQ13:AQ42`).
  - Examples observed in Jan 2026: *Wake up at 6:30 AM - 7:30 AM*, *Make the bed*, *Move body for 30 minutes*, *ISTQB (Mindset)*, *Python Advance*, *API Automation*, *UI Automation*, *Naukri Update*, *Job Apply (D)*, *Time Blocking*, *Deep Work session*, etc.
- **Daily Summary & Top Habits:**
  - `DAILY SUMMARY` (Rows 44–56): `% Completed`, `Completed`, `Incomplete`, `Daily Goal`.
  - `TOP 10 MOST CONSISTENT HABITS` (`AO44:AP56`).
- **Daily Tasks (Row 59+):**
  - `DAILY TASKS` section with `SELECT WEEK` filter and daily task checkboxes/counts.

## 3. `BONUS Goal Tracker` Structure
- **Areas of Life Summary (Rows 8–13):**
  - Categories: `💰 Finances`, `💼 Career`, `📈 Personal Growth`, `❤️ Health & Wellness`, `👯‍♀️ Relationships`.
  - Tracks `GOALS ACHIEVED` (`X / Y`) and `PROGRESS` (`%`).
- **Goal Cards:**
  - Goal Title (e.g., `PAY OFF CREDIT CARD DEBT`, `UPSKILL TO AI POWERED QA`).
  - Fields: `AREA OF LIFE`, `REWARD`, `STATUS` (`✓ Achieved`, `○ In Progress`, `✕ Not Started`), `DEADLINE` (Excel serial date), `PROGRESS`, and up to 8 `STEPS TO REACH GOAL` with checkboxes.

## 4. Environment & Constraints
- Default `python3` does not have `openpyxl` installed; `.xlsx` can be parsed either with Python's built-in `zipfile` + `xml.etree.ElementTree` (zero dependencies) or via a dedicated virtual environment with `openpyxl` / `pandas`.
- Repo-level rule (`MyAITesterBlueprint/AGENTS.md`): Must update `/Users/shivamnamdev/Learning/MyAITesterBlueprint/EXECUTION_STEPS.md` when creating/updating a project.

## 5. Repo-level constraints
- Registered in the Blueprint App Launcher as `ind-habit-planner`, port **5204** (the app itself defaults to 8765 when run directly).
- A server process keeps running old code until restarted. After a backend change the launcher entry must be stopped and started, otherwise new buttons call endpoints that do not exist (the UI now says so).

## 6. Reference UX (2026-12-17)
- The Today view follows the layout of notanotheragency.ai's "Not Another Planner" product page: hero date with ring, Clear-your-head command box, Top 3, timeline plan, Water / Sleep / Move, Habits with 7-day dots, Reading, Check-in, The List, Streaks, One line a day, year card.
- Only the layout idea was used. The code, copy and styling are original.

## 7. Data quirks found in the workbook-derived data
- Several month sheets contain rows dated in a different month (for example the `Nov 2026` sheet holds `2026-10-xx` rows; Dec holds a `2026-10-05` row). Likely copied sheets. Nothing reads these as today's tasks any more; they are left untouched.
- Goal titles come in with spaced-out letters and runs of spaces (`P A Y   O F F ...`). HTML collapses the spaces on screen; tests normalise whitespace.
- `Dec 2025` has habits but no tasks; `Sep 2026` has habits but no dated tasks.
- The workbook has no month after `Dec 2026`; later months can only be created in the app (SOP 05).

## 8. Constraints for the Vercel deployment (to verify against Vercel's current docs at deploy time)
- **Persistence:** the app stores everything in `data/planner_data.json`. Serverless functions generally have a read-only deployment filesystem (writable `/tmp` is per-instance and ephemeral), so the file cannot be the store. A hosted store is needed (e.g. a key-value store, blob storage or Postgres). This is an architecture change, not a config change.
- **Runtime:** `tools/server.py` is a stdlib `http.server` process. It is not a Vercel entry point as written. The routes in SOP 02 would be re-exposed as functions, with `web/` served statically. The business logic in `month_manager.py`, `command_parser.py` and `merge_from_excel` is already separate from HTTP and can be reused.
- **Privacy:** the data includes finances and personal goals. A deployed URL needs authentication or Vercel's deployment protection; otherwise anyone with the link can read and change it.
- **Source workbook:** the `.xlsx` is only needed to seed. It should not be shipped to the deployment.
- **Secrets:** credentials live in `.env` (already in the repo `.gitignore`). Never commit, log or echo them.

## 9. Testing
- Run from the project folder: `python3 -m unittest` (57 tests, ~12 s). Covers `month_manager`, `command_parser`, the server API on a temporary data file, Excel-merge tombstones and the overwrite guard.
- Tests never touch `data/planner_data.json`.
- Verified by re-introducing 13 fixed bugs one at a time; each made at least one test fail.
- Browser behaviour (the UI) is not covered by committed tests. It was checked with throwaway headless-Chrome scripts using real mouse events.
