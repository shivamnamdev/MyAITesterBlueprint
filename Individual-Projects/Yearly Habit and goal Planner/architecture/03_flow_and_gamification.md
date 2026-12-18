# SOP 03 — Conversational Flow, Energy Check-In, Quests, Medals & PWA

## 1. Conversational Command Bar (`tools/command_parser.py` + `POST /api/command`)
- Accepts `{ "text": "...", "month_id": "2026-12", "today": "YYYY-MM-DD" }`.
- Deterministic intent matching (supports semicolon/newline-separated multi-commands):
  - **Energy:** `energy: low|steady|high|beast` or `feeling beast/high/steady/low` -> logs daily energy.
  - **Roll Over:** `roll over` / `move unfinished` -> moves incomplete tasks from previous days in the month (or yesterday) to `today`.
  - **Add Habit:** `add habit: <name>` -> adds habit to `month_id`.
  - **Add Task:** `add task: <title>` (optional `today` / `tomorrow` / `YYYY-MM-DD` suffix) -> adds task to that date.
  - **Complete Habit/Task:** `done: <comma-separated items>` / `complete <item>` / `check <item>` -> fuzzy-matches against active month's habit names and `today`'s task titles, marking them done (`1` / `true`).
  - **Complete Quest:** `quest: <name>` -> toggles matching side quest for `today`.

## 2. Energy Check-In & Task Rollover
- `POST /api/energy` (`{ "date": "YYYY-MM-DD", "level": "low|steady|high|beast" }`) persists to `data.energy_logs[date]`.
- `POST /api/task/rollover` (`{ "month_id": "...", "target_date": "YYYY-MM-DD" }`) moves all incomplete tasks from earlier dates in that month to `target_date` without losing history of completed tasks.

## 3. Side Quests & 7-Day Sprints
- **Defaults are generic** (a walk, a focus block, a tidy-up, two 7-day sprints) so a new user does not inherit anyone's personal goals. They are seeded only when `side_quests` is missing; an existing list, even an empty one, is never replaced.
- Stored in `data.side_quests`: each quest has `id`, `title`, `xp`, `kind` (`"daily"` | `"sprint7"`), `completed_dates` (`["YYYY-MM-DD", ...]`).
- `POST /api/quest/toggle` toggles `today` in `completed_dates`.
- `POST /api/quest/add` creates a new custom quest. `POST /api/quest/delete` removes one; an empty list stays empty (defaults are seeded only when `side_quests` is missing).

## 4. Trophy & Medal Vault (Deterministic)
- Computed dynamically on the client from `months`, `goals`, `energy_logs`, and `side_quests`:
  - **First Blood** (≥ 1 habit rep completed)
  - **7-Day Unbroken** (any habit streak ≥ 7 days)
  - **100 Reps Club** (total habit reps ≥ 100)
  - **500 Reps Titan** (total habit reps ≥ 500)
  - **Task Terminator** (≥ 50 tasks completed)
  - **Goal Crusher** (≥ 1 goal marked `✓ Achieved`)
  - **Quest Hunter** (≥ 5 side quest completions)
  - **Beast Mode** (logged `beast` energy at least once)

## 5. PWA Support
- `web/manifest.json` + `web/sw.js` enable "Install App" / Add to Home Screen on desktop & mobile.

