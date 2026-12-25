# SOP 14d — The app look (floating glass)

The whole portal has one look: floating glass panels, a sidebar and a blurred "room" behind them. It is not a dashboard choice. The only thing the user changes is the **colour palette** (🎨 → theme). The Today dashboard choice (SOP 14) changes the *layout* of Today inside this look; the default layout is Focus.

## Geometry (1100px and wider)
One fixed window, like the reference design: the page does not scroll, the main pane does. It keeps a side margin of 6% of the screen width (at least 34px, at most 130px) at both ends. The sidebar is hinged to the pane's left edge and folded 18°. On Today's Focus layout (1280px and wider) the right cards are hinged to its right edge and folded 18° the other way. Both use the same 1700px perspective with the origin on the hinge, so the edges meet exactly.

The right cards are `position: fixed`, so their ancestors must have no `transform`, `filter` or `backdrop-filter` while they are shown, and none of them may scroll: Safari clips a fixed panel inside a scrolling box, which left the right side empty. `glass.js` therefore wraps the rest of Today in `.sp-scroll` (the scroller) and moves the cards beside it at 1280px and wider, and back into the grid below that.

## Top bar (1100px and wider)
A floating browser-style bar centred above the window. `web/glass_dock.js`; hidden below 1100px.

| Control | Does |
|---|---|
| Sidebar | Collapses the sidebar to icons and back (`nap_side`). |
| Back, Forward | Walk the tabs visited since the page loaded. Disabled when there is nowhere to go. |
| Aa | View settings: palette, curve (Flat 0°, Curved 18°, Deep 26°; `nap_curve`), All settings. |
| Address | Shows `host/tab`. Click to search tasks, habits and goals already loaded (nothing is sent anywhere). |
| Reload | Fetches the planner data again. Refused while a save is still in flight. |
| Copy link | Copies this tab's address. The link carries no planner data. |
| + (N) | New task for a chosen day. The day's month must exist. |
| All tabs | Lists the tabs. ⌥1 to ⌥5 jump to them. |

The tab is kept in the address as `#today`, `#week`, `#year`, `#month`, `#goals`, so a reload or a copied link opens it.

**Tab order and names:** Today, Week, Month, Annual, Life. Annual is the old Year tab and Life is the old Goals tab; only the labels and order changed. The internal view ids (`year`, `goals`, `matrix`) and the address hashes above stay as they were, so old links and bookmarks keep working. Labels live in two places and must change together: `web/index.html` (order and text) and `VIEWS` in `web/glass_dock.js` (labels, and the ⌥1 to ⌥5 order).
Shortcuts are ignored while typing, while a dialog is open and on the sign-in screen.

The pane's native scrollbar is hidden. `glass.js` draws a thin one that shows while scrolling (and can be dragged), fades out about a second later, and stops 40px short of the top and bottom so it never crosses the rounded corners. Safari cannot reliably fade a native scrollbar, hence our own.

## Palettes
`nap_theme` = orange (default), pink, blue, green, light. Each sets the accent (`styles.css`) and the room colours (`--room-1..3` in `glass.css`). Blue has the warm neutral room of the reference design. A new palette needs both.

## Files
- `web/glass.css`: the look, scoped to `body.glass`. Loads after the dashboard stylesheet.
- `web/glass_dock.js`: the top bar. Uses the app's own `switchView`, `act`, `api` and `openDayDetail`.
- `web/glass.js`: tab badges (open tasks today, open weekly tasks this month) and the sidebar's Next up card. It wraps `renderAll` and reuses the existing top bar elements, so their handlers are untouched.

## Responsive and accessibility
- Below 1100px the sidebar turns back into the normal top bar and nothing is angled.
- `prefers-reduced-motion` removes the angles.
- A change to card markup, or a new card class, must be checked here in all five palettes.
