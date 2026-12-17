# Findings - Project 9: LinkedIn AI Content Creation

## Profile Research
- **Shivam Namdev** (`https://www.linkedin.com/in/shivam-namdev/`): System Architecture & Automation Lead / Lead QA & Platform Architect; expertise in Python, Pytest, Selenium, Playwright, LLMs, Agentic AI, DevOps; creator of *MyAITesterBlueprint* and founder of *Shivam Academy*.

## API & Model Decisions
1. **Text Generation:**
   - **Gemini API (`GEMINI_API_KEY`)**: Primary (supports both text + Nano Banana image generation on one key).
   - **Groq API (`GROQ_API_KEY`)**: Optional fast/free-tier alternative for text generation (selectable in Settings).
   - *Note:* Claude Pro is a web/desktop subscription, not an API key (Anthropic API requires separate API billing).
2. **Image Generation (Nano Banana):**
   - Gemini Image models (`gemini-2.5-flash-image` / `gemini-3-pro-image-preview`) via `google-genai` SDK using `GEMINI_API_KEY`.
3. **Video Generation + Captions:**
   - Local/cloud `ffmpeg`-based captioned slide/motion-graphic video builder (from Gemini-generated visuals + burned-in SRT/ASS professional captions for silent viewing) works reliably without extra paid video APIs, with optional Veo/external video API support.
4. **Trend Discovery (Zero-Key + Optional Search):**
   - Hacker News Algolia/Firebase API (AI/LLM stories)
   - arXiv `cs.AI` & `cs.SE` RSS feeds
   - Hugging Face Daily Papers API
   - Optional `TAVILY_API_KEY` for broader web trend queries.
5. **LinkedIn Publishing:**
   - LinkedIn Posts API (`/rest/posts` or `/v2/ugcPosts`) + Images/Videos upload API using OAuth 2.0 `LINKEDIN_ACCESS_TOKEN` (`w_member_social`, `openid`, `profile`).

## Cloud & Scheduling Architecture
- **Schedule:** Alternate days at `09:00 AM` (`Asia/Kolkata` default, configurable).
- **Cloud Readiness:** FastAPI + SQLite (or Postgres via `DATABASE_URL`) + Dockerfile + APScheduler / external cron endpoint (`/api/cron/run`) protected by `CRON_SECRET` so it runs seamlessly on Render, Railway, Fly.io, or Cloud Run, as well as locally.
