# SOP 07 — Month View

Code: `web/month_view.js` (rendering), `web/month_logic.js` (pure calendar/weekday maths, unit-tested). Month ids are `YYYY-MM`; dates are local `YYYY-MM-DD`.

## Which month opens
Month and Week tabs open on **today's month** (local date). If the data has no such month, they open on the latest month before today, else the earliest month. This is chosen once, when the data first loads; after that the month pills decide. Today's view is unaffected (it is always pinned to today's month, SOP 04).

## Layout, top to bottom
1. **Month pills** (plus "Start <month>" when offered, SOP 05).
2. **Row 1 (three tiles):** `DAILY SUMMARY` · `DAILY HABIT CONSISTENCY WAVE` · `DAILY TASKS`.
3. **Row 2 (three tiles):** `MONTHLY TASKS` (donut) · `<MON YYYY> — MONTHLY TASKS` (checklist) · `<MON YYYY> — MONTHLY ACCOMPLISHMENT`.
4. **Slider with two tabs.** Selecting a tab slides the panels left or right (150–300 ms, none under `prefers-reduced-motion`):
   - **DAILY TASKS CALENDAR**
   - **DAY HABIT MATRIX**

   The selected tab is kept while the user switches months. The hidden panel is `inert`, so it cannot be tabbed into. Left/Right/Home/End move between tabs.

## Daily Tasks Calendar
- Weeks run **Monday to Sunday**, so Sunday is always the 7th tile of a row.
- The 1st of the month sits in the column of its real weekday. Tiles before the 1st and after the last day are blank. Rows are always 7 wide.
- Each day tile shows the date, `done/total`, and that day's tasks (check circle, title, remove button). Today is highlighted; Saturday and Sunday are tinted.
- Only dates inside the month appear in the grid. A sheet can hold rows dated in another month (see `findings.md` section 7); they are listed under the grid in a collapsed "dated outside this month" group, still tickable and removable. Nothing is hidden or dropped, and the Daily Tasks tile still counts every task in the sheet.

## Day Habit Matrix
- `TOP 10 MOST CONSISTENT` and `TOP 10 LEAST CONSISTENT` side by side, above the matrix. Rate = ticks ÷ goal, capped at 100%.
- **Daily percentage progress** (as in the workbook): a bar chart above the matrix, one bar per day, with the percentage under it. Day % = habits ticked that day ÷ habits tracked, rounded to a whole number; 0 when the month has no habits. Bars are scaled 0–100%, today's bar is highlighted, days after today show a dash instead of a 0% bar, and each bar's tooltip reads `Day 12 · 7/11 habits · 64%`.
- **Per-habit progress:** the `%` column of every habit row holds a bar (ticks ÷ goal, capped at 100%) next to the number. The `%` column is pinned to the right edge so it stays visible while the days scroll. Colour: green at 80% and over, amber at 50–79%, red under 50%.
- The matrix header copies the workbook: a `WEEK 1..5` row (7-day blocks from day 1), a row with the **weekday letter** (`M T W T F S S`), then the day number. The full weekday name is in each letter's tooltip.
- The letters come from the calendar, not from the workbook at run time. `tests/test_weekday_header_matches_excel.py` proves they equal the workbook's own letters for every month sheet.

## Adding data (every kind must be addable in the app)
- **No month yet:** Week and Month show a card with "Start <month>" and "+ Add month" instead of blank tiles.
- **Daily task:** each calendar tile has a `+` that opens an inline box; Enter adds it to that date (`/api/task/add`, the date must be inside the month).
- **Weekly task:** an `+ Add to WEEK n` box in every column of the Week tab, including `OTHERS`.
- **Monthly task:** the box under the monthly checklist.
- **Habit:** `+ Add Habit` on the matrix tab, and a prominent button in the matrix's empty state ("No habits yet").
- The server rejects a daily task whose date is outside the month and a weekly task whose week is not `WEEK 1..5` or `OTHERS`.

## Rules
- No data schema change and no new endpoints. Toggling and removing reuse the existing task and habit endpoints.
- All figures are computed from the month's raw arrays (`gemini.md`: no guessed logic).
