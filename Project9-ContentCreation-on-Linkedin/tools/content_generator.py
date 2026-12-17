"""Layer 3 Tool: Generate LinkedIn post drafts using Gemini or Groq."""

from __future__ import annotations

import json
import os
import re
import urllib.request
from pathlib import Path
from typing import Any

from db import (
    compute_next_schedule_slot,
    create_content_item,
    get_settings,
    update_settings,
)
from trend_fetcher import discover_trends
from verify_env import load_env_file

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def _extract_json(raw_text: str) -> dict[str, Any]:
    cleaned = raw_text.strip()
    fence = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", cleaned, re.DOTALL)
    if fence:
        cleaned = fence.group(1)
    else:
        brace = re.search(r"(\{.*\})", cleaned, re.DOTALL)
        if brace:
            cleaned = brace.group(1)
    return json.loads(cleaned)


def _call_gemini(prompt: str, model: str) -> dict[str, Any]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY is missing")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    payload = json.dumps({
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.7},
    }).encode("utf-8")
    req = urllib.request.Request(url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=45) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    raw = data["candidates"][0]["content"]["parts"][0]["text"]
    return _extract_json(raw)


def _call_groq(prompt: str, model: str) -> dict[str, Any]:
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is missing")
    url = "https://api.groq.com/openai/v1/chat/completions"
    payload = json.dumps({
        "model": model,
        "messages": [
            {"role": "system", "content": "Always respond with strictly valid JSON."},
            {"role": "user", "content": prompt},
        ],
        "temperature": 0.7,
    }).encode("utf-8")
    req = urllib.request.Request(
        url,
        data=payload,
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {api_key}",
            "User-Agent": "Project9-LinkedInAI/1.0",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=45) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    raw = data["choices"][0]["message"]["content"]
    return _extract_json(raw)


def generate_draft(
    post_format: str | None = None,
    tone: str | None = None,
    pillar: str | None = None,
    custom_topic: str | None = None,
    trend_override: dict[str, str] | None = None,
) -> dict[str, Any]:
    load_env_file(PROJECT_ROOT / ".env")
    cfg = get_settings()

    rot = cfg.get("tone_rotation") or ["practical", "storytelling", "technical-yet-accessible"]
    next_idx = (int(cfg.get("last_tone_index", -1)) + 1) % len(rot)
    chosen_tone = tone or rot[next_idx]

    last_pillar = cfg.get("last_pillar", "career_insight")
    chosen_pillar = pillar or (
        "architecture_breakdown" if last_pillar != "architecture_breakdown" else "career_insight"
    )
    chosen_format = post_format or cfg.get("default_format", "image")

    if trend_override:
        trend = trend_override
    elif custom_topic:
        trend = {
            "title": custom_topic,
            "url": "",
            "source_name": "Custom Topic",
            "summary": custom_topic,
        }
    else:
        trends = discover_trends(limit=5)
        trend = trends[0]

    prompt_tpl = cfg["generation_prompt"]
    prompt = prompt_tpl.format(
        trend_title=trend.get("title", ""),
        trend_source=trend.get("source_name", ""),
        trend_summary=trend.get("summary", ""),
        pillar=chosen_pillar.replace("_", " ").title(),
        tone=chosen_tone,
        format=chosen_format,
    )

    provider = cfg.get("llm_provider", "gemini")
    providers = [provider, "groq" if provider == "gemini" else "gemini"]

    generated: dict[str, Any] | None = None
    last_err: Exception | None = None
    for p in providers:
        try:
            if p == "gemini":
                generated = _call_gemini(prompt, cfg.get("text_model", "gemini-3-flash-preview"))
            else:
                generated = _call_groq(prompt, cfg.get("groq_model", "openai/gpt-oss-120b"))
            break
        except Exception as exc:
            last_err = exc
            continue

    if generated is None:
        raise RuntimeError(f"All LLM providers failed: {last_err}")

    update_settings({"last_tone_index": next_idx, "last_pillar": chosen_pillar})

    hashtags = generated.get("hashtags") or ["#ArtificialIntelligence", "#SystemArchitecture"]
    if isinstance(hashtags, str):
        hashtags = [h.strip() for h in hashtags.split() if h.strip()]

    item = create_content_item({
        "scheduled_for": compute_next_schedule_slot(cfg),
        "status": "pending_approval",
        "source": "ai_generated",
        "format": chosen_format,
        "tone": chosen_tone,
        "pillar": chosen_pillar,
        "topic": generated.get("topic") or trend.get("title", "AI Insight"),
        "trend_source": trend,
        "post_text": generated.get("post_text") or "",
        "hashtags": hashtags,
        "captions_text": generated.get("captions_text") or "",
        "media": {
            "type": "none" if chosen_format == "text" else chosen_format,
            "local_path": "",
            "prompt_used": generated.get("media_prompt") or "",
            "model_used": "",
        },
    })
    return item

