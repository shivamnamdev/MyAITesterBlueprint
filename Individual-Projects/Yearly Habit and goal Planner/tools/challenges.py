"""Challenges with a progress bar, e.g. alcohol-free for 30 days (SOP 22). Pure functions on the planner document."""

from __future__ import annotations

import datetime as dt
import uuid
from typing import Any

LEVELS = ("easy", "steady", "bold")
MAX_CHALLENGES = 20
MAX_DAYS = 365
MAX_TITLE = 60
MAX_ICON = 8


def _iso(value: Any, latest: dt.date) -> str:
    text = str(value or "")
    try:
        day = dt.date.fromisoformat(text)
    except ValueError:
        raise ValueError("Date must be YYYY-MM-DD") from None
    if len(text) != 10 or day > latest:
        raise ValueError("That date is not valid yet")
    return text


def _fields(body: dict[str, Any]) -> tuple[str, int, str, str]:
    title = str(body.get("title") or "").strip()
    if not 1 <= len(title) <= MAX_TITLE:
        raise ValueError(f"Name must be 1 to {MAX_TITLE} characters")
    days = body.get("days")
    if isinstance(days, bool) or not isinstance(days, int) or not 1 <= days <= MAX_DAYS:
        raise ValueError(f"Days must be a whole number from 1 to {MAX_DAYS}")
    level = body.get("level", "steady")
    if level not in LEVELS:
        raise ValueError("Level must be one of: " + ", ".join(LEVELS))
    icon = str(body.get("icon") or "🎯").strip()[:MAX_ICON] or "🎯"
    return title, days, level, icon


def apply(data: dict[str, Any], body: dict[str, Any], today: dt.date | None = None) -> None:
    """Change data["challenges"] in place. Raises ValueError or LookupError; nothing changes then."""
    today = today or dt.date.today()
    latest = today + dt.timedelta(days=1)  # one day of slack for clients in a timezone ahead of the server
    op = body.get("op")
    items = [dict(c) for c in data.get("challenges") or []]
    if op == "start":
        title, days, level, icon = _fields(body)
        if len(items) >= MAX_CHALLENGES:
            raise ValueError("Too many challenges: remove one first")
        started = _iso(body["started"], latest) if body.get("started") else today.isoformat()
        items.append({"id": f"ch-{uuid.uuid4().hex[:8]}", "title": title, "icon": icon, "days": days, "level": level, "started": started, "done_dates": []})
    elif op == "edit":
        target = next((c for c in items if c.get("id") == body.get("id")), None)
        if target is None:
            raise LookupError("Challenge not found")
        title, days, level, icon = _fields({**target, **body})
        target.update(title=title, days=days, level=level, icon=icon)
        if body.get("started"):
            target["started"] = _iso(body["started"], latest)
    elif op in ("done", "delete"):
        target = next((c for c in items if c.get("id") == body.get("id")), None)
        if target is None:
            raise LookupError("Challenge not found")
        if op == "delete":
            items.remove(target)
        else:
            date = _iso(body["date"], latest) if body.get("date") else today.isoformat()
            ticks = list(target.get("done_dates") or [])
            if date in ticks:
                ticks.remove(date)
            else:
                ticks.append(date)
            target["done_dates"] = sorted(ticks)
    else:
        raise ValueError("Unknown operation")
    data["challenges"] = items
