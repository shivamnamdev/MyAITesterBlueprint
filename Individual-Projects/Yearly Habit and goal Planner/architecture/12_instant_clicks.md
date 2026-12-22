# SOP 12 — Instant clicks (optimistic toggles) with background saves

## Why
On the cloud app every click waited for a network round trip, a database load, a database save and a full redraw. Toggling a habit or task should feel instant.

## Behaviour
- A **toggle** click changes the data in the browser and redraws immediately. The save then runs in the background.
- Toggles covered: habit day, task, weekly task, monthly task, side quest, goal step, goal status.
- Everything else (adds, deletes, vitals, commands, month start) keeps the old behaviour: wait for the server, then redraw.
- **Saves run one at a time, in click order.** The server rejects a save when its version moved ("changed in another tab"), so overlapping requests are forbidden. `api()` queues every non-GET request behind the previous one.
- When the queue drains the browser takes the last server response as the truth. It redraws only if the content differs from what is on screen (the `meta` block is ignored).
- **If any save fails**: show the error, reload `/api/data` and redraw, so the screen never keeps a change the server refused.

## Code
- `web/optimistic.js`: pure `Optimistic.apply(data, path, body)` mutates `data` exactly like the matching server handler and returns `true`; unknown paths or bodies return `false` (caller falls back to the old slow path). Tested by `tests/optimistic.test.js`.
- Parity: `tests/test_optimistic_parity.py` runs every covered path through the real server and through `Optimistic.apply` and asserts identical data. **Change a toggle handler in `server.py` and its twin in `optimistic.js` together.**
- `web/app.js`: `act(path, body)`, the serial queue in `api()`, `settle()`.
- `web/today.js`: `post()` goes through `act()`.

## Not in scope
Optimistic vitals (water, mood, top 3), adds and deletes. They need the server's clamping and id generation.
