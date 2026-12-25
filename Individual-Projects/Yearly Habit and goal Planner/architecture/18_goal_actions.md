# SOP 18 — Habits and tasks from a goal (mindmap step 2 of 3)

A goal holds **repeating actions**: `actions: [{id, title, freq, days, month, since}]`. One-off steps stay as `steps`.

| freq | Becomes | Where |
|---|---|---|
| `daily` | a habit (`days` = monthly goal; `null` = every day) | every month |
| `weekly` | a weekly task in each of `WEEK 1..5` the month has | every month |
| `monthly` | a monthly task | every month |
| `yearly` | a monthly task | only the calendar month `month` (1–12) |

Every generated item carries `action_id`.

## When items are created (logic in `tools/goal_actions.py`)
Only twice, so something the user deletes by hand does not come straight back:
1. **Adding an action:** in existing months from today's month on. In today's month, weekly tasks start at today's week. A habit with the same name is linked instead of duplicated.
2. **Starting a month** (SOP 05): for every goal that is not achieved, in months from `since` on. A linked habit is carried by SOP 05 and keeps its `action_id`; one unticked in the New Month list stays out. Linked monthly tasks are never carried over (the action makes its own).

## Editing and removing
- `POST /api/goal/action` `{op: add|update|delete, goal_id, action_id, title, freq, days, month, today}`. `today` is the browser's local date.
- Update changes `title` and `days` (not `freq`) in items from today's month on; ticks are kept.
- Delete (also when the goal is deleted): from today's month on, unticked items are removed; ticked ones stay as ordinary items. Earlier months are not touched.

## View (`web/goal_actions.js`)
In the goal editor: the list with this month's progress, and a form to add one.
