# SOP 01: AI Trend Discovery (`tools/trend_fetcher.py`)

## Goal
Discover timely, high-signal AI and engineering trends relevant to Shivam Namdev's profile (System Architecture, Agentic AI, QA/Test Automation, Platform Engineering).

## Inputs
- Optional `TAVILY_API_KEY` from `.env`
- Free public feeds (no key required):
  1. **Hacker News Algolia API** (`AI`, `LLM`, `Agent`, `Software Architecture`)
  2. **Hugging Face Daily Papers API**
  3. **Dev.to AI/Architecture tag API** (`https://dev.to/api/articles?tag=ai&top=3`)

## Logic & Filtering
1. Fetch top items from each source with strict 10s timeouts and graceful fallback if one source fails.
2. Deduplicate by URL/title and rank by relevance to keywords: `agent`, `llm`, `architecture`, `testing`, `automation`, `rag`, `production`, `devops`, `python`.
3. Return normalized list of `{title, url, source_name, summary}`.

## Edge Cases
- If all network sources fail, return a curated evergreen Architecture/Career fallback topic so draft generation never blocks.

