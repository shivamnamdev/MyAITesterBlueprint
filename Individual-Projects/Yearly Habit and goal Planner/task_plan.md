# Task Plan — Yearly Habit and Goal Planner Dashboard

> Protocol: B.L.A.S.T. (Blueprint, Link, Architect, Stylize, Trigger) & A.N.T. 3-Layer Architecture.

## Phase 0: Initialization (Protocol 0)
- [x] Read `BLAST.md` and inspect `Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx`
- [x] Initialize `task_plan.md`, `findings.md`, `progress.md`, `gemini.md`
- [x] **HALT GATE:** Discovery Questions answered, Data Schema defined in `gemini.md`, Blueprint approved

## Phase 1: B - Blueprint (Vision & Logic)
- [x] Ask 5 Discovery Questions and record answers
- [x] Define JSON Data Schema (Input/Output shapes) in `gemini.md`
- [x] Approve Blueprint

## Phase 2: L - Link (Connectivity)
- [x] Verify local Python 3 environment and zero-dependency `.xlsx` parsing
- [x] Build `tools/parse_workbook.py` handshake script to parse `Shivam_ Habit & Tasks Tracker Spreadsheet (Version 1.0).xlsx` -> `data/planner_data.json`

## Phase 3: A - Architect (The 3-Layer Build)
- [x] **Layer 1 (`architecture/`)**: Write technical SOPs (`01_excel_ingestion.md`, `02_dashboard_server.md`)
- [x] **Layer 2 (Navigation)**: Route between SOPs and deterministic tools
- [x] **Layer 3 (`tools/`)**: Build `tools/parse_workbook.py` and `tools/server.py` (REST API + static file server + atomic JSON persistence)

## Phase 4: S - Stylize (Refinement & UI)
- [x] Build aggressive-theme interactive SPA in `web/` (`index.html`, `styles.css`, `app.js`)
- [x] Include Yearly Command Center, Monthly Habit & Task Arena, Goals & Areas of Life War Room, and Optional Sync/Export modal

## Phase 5: T - Trigger (Deployment & Documentation)
### 5a. Local (done)
- [x] Provide one-command launcher (`start.sh` / `python3 tools/server.py`)
- [x] Register in the Blueprint App Launcher (port 5204)
- [x] Update `EXECUTION_STEPS.md` in `MyAITesterBlueprint` root per repo policy
- [x] Keep the Maintenance Log in `gemini.md` current

### 5b. Cloud: Vercel (NOT STARTED, waiting on credentials)
Decision (2026-12-18): deploy to **Vercel**. Credentials will be supplied in `.env` (gitignored; never committed, never printed).
- [ ] Receive `.env` (expected: a Vercel token, plus project/team ids if needed) and verify it with a read-only call
- [ ] Decide the persistence store (see `findings.md` section 8). The local JSON file cannot be the store on Vercel
- [ ] Decide access control. The data is personal and a Vercel URL is public by default
- [ ] Define the runtime shape (static `web/` + API functions) in an SOP **before** any code (SOP 08; SOP 07 is the Month view)
- [ ] Deploy a preview, verify it with the same click tests used locally, then promote
- [ ] Add the deploy steps to `EXECUTION_STEPS.md` and a Maintenance Log entry in `gemini.md`

## Phase 6: Iteration after launch (2026-12-17 and 2026-12-18)
- [x] Flow & Gamification: command bar, energy, side quests, PWA (SOP 03)
- [x] Excel weekly and monthly views
- [x] Today view rebuilt as a bento dashboard on real data (SOP 04)
- [x] Start-new-month for months not in the workbook (SOP 05)
- [x] Overwrite protection: `parse_workbook.py` refuses; `/api/sync/excel` merge-only
- [x] Remove everything addable, with tombstones so Excel merge cannot resurrect it (SOP 06)
- [x] Visible errors for failed requests
- [x] Constitution, SOP 02 and project memory brought up to date
- [x] `unittest` suites in `tests/` (57 tests)

## Open items
- [ ] Record the original Phase 1 Discovery answers (they were not saved in `findings.md`)
- [x] Excel-origin rows filed under the wrong month: fixed in the parser (dates by header position) and repaired on Excel merge (SOP 01); Sept text dates now read
- [ ] Merge the two energy stores (`gemini.md` schema notes)
- [ ] 5b: Vercel
