# Project Constitution (`gemini.md`) — Yearly Habit and Goal Planner

> **Status:** APPROVED (Phase 1 Complete)

## 1. Architectural Invariants
- Follow **B.L.A.S.T.** & **A.N.T.** 3-layer architecture:
  - `architecture/` — Technical SOPs (updated before code changes).
  - `tools/` — Deterministic, atomic Python scripts (zero external dependencies required: Python 3 stdlib `zipfile`, `xml.etree.ElementTree`, `json`, `http.server`).
  - `data/` — Local persistent JSON store (`data/planner_data.json`) seeded from `Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx`.
  - `web/` — Interactive multi-page/multi-view SPA dashboard (`index.html`, `styles.css`, `app.js`).
- **Source-of-Truth Rule:** The original `.xlsx` file is **read-only** and must NEVER be modified or overwritten. Initial seed comes from `.xlsx`; all interactive edits persist locally to `data/planner_data.json` with atomic file writes. Optional "Sync / Re-import from Excel" merges from `.xlsx` on user trigger (there is no reset).
- **No Guessed Logic:** All percentages, streaks, top-10 consistent habits, weekly/monthly task completion rates, and goal progress are computed deterministically from raw completion arrays.

## 2. Behavioral Rules (Aggressive Goal-Driven UX)
- **Theme ("Aggressive Push"):** Dark obsidian/carbon surfaces (`#0A0C10`, `#12151C`, `#191D26`) paired with high-urgency electric crimson (`#FF3B30`), amber/gold (`#FF9F0A`), and neon emerald (`#00E676`) for achieved targets.
- **Multi-View Navigation + Toggles:**
  - **Yearly Command Center:** Year/Range toggle (`All (Dec 2025 – Dec 2026)` vs `2026 Only`), monthly habit & task trend charts, 365-day activity heatmap, Top 10 Most Consistent Habits leaderboard, and Goal Momentum summary.
  - **Monthly Habit & Task Arena:** Month selector (`Dec 2025` through `Dec 2026`), interactive 31-day habit grid (click any cell to toggle `0`/`1`, live streak & progress recalculation), Daily Percentage Progress bar chart, and Weekly/Daily Tasks interactive checklist with week filter (`ALL`, `Week 1`..`Week 5`) and ability to add new tasks or habits.
  - **Goals & Areas of Life War Room:** 5 Areas of Life (`Finances`, `Career`, `Personal Growth`, `Health & Wellness`, `Relationships`), interactive Goal Cards with status cycling (`✕ Not Started` → `○ In Progress` → `✓ Achieved`), deadline countdowns, reward badges, checkable 8-step action checklists, and ability to add new goals.
- **Tempting Visual Feedback:** Progress rings, streak fire badges, "Gap to Target" urgency callouts, and instant chart updates on every click.

## 3. JSON Data Schema (`data/planner_data.json`)
```json
{
  "meta": {
    "version": "1.0",
    "source_file": "Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx",
    "last_synced_at": "ISO-8601 timestamp",
    "last_updated_at": "ISO-8601 timestamp"
  },
  "months": [
    {
      "id": "2026-01",
      "sheet_name": "Jan 2026 Habit Tracker",
      "label": "Jan 2026",
      "year": 2026,
      "month": 1,
      "days_in_month": 31,
      "habits": [
        {
          "id": "h-1",
          "index": 1,
          "name": "Wake up at 6:30 AM - 7:30 AM",
          "goal": 31,
          "days": [0, 1, 0, "... (length = days_in_month)"]
        }
      ],
      "tasks_by_date": {
        "2026-01-01": [
          { "id": "t-1", "title": "Wake up at 6:30 am", "done": true }
        ]
      }
    }
  ],
  "goals": [
    {
      "id": "g-1",
      "title": "PAY OFF CREDIT CARD DEBT",
      "area": "💰 Finances",
      "reward": "Go on a weekend getaway",
      "status": "○ In Progress",
      "deadline": "2025-01-01",
      "steps": [
        { "id": "s-1", "text": "Emergency Fund Upto 3 Lakh", "done": false }
      ]
    }
  ],
  "areas_of_life": [
    "💰 Finances",
    "💼 Career",
    "📈 Personal Growth",
    "❤️ Health & Wellness",
    "👯‍♀️ Relationships"
  ],
  "vitals": {
    "book": "Atomic Habits",
    "word_of_year": "STEADY",
    "word_tagline": "Small things, done every day.",
    "life_wheel": { "Body": 6 },
    "days": {
      "2026-12-17": {
        "water": 5, "sleep": 7.5, "move": 20, "reading": 10,
        "mood": "Good", "energy": "Steady", "one_line": "",
        "top3": [{ "id": "p-1", "title": "Call the bank", "done": false }]
      }
    }
  },
  "deleted": {
    "habits": ["2026-12|Make the bed"],
    "tasks": ["2026-12-17|Pay at all ends"],
    "goals": ["PAY OFF CREDIT CARD DEBT"]
  },
  "energy_logs": {
    "2026-12-17": "beast"
  },
  "side_quests": [
    {
      "id": "q-1",
      "title": "12-Min Mobility / Kettlebell Blitz",
      "xp": 25,
      "kind": "daily",
      "completed_dates": []
    }
  ]
}
```

## 4. Maintenance Log
- `2026-12-16`: Initialized constitution during Protocol 0.
- `2026-12-16`: Finalized JSON Data Schema and Behavioral Rules after Phase 1 Discovery.
- `2026-12-17`: Added Flow & Gamification extensions (`energy_logs`, `side_quests`, conversational command bar, task rollover, medals, PWA).
- `2026-12-17`: Rebuilt Today view (`web/today.js`, `web/today.css`, SOP 04); documented `vitals` schema incl. new `vitals.book`. Today view and command bar are pinned to the local current month.
- `2026-12-17`: Added new-month creation (SOP 05). Months may now exist that are not in the workbook; they use the same month schema.
- `2026-12-18`: Added removal of every addable item (SOP 06). Deleting an Excel-origin habit, daily task or goal records a tombstone in `deleted` so Merge from Excel does not re-add it.