"""Layer 3 Tool: Deterministic LinkedIn Publisher (Text, Image, Video)."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.request
from pathlib import Path
from typing import Any

from db import get_content_item, get_settings, now_iso, update_content_item
from verify_env import load_env_file

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _resolve_person_urn(token: str) -> str:
    urn = os.getenv("LINKEDIN_PERSON_URN", "").strip()
    if urn:
        return urn
    req = urllib.request.Request(
        "https://api.linkedin.com/v2/userinfo",
        headers={"Authorization": f"Bearer {token}"},
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    sub = data.get("sub", "")
    if not sub:
        raise RuntimeError("Could not resolve LinkedIn Person URN from /v2/userinfo")
    return f"urn:li:person:{sub}"


def _register_and_upload_media(token: str, author_urn: str, file_path: Path, media_type: str) -> str:
    recipe = (
        "urn:li:digitalmediaRecipe:feedshare-video"
        if media_type == "video"
        else "urn:li:digitalmediaRecipe:feedshare-image"
    )
    reg_payload = json.dumps({
        "registerUploadRequest": {
            "recipes": [recipe],
            "owner": author_urn,
            "serviceRelationships": [
                {"relationshipType": "OWNER", "identifier": "urn:li:userGeneratedContent"}
            ],
        }
    }).encode("utf-8")
    reg_req = urllib.request.Request(
        "https://api.linkedin.com/v2/assets?action=registerUpload",
        data=reg_payload,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "X-Restli-Protocol-Version": "2.0.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(reg_req, timeout=20) as resp:
        reg_data = json.loads(resp.read().decode("utf-8"))

    val = reg_data["value"]
    asset_urn = val["asset"]
    upload_url = val["uploadMechanism"]["com.linkedin.digitalmedia.uploading.MediaUploadHttpRequest"]["uploadUrl"]

    content_type = "video/mp4" if media_type == "video" else "image/png"
    put_req = urllib.request.Request(
        upload_url,
        data=file_path.read_bytes(),
        headers={"Authorization": f"Bearer {token}", "Content-Type": content_type},
        method="PUT",
    )
    with urllib.request.urlopen(put_req, timeout=60):
        pass

    return asset_urn


def publish_item(item_id: str, force_on_demand: bool = False) -> dict[str, Any]:
    load_env_file(PROJECT_ROOT / ".env")
    item = get_content_item(item_id)
    if not item:
        raise ValueError(f"Content item {item_id} not found")

    allowed_statuses = {"approved", "scheduled", "failed"}
    if not force_on_demand and item["status"] not in allowed_statuses:
        raise PermissionError(
            f"Hard Invariant: Refusing to publish item with status='{item['status']}' without explicit approval."
        )

    cfg = get_settings()
    tz = cfg.get("timezone", "Asia/Kolkata")
    token = os.getenv("LINKEDIN_ACCESS_TOKEN", "").strip()
    if not token:
        err = "LINKEDIN_ACCESS_TOKEN is not configured in .env"
        return update_content_item(
            item_id,
            {"status": "failed", "linkedin_response": {"post_urn": None, "error_message": err}},
        ) or item

    try:
        author_urn = _resolve_person_urn(token)
        hashtags = " ".join(item.get("hashtags") or [])
        commentary = item["post_text"].strip()
        if hashtags and hashtags not in commentary:
            commentary = f"{commentary}\n\n{hashtags}"

        media_info = item.get("media") or {}
        local_path_str = media_info.get("local_path", "")
        media_type = media_info.get("type", "none")

        share_category = "NONE"
        media_list = []
        if media_type in ("image", "video") and local_path_str and Path(local_path_str).exists():
            asset_urn = _register_and_upload_media(token, author_urn, Path(local_path_str), media_type)
            share_category = "VIDEO" if media_type == "video" else "IMAGE"
            media_list = [{
                "status": "READY",
                "description": {"text": item.get("captions_text") or item.get("topic", "")},
                "media": asset_urn,
                "title": {"text": item.get("topic", "AI Architecture & Career Insights")},
            }]

        post_payload = {
            "author": author_urn,
            "lifecycleState": "PUBLISHED",
            "specificContent": {
                "com.linkedin.ugc.ShareContent": {
                    "shareCommentary": {"text": commentary},
                    "shareMediaCategory": share_category,
                    **({"media": media_list} if media_list else {}),
                }
            },
            "visibility": {"com.linkedin.ugc.MemberNetworkVisibility": "PUBLIC"},
        }

        req = urllib.request.Request(
            "https://api.linkedin.com/v2/ugcPosts",
            data=json.dumps(post_payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
                "X-Restli-Protocol-Version": "2.0.0",
            },
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=25) as resp:
            resp_body = json.loads(resp.read().decode("utf-8") or "{}")
            post_urn = resp_body.get("id") or resp.headers.get("x-restli-id") or "published"

        return update_content_item(
            item_id,
            {
                "status": "posted",
                "posted_at": now_iso(tz),
                "linkedin_response": {"post_urn": post_urn, "error_message": None},
            },
        ) or item

    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        err = f"LinkedIn HTTP {exc.code}: {body[:400]}"
        return update_content_item(
            item_id,
            {"status": "failed", "linkedin_response": {"post_urn": None, "error_message": err}},
        ) or item
    except Exception as exc:
        return update_content_item(
            item_id,
            {"status": "failed", "linkedin_response": {"post_urn": None, "error_message": str(exc)}},
        ) or item

