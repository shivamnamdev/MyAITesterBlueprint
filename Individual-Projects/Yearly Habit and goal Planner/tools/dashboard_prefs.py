"""Validate and store dashboard preferences in vitals.prefs. SOP: architecture/14_dashboards.md and 14b_custom_dashboard.md"""

from __future__ import annotations

from typing import Any

DASHBOARDS = ("classic", "focus", "tiles", "custom")  # same ids as web/app.js and SOP 14
MAX_HTML_BYTES = 100_000  # the whole planner is one document in the cloud store, so keep this small
MAX_NAME = 60

# "My tiles" (SOP 14c). Keep these in step with web/tiles_logic.js (a test checks the sources).
TILE_TYPES = ("kpi", "line", "bar", "ring", "list")
TILE_SOURCES = ("habits_done", "tasks_done", "water", "sleep", "move", "reading",
                "weekly_tasks", "monthly_tasks", "streaks", "habit")
TILE_SIZES = ("s", "m", "w")
TILE_RANGES = ("7", "14", "30")
MAX_TILES = 24


def _tiles(value: Any) -> list[dict[str, str]]:
    if not isinstance(value, list) or len(value) > MAX_TILES:
        raise ValueError(f"tiles must be a list of at most {MAX_TILES}")
    out, seen = [], set()
    for t in value:
        if not isinstance(t, dict):
            raise ValueError("each tile must be an object")
        tid = t.get("id")
        if not (isinstance(tid, str) and 1 <= len(tid) <= 24 and all(c.isalnum() or c in "-_" for c in tid)) or tid in seen:
            raise ValueError("each tile needs a unique id (letters, digits, - and _)")
        seen.add(tid)
        tile = {"id": tid}
        for key, allowed in (("type", TILE_TYPES), ("source", TILE_SOURCES), ("size", TILE_SIZES), ("range", TILE_RANGES)):
            if t.get(key) not in allowed:
                raise ValueError(f"tile {key} must be one of: " + ", ".join(allowed))
            tile[key] = t[key]
        if "hidden" in t and not isinstance(t["hidden"], bool):
            raise ValueError("tile hidden must be true or false")
        if t.get("hidden"):
            tile["hidden"] = True
        title = str(t.get("title") or "").strip()[:40]
        if title:
            tile["title"] = title
        if tile["source"] == "habit":
            param = str(t.get("param") or "").strip()[:80]
            if not param:
                raise ValueError("a habit tile needs a habit name")
            tile["param"] = param
        out.append(tile)
    return out


def apply(vitals: dict[str, Any], prefs: Any) -> None:
    """Merge `prefs` into vitals["prefs"]. Raises ValueError and leaves `vitals` untouched on bad input."""
    if not isinstance(prefs, dict):
        raise ValueError("prefs must be an object")
    new = dict(vitals.get("prefs") or {})

    if "dashboard" in prefs:
        if prefs["dashboard"] not in DASHBOARDS:
            raise ValueError("Unknown dashboard. Use one of: " + ", ".join(DASHBOARDS))
        new["dashboard"] = prefs["dashboard"]

    if "tiles" in prefs:
        new["tiles"] = _tiles(prefs["tiles"])

    if "custom_dashboard" in prefs:
        custom = prefs["custom_dashboard"]
        if custom is None:
            new.pop("custom_dashboard", None)
        elif isinstance(custom, dict) and isinstance(custom.get("html"), str):
            html = custom["html"]
            if len(html.encode("utf-8")) > MAX_HTML_BYTES:
                raise ValueError(f"Custom dashboard is too large ({MAX_HTML_BYTES // 1000} KB max)")
            if html.strip():
                name = str(custom.get("name") or "").strip()[:MAX_NAME] or "My dashboard"
                new["custom_dashboard"] = {"name": name, "html": html}
            else:
                new.pop("custom_dashboard", None)
        else:
            raise ValueError("custom_dashboard must be null or {name, html}")

    if new.get("dashboard") == "custom" and "custom_dashboard" not in new:
        if prefs.get("dashboard") == "custom":
            raise ValueError("Add a custom dashboard before choosing it")
        new["dashboard"] = "classic"  # the custom one was just removed while selected
    vitals["prefs"] = new
