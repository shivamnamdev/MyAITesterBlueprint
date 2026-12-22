# SOP 11 — Day detail from the Year heat map, with same-day-in-other-years comparison

## Behaviour
- Every square of the Year tab's "in days" heat map is a button. Clicking one opens a popup for that date.
- The popup has a **Summary / Detail** toggle:
  - **Summary**: tiles for habits done, tasks done, water, sleep, movement, reading, mood and energy, side quests.
  - **Detail**: the full lists: every habit (done or not), every task for the day, Top 3, side quests completed, and the one-line note.
- **Same day in other years**: a table with one column per year that has this calendar date (newest first, the clicked year highlighted), one row per measure. Numbers show ▲ / ▼ against the next older year's column. Clicking a year's heading opens that year's day.
- A date with nothing recorded shows "Nothing recorded for this day" and still offers the comparison.
- 29 Feb is compared only against years that have a 29 Feb.

## Data (no new storage)
Read from existing fields for `iso = YYYY-MM-DD`:
- habits: `months[id=YYYY-MM].habits[].days[day-1]`
- tasks: `months[...].tasks_by_date[iso]`
- vitals: `vitals.days[iso]` (`water, sleep, move, reading, mood, energy, one_line, top3`)
- quests: `side_quests[].completed_dates` containing `iso`

## Code
`web/day_logic.js` holds the pure function `dayFacts(data, iso)` and `compareRows(...)`, tested by `tests/day_logic.test.js` (run by `tests/test_js_logic.py`). `web/app.js` renders the popup.

## Not in scope
Editing from the popup. It is read-only; use Today / Month to change data.
