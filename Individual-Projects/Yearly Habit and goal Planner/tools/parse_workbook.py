#!/usr/bin/env python3
"""Deterministic parser for Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx."""

from __future__ import annotations

import calendar
import datetime as dt
import json
import os
import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_XLSX = BASE_DIR / "Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx"
DATA_DIR = BASE_DIR / "data"
OUTPUT_JSON = DATA_DIR / "planner_data.json"

NS = {
    "s": "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
    "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
}

MONTH_MAP = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}

AREAS_OF_LIFE = [
    "💰 Finances",
    "💼 Career",
    "📈 Personal Growth",
    "❤️ Health & Wellness",
    "👯‍♀️ Relationships",
]


def col_to_idx(col_str: str) -> int:
    """Convert Excel column letters (e.g. 'A', 'I', 'AO') to 1-based index."""
    idx = 0
    for ch in col_str:
        idx = idx * 26 + (ord(ch.upper()) - ord("A") + 1)
    return idx


def idx_to_col(idx: int) -> str:
    """Convert 1-based column index to Excel column letters."""
    res = []
    while idx > 0:
        idx, rem = divmod(idx - 1, 26)
        res.append(chr(65 + rem))
    return "".join(reversed(res))


def split_ref(ref: str) -> tuple[int, int]:
    """Split cell ref like 'AO13' into (row, col_idx)."""
    m = re.match(r"^([A-Z]+)(\d+)$", ref)
    if not m:
        return (0, 0)
    return (int(m.group(2)), col_to_idx(m.group(1)))


def excel_serial_to_iso(serial: float) -> str:
    """Convert Excel serial date to YYYY-MM-DD."""
    base = dt.date(1899, 12, 30)
    return (base + dt.timedelta(days=int(round(serial)))).isoformat()


DAY_TEXT_RE = re.compile(r"^\s*\d{1,2}\s*-\s*[A-Za-z]+\.?\s*$")


def is_day_header(val: Any) -> bool:
    """True for a daily-task date header: an Excel serial date or text like '1 -Sept'."""
    if isinstance(val, (int, float)) and not isinstance(val, bool):
        return 45000 <= float(val) <= 50000
    return isinstance(val, str) and bool(DAY_TEXT_RE.match(val))


def load_shared_strings(z: zipfile.ZipFile) -> list[str]:
    if "xl/sharedStrings.xml" not in z.namelist():
        return []
    root = ET.fromstring(z.read("xl/sharedStrings.xml"))
    strings: list[str] = []
    for si in root.findall(".//s:si", NS):
        parts = [t.text or "" for t in si.findall(".//s:t", NS)]
        strings.append("".join(parts))
    return strings


def get_sheet_map(z: zipfile.ZipFile) -> list[tuple[str, str]]:
    """Return ordered list of (sheet_name, zip_path)."""
    wb_root = ET.fromstring(z.read("xl/workbook.xml"))
    rels_root = ET.fromstring(z.read("xl/_rels/workbook.xml.rels"))
    rid_to_target: dict[str, str] = {}
    for rel in rels_root:
        rid = rel.attrib.get("Id", "")
        target = rel.attrib.get("Target", "")
        if not target.startswith("xl/"):
            target = "xl/" + target.lstrip("/")
        rid_to_target[rid] = target

    sheets: list[tuple[str, str]] = []
    for sh in wb_root.findall(".//s:sheet", NS):
        name = sh.attrib.get("name", "")
        rid = sh.attrib.get(f"{{{NS['r']}}}id", "")
        if rid in rid_to_target:
            sheets.append((name, rid_to_target[rid]))
    return sheets


def read_sheet_cells(z: zipfile.ZipFile, sheet_path: str, ss: list[str]) -> dict[tuple[int, int], Any]:
    """Return {(row, col): value} for all non-empty cells in a worksheet."""
    root = ET.fromstring(z.read(sheet_path))
    cells: dict[tuple[int, int], Any] = {}
    for c in root.findall(".//s:sheetData/s:row/s:c", NS):
        ref = c.attrib.get("r", "")
        r, col = split_ref(ref)
        if r == 0:
            continue
        t = c.attrib.get("t")
        v_el = c.find("s:v", NS)
        val: Any = v_el.text if v_el is not None else None
        if t == "s" and val is not None:
            val = ss[int(val)]
        elif t == "inlineStr":
            is_el = c.find("s:is", NS)
            if is_el is not None:
                val = "".join(x.text or "" for x in is_el.findall(".//s:t", NS))
        elif t == "b" and val is not None:
            val = val == "1"
        elif val is not None:
            try:
                f = float(val)
                val = int(f) if f.is_integer() else f
            except ValueError:
                pass
        if val is not None and str(val).strip() != "":
            cells[(r, col)] = val
    return cells


def to_binary(val: Any) -> int:
    if isinstance(val, bool):
        return 1 if val else 0
    if isinstance(val, (int, float)):
        return 1 if val >= 1 else 0
    if isinstance(val, str):
        s = val.strip().upper()
        if s in ("1", "TRUE", "YES", "✓"):
            return 1
    return 0


def parse_monthly_sheet(sheet_name: str, cells: dict[tuple[int, int], Any]) -> dict[str, Any]:
    month_raw = str(cells.get((7, 6), "")).strip().lower()
    year_raw = cells.get((8, 6), 2026)
    year = int(float(year_raw)) if year_raw else 2026
    month_num = MONTH_MAP.get(month_raw, 1)

    if month_raw not in MONTH_MAP:
        for token in sheet_name.lower().split():
            if token in MONTH_MAP:
                month_num = MONTH_MAP[token]
                break

    days_in_month = calendar.monthrange(year, month_num)[1]
    month_id = f"{year:04d}-{month_num:02d}"
    month_label = f"{calendar.month_abbr[month_num]} {year}"

    # Habits (Rows 13..42)
    habits: list[dict[str, Any]] = []
    start_col = 9  # Column I
    goal_col = col_to_idx("AO")  # 41
    for r in range(13, 43):
        name = cells.get((r, 3))  # Column C
        if name is None or str(name).strip() == "":
            continue
        idx_val = cells.get((r, 2))
        habit_index = int(float(idx_val)) if isinstance(idx_val, (int, float)) else len(habits) + 1
        goal_val = cells.get((r, goal_col), days_in_month)
        try:
            goal = int(round(float(goal_val)))
        except (TypeError, ValueError):
            goal = days_in_month
        days = [to_binary(cells.get((r, start_col + d), 0)) for d in range(days_in_month)]
        habits.append({
            "id": f"{month_id}-h{habit_index}",
            "index": habit_index,
            "name": str(name).strip(),
            "goal": max(1, goal),
            "days": days,
        })

    # Daily Tasks (Rows 59..104)
    tasks_by_date: dict[str, list[dict[str, Any]]] = {}
    task_day_cols = [2, 9, 16, 23, 30, 37, 44]  # B, I, P, W, AD, AK, AR
    max_row = max((r for r, _ in cells.keys()), default=60)
    task_counter = 1
    header_no = 0  # the Nth date header is day N of this sheet's month (SOP 01)
    for r in range(58, min(106, max_row + 1)):
        for c in task_day_cols:
            if not is_day_header(cells.get((r, c))):
                continue
            header_no += 1
            if header_no > days_in_month:
                continue
            iso_date = f"{month_id}-{header_no:02d}"
            day_tasks = tasks_by_date.setdefault(iso_date, [])
            for offset in range(1, 8):
                title = cells.get((r + offset, c + 1))
                if title is not None and str(title).strip() != "":
                    title_str = str(title).strip()
                    if title_str.upper().startswith("TOTAL TASKS"):
                        continue
                    done = bool(to_binary(cells.get((r + offset, c), 0)))
                    day_tasks.append({
                        "id": f"{iso_date}-t{task_counter}",
                        "title": title_str,
                        "done": done,
                    })
                    task_counter += 1

    # Monthly Tasks (Rows 106..123, columns I/J and P/Q)
    monthly_tasks: list[dict[str, Any]] = []
    mt_header_row = next((r for r in range(100, max_row + 1) if str(cells.get((r, 2), "")).strip().upper() == "MONTHLY TASKS"), 106)
    mt_counter = 1
    for r in range(mt_header_row + 2, min(mt_header_row + 17, max_row + 1)):
        for c in (9, 16):  # I, P
            title = cells.get((r, c + 1))
            if title is not None and str(title).strip() != "":
                t_str = str(title).strip()
                if t_str.upper().startswith("TOTAL TASKS"):
                    continue
                done = bool(to_binary(cells.get((r, c), 0)))
                monthly_tasks.append({
                    "id": f"{month_id}-mt{mt_counter}",
                    "title": t_str,
                    "done": done,
                })
                mt_counter += 1

    # Weekly Tasks (Row 125+: WEEK 1..WEEK 5, OTHERS at cols I, P, W, AD, AK, AR)
    week_names = ["WEEK 1", "WEEK 2", "WEEK 3", "WEEK 4", "WEEK 5", "OTHERS"]
    week_cols = [9, 16, 23, 30, 37, 44]
    weekly_tasks: dict[str, list[dict[str, Any]]] = {w: [] for w in week_names}
    wt_header_row = next((r for r in range(115, max_row + 1) if str(cells.get((r, 2), "")).strip().upper() == "WEEKLY TASKS"), 125)
    wt_counter = 1
    for w_name, c in zip(week_names, week_cols):
        for r in range(wt_header_row + 2, min(wt_header_row + 17, max_row + 1)):
            title = cells.get((r, c + 1))
            if title is not None and str(title).strip() != "":
                t_str = str(title).strip()
                if t_str.upper().startswith("TOTAL TASKS"):
                    continue
                done = bool(to_binary(cells.get((r, c), 0)))
                weekly_tasks[w_name].append({
                    "id": f"{month_id}-wt{wt_counter}",
                    "title": t_str,
                    "done": done,
                })
                wt_counter += 1

    notes = str(cells.get((mt_header_row + 2, 26), "")).strip()

    return {
        "id": month_id,
        "sheet_name": sheet_name,
        "label": month_label,
        "year": year,
        "month": month_num,
        "days_in_month": days_in_month,
        "habits": habits,
        "tasks_by_date": dict(sorted(tasks_by_date.items())),
        "monthly_tasks": monthly_tasks,
        "weekly_tasks": weekly_tasks,
        "notes": notes,
    }


def parse_goals_sheet(cells: dict[tuple[int, int], Any]) -> list[dict[str, Any]]:
    # Template slots: (title_row, start_col_letter)
    slots = [
        (6, "M"), (6, "W"),
        (36, "C"), (36, "M"), (36, "W"),
        (66, "C"), (66, "M"), (66, "W"),
    ]
    goals: list[dict[str, Any]] = []
    for idx, (r, col_letter) in enumerate(slots, start=1):
        c = col_to_idx(col_letter)
        raw_title = cells.get((r, c), "")
        title = str(raw_title).strip()
        if not title or title.replace(" ", "").upper() == "GOAL":
            continue

        area = str(cells.get((r + 12, c + 2), "📈 Personal Growth")).strip()
        reward = str(cells.get((r + 13, c + 2), "")).strip()
        status = str(cells.get((r + 14, c + 2), "○ In Progress")).strip()
        deadline_raw = cells.get((r + 26, c + 2))
        if isinstance(deadline_raw, (int, float)) and 40000 <= float(deadline_raw) <= 55000:
            deadline = excel_serial_to_iso(float(deadline_raw))
        elif deadline_raw:
            deadline = str(deadline_raw).strip()
        else:
            deadline = "2026-12-31"

        steps: list[dict[str, Any]] = []
        for step_offset in range(17, 25):
            step_text = cells.get((r + step_offset, c + 1))
            if step_text is not None and str(step_text).strip() != "":
                done = bool(to_binary(cells.get((r + step_offset, c + 6), 0)))
                steps.append({
                    "id": f"g{idx}-s{len(steps) + 1}",
                    "text": str(step_text).strip(),
                    "done": done,
                })

        goals.append({
            "id": f"goal-{idx}",
            "title": title,
            "area": area,
            "reward": reward,
            "status": status,
            "deadline": deadline,
            "steps": steps,
        })
    return goals


def parse_workbook(xlsx_path: Path = DEFAULT_XLSX) -> dict[str, Any]:
    if not xlsx_path.exists():
        raise FileNotFoundError(f"Workbook not found: {xlsx_path}")

    with zipfile.ZipFile(xlsx_path, "r") as z:
        ss = load_shared_strings(z)
        sheets = get_sheet_map(z)

        months: list[dict[str, Any]] = []
        goals: list[dict[str, Any]] = []

        for name, zip_path in sheets:
            if "Habit Tracker" in name:
                cells = read_sheet_cells(z, zip_path, ss)
                months.append(parse_monthly_sheet(name, cells))
            elif "Goal Tracker" in name:
                cells = read_sheet_cells(z, zip_path, ss)
                goals = parse_goals_sheet(cells)

    months.sort(key=lambda m: (m["year"], m["month"]))
    now_iso = dt.datetime.now(dt.timezone.utc).isoformat()
    return {
        "meta": {
            "version": "1.0",
            "source_file": xlsx_path.name,
            "last_synced_at": now_iso,
            "last_updated_at": now_iso,
        },
        "areas_of_life": AREAS_OF_LIFE,
        "months": months,
        "goals": goals,
    }


def save_json_atomic(data: dict[str, Any], out_path: Path = OUTPUT_JSON) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = out_path.with_suffix(".json.tmp")
    with tmp_path.open("w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, ensure_ascii=False)
    os.replace(tmp_path, out_path)


if __name__ == "__main__":
    if OUTPUT_JSON.exists():
        raise SystemExit(
            f"Refusing to overwrite {OUTPUT_JSON}\n"
            "It holds your ticks, logs and any months created in the app, which are not in the Excel file.\n"
            "To add new items from Excel, open the planner and use the sync button > Merge New Items from Excel."
        )
    payload = parse_workbook()
    save_json_atomic(payload)
    total_habits = sum(len(m["habits"]) for m in payload["months"])
    total_tasks = sum(sum(len(v) for v in m["tasks_by_date"].values()) for m in payload["months"])
    print(f"Parsed {len(payload['months'])} months, {total_habits} habit rows, {total_tasks} tasks, {len(payload['goals'])} goals -> {OUTPUT_JSON}")
