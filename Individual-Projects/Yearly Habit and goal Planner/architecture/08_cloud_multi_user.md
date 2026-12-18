# SOP 08 — Cloud deployment (Vercel) with multi-user login (Supabase)

Status: **built, not deployed** (2026-12-18). Decisions are the user's: Supabase for login and storage, new users start with an empty planner plus the Start-a-month flow, the owner's workbook data is imported into the owner's account only.

## Goals and non-goals
- Many people sign in, each sees and edits **only their own** planner. Nobody can read another user's data, including by guessing ids or calling the API directly.
- The local single-user app (`./start.sh`, `data/planner_data.json`, Excel merge) keeps working exactly as today. Cloud mode is selected by environment, never by a code fork.
- Not in scope for v1: sharing a planner between users, teams, admin views, Google login (added after email/password works), billing.

## Architecture
```
browser (web/ static)  --Bearer <Supabase access token>-->  Vercel Python function api/index.py
                                                              |  verifies the token, takes user id from it
                                                              |  load doc -> apply existing logic -> save doc
                                                              v
                                                        Supabase Postgres  (row-level security)
```
- **Static front end:** `web/` is served as static files. `vercel.json` rewrites `/api/*` to the function.
- **One JSON document per user.** The document has exactly the shape in `gemini.md` section 3, so `command_parser`, `month_manager`, tombstones and every existing endpoint run unchanged. Only load and save change.
- **Store interface.** `tools/store.py` defines `load()` and `save(doc)` (the store remembers the version it loaded; a save from a stale version raises `StoreConflict`). `FileStore` wraps today's JSON file (local mode, no login). `SupabaseStore(user_jwt)` reads and writes the user's row. `server.py` stops reading `DATA_FILE` directly and asks the store for the request.

## Data (Supabase)
The planner can share a Supabase project that other apps already use: it adds **one dedicated table**, `public.habit_planner_docs`, and nothing else (`sql/01_habit_planner_docs.sql`). Things to know when the project is shared:
- Sign-ups are project-wide. Anyone who signs up here is also a user of that project, and anyone with an account on another app in it can sign in here (and see only their own, empty planner). Check that no other table in the project has a policy that lets *any* `authenticated` user read or write (for example `using (true)` or no policy with RLS off), or new sign-ups here would gain access to it. Auth settings (email confirmation, site URL, email templates, rate limits) are also shared.
- The table has RLS on, `anon` has no rights on it, and every policy is `user_id = auth.uid()`.
```sql
create table habit_planner_docs (
  user_id    uuid primary key references auth.users on delete cascade,
  data       jsonb not null,
  version    integer not null default 1,
  updated_at timestamptz not null default now()
);
alter table habit_planner_docs enable row level security;
create policy "own row select" on habit_planner_docs for select using (user_id = auth.uid());
create policy "own row insert" on habit_planner_docs for insert with check (user_id = auth.uid());
create policy "own row update" on habit_planner_docs for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own row delete" on habit_planner_docs for delete using (user_id = auth.uid());
```
- The function calls PostgREST **with the user's own access token**, so the database enforces isolation even if application code has a bug. The `service_role` key is never used by the function and is never shipped to the browser.
- `user_id` always comes from the verified token (`sub`), never from the request body or URL.
- **Optimistic concurrency:** `update ... where user_id = :me and version = :expected`; zero rows updated means 409 and the client reloads. Replaces the in-process lock, which does not exist across serverless instances.

## Auth
- Email and password through Supabase Auth REST (`/auth/v1/signup`, `/token?grant_type=password`, `/token?grant_type=refresh_token`, `/logout`). No SDK needed.
- `web/auth.js`: login / sign-up screen, keeps `access_token` and `refresh_token` in `localStorage`, refreshes before expiry, and shows the login screen on any 401. `api()` in `app.js` adds `Authorization: Bearer`.
- `GET /api/config` returns `{ cloud: true, supabase_url, supabase_anon_key }`. The anon key is public by design; isolation comes from RLS. In local mode it returns `{ cloud: false }` and no login screen is shown.
- The function validates the token on **every** request by asking Supabase (`GET /auth/v1/user` with the bearer token and the anon key). Supabase checks signature, expiry and revocation, and returns the user id; the function never parses or trusts the token itself, so it needs no JWT secret and works with either Supabase key type. The answer is cached in memory for at most 30 s per token. Missing or invalid tokens get 401 before any data is read.
- Email confirmation: on at launch (Supabase default). Password minimum 8 characters.

## New user
- First `load()` for a user with no row creates `{ meta, months: [], goals: [], side_quests: <defaults>, vitals: {}, deleted: {...} }` and inserts it. **It never calls `parse_workbook`** (today's `load_data` does when the file is missing; that path stays local-only).
- `month_manager.start_month` currently needs an earlier month to copy from. Change: when `months` is empty, create the month with **no habits** and let the user add them (`+ Add Habit`). This is the only change to `month_manager`; update SOP 05 and its tests with it.
- The Today page already shows the "Start <month>" banner when the current month is missing; with an empty planner it is the first thing a new user sees.

## Cloud-mode differences
- No Excel: `/api/sync/excel` returns 404 and the "Merge New Items from Excel" button is hidden. The workbook is never deployed; `.xlsx` stays out of the repo and the function bundle.
- `/api/health` stays public and returns no user data.
- Responses are `Cache-Control: no-store`. The service worker must not cache `/api/*`.
- CORS: same origin only; no `Access-Control-Allow-Origin: *`.

## Importing the owner's data
`tools/import_user_data.py` (one-off, run locally): signs in as the owner with email and password from `.env`, reads `data/planner_data.json`, and uploads it into the owner's own row through the same API. It uses the owner's token, not the service key. Refuses if the account already has months. The data file is never committed.

## Secrets and config
| Name | Where | Notes |
|---|---|---|
| `VERCEL_TOKEN` | local `.env` only | used by the deploy command, never printed or committed |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | Vercel env + local `.env` | public values |
| `PLANNER_MODE=cloud` | Vercel env | switches the server from the local file to Supabase with login |
| `PLANNER_IMPORT_EMAIL`, `PLANNER_IMPORT_PASSWORD` | local `.env` only | for the one-off import |
`.env` and `.vercel/` are gitignored. Nothing secret is logged.

## Tests (before anything is deployed)
1. Unit: `FileStore` and an in-memory fake store pass the same contract tests (load, save, version conflict).
2. API with the fake store, two users: A's token cannot read, write or delete B's data; missing, expired, forged and wrong-signature tokens get 401; a body field `user_id` is ignored.
3. New user starts empty and never triggers `parse_workbook`; `start_month` on an empty planner makes a habit-less month.
4. Concurrency: two saves from the same version, the second gets 409.
5. Preview deployment: two real test accounts, repeat the isolation checks over HTTP, then click-test sign-up, sign-in, add habit, toggle, sign-out, and "signed-out user sees only the login screen".
6. Existing 68 tests still pass in local mode.

## Rollout
Create the Supabase project and run the SQL (needs the user's Supabase access) -> build behind `cloud` mode -> preview deploy and test -> import the owner's data -> promote to production -> share the vercel.app link. Add the deploy commands to `EXECUTION_STEPS.md`.

## Open risks
- Free-tier limits and cold starts (Python function plus a network call per request); acceptable for personal use, revisit if slow.
- One JSON document per user is simple and matches today's code, but rewrites the whole document on each change. Fine at this size (a year of data is well under 1 MB); move to tables only if it grows.
- A shared public link means anyone can sign up. Optionally restrict sign-ups (invite list or email domain) if the user wants a closed group.
