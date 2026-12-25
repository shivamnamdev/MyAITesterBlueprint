"""Monthly money figures (SOP 19). Pure function on the planner document."""

from __future__ import annotations

import math
import re
from typing import Any

FIELDS = ("income", "expenditure", "saving")
KINDS = ("projected", "real")
LIMIT = 1_000_000_000_000


def apply(data: dict[str, Any], body: dict[str, Any]) -> None:
    """Set or clear one figure. Raises ValueError and then changes nothing."""
    month_id, field, kind = str(body.get("month_id") or ""), body.get("field"), body.get("kind")
    if not re.fullmatch(r"20\d{2}-(0[1-9]|1[0-2])", month_id):
        raise ValueError("month_id must look like 2027-01")
    if field not in FIELDS or kind not in KINDS:
        raise ValueError("Unknown figure")
    raw = body.get("value")
    value: float | int | None = None
    if raw not in (None, ""):
        try:
            number = float(raw)
        except (TypeError, ValueError):
            raise ValueError("Enter a number") from None
        if not math.isfinite(number) or abs(number) > LIMIT or (number < 0 and field != "saving"):
            raise ValueError("Enter a number of 0 or more" if field != "saving" else "That number is too large")
        value = round(number, 2)
        if value == int(value):
            value = int(value)

    finances = data.get("finances") or {}
    month = finances.get(month_id) or {}
    figures = month.get(field) or {}
    if value is None:
        figures.pop(kind, None)
    else:
        figures[kind] = value
    for container, key, child in ((month, field, figures), (finances, month_id, month)):
        if child:
            container[key] = child
        else:
            container.pop(key, None)
    data["finances"] = finances
