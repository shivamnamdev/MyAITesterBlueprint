"""Layer 3 Tool: Alternate-day 09:00 AM Cron Runner."""

from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

from content_generator import generate_draft
from db import get_settings, list_content_items
from linkedin_publisher import publish_item
from media_generator import generate_media_for_item


def run_cron_cycle() -> dict:
    """1) Publish due approved/scheduled posts. 2) Generate next draft if needed."""
    cfg = get_settings()
    tz = ZoneInfo(cfg.get("timezone", "Asia/Kolkata"))
    now = datetime.now(tz)

    published_ids: list[str] = []
    failed_ids: list[str] = []

    for item in list_content_items():
        if item["status"] in ("approved", "scheduled"):
            sched = item.get("scheduled_for")
            due = True
            if sched:
                try:
                    due = datetime.fromisoformat(sched).astimezone(tz) <= now
                except ValueError:
                    due = True
            if due:
                res = publish_item(item["id"])
                if res["status"] == "posted":
                    published_ids.append(item["id"])
                else:
                    failed_ids.append(item["id"])

    generated_id: str | None = None
    if cfg.get("auto_generate_drafts", True):
        pending_or_sched = [
            i for i in list_content_items()
            if i["status"] in ("pending_approval", "approved", "scheduled")
        ]
        if not pending_or_sched:
            draft = generate_draft()
            generated_id = draft["id"]
            if draft.get("format") in ("image", "video"):
                try:
                    generate_media_for_item(draft["id"])
                except Exception:
                    pass

    return {
        "ran_at": now.isoformat(timespec="seconds"),
        "published_ids": published_ids,
        "failed_ids": failed_ids,
        "generated_draft_id": generated_id,
    }


if __name__ == "__main__":
    import json
    print(json.dumps(run_cron_cycle(), indent=2))

