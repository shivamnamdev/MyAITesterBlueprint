# SOP 13 — Bring your own device: ingest health numbers into Today

## Goal
Let a phone, watch or any script push daily numbers (steps, sleep, active minutes, resting heart rate, HRV, weight, mindful minutes) into the planner, and show them on the Today dashboard. Phase 0 is device-agnostic: anything that can send an HTTPS request works (iOS Shortcut, Android automation, a script over Garmin/Fitbit/Oura exports). Native apps and widgets come later.

## Principles
1. **Device data never overwrites what you typed.** It is stored in `vitals.days[date].device`. Today shows your manual value if there is one, otherwise the device value with a "from device" badge.
2. **A device never holds your login.** It gets its own revocable token. Leaking a phone shortcut must not expose the Google session or any read access.
3. **The token can only write numbers.** `/api/ingest` returns no planner data.

## Tokens
- Created from Today → "Connect a device" (needs your normal sign-in). Up to 5 per user, each with a label.
- Format `nap_` + `secrets.token_urlsafe(32)`. Shown **once**. Only the SHA-256 is stored, outside the planner document (see `gemini.md`).
- Revoking a token makes it fail immediately (`401`).

## Endpoints
| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/devices` | session | list tokens (id, label, created; never the secret) |
| POST | `/api/devices/create` `{label}` | session | returns `{token, id, label}` once |
| POST | `/api/devices/revoke` `{id}` | session | revoke |
| POST | `/api/ingest` | `Authorization: Bearer nap_…` | write metrics |

### `POST /api/ingest`
```json
{"date": "2026-12-22", "source": "apple-health", "metrics": {"steps": 8421, "sleep_h": 7.2, "move_min": 34}}
```
- `date` optional (default today); must be a real date, no later than tomorrow (the server clock is UTC, phones can be a day ahead), no older than 14 days. Clients should always send their own local date.
- `source` optional, ≤ 30 chars of `a-z 0-9 - _` (default `device`).
- `metrics`: any of `steps 0–200000 int`, `sleep_h 0–24`, `move_min 0–1440 int`, `active_kcal 0–20000 int`, `resting_hr 20–250 int`, `hrv_ms 1–500`, `weight_kg 20–400`, `mindful_min 0–1440 int`. Booleans, NaN, strings and out-of-range numbers are rejected.
- Unknown keys are ignored and listed in `ignored`. Nothing valid → `400`.
- Body larger than 8 KB → `413`. Missing/unknown/revoked token → `401` (same message for all three).
- Merge: new values replace the same metric for that date; other metrics stay. `updated_at` and `source` are set.
- Response: `{"ok": true, "date": "...", "applied": {...}, "ignored": [...]}`.

## Today dashboard
- Sleep and Move cards fall back to `device.sleep_h` / `device.move_min`.
- New **Device** card: steps, resting HR, HRV, active kcal, weight (only metrics present), source and "updated … ago", and a **Connect a device** button opening the token modal (list, create, revoke, copy-paste recipe for an iOS Shortcut and `curl`).

## Phase 1 (visibility and safety)
- **Rate limit:** each key may push at most **60 times per hour** (fixed UTC hour windows). The 61st gets `429` with `Retry-After` (seconds to the next hour) and nothing is written. The counter is a small per-key record (`habit-planner:devrate:<sha256>` → `{"w": hour number, "n": count}`); it is a soft limit (read then write, not atomic) meant to stop a runaway automation, not an attacker.
- **Last used:** every accepted push stamps `last_used` (ISO time) on the key's registry row, at most once a minute. `GET /api/devices` returns it per key (`null` = never used). The modal shows "last used … ago" or "never used".
- **Stale warning:** the Device card looks at the newest `device.updated_at` across all days. If the newest sync is older than **36 hours**, the card shows "Last synced N d ago. Check the automation on your phone." Nothing is shown to people who never connected a device.
- **Year day popup:** a day's device numbers appear in the Summary tiles (Steps, Resting HR, only when present) and as a "From your device" block in Detail (every metric present and the source). Sleep and Movement use the device value when nothing was typed, the same rule as Today. The comparison table gains Steps and Resting HR rows. `DayLogic.dayFacts` returns `steps, restingHr, hrv, activeKcal, weightKg, mindful, deviceSource, sleepFromDevice, moveFromDevice`.
- **Recipes:** the modal also explains Android (HTTP Shortcuts or Tasker) next to the iPhone Shortcut.

## Not in scope (later phases)
Capacitor app with HealthKit/Health Connect, widgets, cloud wearable APIs (Fitbit/Garmin/Oura OAuth).
