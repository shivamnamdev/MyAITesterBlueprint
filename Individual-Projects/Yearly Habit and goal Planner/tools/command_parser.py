#!/usr/bin/env python3
"""Deterministic natural-language command parser for APEX Yearly Planner."""

from __future__ import annotations

import datetime as dt
import re
from typing import Any


DEFAULT_SIDE_QUESTS = [
    {"id": "q-mobility", "title": "12-Min Mobility / Kettlebell Blitz", "xp": 25, "kind": "daily", "completed_dates": []},
    {"id": "q-deepwork", "title": "30-Min Zero-Distraction Deep Work", "xp": 40, "kind": "daily", "completed_dates": []},
    {"id": "q-outreach", "title": "5 High-Value Job / Network Touches", "xp": 35, "kind": "daily", "completed_dates": []},
    {"id": "q-sprint-wake", "title": "7-Day Early Wake-Up Sprint (6:30–7:30 AM)", "xp": 150, "kind": "sprint7", "completed_dates": []},
    {"id": "q-sprint-code", "title": "7-Day AI & Automation Coding Sprint", "xp": 150, "kind": "sprint7", "completed_dates": []},
]


def ensure_flow_fields(data: dict[str, Any]) -> dict[str, Any]:
    """Ensure energy_logs and side_quests exist in planner data."""
    if "energy_logs" not in data or not isinstance(data["energy_logs"], dict):
        data["energy_logs"] = {}
    if "side_quests" not in data or not isinstance(data["side_quests"], list) or len(data["side_quests"]) == 0:
        data["side_quests"] = [dict(q, completed_dates=list(q["completed_dates"])) for q in DEFAULT_SIDE_QUESTS]
    return data


def rollover_unfinished_tasks(data: dict[str, Any], month_id: str, target_date: str) -> int:
    """Move all incomplete tasks from earlier dates in month_id to target_date."""
    moved = 0
    for m in data.get("months", []):
        if m["id"] != month_id:
            continue
        tbd = m.setdefault("tasks_by_date", {})
        target_list = tbd.setdefault(target_date, [])
        existing_titles = {t["title"].lower() for t in target_list}

        for date_key in sorted(list(tbd.keys())):
            if date_key >= target_date or not date_key.startswith(month_id):
                continue
            kept = []
            for task in tbd[date_key]:
                if not task.get("done"):
                    if task["title"].lower() not in existing_titles:
                        target_list.append(task)
                        existing_titles.add(task["title"].lower())
                    moved += 1
                else:
                    kept.append(task)
            tbd[date_key] = kept
    return moved


def _resolve_date_token(text: str, today_str: str) -> tuple[str, str]:
    """Extract trailing today/tomorrow/YYYY-MM-DD from text."""
    today = dt.date.fromisoformat(today_str)
    m_iso = re.search(r"\b(20\d{2}-\d{2}-\d{2})\b", text)
    if m_iso:
        d = m_iso.group(1)
        cleaned = (text[:m_iso.start()] + text[m_iso.end():]).strip()
        return d, cleaned
    if re.search(r"\btomorrow\b", text, re.I):
        cleaned = re.sub(r"\btomorrow\b", "", text, flags=re.I).strip()
        return (today + dt.timedelta(days=1)).isoformat(), cleaned
    if re.search(r"\btoday\b", text, re.I):
        cleaned = re.sub(r"\btoday\b", "", text, flags=re.I).strip()
        return today_str, cleaned
    return today_str, text.strip()


def execute_command(data: dict[str, Any], raw_text: str, month_id: str, today_str: str) -> tuple[dict[str, Any], list[str]]:
    """Parse and execute one or more semicolon/newline-separated commands."""
    ensure_flow_fields(data)
    clauses = [c.strip() for c in re.split(r"[;\n]+", raw_text) if c.strip()]
    logs: list[str] = []

    target_month = next((m for m in data.get("months", []) if m["id"] == month_id), None)
    today_date = dt.date.fromisoformat(today_str)
    day_idx = today_date.day - 1

    for clause in clauses:
        low = clause.lower()

        # 1. Energy check-in
        m_energy = re.match(r"^(?:energy\s*:?\s*|feeling\s+)(low|steady|high|beast(?:\s*mode)?)$", low)
        if m_energy:
            lvl = m_energy.group(1).split()[0]
            data["energy_logs"][today_str] = lvl
            logs.append(f"Energy logged as '{lvl.upper()}' for {today_str}")
            continue

        # 2. Roll over unfinished tasks
        if "roll over" in low or "rollover" in low or "move unfinished" in low:
            moved = rollover_unfinished_tasks(data, month_id, today_str)
            logs.append(f"Rolled over {moved} unfinished task(s) to {today_str}")
            continue

        # 3. Add habit
        m_hab = re.match(r"^add\s+habit\s*:\s*(.+)$", clause, re.I)
        if m_hab and target_month:
            name = m_hab.group(1).strip()
            next_idx = max((h["index"] for h in target_month["habits"]), default=0) + 1
            target_month["habits"].append({
                "id": f"{month_id}-h{next_idx}-{int(dt.datetime.now().timestamp())}",
                "index": next_idx,
                "name": name,
                "goal": target_month["days_in_month"],
                "days": [0] * target_month["days_in_month"],
            })
            logs.append(f"Added habit '{name}' to {target_month['label']}")
            continue

        # 4. Add task
        m_task = re.match(r"^(?:add\s+task|schedule|todo)\s*:\s*(.+)$", clause, re.I)
        if m_task and target_month:
            date_key, title = _resolve_date_token(m_task.group(1), today_str)
            if title:
                t_month_id = date_key[:7]
                dest_month = next((m for m in data["months"] if m["id"] == t_month_id), target_month)
                tasks = dest_month.setdefault("tasks_by_date", {}).setdefault(date_key, [])
                tasks.append({
                    "id": f"{date_key}-t{int(dt.datetime.now().timestamp() * 1000)}",
                    "title": title,
                    "done": False,
                })
                logs.append(f"Scheduled task '{title}' on {date_key}")
                continue

        # 5. Complete side quest
        m_quest = re.match(r"^quest\s*:\s*(.+)$", clause, re.I)
        if m_quest:
            q_query = m_quest.group(1).strip().lower()
            matched_q = [q for q in data["side_quests"] if q_query in q["title"].lower()]
            if matched_q:
                for q in matched_q:
                    if today_str not in q["completed_dates"]:
                        q["completed_dates"].append(today_str)
                        logs.append(f"Completed quest '{q['title']}' (+{q['xp']} XP)")
                    else:
                        logs.append(f"Quest '{q['title']}' already completed today")
            else:
                logs.append(f"No side quest matched '{m_quest.group(1).strip()}'")
            continue

        # 6. Mark habits/tasks done (explicit "done: a, b" or "complete a" or fallback fuzzy match)
        m_done = re.match(r"^(?:done|complete|check|finish)\s*:?\s*(.+)$", clause, re.I)
        items_raw = m_done.group(1) if m_done else clause
        items = [x.strip() for x in items_raw.split(",") if x.strip()]

        matched_any = False
        for item in items:
            q = item.lower()
            if target_month and 0 <= day_idx < target_month["days_in_month"]:
                for h in target_month["habits"]:
                    if q in h["name"].lower():
                        h["days"][day_idx] = 1
                        logs.append(f"Marked habit '{h['name']}' done for Day {day_idx + 1}")
                        matched_any = True
            if target_month:
                for t in target_month.get("tasks_by_date", {}).get(today_str, []):
                    if q in t["title"].lower():
                        t["done"] = True
                        logs.append(f"Completed task '{t['title']}'")
                        matched_any = True

        if not matched_any:
            logs.append(f"No habit or today's task matched '{clause}'. Try 'add task: {clause}' or 'done: <habit>'")

    return data, logs

