# SOP 14 — Today dashboards (pick a layout, like a theme)

The Today tab can be shown in more than one **dashboard**. The choice is per browser (`localStorage` key `nap_dash`), like the colour theme, and is changed from the 🎨 menu under "Today dashboard".

| id | Name | Files | Notes |
|---|---|---|---|
| `classic` (default) | Classic | `web/today_classic.js`, `web/today_classic.css` | The original flat grid of cards. |
| `focus` | Focus | `web/today.js`, `web/today.css` | Greeting header, tile strip, sleep chart, streaks ranking, score gauge, right rail (SOP 04 Layout). |

## How it works
- `index.html` holds ONE set of Today cards (shared ids such as `todayWater`, `todaySleep`). A tiny inline script in `<head>` and another at the end of `<body>` read `nap_dash` and write the matching `<link>` and `<script>`. Anything other than `focus` loads Classic.
- Both dashboards fill the same cards and share the vitals, device (SOP 13) and instant-click (SOP 12) code paths, so data is identical whichever is chosen.
- `today_classic.js` first moves the cards out of the Focus wrappers (`.t-main`, `.t-rail`, `.t-more`) into the original flat `.t-grid` order and removes the two Focus-only cards (`todayTiles`, `todayScore`). The Focus dashboard does not touch the DOM.
- Switching saves the choice and reloads the page (the two dashboards are separate scripts; only one runs at a time).

## Rules
- A new dashboard = a new JS + CSS pair, an entry in the table above and in `DASHBOARDS` in `web/app.js`. It must use the existing card ids and the `/api/*` endpoints; no schema change.
- A change to shared behaviour (vitals, quests, device values) must be made in every dashboard file, then both are checked in a browser.
