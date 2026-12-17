# Task Plan — PyFlow Visual (Python Visual Learning App)

## Phase 0: Initialization (Protocol 0)
- [x] Initialize `task_plan.md`, `findings.md`, `progress.md`, and `gemini.md`
- [x] Complete Phase 1 Discovery Questions with user
- [x] Define JSON Data Schema in `gemini.md`
- [x] Approve Blueprint

## Phase 1: B — Blueprint (Vision & Logic)
- [x] Dual-mode architecture (Guided Curriculum + Free-Form Sandbox)
- [x] Dual-runtime tracer contract (Pyodide Web Worker + optional FastAPI `sys.settrace` backend)
- [x] Dark-mode Explorable Explanation UI design + `MAX_STEPS` safety invariant

## Phase 2: L — Link (Connectivity & Core Tracer PoC)
- [x] Verify local `node`, `npm`, and `python3` toolchain
- [ ] Build & test deterministic Python tracer (`tools/python_tracer.py`) on nested loops, conditionals, recursion, and infinite-loop truncation

## Phase 3: A — Architect (3-Layer Build)
- [ ] Layer 1 (`architecture/`): SOPs for Python Tracer, Lesson Repository, and Stepper State Machine
- [ ] Layer 2 & 3 (`tools/` + `backend/` + `frontend/`):
  - Deterministic Python tracer module + optional FastAPI server (`backend/main.py`)
  - React + TypeScript + Tailwind + Framer Motion + Lucide app (`frontend/`) with Pyodide Web Worker tracer + Backend fallback toggle

## Phase 4: S — Stylize (Refinement & UI)
- [ ] Dark-mode split-pane layout:
  - Lesson Sidebar + Category Filter + Sandbox Mode toggle
  - Interactive Code Editor (editable mid-lesson, Reset button, active/next line highlighting, gutter execution markers)
  - Visual Execution Stage: Call Stack Frames, Heap Object Graph (lists/dicts/objects), Loop Iteration Tracker, Stdout Console, Plain-English Step Explainer
  - Timeline Scrubber & Playback Controls (`Play/Pause`, `Step Back`, `Step Forward`, `Reset`, `Speed`)

## Phase 5: T — Trigger (Deployment & Verification)
- [ ] Verify production build (`npm run build`) and tracer tests
- [ ] Update root `EXECUTION_STEPS.md` per workspace `AGENTS.md`
- [ ] Finalize Maintenance Log in `gemini.md`
