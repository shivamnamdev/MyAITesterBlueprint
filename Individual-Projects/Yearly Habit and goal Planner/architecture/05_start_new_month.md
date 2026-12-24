# SOP 05 — Start a New Month

Months normally come from the Excel workbook. This creates one the workbook does not have (e.g. Jan 2027) by carrying habits forward.

## Tool: `tools/month_manager.py` + `POST /api/month/start`
Input: `{ "month_id": "2027-01", "habit_ids": ["..."], "carry_list": true }`

1. `month_id` must be a valid `YYYY-MM` (else 400) and must not already exist (else 409). An existing month is never overwritten.
2. The source is the latest existing month before `month_id`. If there is none (the planner is empty, or the new month is earlier than every existing one) the month starts with no habits and an empty List: nothing to carry, and the user adds habits themselves. The source is never modified.
3. Habits: copy those whose id is in `habit_ids` (omitted = all), in source order, with new ids and `days` all 0. A goal equal to the source month's length becomes the new month's length; any other goal is kept, capped at the new length.
4. `monthly_tasks`: if `carry_list` is true, copy the source's unfinished items with new ids; otherwise empty. `tasks_by_date` and `weekly_tasks` start empty.
5. Months stay sorted by id.
6. Goal actions then add their habits and tasks (SOP 18).

## UI: `web/new_month.js`
- Offered month: the current calendar month if it is missing, otherwise next month if that is missing, otherwise nothing.
- Entry points: a pill in the Week and Month month bars; a banner on Today when the current month is missing or at most 15 days remain in it.
- Nothing is created until the user confirms in the modal.

## Any month, not just the next one
Besides the offered month, the month bars carry **+ Add month**: pick any `YYYY-MM` from 2020 to 2035 that does not exist yet and the same flow runs (so earlier months can be back-filled, and a new cloud user can start where they like). Picking an existing month just opens it.

## Year view
Shows the current calendar year if it has any months, otherwise the latest year before it.
