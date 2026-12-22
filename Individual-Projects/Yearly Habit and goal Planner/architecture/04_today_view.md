# SOP 04 — Today View

> The Today tab has two dashboards (Classic and Focus). This SOP describes **Focus**; Classic is the original flat grid. See SOP 14.

The Today view is a one-screen bento dashboard. Rendering lives in `web/today.js`, styling in `web/today.css` (scoped to `body[data-view="today"]`, so other views are unaffected).

## Invariants
- **Today is the local calendar date.** Never derive it from `toISOString()` (UTC).
- **Today only reads and writes today's month.** Never fall back to another month or to the month selected in the Week/Month tabs. If today's month does not exist, show empty cards and write nothing.
- **No placeholder data.** An unlogged vital is 0 (or `—` for sleep). Charts and averages use only values present in `vitals.days`.
- **No borrowed tasks.** Today's Plan shows only `tasks_by_date[today]`.

## Layout
Header (greeting, date, open tasks, days to next year) and a tile strip (Top 3, Water, Sleep, Move, Reading, Mood, Streak; a tile turns green when its goal is met and click jumps to its card) sit above a Sleep area chart (7D/14D, only logged nights are drawn) and a Streaks ranking, then Today's plan (Open-only filter, + Add). The right rail holds the Today's score gauge and Habits. Everything else follows in a 3-column grid.
Score gauge = done / planned across today's habits, today's tasks and side quests. View state (sleep range, plan filter) is in memory only.

## Cards
| Card | Source | Writes |
|---|---|---|
| Hero + ring | today's habits + today's tasks | — |
| Clear your head | textarea; a line without a known command prefix becomes `add task: <line>` | `POST /api/command` |
| Top 3 | `vitals.days[d].top3`, else first 3 of today's tasks. Items whose id matches a task today mirror that task | `POST /api/vitals`, `POST /api/task/toggle` |
| Today's plan | today's tasks, grouped by a time found in the title (`9am`, `4:30pm`); no time = Anytime | `/api/task/add`, `/api/task/toggle`, `/api/task/delete` |
| Water / Sleep / Move | `vitals.days[d]` | `POST /api/vitals` |
| Reading | `vitals.days[d].reading`, book title in `vitals.book` | `POST /api/vitals` |
| Habits | all habits of today's month; current streak = consecutive done days ending today (or yesterday if today is still open), matched by habit name across months | `POST /api/habit/toggle` |
| Check-in | `vitals.days[d].mood`, `.energy` | `POST /api/vitals` |
| The list | today's month `monthly_tasks` | `/api/monthly_task/add`, `/api/monthly_task/toggle` |
| Streaks | top current streaks + total reps | — |
| One line a day | `vitals.days[d].one_line` | `POST /api/vitals` |
| Year card | word of the current year (`vitals.years`, SOP 10), days left | — (links to Year view) |
| Side quests | `side_quests` | `POST /api/quest/toggle` |

## Server rules
- `command_parser.execute_command` does not substitute another month when `month_id` is missing from the data.
- `rollover_unfinished_tasks` only moves tasks whose date key belongs to `month_id`.

## Greeting
The hero says "Good morning/afternoon/evening" plus the person's first name when it is known. In the cloud app the name comes from their Google account (`given_name`, carried in the session token as `name`). With no name (local app, or Google gave none) it says just the greeting. No name is ever hard-coded.

## Depth (Focus dashboard)
Cards are layered glass: `backdrop-filter: blur(28px) saturate(1.4)`, a top-lit edge, a contact shadow plus a wide ambient shadow, and the right rail sits one tier higher. `web/tilt.js` tilts the hovered card by at most about 2.6° (1.2° on wide cards) with a mouse only; it does nothing on touch or with `prefers-reduced-motion`. The page background carries a few large soft glows so the glass has something to refract.
