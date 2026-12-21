# SOP 08 — Cloud deployment (Vercel) with multi-user Google sign-in

Status: **being rebuilt** (2026-12-18). First design used Supabase Auth; replaced because Supabase accounts are shared by every app in a project, and the user does not want planner sign-ups to become users of their other apps. Decisions (the user's): **Sign in with Google** and **separate storage on Vercel (Upstash Redis)**. Supabase is not used at all.

## Goals and non-goals
- Many people sign in with Google; each sees and edits **only their own** planner. Nobody can read another user's data by guessing ids or calling the API directly.
- The local single-user app (`./start.sh`, `data/planner_data.json`, Excel merge) is unchanged. Cloud mode is selected by environment (`PLANNER_MODE=cloud`), never by a code fork.
- Out of scope for v1: sharing planners, admin views, other login providers, password accounts, email.

## Architecture
```
browser (web/ static) -- Google button --> Google  (returns a signed ID token)
browser --POST /api/auth/google {credential}--> function: asks Google to validate it, checks audience,
                                                 returns OUR session token (signed, 7 days)
browser --Bearer <session token>--> function api/index.py: verifies signature + expiry locally,
                                    user id = token's `sub`  ->  load / save  ->  Upstash Redis
```
- **Static front end:** `web/` is static; `vercel.json` rewrites `/api/*` to the function.
- **One JSON document per user**, exactly the shape in `gemini.md` section 3, so every existing endpoint, `command_parser`, `month_manager` and the tombstones run unchanged. Only load and save change.
- **Store interface** (`tools/store.py`): `load()` and `save(doc)`. `FileStore` = today's JSON file (local). `UpstashStore(user_id)` = the cloud. A save from a stale version raises `StoreConflict`.

## Sign-in
1. The page loads Google Identity Services and shows the Google button (`web/auth.js`). `GET /api/config` supplies `{cloud: true, google_client_id}`; in local mode it returns `{cloud: false}` and no login is shown.
2. Google returns an ID token to the page, which posts it to `POST /api/auth/google`.
3. The server validates it by asking Google (`oauth2.googleapis.com/tokeninfo`), then requires: `aud` equals `GOOGLE_CLIENT_ID`, `iss` is `accounts.google.com` or `https://accounts.google.com`, not expired, `email_verified` true, a `sub` present. Any failure is 401.
4. Optional closed group: if `ALLOWED_EMAILS` (comma list) is set, any other email gets 403 "not invited". Unset = anyone with a Google account.
5. The server returns a **session token** `v1.<payload>.<signature>`: payload `{sub, email, name, exp}` (`name` = the Google first name, optional, used only for the greeting; 7 days), signature HMAC-SHA256 with `SESSION_SECRET` (at least 32 characters; the server refuses to run in cloud mode without it). The user id is `g-<sub>`.
6. Every other API call must carry `Authorization: Bearer <session token>`. The server verifies signature (constant-time compare) and expiry itself, with no network call. Missing, malformed, tampered or expired -> 401 `{auth: "required"}` before any data is read. The user id comes **only** from the verified token, never from the body or URL.
7. Sign-out deletes the token in the browser. Tokens are stateless, so one cannot be revoked before it expires; that is why they last 7 days. Changing `SESSION_SECRET` signs everyone out.
8. On each sign-in the server also stores `habit-planner:email:<email> -> user id` so the owner's data can be imported by email (below).

## Data (Upstash Redis)
- Key `habit-planner:v1:<user id>` is a hash with `v` (integer version) and `d` (the document: JSON, zlib-compressed, base64; about 70 KB for a year of data versus 560 KB raw, under Upstash's request size limit).
- Access is Upstash's REST API with the read-write token, **server side only**. The token never reaches the browser.
- **Create** and **save** are atomic Lua scripts: create only if the key does not exist; save only if `v` equals the version that was loaded (then `v + 1`). Zero means conflict -> 409. This replaces the in-process lock, which does not exist across serverless instances.
- Because isolation now lives in this code rather than in the database, the key is built in exactly one place (`UpstashStore`) from the verified user id, and tests prove user B cannot reach user A's key through any endpoint.
- This is a separate database from the user's Supabase project; nothing here can reach their other apps.

## New user
- First `load()` creates `{ meta, areas_of_life, months: [], goals: [], side_quests: <defaults>, vitals: {days: {}} }` and never calls `parse_workbook` (SOP 05: Start month on an empty planner makes a habit-less month).

## Cloud-mode differences
- No Excel: `/api/sync/excel` is 404 and the merge button is hidden. The workbook is never deployed.
- `/api/health` and `/api/config` are public and hold no user data. Responses are `Cache-Control: no-store`. Same-origin only (no CORS headers).

## Importing the owner's data
`tools/import_user_data.py` (one-off, local): the owner signs in once on the deployed site (creating their empty planner), then runs `python3 tools/import_user_data.py you@gmail.com`. It looks the user up by the email index, refuses if that planner already has data (habits, tasks, goals or vitals; empty months do not count), and writes `data/planner_data.json` into it using the Upstash credentials from `.env`. The data file is never committed.

## Secrets and config
| Name | Where | Notes |
|---|---|---|
| `PLANNER_MODE=cloud` | set by `api/index.py` | switches to the multi-user app |
| `GOOGLE_CLIENT_ID` | Vercel env + `.env` | public value; from Google Cloud Console (OAuth client, type Web) |
| `SESSION_SECRET` | Vercel env + `.env` | 32+ random characters, server only |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Vercel env + `.env` | also accepted as `KV_REST_API_URL` / `KV_REST_API_TOKEN` (the names the Vercel integration sets) |
| `ALLOWED_EMAILS` | Vercel env | optional invite list |
| `VERCEL_TOKEN` | local `.env` only | used to deploy |
`.env` and `.vercel/` are gitignored. Nothing secret is logged or returned.

## Tests (against fakes of Google and Upstash, before any deploy)
1. Session tokens: valid, tampered payload, tampered signature, expired, wrong secret, malformed, no secret configured.
2. Google check: wrong audience, wrong issuer, expired, unverified email, missing sub, allowlist.
3. API with two users: every data endpoint 401 without a valid token; A's and B's planners are separate; a `user_id` in a body is ignored; the keys used in Redis only ever contain the caller's id.
4. New user is empty and never parses the workbook; Start month works on an empty planner.
5. Concurrency: stale save -> 409, nothing overwritten. Upstash outage -> 503.
6. Import by email: right user only, refuses a planner that has data.
7. Local mode unchanged (existing tests). Browser run with a stubbed Google button: login screen, sign-in, empty planner, second user sees nothing of the first, expired token returns to login.
8. After deploy: the same checks with two real Google accounts. Real Google sign-in can only be tested then.

## Rollout
Google OAuth client + Upstash database (via Vercel) -> deploy a preview -> two-account check -> owner signs in and imports data -> production -> share the link. Add the deploy commands to `EXECUTION_STEPS.md`.

## Open risks
- Stateless sessions cannot be revoked early (mitigated by 7 days and the secret rotation).
- No rate limiting on sign-in beyond Vercel's own; Google validates the token, so brute force is not possible, but a flood costs function time.
- Anyone with a Google account can sign up unless `ALLOWED_EMAILS` is set.
