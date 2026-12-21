"""Per-year word and life wheel (SOP 10). The old flat fields belong to the legacy year."""

from __future__ import annotations

from collections import Counter
from typing import Any

PROFILE_FIELDS = ("word_of_year", "word_tagline", "life_wheel")


def legacy_year(months: list[dict[str, Any]], today_year: int) -> int:
    """The year that holds most months (a tie goes to the later year); today's year when there are none."""
    counts = Counter(int(m["year"]) for m in months if "year" in m)
    if not counts:
        return today_year
    return max(counts, key=lambda y: (counts[y], y))


def valid_year(value: Any) -> int | None:
    try:
        year = int(value)
    except (TypeError, ValueError):
        return None
    return year if 2000 <= year <= 2100 else None


def update_year(vitals: dict[str, Any], months: list[dict[str, Any]], today_year: int, year: int, body: dict[str, Any]) -> None:
    years = vitals.setdefault("years", {})
    legacy = str(legacy_year(months, today_year))
    if legacy not in years and any(k in vitals for k in PROFILE_FIELDS):
        years[legacy] = {
            "word": vitals.get("word_of_year", "STEADY"),
            "tagline": vitals.get("word_tagline", "Small things, done every day."),
            "life_wheel": dict(vitals.get("life_wheel") or {}),
        }
    entry = years.setdefault(str(year), {})
    if "word_of_year" in body:
        entry["word"] = str(body["word_of_year"]).strip()[:60] or "STEADY"
    if "word_tagline" in body:
        entry["tagline"] = str(body["word_tagline"]).strip()[:120]
    if isinstance(body.get("life_wheel"), dict):
        wheel = entry.setdefault("life_wheel", {})
        for area, val in body["life_wheel"].items():
            wheel[str(area)[:30]] = max(1, min(10, int(val)))
