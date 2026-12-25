"""Goal mindmap branches (SOP 17). Pure functions on the planner document."""

from __future__ import annotations

import uuid
from typing import Any

MAX_NODES, MAX_DEPTH, MAX_TITLE = 200, 5, 60
DEFAULT_TITLE = "Life Plan"

TEMPLATE: dict[str, Any] = {
    "Self Improvement": {"External": {"Appearance": {}, "Personality": {}, "Shape": {}}, "Internal": {"Mental": {}, "Spiritual": {}}},
    "Finances": {"Income": {}, "Expenditure": {}, "Saving": {}},
    "Health": {"Physical": {}, "Mental": {}},
    "Work": {"Current Position": {}, "Career Growth": {}},
    "Spare Time": {"Hobbies": {}, "Skills": {"Language": {}, "Technology": {}}, "Travel": {}},
    "Relationships": {"Family": {"Parents": {}, "Marriage": {}}, "Friends": {}, "Colleagues": {}, "Others": {}},
}


def _new_id() -> str:
    return f"gm-{uuid.uuid4().hex[:10]}"


def _title(raw: Any) -> str:
    title = " ".join(str(raw or "").split())
    if not title or len(title) > MAX_TITLE:
        raise ValueError(f"Name must be 1 to {MAX_TITLE} characters")
    return title


def _path(nodes: list[dict], node_id: str) -> list[dict]:
    """The branch and its parents, area first. Empty if the id is unknown."""
    by_id = {n["id"]: n for n in nodes}
    path: list[dict] = []
    node = by_id.get(node_id)
    while node and len(path) <= MAX_DEPTH:
        path.insert(0, node)
        node = by_id.get(node["parent"])
    return path


def apply(data: dict[str, Any], body: dict[str, Any]) -> None:
    """Run one map operation. Raises ValueError / LookupError and then changes nothing."""
    gm = data.get("goalmap") or {"title": DEFAULT_TITLE, "nodes": []}
    nodes = gm["nodes"]
    op = body.get("op")
    if op == "template":
        if nodes:
            raise ValueError("The map already has branches")

        def grow(tree: dict, parent: str | None) -> None:
            for title, children in tree.items():
                node_id = _new_id()
                nodes.append({"id": node_id, "parent": parent, "title": title})
                grow(children, node_id)

        grow(TEMPLATE, None)
    elif op == "add":
        parent = body.get("parent") or None
        title = _title(body.get("title"))
        depth = len(_path(nodes, parent)) if parent else 0
        if parent and not depth:
            raise LookupError("Branch not found")
        if depth >= MAX_DEPTH or len(nodes) >= MAX_NODES:
            raise ValueError("The map is full here")
        nodes.append({"id": _new_id(), "parent": parent, "title": title})
    elif op == "rename" and body.get("id") == "root":
        gm["title"] = _title(body.get("title"))
    elif op in ("rename", "delete"):
        node = next((n for n in nodes if n["id"] == body.get("id")), None)
        if node is None:
            raise LookupError("Branch not found")
        if op == "rename":
            node["title"] = _title(body.get("title"))
        else:
            gone = {node["id"]}
            while True:
                more = {n["id"] for n in nodes if n["parent"] in gone} - gone
                if not more:
                    break
                gone |= more
            gm["nodes"] = [n for n in nodes if n["id"] not in gone]
            for goal in data.get("goals", []):
                if goal.get("node_id") in gone:
                    goal["node_id"] = ""
    else:
        raise ValueError("Unknown map operation")
    data["goalmap"] = gm


def rename_goal(data: dict[str, Any], goal: dict[str, Any], title: str) -> None:
    """The old title is buried so "Merge from Excel" does not bring it back as a second goal."""
    title = title.strip()
    if title != goal["title"]:
        buried = data.setdefault("deleted", {}).setdefault("goals", [])
        if goal["title"] not in buried:
            buried.append(goal["title"])
        goal["title"] = title


def place_goal(data: dict[str, Any], goal: dict[str, Any], body: dict[str, Any]) -> None:
    """Apply node_id and term from a goal request. An unknown branch means "not on the map"."""
    if "term" in body:
        goal["term"] = body["term"] if body["term"] in ("short", "long") else ""
    if "node_id" in body:
        path = _path((data.get("goalmap") or {}).get("nodes", []), str(body["node_id"] or ""))
        goal["node_id"] = path[-1]["id"] if path else ""
        if path:
            goal["area"] = path[0]["title"]
