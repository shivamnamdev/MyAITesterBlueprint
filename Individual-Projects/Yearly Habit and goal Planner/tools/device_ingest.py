#!/usr/bin/env python3
"""Validate and merge device metrics into vitals.days[date].device. SOP: architecture/13_byod_device_ingest.md"""

from __future__ import annotations

import datetime as dt
import math
import re
from typing import Any

# metric -> (min, max, whole number only)
METRICS: dict[str, tuple[float, float, bool]] = {
    "steps": (0, 200000, True),
    "sleep_h": (0, 24, False),
    "move_min": (0, 1440, True),
    "active_kcal": (0, 20000, True),
    "resting_hr": (20, 250, True),
    "hrv_ms": (1, 500, False),
    "weight_kg": (20, 400, False),
    "mindful_min": (0, 1440, True),
}
MAX_AGE_DAYS = 14
SOURCE_RE = re.compile(r"^[a-z0-9_-]{1,30}$")


def _number(name: str, value: Any) -> int | float:
    lo, hi, whole = METRICS[name]
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value):
        raise ValueError(f"{name} must be a number")
    if not lo <= value <= hi:
        raise ValueError(f"{name} must be between {lo:g} and {hi:g}")
    if whole:
        return int(round(value))
    return round(float(value), 2)


def parse_date(raw: Any, today: dt.date) -> str:
    if raw is None or raw == "":
        return today.isoformat()
    try:
        day = dt.date.fromisoformat(str(raw))
    except ValueError:
        raise ValueError("date must look like 2026-12-22") from None
    if day > today + dt.timedelta(days=1):  # the server clock is UTC; a phone in Asia can already be on "tomorrow"
        raise ValueError("date is in the future")
    if (today - day).days > MAX_AGE_DAYS:
        raise ValueError(f"date is older than {MAX_AGE_DAYS} days")
    return day.isoformat()


def apply(data: dict[str, Any], body: dict[str, Any], today: dt.date, now_iso: str) -> dict[str, Any]:
    """Merge the metrics into `data`. Returns {date, applied, ignored}. Raises ValueError with a user-facing message."""
    if not isinstance(body, dict):
        raise ValueError("body must be a JSON object")
    metrics = body.get("metrics")
    if not isinstance(metrics, dict) or not metrics:
        raise ValueError("metrics must be an object like {\"steps\": 8000}")
    source = body.get("source", "device")
    if not isinstance(source, str) or not SOURCE_RE.match(source):
        raise ValueError("source must be 1-30 characters of a-z 0-9 - _")
    date = parse_date(body.get("date"), today)

    applied: dict[str, int | float] = {}
    ignored: list[str] = []
    for key, value in metrics.items():
        if key in METRICS:
            applied[key] = _number(key, value)
        else:
            ignored.append(str(key)[:40])
    if not applied:
        raise ValueError("no known metrics; use " + ", ".join(METRICS))

    day = data.setdefault("vitals", {}).setdefault("days", {}).setdefault(date, {})
    device = day.get("device") if isinstance(day.get("device"), dict) else {}
    device.update(applied)
    device["source"] = source
    device["updated_at"] = now_iso
    day["device"] = device  # manual fields (sleep, move, water, ...) are never touched
    return {"date": date, "applied": applied, "ignored": ignored}
