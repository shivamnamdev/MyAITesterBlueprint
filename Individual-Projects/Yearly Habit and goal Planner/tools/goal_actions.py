"""Habits and tasks made from a goal's repeating actions (SOP 18). Pure functions on the planner document."""

from __future__ import annotations

import datetime as dt
import uuid
from typing import Any

FREQS = ("daily", "weekly", "monthly", "yearly")
ACHIEVED = "✓ Achieved"
MAX_ACTIONS, MAX_TITLE = 20, 120


def _today(raw: Any) -> dt.date:
    try:
        return dt.date.fromisoformat(str(raw))
    except ValueError:
        return dt.date.today()


def _title(raw: Any) -> str:
    title = " ".join(str(raw or "").split())
    if not title or len(title) > MAX_TITLE:
        raise ValueError(f"Name must be 1 to {MAX_TITLE} characters")
    return title


def _number(raw: Any, low: int, high: int, what: str) -> int:
    try:
        value = int(raw)
    except (TypeError, ValueError):
        raise ValueError(f"{what} must be a number from {low} to {high}") from None
    if not low <= value <= high:
        raise ValueError(f"{what} must be a number from {low} to {high}")
    return value


def _days(raw: Any) -> int | None:
    return None if raw in (None, "") else _number(raw, 1, 31, "Days a month")


def _items(month: dict) -> list[list[dict]]:
    """Every list in a month that can hold a linked item."""
    return [month.setdefault("habits", []), month.setdefault("monthly_tasks", []), *month.setdefault("weekly_tasks", {}).values()]


def _add_to_month(month: dict, action: dict, from_week: int = 1) -> None:
    aid, title, mid = action["id"], action["title"], month["id"]
    if any(item.get("action_id") == aid for lst in _items(month) for item in lst):
        return
    task = lambda suffix: {"id": f"{mid}-{aid}{suffix}", "title": title, "done": False, "action_id": aid}
    freq = action["freq"]
    if freq == "daily":
        habits, length = month["habits"], month["days_in_month"]
        goal = min(action["days"] or length, length)
        same = next((h for h in habits if h["name"].casefold() == title.casefold()), None)
        if same:
            if not same.get("action_id"):
                same["action_id"] = aid
                if action["days"]:
                    same["goal"] = goal
            return
        index = max((h["index"] for h in habits), default=0) + 1
        habits.append({"id": f"{mid}-{aid}", "index": index, "name": title, "goal": goal, "days": [0] * length, "action_id": aid})
    elif freq == "weekly":
        weeks = (month["days_in_month"] + 6) // 7
        for n in range(from_week, weeks + 1):
            month["weekly_tasks"].setdefault(f"WEEK {n}", []).append(task(f"-w{n}"))
    elif freq == "monthly" or month["month"] == action["month"]:
        month["monthly_tasks"].append(task(""))


def fill_new_month(data: dict[str, Any], month: dict, skip: set = frozenset()) -> None:
    """Called for a month being started, before or after it is added to the planner."""
    for goal in data.get("goals", []):
        if goal.get("status") == ACHIEVED:
            continue
        for action in goal.get("actions", []):
            if action["id"] not in skip and month["id"] >= action["since"]:
                _add_to_month(month, action)


def _from_now(data: dict, today: dt.date) -> list[dict]:
    return [m for m in data.get("months", []) if m["id"] >= today.isoformat()[:7]]


def _remove_items(data: dict, action_id: str, today: dt.date) -> None:
    """Unticked items go; anything with a tick stays as an ordinary item."""
    for month in _from_now(data, today):
        for lst in _items(month):
            for item in [i for i in lst if i.get("action_id") == action_id]:
                if item.get("done") or any(item.get("days", [])):
                    del item["action_id"]
                    continue
                lst.remove(item)
                if "days" in item:  # a habit: keep "Merge from Excel" from bringing it back
                    buried = data.setdefault("deleted", {}).setdefault("habits", [])
                    buried.append(f"{month['id']}|{item['name']}")


def drop_all(data: dict[str, Any], goal: dict, today: Any = None) -> None:
    for action in goal.get("actions", []):
        _remove_items(data, action["id"], _today(today))


def apply(data: dict[str, Any], body: dict[str, Any]) -> None:
    """Add, update or delete one action. Raises ValueError / LookupError and then changes nothing."""
    goal = next((g for g in data.get("goals", []) if g["id"] == body.get("goal_id")), None)
    if goal is None:
        raise LookupError("Goal not found")
    actions = goal.get("actions", [])
    today, op = _today(body.get("today")), body.get("op")
    if op == "add":
        freq = body.get("freq")
        if freq not in FREQS:
            raise ValueError("Choose daily, weekly, monthly or yearly")
        if len(actions) >= MAX_ACTIONS:
            raise ValueError(f"A goal can have {MAX_ACTIONS} actions")
        action = {
            "id": f"ga-{uuid.uuid4().hex[:10]}", "title": _title(body.get("title")), "freq": freq,
            "days": _days(body.get("days")) if freq == "daily" else None,
            "month": _number(body.get("month"), 1, 12, "Month") if freq == "yearly" else None,
            "since": today.isoformat()[:7],
        }
        goal["actions"] = [*actions, action]
        for month in _from_now(data, today):
            current = month["id"] == action["since"]
            _add_to_month(month, action, (today.day - 1) // 7 + 1 if current else 1)
        return
    if op not in ("update", "delete"):
        raise ValueError("Unknown action operation")
    action = next((a for a in actions if a["id"] == body.get("action_id")), None)
    if action is None:
        raise LookupError("Action not found")
    if op == "delete":
        _remove_items(data, action["id"], today)
        actions.remove(action)
        return
    title = _title(body.get("title", action["title"]))
    days = _days(body.get("days", action["days"])) if action["freq"] == "daily" else None
    action.update(title=title, days=days)
    for month in _from_now(data, today):
        for lst in _items(month):
            for item in lst:
                if item.get("action_id") != action["id"]:
                    continue
                if "days" in item:
                    item["name"] = title
                    item["goal"] = min(days or month["days_in_month"], month["days_in_month"])
                else:
                    item["title"] = title
