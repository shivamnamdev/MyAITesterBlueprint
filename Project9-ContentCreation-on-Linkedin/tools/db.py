"""Layer 3 Tool: Deterministic SQLite persistence, CRUD, and scheduling helpers."""

from __future__ import annotations

import json
import os
import sqlite3
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = PROJECT_ROOT / "data"
MEDIA_DIR = PROJECT_ROOT / ".tmp" / "media"

DEFAULT_MASTER_PROMPT = """You are ghostwriting a high-engagement LinkedIn post for Shivam Namdev (System Architecture & Automation Lead, Agentic AI builder, Founder of Shivam Academy).

CONTEXT:
- Industry Trend / Signal: {trend_title} ({trend_source}) — {trend_summary}
- Topic Pillar: {pillar} (Architecture Breakdown OR Career Insight)
- Target Tone: {tone} (one of: "practical" | "storytelling" | "technical-yet-accessible")
- Format: {format} ("text" | "image" | "video")

RULES:
1. Focus on Artificial Intelligence and its practical application in solving real-world engineering or business problems.
2. Open with a strong, authentic 1-2 line HOOK that stops the scroll — NO clickbait, no "You won't believe...", no empty hype.
3. Keep paragraphs short (1-3 lines) with clean spacing for mobile readability.
4. Include concrete architectural insight, trade-off, or actionable career takeaway.
5. End with a thoughtful question to spark comments from engineers and tech leaders.
6. Add 3-5 relevant hashtags.
7. If format is "image" or "video", also generate:
   - media_prompt: A crisp, professional visual prompt (clean minimal architecture diagram or editorial tech visual, no cluttered text).
   - captions_text: Clean, punchy on-screen captions/subtitles optimized for silent viewing.

Return ONLY valid JSON with keys:
"topic", "post_text", "hashtags" (array of strings), "media_prompt", "captions_text"."""

DEFAULT_SETTINGS: dict[str, Any] = {
    "profile_context": (
        "Shivam Namdev — System Architecture & Automation Lead | Lead QA & Platform Architect | "
        "Creator of MyAITesterBlueprint | Founder of Shivam Academy. "
        "Expertise: Python, Pytest, Selenium, Playwright, Agentic AI, LLMs, DevOps."
    ),
    "generation_prompt": DEFAULT_MASTER_PROMPT,
    "daily_run_time": "09:00",
    "cadence_days": 2,
    "timezone": "Asia/Kolkata",
    "default_format": "text",
    "tone_rotation": ["practical", "storytelling", "technical-yet-accessible"],
    "last_tone_index": -1,
    "last_pillar": "career_insight",
    "llm_provider": "gemini",
    "text_model": "gemini-3-flash-preview",
    "image_provider": "elevenlabs",
    "image_model": "gemini-nano-banana-2.1",
    "elevenlabs_image_model": "gpt-image-2",
    "comfyui_url": "http://127.0.0.1:8189",
    "comfyui_checkpoint": "",
    "groq_model": "openai/gpt-oss-120b",
    "auto_generate_drafts": True,
}


def get_db_path() -> Path:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    raw = os.getenv("DATABASE_URL", "").strip()
    if raw.startswith("sqlite:///"):
        rel = raw.replace("sqlite:///", "", 1)
        p = Path(rel)
        return p if p.is_absolute() else PROJECT_ROOT / p
    return DATA_DIR / "linkedin_content.db"


def get_conn() -> sqlite3.Connection:
    conn = sqlite3.connect(get_db_path())
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    with get_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS content_items (
                id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                scheduled_for TEXT,
                posted_at TEXT,
                status TEXT NOT NULL,
                source TEXT NOT NULL,
                format TEXT NOT NULL,
                tone TEXT NOT NULL,
                pillar TEXT NOT NULL,
                topic TEXT NOT NULL,
                trend_source_json TEXT NOT NULL,
                post_text TEXT NOT NULL,
                hashtags_json TEXT NOT NULL,
                captions_text TEXT NOT NULL,
                media_json TEXT NOT NULL,
                linkedin_response_json TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS settings (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                data_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            )
            """
        )
        existing = conn.execute("SELECT id FROM settings WHERE id = 1").fetchone()
        if not existing:
            now = now_iso(DEFAULT_SETTINGS["timezone"])
            conn.execute(
                "INSERT INTO settings (id, data_json, updated_at) VALUES (1, ?, ?)",
                (json.dumps(DEFAULT_SETTINGS), now),
            )
        conn.commit()


def now_iso(tz_name: str = "Asia/Kolkata") -> str:
    return datetime.now(ZoneInfo(tz_name)).isoformat(timespec="seconds")


def get_settings() -> dict[str, Any]:
    init_db()
    with get_conn() as conn:
        row = conn.execute("SELECT data_json FROM settings WHERE id = 1").fetchone()
    merged = dict(DEFAULT_SETTINGS)
    if row:
        merged.update(json.loads(row["data_json"]))
    return merged


def update_settings(patch: dict[str, Any]) -> dict[str, Any]:
    current = get_settings()
    current.update({k: v for k, v in patch.items() if v is not None})
    tz_name = current.get("timezone", "Asia/Kolkata")
    with get_conn() as conn:
        conn.execute(
            "UPDATE settings SET data_json = ?, updated_at = ? WHERE id = 1",
            (json.dumps(current), now_iso(tz_name)),
        )
        conn.commit()
    return current


def compute_next_schedule_slot(settings: dict[str, Any] | None = None) -> str:
    """Calculate the next available alternate-day 09:00 AM slot."""
    cfg = settings or get_settings()
    tz = ZoneInfo(cfg.get("timezone", "Asia/Kolkata"))
    run_time = cfg.get("daily_run_time", "09:00")
    hour, minute = (int(x) for x in run_time.split(":"))
    cadence = max(1, int(cfg.get("cadence_days", 2)))

    now = datetime.now(tz)
    candidate = now.replace(hour=hour, minute=minute, second=0, microsecond=0)
    if candidate <= now:
        candidate += timedelta(days=1)

    with get_conn() as conn:
        rows = conn.execute(
            "SELECT scheduled_for, posted_at FROM content_items "
            "WHERE status IN ('approved', 'scheduled', 'posted') "
            "ORDER BY COALESCE(scheduled_for, posted_at) DESC LIMIT 1"
        ).fetchone()

    if rows:
        last_ts = rows["scheduled_for"] or rows["posted_at"]
        if last_ts:
            try:
                last_dt = datetime.fromisoformat(last_ts).astimezone(tz)
                min_next = (last_dt + timedelta(days=cadence)).replace(
                    hour=hour, minute=minute, second=0, microsecond=0
                )
                if min_next > candidate:
                    candidate = min_next
            except ValueError:
                pass

    return candidate.isoformat(timespec="seconds")


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    return {
        "id": row["id"],
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
        "scheduled_for": row["scheduled_for"],
        "posted_at": row["posted_at"],
        "status": row["status"],
        "source": row["source"],
        "format": row["format"],
        "tone": row["tone"],
        "pillar": row["pillar"],
        "topic": row["topic"],
        "trend_source": json.loads(row["trend_source_json"]),
        "post_text": row["post_text"],
        "hashtags": json.loads(row["hashtags_json"]),
        "captions_text": row["captions_text"],
        "media": json.loads(row["media_json"]),
        "linkedin_response": json.loads(row["linkedin_response_json"]),
    }


def create_content_item(payload: dict[str, Any]) -> dict[str, Any]:
    init_db()
    cfg = get_settings()
    tz = cfg.get("timezone", "Asia/Kolkata")
    now = now_iso(tz)
    item_id = payload.get("id") or str(uuid.uuid4())
    item = {
        "id": item_id,
        "created_at": payload.get("created_at") or now,
        "updated_at": now,
        "scheduled_for": payload.get("scheduled_for"),
        "posted_at": payload.get("posted_at"),
        "status": payload.get("status", "pending_approval"),
        "source": payload.get("source", "ai_generated"),
        "format": payload.get("format") or "text",
        "tone": payload.get("tone") or "practical",
        "pillar": payload.get("pillar") or "architecture_breakdown",
        "topic": payload.get("topic") or "AI Engineering Insight",
        "trend_source": payload.get("trend_source") or {"title": "Manual", "url": "", "source_name": "Manual"},
        "post_text": payload.get("post_text") or "",
        "hashtags": payload.get("hashtags") or [],
        "captions_text": payload.get("captions_text") or "",
        "media": payload.get("media") or {"type": "none", "local_path": "", "prompt_used": "", "model_used": ""},
        "linkedin_response": payload.get("linkedin_response") or {"post_urn": None, "error_message": None},
    }
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO content_items (
                id, created_at, updated_at, scheduled_for, posted_at, status, source,
                format, tone, pillar, topic, trend_source_json, post_text, hashtags_json,
                captions_text, media_json, linkedin_response_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                item["id"], item["created_at"], item["updated_at"], item["scheduled_for"],
                item["posted_at"], item["status"], item["source"], item["format"],
                item["tone"], item["pillar"], item["topic"], json.dumps(item["trend_source"]),
                item["post_text"], json.dumps(item["hashtags"]), item["captions_text"],
                json.dumps(item["media"]), json.dumps(item["linkedin_response"]),
            ),
        )
        conn.commit()
    return item


def list_content_items(status: str | None = None) -> list[dict[str, Any]]:
    init_db()
    with get_conn() as conn:
        if status:
            rows = conn.execute(
                "SELECT * FROM content_items WHERE status = ? ORDER BY created_at DESC", (status,)
            ).fetchall()
        else:
            rows = conn.execute("SELECT * FROM content_items ORDER BY created_at DESC").fetchall()
    return [_row_to_dict(r) for r in rows]


def get_content_item(item_id: str) -> dict[str, Any] | None:
    init_db()
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM content_items WHERE id = ?", (item_id,)).fetchone()
    return _row_to_dict(row) if row else None


def update_content_item(item_id: str, patch: dict[str, Any]) -> dict[str, Any] | None:
    existing = get_content_item(item_id)
    if not existing:
        return None
    cfg = get_settings()
    existing.update({k: v for k, v in patch.items() if v is not None})
    existing["updated_at"] = now_iso(cfg.get("timezone", "Asia/Kolkata"))
    with get_conn() as conn:
        conn.execute(
            """
            UPDATE content_items SET
                updated_at = ?, scheduled_for = ?, posted_at = ?, status = ?, source = ?,
                format = ?, tone = ?, pillar = ?, topic = ?, trend_source_json = ?,
                post_text = ?, hashtags_json = ?, captions_text = ?, media_json = ?,
                linkedin_response_json = ?
            WHERE id = ?
            """,
            (
                existing["updated_at"], existing["scheduled_for"], existing["posted_at"],
                existing["status"], existing["source"], existing["format"], existing["tone"],
                existing["pillar"], existing["topic"], json.dumps(existing["trend_source"]),
                existing["post_text"], json.dumps(existing["hashtags"]), existing["captions_text"],
                json.dumps(existing["media"]), json.dumps(existing["linkedin_response"]), item_id,
            ),
        )
        conn.commit()
    return existing


def delete_content_item(item_id: str) -> bool:
    init_db()
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM content_items WHERE id = ?", (item_id,))
        conn.commit()
    return cur.rowcount > 0

