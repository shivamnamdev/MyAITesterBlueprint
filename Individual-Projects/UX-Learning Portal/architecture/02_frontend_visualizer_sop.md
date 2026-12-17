# SOP 02: Explorable Explanation Frontend & Stepper

## Goal
Present a dark-mode, split-pane visual learning interface inspired by modern Explorable Explanations (`Protocol Explorer`, `Well-Structured Queries`, `AI Atlas`).

## Layout & State Machine
1. **Left Sidebar:** Curriculum browser grouped by category (`Control Flow`, `Functions & Stack`, `Advanced Python`) + **Free-Form Sandbox** mode.
2. **Center-Left (Code Studio):**
   - Editable code surface (users can edit code mid-lesson; shows a `Modified` badge + `Reset` button).
   - Active-line highlight (emerald/amber) + Next-line indicator + gutter step badges.
   - Runtime toggle (`Pyodide Browser` vs `Local Python API`) + `Run & Trace` button.
3. **Center-Right (Visual Execution Stage):**
   - **Plain-English Step Explainer** banner at top.
   - **Call Stack Frames** (animated with Framer Motion as frames push/pop).
   - **Heap & References** (visual cards for lists, dicts, sets, objects, and shared reference badges).
   - **Stdout Console** & **Error / Truncation Alerts**.
4. **Bottom Playback Bar:**
   - `Reset`, `Step Back`, `Play / Pause`, `Step Forward`, `End`, Speed selector (`0.5x`, `1x`, `2x`, `4x`), and interactive timeline scrubber.

