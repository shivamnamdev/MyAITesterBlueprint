# SOP 20 — Yearly plan mindmap (Year tab)

The Year tab shows **one year at a time**. A row of year chips picks it. Each year has its own mindmap, drawn like the Goals mindmap but with a glowing centre, pill branches and ＋ buttons.

## Data (see gemini.md)
`yearplans = {"2027": {title (default "2027 Focus"), nodes: [{id, parent, title, goal_id?}]}}`. Separate from `goalmap` (the life plan) and from `vitals.years` (word and wheel, SOP 10). A node with `goal_id` is a **goal leaf**: it shows that goal's title, steps done and achieved tick, and cannot have children. Goals are the same goals as in the Goals tab.

## API: `POST /api/yearplan` `{year, op, ...}` (logic in `tools/yearplan.py`)
- `copy_life`: copy the top-level areas of the life plan (no goals). Only while the year has no branches.
- `add` `{parent, title}` or `{parent, goal_id}` · `rename` `{id, title}` (`id: "root"` renames the centre) · `delete` `{id}`.
- `/api/goal/add` also takes `plan_year` and `plan_parent`: it creates the goal (deadline defaults to Dec 31 of that year) and its leaf in one request. Nothing is saved if either part is invalid.
- Deleting a goal removes its leaves from every year plan. Deleting a branch never deletes goals.

## Rules
- Year 2000 to 2100. Names 1 to 60 characters. At most 200 nodes per year, 5 levels deep. A goal appears once per year. Invalid input changes nothing.
- The plan is created on first write. A year with a plan but no planner months still gets a chip.

## View (`web/year_plan.js`, `web/year_plan.css`)
- Balanced left/right tree computed in JS (no library). One colour only: the chosen theme's accent, for links, pills and the centre glow. Font: Anton, a tall condensed display face (self-hosted in `web/fonts/`, OFL): serious and poster-like; centre and area names are upper case.
- Centre circle is sized to the title: it grows until the longest word ("SHIVAM'S") fits on one line, never breaking inside a word; past a limit the lettering shrinks instead.
- Centre title: bold, all caps. Default is "<First name>'s 2027 Focus" when the signed-in Google name is known (cloud), else "2027 Focus"; locally (no sign-in) `/api/config` gives `user_name`, from `PLANNER_USER_NAME` or the computer account's full name, so the first name still shows; the name is never stored in code or data. Tap the centre to rename. Plans saved with the older defaults ("2027 Plan", "2027 Action Plan") show the new default.
- Tap a branch with children to fold or unfold it (remembered per device). ＋ adds a branch or a goal. ✎ renames or deletes. Tap a goal to edit it (the Goals editor).
- Wider than the pane: zoomed to fit (not below 60%), then scrolls. Animation is off under reduced motion.

## Bubbles view (default) and Tree view
- A **Bubbles / Tree** switch sits in the card header; the choice is remembered per device (`localStorage.nap_planview`, default `bubbles`). No data change: both views draw the same `yearplans` nodes.
- Bubbles: the centre circle (plan title) with the top-level areas as outlined circles around it, joined by dashed lines. Each shows a number badge, the name in capitals and a line under it: "Open to start" (no children), "N branches", "N goals", or for a goal leaf its steps ("3/5 steps", "Achieved") with a progress ring.
- Tap a circle with branches (or an empty one) to open it: it becomes the centre and its children spread around it. **‹ Back** goes up one level; tap the centre to rename or delete it; ＋ under the centre adds inside it. Tap a goal circle to edit the goal. ✎ on a circle renames or deletes it.
- Sizing follows the pane width (measured, not CSS breakpoints): circle diameter 88 to 132 px, the ring is an ellipse grown until no two circles touch and none touches the centre, and the centre circle shrinks on narrow panes. So phones, tablets and desktops all fit without sideways scrolling.
- Which area is open is kept in memory only; it resets when the year changes or the area is deleted.

- Fix: the server stores "<year> Focus" as the title on the first edit, so that exact text is also treated as a default (shows "<First name>'s <year> Focus"). Only a title the user typed that differs from the defaults is kept.
