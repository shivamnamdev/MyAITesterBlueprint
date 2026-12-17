# SOP 05: Scheduler, Cron & Dashboard (`tools/cron_runner.py`, `app.py`)

## Goal
Provide a cloud-ready, alternate-day 09:00 AM automation loop plus a full-CRUD Dashboard with Manual Paste & Post Now.

## Alternate-Day 09:00 AM Cadence
- Configurable in Settings (`cadence_days: 2`, `daily_run_time: "09:00"`, `timezone: "Asia/Kolkata"`).
- When `/api/cron/run` (or `tools/cron_runner.py`) fires at 09:00 AM:
  1. **Publish Due Posts:** Find all items with `status in ("approved", "scheduled")` and `scheduled_for <= now`, and publish them via `linkedin_publisher.py`.
  2. **Alternate-Day Draft Generation:** If `auto_generate_drafts` is enabled and no `pending_approval` or `scheduled` draft exists for the upcoming slot, generate the next draft (`status = "pending_approval"`) and assign `scheduled_for` to the next alternate-day 09:00 AM slot so the user can review/approve it beforehand.

## Dashboard & CRUD Capabilities
- **Content to be posted:** Lists `pending_approval`, `approved`, and `scheduled` items with Edit, Approve, Reject, Schedule, Post Now, and Delete actions.
- **Posted content:** Complete archive of all `posted` items with timestamps, LinkedIn URNs, and Reuse/Duplicate action.
- **Failed content:** Lists `failed` items with full error details, Edit, and one-click Retry.
- **Schedule:** Calendar/timeline view of upcoming slots + quick reschedule.
- **Paste / Create Post:** Paste custom text (or upload/attach media prompt), choose **Save for Next Schedule** or **Post Now** on demand.
- **Settings:** Configure profile context, Master Prompt, LLM provider (`gemini` | `groq`), models, default format, cadence days, and run time.

