# SOP 15: Editing a habit, and tablet screens

## Editing a habit
Follows the workbook (Instructions, steps 3 and 4): a habit's name and its Goal can both be changed, and a blank Goal means every day.

`POST /api/habit/update {month_id, habit_id, name?, goal?, all_months?}`
- `goal`: number of days the habit has to be done **in this month**. Whole number, clamped to 1..days_in_month. `""` or `null` = every day. Other months keep their own goal. Ticks are never touched.
- `name`: not blank. Must not already belong to another habit of an affected month (case ignored).
- `all_months` (default true): rename the habit in every month that has it. Streaks and Today tiles match habits by name, so this keeps them.
- After a rename, `month|old name` is tombstoned so Merge from Excel does not bring the old name back, and `month|new name` is removed from the tombstones.
- Any invalid input changes nothing.

UI: a pencil button next to each habit (Month habit matrix, Today habit lists) opens one dialog.

## Tablet screens (web/tablet.css, loaded last)
- Up to 1099px wide: tabs get their own row under the brand.
- 1100-1399px wide: smaller side margins; three-card rows become two, because the main pane is far narrower than the screen.
- Height up to 760px: smaller top and bottom margins and a tighter sidebar.
- Calendar: a day column is never narrower than 112px; the card scrolls sideways instead.
- Touch screens (no hover): edit and remove buttons stay visible.

## Editing a task (daily, weekly, monthly)
`POST /api/task/update {month_id, date, task_id, title}`, `/api/weekly_task/update {month_id, week_key, task_id, title}`, `/api/monthly_task/update {month_id, task_id, title}`
- Only the title changes; the done tick and id stay. Blank titles are refused.
- Daily tasks are merged from Excel by title, so a rename tombstones `date|old title` and clears `date|new title`. Weekly and monthly tasks of an existing month are never merged, so they need no tombstone.
- UI: the same pencil button, next to every task.
