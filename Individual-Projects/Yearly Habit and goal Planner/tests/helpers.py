"""Shared fixtures. Tests never read or write data/planner_data.json."""

from __future__ import annotations

import copy
import sys
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
TOOLS = PROJECT / "tools"
if str(TOOLS) not in sys.path:
    sys.path.insert(0, str(TOOLS))


def make_data() -> dict:
    """A small, realistic payload: two months, a goal, quests."""
    def month(mid: str, label: str, year: int, mo: int, days: int) -> dict:
        return {
            "id": mid, "sheet_name": f"{label} Habit Tracker", "label": label,
            "year": year, "month": mo, "days_in_month": days,
            "habits": [
                {"id": f"{mid}-h1", "index": 1, "name": "Make the bed", "goal": days, "days": [1] * 3 + [0] * (days - 3)},
                {"id": f"{mid}-h2", "index": 2, "name": "Read 20 pages", "goal": 20, "days": [0] * days},
                {"id": f"{mid}-h3", "index": 3, "name": "MMA Training", "goal": 40, "days": [0] * days},
            ],
            "tasks_by_date": {},
            "weekly_tasks": {"WEEK 1": [{"id": f"{mid}-wt1", "title": "Weekly thing", "done": False}], "OTHERS": []},
            "monthly_tasks": [
                {"id": f"{mid}-mt1", "title": "Renew passport", "done": False},
                {"id": f"{mid}-mt2", "title": "Done already", "done": True},
            ],
            "notes": "",
        }

    nov, dec = month("2026-11", "Nov 2026", 2026, 11, 30), month("2026-12", "Dec 2026", 2026, 12, 31)
    nov["tasks_by_date"] = {"2026-11-03": [{"id": "n1", "title": "Nov task", "done": False}]}
    dec["tasks_by_date"] = {
        "2026-12-01": [{"id": "d1", "title": "Pay rent", "done": False}, {"id": "d2", "title": "Finished one", "done": True}],
        "2026-12-10": [{"id": "d3", "title": "Call bank", "done": False}],
        "2026-10-05": [{"id": "stray", "title": "Stray October row", "done": False}],  # filed under the wrong month, as in the real sheet
    }
    return copy.deepcopy({
        "meta": {"version": "1.0", "last_synced_at": "x", "last_updated_at": "x"},
        "areas_of_life": ["Finances"],
        "months": [nov, dec],
        "goals": [{
            "id": "g-1", "title": "PAY OFF DEBT", "area": "Finances", "reward": "Trip",
            "status": "○ In Progress", "deadline": "2027-01-01",
            "steps": [{"id": "s-1", "text": "Save 3 lakh", "done": False}, {"id": "s-2", "text": "Pay card", "done": False}],
        }],
        "energy_logs": {},
        "side_quests": [
            {"id": "q-1", "title": "Mobility", "xp": 25, "kind": "daily", "completed_dates": []},
            {"id": "q-2", "title": "Deep work", "xp": 40, "kind": "daily", "completed_dates": []},
        ],
    })


def month_of(data: dict, mid: str) -> dict:
    return next(m for m in data["months"] if m["id"] == mid)
