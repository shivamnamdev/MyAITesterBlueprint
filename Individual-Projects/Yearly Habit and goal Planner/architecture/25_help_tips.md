# SOP 25: Hover help tips

**Goal:** a short explanation appears when the pointer rests on any workable thing, so features are discoverable without a manual.

## Pattern (the usual tooltip behaviour)
- Appears after the pointer rests on the target for 1.2 s, or 0.5 s after keyboard focus (focus-visible only).
- `role="tooltip"`, linked to the target with `aria-describedby`.
- Stays while the pointer moves onto the tip (hoverable), hides on leave, blur, `Esc`, scroll, click or drag (dismissible).
- The target's native `title` is removed while a tip is armed and restored after, so there are never two tooltips.
- Touch screens and `(hover: none)` devices get none (no hover on touch).
- Off switch: Appearance menu, "Show a short help tip..." (`localStorage.nap_help = "off"`).

## Where the text lives
`web/help_map.js`: a list of `{sel, title, text}`. The pointed element is tried first, then each parent, so the most specific rule wins. Text is one plain sentence, 140 characters at most, no dashes. Adding a feature means adding a line here.
`web/help.js` shows the tip. `tests/help_map.test.js` checks length, uniqueness and that every id and class named still exists in the app.

## Drag and drop (SOP 07 addition)
Month calendar tasks are draggable onto another day: `POST /api/task/move {month_id, date, task_id, to_date}`; the destination must be a real day in the same month; done state is kept; the old `date|title` is buried so Excel merge does not bring it back.
