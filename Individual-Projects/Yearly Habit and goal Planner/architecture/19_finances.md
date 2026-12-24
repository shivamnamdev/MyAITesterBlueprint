# SOP 19 — Monthly money (mindmap step 3 of 3)

For each month: **income, expenditure, saving**, each **projected** and **real**.

## Data
`finances: {"2026-12": {"income": {"projected": 50000, "real": 48000}, "expenditure": {...}, "saving": {...}}}`. A missing value means "not entered"; it is never stored as 0. Months are independent of planner months, so you can plan ahead.

## API: `POST /api/finance` `{month_id, field, kind, value}` (logic in `tools/finance.py`)
`value` blank clears it. Income and expenditure must be 0 or more; saving may be negative. Up to 2 decimals, at most 1,000,000,000,000. Invalid input changes nothing.

## Rules
- **Blank saving** shows income minus expenditure, only when both are entered, shown as a grey italic figure with a note that it is calculated. A typed saving always wins.
- Difference = real minus projected. Good is more income, less expenditure, more saving.
- Year totals add only entered (or calculated) values; nothing entered shows "—".
- No currency symbol; numbers use the browser's format.

## View (`web/finance.js`, `web/finance.css`)
Goals tab → **Money** (also from the Finances branch on the map): a month picker, the three rows, and the year's months with totals. A figure saves when you leave the box; saves are sent one at a time.
