# Task Plan — Blueprint App Launcher

## Phase 0: Initialization
- [x] Inspect `MyAITesterBlueprint` folders, `BLAST.md`, and `EXECUTION_STEPS.md`
- [x] Create `gemini.md`, `task_plan.md`, `findings.md`, `progress.md`

## Phase 1: Architecture (`architecture/`)
- [ ] Write `architecture/01_port_and_process_management.md`
- [ ] Write `architecture/02_tabbed_ui_and_color_system.md`

## Phase 2: Deterministic Tools (`tools/`) & Backend (`app.py`)
- [ ] Implement `tools/app_registry.py` with all folder-wise apps, conflict-free ports, and distinct Individual-Project colors
- [ ] Implement `tools/process_manager.py` with `setsid`/`killpg`, port probing, auto-free-port fallback, and log ring buffers
- [ ] Implement `app.py` (REST API + static frontend)

## Phase 3: Web UI (`templates/`, `static/`)
- [ ] Folder-wise Tabs: `All Apps`, `Main Projects`, `Individual Projects`, `CLI & Test Suites`
- [ ] Distinct color theming per app in `Individual-Projects`
- [ ] Start / Stop / Restart / Start All Web Apps / Stop All / Open URL / Live Log Drawer

## Phase 4: Verification & Documentation
- [ ] Create `start.sh` and `.venv`
- [ ] Test launching & stopping apps on assigned ports without conflict
- [ ] Update root `EXECUTION_STEPS.md`

