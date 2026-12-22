# SOP 14b — Bring your own dashboard

A user can replace the built-in Today dashboards with one HTML file of their own (hand-written or made by an AI). It is the third dashboard id, `custom`, next to `classic` and `focus` (SOP 14).

## Storage
`vitals.prefs.custom_dashboard = {"name": "...", "html": "<!doctype html>..."}` and `vitals.prefs.dashboard = "custom"`. Written only by `POST /api/vitals {"prefs": {...}}` and validated in `tools/dashboard_prefs.py`: `html` max 100 KB (the whole planner is one document in the cloud store), name max 60 chars, unknown dashboard ids rejected (400, nothing written). `custom_dashboard: null` removes it; if it was selected the choice falls back to `classic`. The choice is also copied to `localStorage.nap_dash` for first paint; the account value wins on load (`web/dash_sync.js`).

## Security model (do not weaken)
The HTML is untrusted. `web/today_custom.js` shows it in `<iframe sandbox="allow-scripts" srcdoc=...>`:
- **No `allow-same-origin`**: the page has an opaque origin. It cannot read this app's DOM, cookies, `localStorage` or session token, and cannot call `/api/*`.
- **CSP meta first in the document**: `default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'`. No network, no external images, fonts or scripts. Everything must be inline.
- No popups, no top navigation, no forms (sandbox flags omitted).
- The only channel is `postMessage`. The host ignores messages whose `source` is not its own iframe, throttles to 10 actions per second, and applies the allow-list below. The server still validates every write as usual.
Checked in Chrome with a hostile page: `parent.document`, `document.cookie`, `localStorage`, `top.location`, `window.open`, `fetch` (same-origin and external) and external images are all blocked, and malformed actions change nothing.

## Message contract (version 1)
Dashboard → host: `{nap:1, type:"ready"}` once loaded; `{nap:1, type:"action", action, payload}`.
Host → dashboard: `{nap:1, type:"snapshot", data}` after `ready`, after load, and after every change.

`data` (numbers and titles only, no tokens, no other days' notes):
```json
{"v":1,"date":"2026-12-22","name":"Maya","theme":{"accent":"#ff5a1f","light":false},
 "score":{"done":6,"total":38,"percent":16},
 "habits":[{"id":"h1","name":"Make the bed","done":true,"streak":3}],
 "tasks":[{"id":"t1","title":"Standup 9am","done":true}],
 "quests":[{"id":"q1","title":"10-Minute Walk","xp":25,"done":false}],
 "vitals":{"water":5,"sleep":7.5,"move":20,"reading":8,"mood":"Good","energy":"Steady"},
 "sleep_7d":[{"date":"2026-12-16","hours":6.5}],
 "device":{"steps":8421}}
```
`vitals.sleep` and `.move` already include device values when nothing was typed (SOP 13). `mood` and `energy` are null until set.

Allowed actions (anything else is ignored):
| action | payload | does |
|---|---|---|
| `toggle_task` | `{id}` | `/api/task/toggle` for today |
| `toggle_habit` | `{id}` | `/api/habit/toggle` for today |
| `toggle_quest` | `{id}` | `/api/quest/toggle` for today |
| `add_task` | `{title}` (≤ 200 chars) | `/api/task/add` for today |
| `set_vital` | `{key, value}` key `water 0–12`, `sleep 0–16`, `move 0–600`, `reading 0–2000` (numbers, clamped); `mood`: Rough/Low/Okay/Good/Great; `energy`: Empty/Low/Steady/High/Full | `/api/vitals` for today |

## Files
`web/today_custom.js` (host and bridge), `web/today_custom.css`, `web/dash_sync.js` (account sync, upload/remove modal, "Bring your own" row in the 🎨 menu), `web/dash.css`, `web/dashboard_starter.html` (working example, downloadable from the modal).

## Rules
- Changing the snapshot or allow-list means updating this table, the starter file and the AI prompt in `dash_sync.js` together.
- Shared behaviour (SOP 14): a custom dashboard has its own copy of the "effective value" and streak logic in `today_custom.js`; keep it in step with the other dashboards.
