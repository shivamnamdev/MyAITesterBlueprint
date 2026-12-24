#!/usr/bin/env python3
"""Create a new planner month from the previous one. SOP: architecture/05_start_new_month.md"""

from __future__ import annotations

import calendar
import re
from typing import Any

import goal_actions


class MonthError(ValueError):
    def __init__(self, message: str, status: int = 400):
        super().__init__(message)
        self.status = status


def start_month(
    data: dict[str, Any],
    month_id: str,
    habit_ids: list[str] | None = None,
    carry_list: bool = True,
) -> dict[str, Any]:
    """Append month_id to data["months"] in place and return the new month."""
    if not re.fullmatch(r"20\d{2}-(0[1-9]|1[0-2])", month_id):
        raise MonthError("month_id must look like 2027-01")
    if habit_ids is not None and not isinstance(habit_ids, list):
        raise MonthError("habit_ids must be a list")

    months = data.setdefault("months", [])
    if any(m["id"] == month_id for m in months):
        raise MonthError(f"{month_id} already exists", 409)
    earlier = [m for m in months if m["id"] < month_id]
    # Nothing earlier (empty planner, or a month before all others): start empty, the user adds habits (SOP 05)
    source = max(earlier, key=lambda m: m["id"]) if earlier else {"habits": [], "monthly_tasks": [], "days_in_month": 30}

    year, month = int(month_id[:4]), int(month_id[5:])
    length = calendar.monthrange(year, month)[1]
    label = f"{calendar.month_abbr[month]} {year}"

    chosen = [h for h in source.get("habits", []) if habit_ids is None or h["id"] in habit_ids]
    habits = []
    for index, h in enumerate(chosen, start=1):
        goal = h.get("goal") or source["days_in_month"]
        habits.append({
            **({"action_id": h["action_id"]} if h.get("action_id") else {}),
            "id": f"{month_id}-h{index}",
            "index": index,
            "name": h["name"],
            "goal": length if goal == source["days_in_month"] else min(goal, length),
            "days": [0] * length,
        })

    open_items = [t for t in source.get("monthly_tasks", []) if not t.get("done") and not t.get("action_id")] if carry_list else []
    new = {
        "id": month_id,
        "sheet_name": f"{label} Habit Tracker",
        "label": label,
        "year": year,
        "month": month,
        "days_in_month": length,
        "habits": habits,
        "tasks_by_date": {},
        "weekly_tasks": {},
        "monthly_tasks": [
            {"id": f"{month_id}-mt-{i}", "title": t["title"], "done": False}
            for i, t in enumerate(open_items, start=1)
        ],
    }
    dropped = {h.get("action_id") for h in source.get("habits", []) if h not in chosen}
    goal_actions.fill_new_month(data, new, skip=dropped)
    months.append(new)
    months.sort(key=lambda m: m["id"])
    return new
