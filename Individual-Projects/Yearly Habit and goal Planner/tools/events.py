"""Important days: birthdays, festivals (SOP 21). Pure functions on the planner document."""

from __future__ import annotations

import datetime as dt
import uuid
from typing import Any

KINDS = ("birthday", "festival", "other")
MAX_EVENTS = 200
MAX_DATES = 10
MAX_TITLE = 60


def _title(value: Any) -> str:
    title = str(value or "").strip()
    if not 1 <= len(title) <= MAX_TITLE:
        raise ValueError(f"Name must be 1 to {MAX_TITLE} characters")
    return title


def _date(value: Any, yearly: bool) -> str:
    """Yearly events keep MM-DD (02-29 allowed); one-off events keep a full YYYY-MM-DD."""
    text = str(value or "").strip()
    try:
        if yearly:
            dt.datetime.strptime(f"2024-{text}", "%Y-%m-%d")  # 2024 is a leap year, so 02-29 is accepted
            if len(text) != 5:
                raise ValueError
        else:
            dt.date.fromisoformat(text)
            if len(text) != 10:
                raise ValueError
    except ValueError:
        raise ValueError("Dates must be " + ("MM-DD" if yearly else "YYYY-MM-DD")) from None
    return text


def apply(data: dict[str, Any], body: dict[str, Any]) -> None:
    """Change data["events"] in place. Raises ValueError (bad input) or LookupError (unknown id); nothing changes then."""
    op = body.get("op")
    events = list(data.get("events") or [])
    if op == "add":
        yearly = bool(body.get("yearly", True))
        kind = body.get("kind", "other")
        if kind not in KINDS:
            raise ValueError("Kind must be one of: " + ", ".join(KINDS))
        raw = body.get("dates")
        if not isinstance(raw, list) or not 1 <= len(raw) <= MAX_DATES:
            raise ValueError(f"Give 1 to {MAX_DATES} dates")
        dates = []
        for item in raw:
            d = _date(item, yearly)
            if d not in dates:
                dates.append(d)
        if len(events) >= MAX_EVENTS:
            raise ValueError("Too many important days")
        events.append({"id": f"ev-{uuid.uuid4().hex[:8]}", "title": _title(body.get("title")), "kind": kind, "yearly": yearly, "dates": sorted(dates)})
    elif op == "delete":
        keep = [e for e in events if e.get("id") != body.get("id")]
        if len(keep) == len(events):
            raise LookupError("Important day not found")
        events = keep
    else:
        raise ValueError("Unknown operation")
    data["events"] = events
