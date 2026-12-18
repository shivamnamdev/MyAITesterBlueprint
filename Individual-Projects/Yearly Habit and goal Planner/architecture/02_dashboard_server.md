# SOP 02 — Local Dashboard Server & API (`tools/server.py`)

## Purpose
Serve the interactive Yearly Habit & Goal Planner SPA (`web/`) and provide deterministic REST API endpoints backed by `data/planner_data.json`.

## Endpoints
- `GET /` → Serves `web/index.html` (and static assets `/styles.css`, `/app.js`).
- `GET /api/data` → Returns the full `data/planner_data.json` payload (auto-initializes from `.xlsx` if `data/planner_data.json` does not yet exist).
- `POST /api/habit/toggle` → `{ month_id, habit_id, day_index }` toggles `0`/`1` and persists atomically.
- `POST /api/habit/add` → `{ month_id, name, goal }` appends a new habit to the month.
- `POST /api/task/toggle` → `{ month_id, date, task_id }` toggles task `done` boolean.
- `POST /api/task/add` → `{ month_id, date, title }` adds a new task to `date`.
- `POST /api/task/delete` → `{ month_id, date, task_id }` removes a task.
- `POST /api/goal/update` → Updates goal `status`, `title`, `area`, `reward`, `deadline`, or toggles a `step_id`.
- `POST /api/goal/add` → Creates a new goal card.
- `POST /api/habit/delete`, `/api/task/delete`, `/api/weekly_task/delete`, `/api/monthly_task/delete`, `/api/goal/delete`, `/api/quest/delete`, and `/api/goal/update` with `remove_step_id` remove items; see SOP 06. Unknown targets return 404 and write nothing.
- `POST /api/sync/excel` → Re-runs `parse_workbook.py` and merges the result (adds missing items from Excel without wiping local edits). `merge` is the only mode (and the default); any other `mode` returns 400 and writes nothing.

## Edge Cases
- All writes use a threading lock + atomic `os.replace` to prevent JSON corruption.
- Original `.xlsx` is never modified.
- The UI must show a message when a request fails: server unreachable, or `Unknown endpoint` (the server process is older than the files in `web/` and needs a restart).

