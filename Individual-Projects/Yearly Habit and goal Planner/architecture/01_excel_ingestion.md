# SOP 01 — Excel Ingestion (`tools/parse_workbook.py`)

## Purpose
Deterministically extract all monthly habit trackers (`Dec 2025` – `Dec 2026`), daily tasks, and `BONUS Goal Tracker` goals from `Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx` into `data/planner_data.json` without modifying the source `.xlsx`.

## Inputs
- Source workbook: `Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx` (read-only).

## Extraction Rules
1. **Workbook & Sheets:**
   - Read `xl/workbook.xml`, `xl/_rels/workbook.xml.rels`, and `xl/sharedStrings.xml` using Python stdlib `zipfile` + `xml.etree.ElementTree`.
   - Skip `Instructions` sheet.
   - Process all sheets matching `*Habit Tracker` in chronological order (`Dec 2025` .. `Dec 2026`).
   - Process `BONUS Goal Tracker` for goals and Areas of Life.
2. **Monthly Habit Extraction:**
   - Read `F7` (month name) and `F8` (year) to compute `days_in_month` via `calendar.monthrange`.
   - Read rows `13..42`: if `C{r}` has a non-empty habit name, extract `index`, `name`, `goal` (`AO{r}`, default `days_in_month`), and `days` array (`I` through `I + days_in_month - 1`) as `0`/`1` integers.
3. **Daily Tasks Extraction:**
   - Scan rows `>= 59` for date header cells in columns `B, I, P, W, AD, AK, AR` containing numeric Excel serial dates (`45000 <= val <= 50000`).
   - Convert Excel serial date (`1899-12-30 + timedelta(days=int(val))`) to `YYYY-MM-DD`.
   - For each date header at `(row, col)`, inspect the following 7 rows (`row+1 .. row+7`) at `col` (done flag `0`/`1`) and `col+1` (task title). Skip empty titles.
4. **BONUS Goal Tracker Extraction:**
   - Inspect the 8 goal card slots at `(row=6, cols=[M, W])`, `(row=36, cols=[C, M, W])`, `(row=66, cols=[C, M, W])`.
   - Skip unedited template placeholders (`title == "G O A L"` or empty).
   - Extract `title`, `area` (`row+12, col+2`), `reward` (`row+13, col+2`), `status` (`row+14, col+2`), `deadline` (`row+26, col+2`), and up to 8 steps (`row+17 .. row+24`, step text at `col+1`, done flag at `col+6` for `C`/`M`/`W` blocks).
5. **Atomic Write:**
   - Write to `data/planner_data.json.tmp` and `os.replace` to `data/planner_data.json`.
6. **Overwrite Protection (CLI):**
   - `python3 tools/parse_workbook.py` refuses to run if `data/planner_data.json` already exists: it prints why, changes nothing and exits with status 1. There is no override flag.
   - The guard is in the CLI entry point only; `parse_workbook()` and `save_json_atomic()` are unchanged for the server.

