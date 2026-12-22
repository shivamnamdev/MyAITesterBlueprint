#!/usr/bin/env python3
"""Fictional planner data for the tutorial video (SOP 09). Nothing here is real; the output is deterministic.

    python3 tools/tutorial/sample_data.py out.json
"""

from __future__ import annotations

import calendar
import json
import random
import sys
from pathlib import Path

TODAY = "2026-12-18"
HABITS = [("Morning walk", 26), ("Read 20 pages", 20), ("Drink 2 litres of water", 30), ("Meditate 10 minutes", 24),
          ("Plan the day", 30), ("No sugar", 22), ("Stretch", 20), ("Write in journal", 15)]
RATE = {"Morning walk": .85, "Read 20 pages": .7, "Drink 2 litres of water": .95, "Meditate 10 minutes": .6,
        "Plan the day": .9, "No sugar": .5, "Stretch": .4, "Write in journal": .25}
DAILY = ["Reply to emails", "Team standup", "Grocery shopping", "Call the dentist", "Pay electricity bill", "Gym session",
         "Water the plants", "Book train tickets", "Backup photos", "Clean the desk", "Prepare slides", "Call Mum"]
WEEKLY = ["Plan next week", "Meal prep", "Laundry", "Review budget", "Deep clean kitchen", "Call a friend"]
MONTHLY = ["Renew gym membership", "Book a health check", "Review insurance", "Sort the paperwork", "Plan holiday",
           "Declutter wardrobe", "Update the CV", "Back up laptop"]


def month(year: int, mo: int, today_day: int | None, rnd: random.Random) -> dict:
    mid, days = f"{year}-{mo:02d}", calendar.monthrange(year, mo)[1]
    upto = today_day if today_day else days
    habits = []
    for i, (name, goal) in enumerate(HABITS, 1):
        ticks = [1 if d < upto and rnd.random() < RATE[name] else 0 for d in range(days)]
        habits.append({"id": f"{mid}-h{i}", "index": i, "name": name, "goal": min(goal, days), "days": ticks})
    tbd = {}
    for d in range(1, days + 1):
        titles = rnd.sample(DAILY, rnd.choice([0, 1, 2, 2, 3]))
        key = f"{mid}-{d:02d}"
        if key == TODAY:
            titles = ["9:00 Team standup", "11:30 Write the report", "13:00 Gym session", "18:30 Call Mum", "Buy birthday gift"]
        if titles:
            tbd[key] = [{"id": f"{key}-t{j}", "title": t, "done": (d < upto and rnd.random() < .7) or (key == TODAY and j == 0)}
                        for j, t in enumerate(titles, 1)]
    weekly = {f"WEEK {w}": [{"id": f"{mid}-wt{w}{j}", "title": t, "done": w * 7 <= upto and rnd.random() < .7}
                            for j, t in enumerate(rnd.sample(WEEKLY, 2), 1)] for w in range(1, 6)}
    weekly["OTHERS"] = []
    monthly = [{"id": f"{mid}-mt{i}", "title": t, "done": rnd.random() < (.8 if not today_day else .4)} for i, t in enumerate(MONTHLY, 1)]
    return {"id": mid, "sheet_name": f"{calendar.month_abbr[mo]} {year} Habit Tracker", "label": f"{calendar.month_abbr[mo]} {year}",
            "year": year, "month": mo, "days_in_month": days, "habits": habits, "tasks_by_date": tbd,
            "weekly_tasks": weekly, "monthly_tasks": monthly, "notes": ""}


def build() -> dict:
    rnd = random.Random(2026)
    months = [month(2026, 10, None, rnd), month(2026, 11, None, rnd), month(2026, 12, 18, rnd)]
    # Last December, so the day popup has an earlier year to compare with. Its own generator keeps the 2026 data unchanged.
    last = month(2025, 12, None, random.Random(2025))
    for h in last["habits"]:
        h["days"] = [t if i % 3 else 0 for i, t in enumerate(h["days"])]  # a quieter year
    last["tasks_by_date"]["2025-12-18"] = [{"id": "2025-12-18-t1", "title": "Reply to emails", "done": True},
                                           {"id": "2025-12-18-t2", "title": "Grocery shopping", "done": False},
                                           {"id": "2025-12-18-t3", "title": "Call Mum", "done": True}]
    months.insert(0, last)
    vitals_days = {}
    moods, energies = ["Okay", "Good", "Great", "Good", "Low", "Good"], ["Steady", "High", "Steady", "Full", "Low", "Steady"]
    for d in range(1, 19):
        vitals_days[f"2026-12-{d:02d}"] = {"water": rnd.randint(4, 8), "sleep": rnd.randint(6, 8), "move": rnd.choice([0, 20, 30, 45]),
                                           "reading": rnd.randint(0, 25), "mood": rnd.choice(moods), "energy": rnd.choice(energies),
                                           "one_line": "A calm, steady day." if d % 3 == 0 else ""}
    for d in range(10, 25):
        vitals_days[f"2025-12-{d:02d}"] = {"water": 3 + d % 3, "sleep": 6, "move": 10 * (d % 3), "reading": d % 8, "mood": "Okay", "energy": "Steady", "one_line": ""}
    vitals_days["2025-12-18"].update({"water": 3, "sleep": 6, "move": 10, "reading": 4, "mood": "Okay", "energy": "Low",
                                      "one_line": "A slow day, but I showed up.",
                                      "top3": [{"text": "Send the report", "done": False}, {"text": "Short walk", "done": True}]})
    vitals_days[TODAY].update({"water": 5, "sleep": 7, "move": 30, "reading": 15, "mood": "Good", "energy": "Steady",
                               "one_line": "", "top3": [{"text": "Finish the report", "done": False}, {"text": "Go for a run", "done": True},
                                                          {"text": "Call Mum", "done": False}]})
    goals = [
        {"id": "g1", "title": "Run a half marathon", "area": "❤️ Health & Wellness", "reward": "New running shoes", "status": "○ In Progress",
         "deadline": "2027-03-31", "steps": [{"id": "g1-s1", "text": "Run 5 km without stopping", "done": True},
                                              {"id": "g1-s2", "text": "Run 10 km", "done": True}, {"id": "g1-s3", "text": "Follow a 12-week plan", "done": False},
                                              {"id": "g1-s4", "text": "Register for the race", "done": False}]},
        {"id": "g2", "title": "Save for a holiday", "area": "💰 Finances", "reward": "A week by the sea", "status": "○ In Progress",
         "deadline": "2027-06-30", "steps": [{"id": "g2-s1", "text": "Open a savings pot", "done": True},
                                              {"id": "g2-s2", "text": "Save 500 a month", "done": False}, {"id": "g2-s3", "text": "Book the trip", "done": False}]},
        {"id": "g3", "title": "Learn conversational Spanish", "area": "📈 Personal Growth", "reward": "A weekend in Madrid", "status": "○ In Progress",
         "deadline": "2027-09-30", "steps": [{"id": "g3-s1", "text": "Finish the beginner course", "done": False},
                                              {"id": "g3-s2", "text": "Weekly chat with a tutor", "done": False}]},
    ]
    from command_parser import DEFAULT_SIDE_QUESTS  # noqa: E402
    quests = [dict(q, completed_dates=list(q["completed_dates"])) for q in DEFAULT_SIDE_QUESTS]
    return {"meta": {"version": "1.0", "source_file": "", "last_synced_at": None, "last_updated_at": "2026-12-18T08:00:00+00:00"},
            "areas_of_life": ["💰 Finances", "💼 Career", "📈 Personal Growth", "❤️ Health & Wellness", "👯\u200d♀️ Relationships"],
            "months": months, "goals": goals, "energy_logs": {}, "side_quests": quests,
            "vitals": {"years": {"2025": {"word": "BEGIN", "tagline": "Start where you are.", "life_wheel": {"Body": 5, "Mind": 5, "Work": 7, "Money": 4, "Family": 7, "Love": 6, "Fun": 4, "Growth": 5}}},
                       "days": vitals_days, "book": "Atomic Habits", "word_of_year": "FOCUS", "word_tagline": "Small steps, every day.",
                       "life_wheel": {"Body": 7, "Mind": 6, "Work": 8, "Money": 5, "Family": 8, "Love": 7, "Fun": 6, "Growth": 7}}}


if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
    Path(sys.argv[1]).write_text(json.dumps(build(), ensure_ascii=False, indent=1), encoding="utf-8")
