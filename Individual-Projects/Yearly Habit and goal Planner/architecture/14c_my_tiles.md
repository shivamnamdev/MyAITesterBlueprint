# SOP 14c — My tiles (build your own board from your data)

Dashboard id `tiles`. The user adds, removes, resizes and reorders tiles; each tile shows one piece of the planner's own data as a number, chart, ring or list. Nothing is typed in by hand: tiles read habits, daily/weekly/monthly tasks and vitals.

## Storage
`vitals.prefs.tiles` = list (max 24) of `{id, type, source, size, range, title?, param?}`, written only through `POST /api/vitals {"prefs": {"tiles": [...]}}` and validated in `tools/dashboard_prefs.py` (unknown type/source/size/range, duplicate or odd ids, a habit tile without a habit name, more than 24 tiles: all 400, nothing written). Absent = the 8 default tiles in `web/tiles_logic.js` (`DEFAULTS`); they are saved on the first edit. "Reset" restores them.

| field | values |
|---|---|
| `type` | `kpi` (number), `line`, `bar`, `ring`, `list` |
| `size` | `s` (1 column), `m` (2), `w` (4); tiles flow into a 4-column grid (2 on tablets, 1 on phones) |
| `range` | `7`, `14`, `30` days (only line/bar by day) |
| `param` | habit name, only for source `habit` |
| `hidden` | `true` = not shown on the board (still listed, dimmed, in Edit mode); absent = shown |

## Sources (and what each type shows)
| source | number | line / bar | ring | list |
|---|---|---|---|---|
| `habits_done` | done today, of N | done per day | done / total today | today's habits (tick) |
| `tasks_done` | done today, of N | done per day | done / total today | today's tasks (tick) |
| `water` `sleep` `move` `reading` | today's value | per day (typed value, else device value, SOP 13) | value / goal (8 glasses, 8 h, 30 min, 20 pages) | – |
| `weekly_tasks` | open this month | bar: done per WEEK 1–5 / Other | done / total this month | this month's weekly tasks, open first (tick) |
| `monthly_tasks` | open | – | done / total | the monthly list (tick) |
| `streaks` | best streak | bar: top 7 habits | – | ranked list |
| `habit` + name | days done this month | line = rolling 7-day %, bar = done (1) or not (0) per day | days done / days so far | – |

A day with nothing logged is a gap, never a zero. Series run across month boundaries; streaks too. A month with no sheet shows empty tiles.

## Files
- `web/tiles_logic.js`: pure data layer, `compute(tile, data, now)`; tested by `tests/tiles_logic.test.js`.
- `web/today_tiles.js` / `web/today_tiles.css`: drawing, Edit mode (move, size, edit, duplicate, hide/show, remove), add/edit dialog. Charts are drawn at the tile's pixel width (no scaled text) and redrawn on resize.
- The list ticks reuse the existing toggle endpoints (`/api/task/toggle`, `/api/habit/toggle`, `/api/weekly_task/toggle`, `/api/monthly_task/toggle`), so they are instant (SOP 12).
- `tests/test_tiles_sync.py` fails if the source/type/size/range names in `tiles_logic.js` and `dashboard_prefs.py` drift apart.

## Adding a source
Add it to `SOURCES` in `tiles_logic.js` (with the types it supports), compute it in `compute`/`series`, add the name to `TILE_SOURCES` in `tools/dashboard_prefs.py`, add a test, and add a row to the table above.
