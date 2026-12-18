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

### 5b. Cloud: Vercel + multi-user Google sign-in (BUILT, not deployed; SOP 08)
Decisions (2026-12-18): deploy to **Vercel**; **Sign in with Google**; storage in **Upstash Redis** added through Vercel (one compressed JSON document per user). Supabase was dropped: its accounts are shared by every app in a project and the user does not want planner sign-ups to join their other apps. Secrets live in gitignored `.env` and Vercel env; never committed, never printed.
- [x] Decisions made, SOP `architecture/08_cloud_multi_user.md`
- [x] `tools/store.py` (FileStore, UpstashStore with atomic create and compare-and-set save), `tools/session.py` (Google ID-token check, signed session tokens), `server.py` cloud mode, `web/auth.js`, empty-planner Start month, `api/index.py`, `vercel.json`, `.vercelignore`, `tools/import_user_data.py`
- [x] Tests against fakes of Google and Upstash: tokens, Google checks, two-user isolation, conflicts, outages, import; browser run with a stubbed Google button
- [x] Credentials supplied (Google client id, Upstash, `VERCEL_TOKEN`); `SESSION_SECRET` generated. [ ] Sign-up policy still open (default: anyone with a Google account)
- [x] Deployed 2026-12-18 to https://habit-planner-amber.vercel.app (Vercel project `habit-planner`, first deploy went to production). Live checks with minted sessions: 401 for bad tokens, empty planner from real Upstash, two-user isolation, Excel sync 404, data files not served
- [ ] Add the site URL to the Google OAuth client's authorised JavaScript origins; test real Google sign-in with two accounts
- [ ] Owner signs in once, then `python3 tools/import_user_data.py <email>`; promote to production
- [ ] Add the deploy commands to `EXECUTION_STEPS.md`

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
