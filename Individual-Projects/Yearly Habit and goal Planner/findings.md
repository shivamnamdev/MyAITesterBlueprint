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

