# SOP 06 — Removing Items

Everything that can be added can be removed.

## Endpoints (all `POST`, all persist atomically; an unknown target returns 404 and writes nothing)
| Endpoint | Body | Effect |
|---|---|---|
| `/api/habit/delete` | `{month_id, habit_id}` | Removes the habit and its ticks from that month only |
| `/api/task/delete` | `{month_id, date, task_id}` | Removes a dated task |
| `/api/weekly_task/delete` | `{month_id, week_key, task_id}` | Removes a weekly task |
| `/api/monthly_task/delete` | `{month_id, task_id}` | Removes a monthly task (The List) |
| `/api/goal/delete` | `{goal_id}` | Removes a goal and its steps |
| `/api/goal/update` | `{goal_id, remove_step_id}` | Removes one step |
| `/api/quest/delete` | `{quest_id}` | Removes a side quest |

## Deletes must stick: tombstones
`Merge New Items from Excel` adds anything in the workbook that is missing locally, so a deleted habit, daily task or goal would come back. Deleting one of these records a tombstone in `data.deleted`, and the merge skips it.

```json
"deleted": {
  "habits": ["2026-12|Make the bed"],
  "tasks":  ["2026-12-17|Pay at all ends"],
  "goals":  ["PAY OFF CREDIT CARD DEBT"]
}
```
Weekly tasks, monthly tasks, quests and steps are never merged from Excel, so they need no tombstone.

## Side quests
`ensure_flow_fields` seeds the five default quests only when `side_quests` is missing, never when it is an empty list. Deleting every quest leaves none.

## UI
- Every row that has a check circle also has a visible `×` (dimmed at rest, full on hover/focus, always visible on touch).
- Immediate (cheap to redo): daily, weekly and monthly tasks, goal steps, Top 3 entries.
- Confirm first (loses data): habits (says how many ticks go), goals, side quests.
- Handlers live in `web/remove.js`; Cancel changes nothing.
