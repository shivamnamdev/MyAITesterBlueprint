"""Yearly plan mindmap (SOP 20). Pure functions on the planner document."""

from __future__ import annotations

import uuid
from typing import Any

import year_profiles
from goalmap import MAX_DEPTH, MAX_NODES, _path, _title


def _new_id() -> str:
    return f"yp-{uuid.uuid4().hex[:10]}"


def _year(body: dict[str, Any]) -> int:
    year = year_profiles.valid_year(body.get("year"))
    if year is None:
        raise ValueError("Year must be between 2000 and 2100")
    return year


def _plan(data: dict[str, Any], year: int) -> dict[str, Any]:
    """The year's plan; a fresh one is only stored once an operation succeeds."""
    return (data.get("yearplans") or {}).get(str(year)) or {"title": f"{year} Focus", "nodes": []}


def _store(data: dict[str, Any], year: int, plan: dict[str, Any]) -> None:
    data.setdefault("yearplans", {})[str(year)] = plan


def _add_node(plan: dict[str, Any], parent: str | None, title: str, goal_id: str | None = None) -> None:
    nodes = plan["nodes"]
    depth = 0
    if parent:
        path = _path(nodes, parent)
        if not path:
            raise LookupError("Branch not found")
        if path[-1].get("goal_id"):
            raise ValueError("A goal cannot have branches under it")
        depth = len(path)
    if depth >= MAX_DEPTH or len(nodes) >= MAX_NODES:
        raise ValueError("The map is full here")
    node = {"id": _new_id(), "parent": parent, "title": title}
    if goal_id:
        node["goal_id"] = goal_id
    nodes.append(node)


def _find_goal(data: dict[str, Any], goal_id: Any) -> dict[str, Any]:
    goal = next((g for g in data.get("goals", []) if g["id"] == goal_id), None)
    if goal is None:
        raise LookupError("Goal not found")
    return goal


def _check_new_goal(plan: dict[str, Any], goal_id: str) -> None:
    if any(n.get("goal_id") == goal_id for n in plan["nodes"]):
        raise ValueError("That goal is already on this year's plan")


def apply(data: dict[str, Any], body: dict[str, Any]) -> None:
    """Run one operation. Raises ValueError / LookupError and then changes nothing."""
    year = _year(body)
    plan = _plan(data, year)
    nodes = plan["nodes"]
    op = body.get("op")
    if op == "copy_life":
        if nodes:
            raise ValueError("This year already has branches")
        areas = [n for n in (data.get("goalmap") or {}).get("nodes", []) if n.get("parent") is None]
        if not areas:
            raise ValueError("There is no life plan to copy yet")
        for area in areas:
            _add_node(plan, None, _title(area["title"]))
    elif op == "add":
        parent = body.get("parent") or None
        if body.get("goal_id"):
            goal = _find_goal(data, body["goal_id"])
            _check_new_goal(plan, goal["id"])
            _add_node(plan, parent, _title(str(goal["title"])[:60]), goal["id"])
        else:
            _add_node(plan, parent, _title(body.get("title")))
    elif op == "rename" and body.get("id") == "root":
        plan["title"] = _title(body.get("title"))
    elif op in ("rename", "delete"):
        node = next((n for n in nodes if n["id"] == body.get("id")), None)
        if node is None:
            raise LookupError("Branch not found")
        if op == "rename":
            if node.get("goal_id"):
                raise ValueError("Rename the goal itself, in the Goals editor")
            node["title"] = _title(body.get("title"))
        else:
            gone = {node["id"]}
            while True:
                more = {n["id"] for n in nodes if n["parent"] in gone} - gone
                if not more:
                    break
                gone |= more
            plan["nodes"] = [n for n in nodes if n["id"] not in gone]
    else:
        raise ValueError("Unknown plan operation")
    _store(data, year, plan)


def attach(data: dict[str, Any], year: Any, parent: Any, goal: dict[str, Any]) -> None:
    """Put a goal that is being created on a year's plan. Call before the goal is appended."""
    body = {"year": year}
    y = _year(body)
    plan = _plan(data, y)
    _add_node(plan, str(parent) if parent else None, _title(str(goal["title"])[:60]), goal["id"])
    _store(data, y, plan)


def forget_goal(data: dict[str, Any], goal_id: str) -> None:
    """A deleted goal leaves every year plan; goal leaves have no children."""
    for plan in (data.get("yearplans") or {}).values():
        plan["nodes"] = [n for n in plan["nodes"] if n.get("goal_id") != goal_id]
