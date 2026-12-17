"""Layer 3 Tool: Fetch & rank real-world AI industry trends."""

from __future__ import annotations

import json
import os
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any
from verify_env import load_env_file

PROJECT_ROOT = Path(__file__).resolve().parent.parent
RELEVANCE_KEYWORDS = (
    "agent", "agentic", "llm", "architecture", "testing", "qa",
    "automation", "rag", "production", "devops", "python", "eval", "system"
)

FALLBACK_TRENDS = [
    {
        "title": "Designing Self-Healing Agentic AI Pipelines for Enterprise Test Automation",
        "url": "https://github.com",
        "source_name": "Evergreen Architecture",
        "summary": "How deterministic guardrails and LLM reasoning layers prevent flaky AI workflows in production.",
    },
    {
        "title": "From QA Engineer to AI Platform Architect: Skills That Actually Matter",
        "url": "https://github.com",
        "source_name": "Evergreen Career",
        "summary": "Why system design, evaluation harnesses, and observability separate real AI builders from prompt wrappers.",
    },
]


def _fetch_json(url: str, headers: dict[str, str] | None = None, data: bytes | None = None) -> Any:
    hdrs = {"User-Agent": "Project9-LinkedInAI/1.0"}
    if headers:
        hdrs.update(headers)
    req = urllib.request.Request(url, data=data, headers=hdrs, method="POST" if data else "GET")
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_hackernews_trends(limit: int = 6) -> list[dict[str, str]]:
    url = f"https://hn.algolia.com/api/v1/search?query=AI%20OR%20LLM%20OR%20Agent&tags=story&hitsPerPage={limit}"
    data = _fetch_json(url)
    results = []
    for hit in data.get("hits", []):
        title = (hit.get("title") or "").strip()
        if not title:
            continue
        results.append({
            "title": title,
            "url": hit.get("url") or f"https://news.ycombinator.com/item?id={hit.get('objectID', '')}",
            "source_name": "HackerNews",
            "summary": f"Trending on HackerNews with {hit.get('points', 0)} points.",
        })
    return results


def fetch_huggingface_trends(limit: int = 5) -> list[dict[str, str]]:
    data = _fetch_json(f"https://huggingface.co/api/daily_papers?limit={limit}")
    results = []
    for item in data[:limit]:
        paper = item.get("paper", {})
        title = (item.get("title") or paper.get("title") or "").strip()
        pid = paper.get("id", "")
        summary = (paper.get("summary") or "").strip().replace("\n", " ")[:240]
        if not title:
            continue
        results.append({
            "title": title,
            "url": f"https://huggingface.co/papers/{pid}" if pid else "https://huggingface.co/papers",
            "source_name": "HuggingFace Daily Papers",
            "summary": summary or "Trending AI research paper on HuggingFace.",
        })
    return results


def fetch_devto_trends(limit: int = 4) -> list[dict[str, str]]:
    data = _fetch_json(f"https://dev.to/api/articles?tag=ai&top=3&per_page={limit}")
    results = []
    for art in data[:limit]:
        title = (art.get("title") or "").strip()
        if not title:
            continue
        results.append({
            "title": title,
            "url": art.get("url") or "",
            "source_name": "Dev.to AI",
            "summary": (art.get("description") or "").strip()[:240],
        })
    return results


def fetch_tavily_trends(limit: int = 4) -> list[dict[str, str]]:
    api_key = os.getenv("TAVILY_API_KEY", "").strip()
    if not api_key:
        return []
    payload = json.dumps({
        "api_key": api_key,
        "query": "real world AI architecture agentic systems engineering trends",
        "search_depth": "basic",
        "max_results": limit,
    }).encode("utf-8")
    data = _fetch_json("https://api.tavily.com/search", headers={"Content-Type": "application/json"}, data=payload)
    results = []
    for item in data.get("results", []):
        results.append({
            "title": (item.get("title") or "").strip(),
            "url": item.get("url") or "",
            "source_name": "Tavily Web",
            "summary": (item.get("content") or "").strip()[:240],
        })
    return results


def _score_trend(item: dict[str, str]) -> int:
    blob = f"{item.get('title', '')} {item.get('summary', '')}".lower()
    return sum(1 for kw in RELEVANCE_KEYWORDS if kw in blob)


def discover_trends(limit: int = 10) -> list[dict[str, str]]:
    load_env_file(PROJECT_ROOT / ".env")
    collected: list[dict[str, str]] = []
    for fetcher in (fetch_tavily_trends, fetch_huggingface_trends, fetch_hackernews_trends, fetch_devto_trends):
        try:
            collected.extend(fetcher())
        except Exception:
            continue

    seen: set[str] = set()
    unique: list[dict[str, str]] = []
    for item in collected:
        key = item.get("title", "").lower()
        if key and key not in seen:
            seen.add(key)
            unique.append(item)

    if not unique:
        return FALLBACK_TRENDS

    unique.sort(key=_score_trend, reverse=True)
    return unique[:limit]


if __name__ == "__main__":
    print(json.dumps(discover_trends(5), indent=2))

