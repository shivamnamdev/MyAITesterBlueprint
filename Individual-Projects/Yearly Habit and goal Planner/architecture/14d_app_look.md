# SOP 14d — The app look (floating glass)

The whole portal has one look: floating glass panels, a sidebar and a blurred "room" behind them. It is not a dashboard choice. The only thing the user changes is the **colour palette** (🎨 → theme). The Today dashboard choice (SOP 14) changes the *layout* of Today inside this look; the default layout is Focus.

## Geometry (1100px and wider)
One fixed window, like the reference design: the page does not scroll, the main pane does. The sidebar is hinged to the pane's left edge and folded 18°. On Today's Focus layout (1280px and wider) the right cards are hinged to its right edge and folded 18° the other way. Both use the same 1700px perspective with the origin on the hinge, so the edges meet exactly.

The right cards are `position: fixed` inside the pane, so the pane and its ancestors must have no `transform`, `filter` or `backdrop-filter` while they are shown.

## Palettes
`nap_theme` = orange (default), pink, blue, green, light. Each sets the accent (`styles.css`) and the room colours (`--room-1..3` in `glass.css`). Blue has the warm neutral room of the reference design. A new palette needs both.

## Files
- `web/glass.css`: the look, scoped to `body.glass`. Loads after the dashboard stylesheet.
- `web/glass.js`: tab badges (open tasks today, open weekly tasks this month) and the sidebar's Next up card. It wraps `renderAll` and reuses the existing top bar elements, so their handlers are untouched.

## Responsive and accessibility
- Below 1100px the sidebar turns back into the normal top bar and nothing is angled.
- `prefers-reduced-motion` removes the angles.
- A change to card markup, or a new card class, must be checked here in all five palettes.
