# Project Constitution (`gemini.md`) — PyFlow Visual (UX-Learning Portal)

> **Status:** Approved Blueprint (Phase 1 Complete)

## 1. North Star & Scope
- **Dual Mode:**
  1. **Guided Curriculum:** Interactive visual lessons covering complex Python concepts (nested loops, conditional branching & short-circuiting, function call stacks & recursion, closures/LEGB scope, generators/iterators, mutable vs. immutable heap references).
  2. **Free-Form Sandbox:** Users can write, paste, or edit code mid-lesson and step through execution line-by-line.
- **Dual Runtime Architecture:**
  - **Primary (Client-Side):** Pyodide (WebAssembly Python) running in a Web Worker with `sys.settrace` for zero-backend, Vercel-ready execution.
  - **Optional (Local/Server Backend):** FastAPI + CPython `sys.settrace` endpoint emitting the exact same `ExecutionTrace` JSON contract.
- **Source of Truth:** Static repo lesson modules (`src/data/lessons.ts` / JSON) behind a clean `LessonRepository` interface so a database backend can be swapped in later.

---

## 2. Behavioral Rules & Invariants
1. **Dark Mode Default:** UI launches in dark mode (`slate-950` / `zinc-950` surface) with syntax-highlighted code, clear active-line / next-line indicators, and high-contrast state badges.
2. **Infinite Loop Protection (`MAX_STEPS`):** Tracer enforces a hard step limit (default `500` steps, configurable up to `1000`). If exceeded, execution halts cleanly and returns `truncated: true` with a clear UI warning—never freezing the browser.
3. **Mid-Lesson Code Editing:** Users can edit code directly in any lesson at any time. Changing code marks the lesson as `"modified"` and enables a **Reset Code** action to restore the original lesson snippet.
4. **Deterministic Replay:** Stepping forward, stepping backward, scrubbing the timeline, and auto-play all replay pre-recorded `TraceStep` snapshots without re-executing code.

---

## 3. JSON Data Schema (Contract)

### 3.1 `ExecutionTrace` (Tracer Output)
```json
{
  "status": "ok | error | truncated",
  "error": {
    "type": "string",
    "message": "string",
    "line": 1
  },
  "truncated": false,
  "maxSteps": 500,
  "totalSteps": 12,
  "steps": [
    {
      "stepIndex": 0,
      "line": 1,
      "nextLine": 2,
      "event": "line | call | return | exception",
      "funcName": "<module>",
      "explanation": "Plain-English summary of what happened on this step",
      "stdout": "",
      "callStack": [
        {
          "frameId": "f0",
          "funcName": "<module>",
          "line": 1,
          "locals": {
            "matrix": { "kind": "ref", "id": "obj_1" },
            "total": { "kind": "primitive", "type": "int", "repr": "0" }
          }
        }
      ],
      "heap": {
        "obj_1": {
          "id": "obj_1",
          "type": "list",
          "repr": "[[1, 2], [3, 4]]",
          "items": [
            { "kind": "ref", "id": "obj_2" },
            { "kind": "ref", "id": "obj_3" }
          ]
        }
      },
      "loopContext": [
        { "line": 4, "var": "row", "iteration": 1, "iterableRepr": "[[1, 2], [3, 4]]" }
      ]
    }
  ]
}
```

### 3.2 `LessonModule` (Curriculum Schema)
```json
{
  "id": "nested-loops-matrix",
  "title": "Nested Loops & 2D Traversal",
  "category": "Control Flow",
  "difficulty": "Intermediate",
  "description": "See how an outer loop pauses while the inner loop completes every iteration.",
  "starterCode": "matrix = [[1, 2], [3, 4]]\ntotal = 0\nfor r_idx, row in enumerate(matrix):\n    for c_idx, val in enumerate(row):\n        total += val\nprint(total)",
  "concepts": ["Nested Iteration", "Tuple Unpacking", "Accumulator State"],
  "checkpoints": [
    {
      "stepHint": "Watch how r_idx stays 0 while c_idx cycles 0 -> 1.",
      "focusPanel": "stack"
    }
  ]
}
```

---

## 4. Maintenance Log
- **2026-12-08:** Initial build completed under B.L.A.S.T. protocol.
  - Verified `tools/python_tracer.py` with 5 unit tests (`tools/test_tracer.py`).
  - Built React + TypeScript + Tailwind + Framer Motion frontend (`frontend/`) with Pyodide Web Worker and optional FastAPI backend (`backend/server.py`).
  - Verified `npm run build` (`tsc -b && vite build`) with zero errors.
  - Updated root `EXECUTION_STEPS.md`.
