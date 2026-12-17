# SOP 01: Python Execution Tracer Engine

## Goal
Deterministically capture line-by-line Python execution snapshots (`ExecutionTrace`) for both in-browser Pyodide and optional local FastAPI CPython execution.

## Inputs
- `code: string` — Raw Python source code
- `maxSteps: number` — Hard cap on recorded trace steps (default `500`, max `2000`)

## Rules & Edge Cases
1. **Virtual Filename (`<user_code>`):** Only trace frames whose `f_code.co_filename == "<user_code>"` so standard library internals (e.g. `print` internals or `json`) do not pollute the learner's view.
2. **Step Limit Guard:** Before appending a step, if `len(steps) >= maxSteps`, raise `StepLimitExceeded` to immediately abort infinite loops (`while True:`) and return `status: "truncated"`.
3. **Heap Deduplication:** Track Python `id(val)` in `_HeapSerializer` so shared mutable references (e.g. `b = a` where `a` is a `list`) point to the exact same `obj_N` in `heap`.
4. **Syntax & Runtime Errors:** Catch `SyntaxError` during `compile()` and runtime exceptions during `exec()`, returning `status: "error"` with `error: { type, message, line }` while preserving any steps already captured before the crash.

