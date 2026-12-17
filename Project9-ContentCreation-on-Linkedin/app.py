"""Layer 2 Navigation & API: FastAPI Backend + APScheduler for LinkedIn AI Content Studio."""

from __future__ import annotations

import os
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.interval import IntervalTrigger
from fastapi import FastAPI, Header, HTTPException, Query
from fastapi.responses import FileResponse, HTMLResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

PROJECT_ROOT = Path(__file__).resolve().parent
TOOLS_DIR = PROJECT_ROOT / "tools"
STATIC_DIR = PROJECT_ROOT / "static"
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

from content_generator import generate_draft  # noqa: E402
from cron_runner import run_cron_cycle  # noqa: E402
from db import (  # noqa: E402
    MEDIA_DIR,
    compute_next_schedule_slot,
    create_content_item,
    delete_content_item,
    get_content_item,
    get_settings,
    init_db,
    list_content_items,
    update_content_item,
    update_settings,
)
from linkedin_publisher import publish_item  # noqa: E402
from media_generator import generate_media_for_item  # noqa: E402
from trend_fetcher import discover_trends  # noqa: E402
from verify_env import load_env_file  # noqa: E402

load_env_file(PROJECT_ROOT / ".env")
scheduler = BackgroundScheduler()


def _configure_scheduler() -> None:
    cfg = get_settings()
    tz = ZoneInfo(cfg.get("timezone", "Asia/Kolkata"))
    cadence = max(1, int(cfg.get("cadence_days", 2)))
    hour, minute = (int(x) for x in cfg.get("daily_run_time", "09:00").split(":"))

    if scheduler.get_job("linkedin_cadence_job"):
        scheduler.remove_job("linkedin_cadence_job")

    # Check every hour if any scheduled/approved posts are due, and run full cycle at configured time
    scheduler.add_job(
        run_cron_cycle,
        trigger=IntervalTrigger(hours=1, timezone=tz),
        id="linkedin_cadence_job",
        replace_existing=True,
    )
    # Also log configured cadence for visibility
    _ = (cadence, hour, minute)


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    STATIC_DIR.mkdir(parents=True, exist_ok=True)
    _configure_scheduler()
    scheduler.start()
    try:
        yield
    finally:
        scheduler.shutdown(wait=False)


app = FastAPI(title="LinkedIn AI Content Studio", version="1.0.0", lifespan=lifespan)
STATIC_DIR.mkdir(parents=True, exist_ok=True)
MEDIA_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
app.mount("/media", StaticFiles(directory=str(MEDIA_DIR)), name="media")


class CreatePostRequest(BaseModel):
    topic: str = "Manual LinkedIn Post"
    post_text: str
    hashtags: list[str] = Field(default_factory=list)
    format: str = "text"
    tone: str = "practical"
    pillar: str = "architecture_breakdown"
    captions_text: str = ""
    media_prompt: str = ""
    scheduled_for: str | None = None
    action: str = "schedule"  # "draft" | "schedule" | "post_now"
    generate_media: bool = False


class UpdatePostRequest(BaseModel):
    topic: str | None = None
    post_text: str | None = None
    hashtags: list[str] | None = None
    format: str | None = None
    tone: str | None = None
    pillar: str | None = None
    captions_text: str | None = None
    scheduled_for: str | None = None
    status: str | None = None
    media: dict[str, Any] | None = None


class GeneratePostRequest(BaseModel):
    format: str | None = None
    tone: str | None = None
    pillar: str | None = None
    custom_topic: str | None = None
    generate_media: bool = True


class UploadMediaRequest(BaseModel):
    filename: str
    data_base64: str


class SettingsPatchRequest(BaseModel):
    profile_context: str | None = None
    generation_prompt: str | None = None
    daily_run_time: str | None = None
    cadence_days: int | None = None
    timezone: str | None = None
    default_format: str | None = None
    llm_provider: str | None = None
    text_model: str | None = None
    image_provider: str | None = None
    image_model: str | None = None
    elevenlabs_image_model: str | None = None
    comfyui_url: str | None = None
    comfyui_checkpoint: str | None = None
    groq_model: str | None = None
    auto_generate_drafts: bool | None = None


@app.get("/", response_class=HTMLResponse)
def dashboard_home():
    index_path = STATIC_DIR / "index.html"
    if not index_path.exists():
        return HTMLResponse("<h1>Dashboard UI not built yet.</h1>")
    return FileResponse(index_path)


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "linkedin-ai-content-studio"}


@app.get("/api/posts")
def api_list_posts(status: str | None = Query(default=None)):
    return {"items": list_content_items(status=status)}


@app.post("/api/posts")
def api_create_post(req: CreatePostRequest):
    if not req.post_text.strip():
        raise HTTPException(status_code=400, detail="post_text cannot be empty")
    cfg = get_settings()
    sched = req.scheduled_for or compute_next_schedule_slot(cfg)
    status = "pending_approval" if req.action == "draft" else "scheduled"

    item = create_content_item({
        "scheduled_for": sched,
        "status": status,
        "source": "manual_paste",
        "format": req.format,
        "tone": req.tone,
        "pillar": req.pillar,
        "topic": req.topic.strip() or "Manual LinkedIn Post",
        "trend_source": {"title": "Manual / Pasted", "url": "", "source_name": "Manual"},
        "post_text": req.post_text.strip(),
        "hashtags": req.hashtags,
        "captions_text": req.captions_text.strip(),
        "media": {
            "type": "none" if req.format == "text" else req.format,
            "local_path": "",
            "prompt_used": req.media_prompt.strip() or req.topic.strip(),
            "model_used": "",
        },
    })

    if req.generate_media and req.format in ("image", "video"):
        item = generate_media_for_item(item["id"])

    if req.action == "post_now":
        item = publish_item(item["id"], force_on_demand=True)

    return {"item": item}


@app.put("/api/posts/{item_id}")
def api_update_post(item_id: str, req: UpdatePostRequest):
    patch = req.model_dump(exclude_none=True)
    updated = update_content_item(item_id, patch)
    if not updated:
        raise HTTPException(status_code=404, detail="Post not found")
    return {"item": updated}


@app.delete("/api/posts/{item_id}")
def api_delete_post(item_id: str):
    existing = get_content_item(item_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Post not found")
    local_path = existing.get("media", {}).get("local_path", "")
    if local_path and Path(local_path).exists():
        try:
            Path(local_path).unlink()
        except OSError:
            pass
    delete_content_item(item_id)
    return {"deleted": True, "id": item_id}


@app.post("/api/posts/generate")
def api_generate_post(req: GeneratePostRequest):
    try:
        item = generate_draft(
            post_format=req.format,
            tone=req.tone,
            pillar=req.pillar,
            custom_topic=req.custom_topic,
        )
        if req.generate_media and item.get("format") in ("image", "video"):
            try:
                item = generate_media_for_item(item["id"])
            except Exception as media_exc:
                item = update_content_item(
                    item["id"],
                    {"linkedin_response": {"post_urn": None, "error_message": f"Media note: {media_exc}"}},
                ) or item
        return {"item": item}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/posts/{item_id}/generate-media")
def api_generate_media(item_id: str):
    try:
        item = generate_media_for_item(item_id)
        return {"item": item}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/posts/{item_id}/upload-media")
def api_upload_media(item_id: str, req: UploadMediaRequest):
    import base64
    existing = get_content_item(item_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Post not found")

    raw_b64 = req.data_base64.split(",", 1)[-1]
    file_bytes = base64.b64decode(raw_b64)
    ext = Path(req.filename).suffix.lower() or ".png"
    media_type = "video" if ext in (".mp4", ".mov", ".webm") else "image"

    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    out_path = MEDIA_DIR / f"{item_id}{ext}"
    out_path.write_bytes(file_bytes)

    updated = update_content_item(
        item_id,
        {
            "format": media_type,
            "media": {
                "type": media_type,
                "local_path": str(out_path),
                "url_path": f"/media/{item_id}{ext}",
                "prompt_used": existing.get("media", {}).get("prompt_used", ""),
                "model_used": "manual-upload",
            },
        },
    )
    return {"item": updated}


@app.post("/api/posts/{item_id}/approve")
def api_approve_post(item_id: str):
    existing = get_content_item(item_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Post not found")
    sched = existing.get("scheduled_for") or compute_next_schedule_slot()
    updated = update_content_item(item_id, {"status": "scheduled", "scheduled_for": sched})
    return {"item": updated}


@app.post("/api/posts/{item_id}/reject")
def api_reject_post(item_id: str):
    updated = update_content_item(item_id, {"status": "rejected"})
    if not updated:
        raise HTTPException(status_code=404, detail="Post not found")
    return {"item": updated}


@app.post("/api/posts/{item_id}/publish-now")
def api_publish_now(item_id: str):
    try:
        item = publish_item(item_id, force_on_demand=True)
        return {"item": item}
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.post("/api/posts/{item_id}/retry")
def api_retry_post(item_id: str):
    try:
        item = publish_item(item_id, force_on_demand=True)
        return {"item": item}
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))


@app.get("/api/trends")
def api_trends():
    return {"trends": discover_trends(limit=8)}


@app.get("/api/settings")
def api_get_settings():
    return {"settings": get_settings()}


@app.put("/api/settings")
def api_update_settings(req: SettingsPatchRequest):
    updated = update_settings(req.model_dump(exclude_none=True))
    _configure_scheduler()
    return {"settings": updated}


@app.post("/api/cron/run")
def api_cron_run(x_cron_secret: str | None = Header(default=None)):
    expected = os.getenv("CRON_SECRET", "").strip()
    if expected and expected != "change-me-to-a-random-secret" and x_cron_secret != expected:
        raise HTTPException(status_code=401, detail="Invalid X-Cron-Secret")
    return run_cron_cycle()


@app.post("/api/dashboard/run-cron")
def api_dashboard_run_cron():
    return run_cron_cycle()

