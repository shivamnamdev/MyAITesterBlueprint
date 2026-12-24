# SOP 17 — Goal mindmap (step 1 of 3)

The Goals tab has two views of the same goals: **Cards** and **Mindmap**. Steps 2 (habits and tasks created from a goal) and 3 (finance numbers) are not part of this.

## Data (see gemini.md)
`goalmap = {title, nodes: [{id, parent, title}]}`; `parent` is `null` for an area. A goal may carry `node_id` (its branch; `""` or unknown = "not on the map yet") and `term` (`short` | `long` | `""`).

## API: `POST /api/goalmap` `{op, ...}` (logic in `tools/goalmap.py`)
- `template`: add the generic starter branches. Only when the map has no branches.
- `add` `{parent, title}` · `rename` `{id, title}` (`id: "root"` renames the centre) · `delete` `{id}`.
- `/api/goal/add` and `/api/goal/update` also take `node_id` and `term`; a goal placed on a branch takes its area's name as `area`.

## Editing a goal
Tap a goal on the map, or ✎ on its card: name, reward, deadline, status, term, branch and steps. `/api/goal/update` takes `rename_step_id` + `step_text`. A renamed goal's old title is tombstoned so Excel merge does not re-add it.

## Rules
- Deleting a branch removes its sub-branches, **never goals**: they become "not on the map yet".
- Names: 1 to 60 characters. At most 200 branches, 5 levels deep. Invalid input changes nothing.
- The starter map is generic. It holds no owner data and no goals.

## View (`web/goal_map.js`, `web/goal_map.css`)
- Wide pane: centre node, first half of the areas on the left, the rest on the right, curved links. Zoomed to fit (not below 70%), then scrolls.
- Narrow pane (under 860px): an indented list, areas folded until tapped.
- Branch names carry ＋ (tap to add); fold buttons are arrows. **+ New Goal** in this view asks for a branch.
- Folding is remembered per device (`localStorage`).
- Tap a branch: add a goal, add a sub-branch, rename, delete. Tap a goal: status, term, branch, steps ("how to achieve"), delete.
