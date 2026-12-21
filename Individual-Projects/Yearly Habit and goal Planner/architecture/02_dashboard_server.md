# SOP 02 — Local Dashboard Server & API (`tools/server.py`)

## Purpose
Serve the interactive Yearly Habit & Goal Planner SPA (`web/`) and provide deterministic REST API endpoints backed by `data/planner_data.json`.

## Conventions
- Binds to `127.0.0.1` only. Port from `PORT` (default `8765`).
- Every `POST` takes and returns JSON. Success: `{ "ok": true, "data": <full planner data> }` (some add fields, noted below). Failure: `{ "error": "<message>" }` with 400 (bad input), 404 (unknown target) or 409 (already exists). A failed request writes nothing.
- Unknown path: `404 {"error": "Unknown endpoint"}`. The UI turns this into "server is running old code, restart it".
- All writes hold a threading lock and use an atomic write (`.tmp` + `os.replace`). The source `.xlsx` is never modified.
- Static files: `GET /` serves `web/index.html`; other paths are served from `web/` (paths that escape `web/` are 404).

## Read
| Endpoint | Returns |
|---|---|
| `GET /api/data` | The full payload. Seeds `data/planner_data.json` from the workbook if it does not exist yet |
| `GET /api/health` | `{ "status": "ok", "time": ... }` |

## Habits (SOP 06 for delete)
| Endpoint | Body | Effect |
|---|---|---|
| `/api/habit/toggle` | `{month_id, habit_id, day_index}` | Flips `days[day_index]` between 0 and 1 |
| `/api/habit/add` | `{month_id, name, goal}` | Appends a habit with all-zero days; goal clamped to `1..days_in_month` |
| `/api/habit/delete` | `{month_id, habit_id}` | Removes it from that month; tombstones `"<month>|<name>"` |

## Tasks
| Endpoint | Body | Effect |
|---|---|---|
| `/api/task/toggle` · `/add` · `/delete` | `{month_id, date, task_id \| title}` | Dated tasks (`tasks_by_date[date]`); delete tombstones `"<date>|<title>"` |
| `/api/task/rollover` | `{month_id, target_date}` | Moves unfinished tasks dated earlier **within `month_id`** to `target_date`. Returns `moved` |
| `/api/weekly_task/toggle` · `/add` · `/delete` | `{month_id, week_key, task_id \| title}` | `weekly_tasks[week_key]`, keys `WEEK 1..5`, `OTHERS` |
| `/api/monthly_task/toggle` · `/add` · `/delete` | `{month_id, task_id \| title}` | `monthly_tasks` (The List) |

## Goals and side quests
| Endpoint | Body | Effect |
|---|---|---|
| `/api/goal/add` | `{title, area, reward, deadline, steps[]}` | New goal, status `○ In Progress` |
| `/api/goal/update` | `{goal_id, status? title? reward? deadline? area? toggle_step_id? add_step_text? remove_step_id?}` | Partial update; unknown step on remove -> 404 |
| `/api/goal/delete` | `{goal_id}` | Removes the goal; tombstones its title |
| `/api/quest/toggle` | `{quest_id, date}` | Adds or removes `date` in `completed_dates` |
| `/api/quest/add` · `/delete` | `{title, xp, kind}` · `{quest_id}` | Side quests (`daily` or `sprint7`) |

## Today's data
| Endpoint | Body | Effect |
|---|---|---|
| `/api/vitals` | `{date, water? sleep? move? reading? mood? energy? one_line? top3? book? year? word_of_year? word_tagline? life_wheel?}` | Merges into `vitals.days[date]` (or, with `year`, `vitals.years[year]`; see SOP 10). `life_wheel` values clamp to 1..10, `top3` to 3 items |
| `/api/energy` | `{date, level}` | `energy_logs[date]`, level in `low\|steady\|high\|beast` (400 otherwise) |
| `/api/command` | `{text, month_id, today}` | Runs the command parser (SOP 03). Returns `logs[]`. Does **not** fall back to another month |

## Months and Excel
| Endpoint | Body | Effect |
|---|---|---|
| `/api/month/start` | `{month_id, habit_ids?, carry_list?}` | Creates a month from the previous one (SOP 05). 400 invalid, 409 exists |
| `/api/sync/excel` | `{mode?}` | Merges new items from the workbook without wiping local edits and skipping tombstoned items. `merge` is the only mode (and the default); any other returns 400 |

## Edge cases
- Concurrent requests are serialised by the lock; a reader never sees a half-written file.
- The UI must show a message when a request fails: server unreachable, or `Unknown endpoint` (the process is older than `web/` and needs a restart).
- Tests: `tests/test_api.py` exercises these endpoints against a temporary data file.
