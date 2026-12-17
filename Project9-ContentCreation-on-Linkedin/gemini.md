# Project Constitution (`gemini.md`) - Project 9: LinkedIn AI Content Creation

> **Status:** APPROVED (Phase 1 Complete — Moving to Phase 2: Link)

## 1. Profile Context (Source of Truth)
- **Author:** Shivam Namdev (`https://www.linkedin.com/in/shivam-namdev/`)
- **Role / Positioning:** System Architecture & Automation Lead | Lead QA & Platform Architect | Creator of *MyAITesterBlueprint* | Founder of *Shivam Academy*
- **Core Expertise:** Python, Pytest, Selenium, Playwright, Agentic AI Systems, LLMs, Enterprise Test Automation, DevOps
- **Audience:** Software Engineers, QA/SDET Leaders, Platform Architects, and Engineering Managers adopting AI in real-world engineering workflows.

## 2. Behavioral Rules & Architectural Invariants
1. **Human-in-the-Loop Gate (HARD INVARIANT):** Never auto-post to LinkedIn without explicit user approval (`status` must be `approved` or `scheduled` via user action, or triggered via explicit `Post Now` demand).
2. **Hook Without Clickbait:** Every post must open with a sharp, curiosity-driven or insight-driven hook (1–2 lines) without sensationalist/clickbait phrasing.
3. **3-Tone Rotation:** Posts rotate across three tones (configurable or auto-cycled):
   - `practical`: Actionable engineering takeaways, patterns, checklists, and real-world lessons.
   - `storytelling`: First-person narrative around a real engineering challenge, failure, or breakthrough.
   - `technical-yet-accessible`: Deep architectural clarity explained cleanly for both senior engineers and tech leaders.
4. **Topic Pillars:** Artificial Intelligence & its application in solving real-world problems, centered on:
   - **Architecture Breakdowns** (system design, agentic workflows, RAG/LLM pipelines, test/quality automation at scale)
   - **Career Insights** (transitioning to AI engineering/architecture, leadership lessons, upskilling in the AI era)
5. **Media & Captions:**
   - Support `text`, `image` (Gemini Nano Banana / image generation), and `video` (short-form/narrated or animated visual).
   - **Captions are highly recommended** for all video/visual posts (assuming viewers watch without sound), styled professionally.
6. **Schedule Cadence:**
   - **Alternate days at 09:00 AM** (`cadence_days: 2`, `daily_run_time: "09:00"`), configurable in Settings.
   - Cloud-ready architecture (stateless web/worker + persistent DB + cron trigger) that also runs cleanly locally.
7. **Full CRUD + Manual Paste:**
   - Dashboard supports Create, Read, Update, Delete on all content items, plus a **Paste / Manual Post** workflow to queue pasted content for the next schedule or **Post Now** on demand, while preserving the full archive of all previous posts.
8. **SOP-First & Deterministic Tools:** Update `architecture/` SOPs before modifying `tools/`. All external APIs, scheduling, and state transitions live in deterministic Python scripts. Secrets live only in `.env`.

## 3. Master Topic & Content Generation Prompt
```text
You areghostwriting a high-engagement LinkedIn post for Shivam Namdev (System Architecture & Automation Lead, Agentic AI builder, Founder of Shivam Academy).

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
6. Add 3-5 relevant hashtags (e.g., #ArtificialIntelligence #SystemArchitecture #AgenticAI #SoftwareEngineering #TechLeadership).
7. If format is "image" or "video", also generate:
   - `media_prompt`: A crisp, professional visual prompt (clean minimal diagram, dark/light editorial tech aesthetic, no cluttered text).
   - `captions_text`: Clean, punchy on-screen captions/subtitles optimized for silent viewing.

Return valid JSON matching the Content Item schema.
```

## 4. JSON Data Schemas

### Content Item (`content_items` table / JSON)
```json
{
  "id": "uuid-v4",
  "created_at": "2026-12-02T09:00:00+05:30",
  "updated_at": "2026-12-02T09:00:00+05:30",
  "scheduled_for": "2026-12-04T09:00:00+05:30",
  "posted_at": null,
  "status": "pending_approval | approved | scheduled | posted | failed | rejected",
  "source": "ai_generated | manual_paste",
  "format": "text | image | video",
  "tone": "practical | storytelling | technical-yet-accessible",
  "pillar": "architecture_breakdown | career_insight",
  "topic": "string",
  "trend_source": {
    "title": "string",
    "url": "https://...",
    "source_name": "HackerNews | arXiv | HuggingFace | Manual"
  },
  "post_text": "string",
  "hashtags": ["#ArtificialIntelligence", "#SystemArchitecture"],
  "captions_text": "string",
  "media": {
    "type": "none | image | video",
    "local_path": ".tmp/media/...",
    "prompt_used": "string",
    "model_used": "string"
  },
  "linkedin_response": {
    "post_urn": null,
    "error_message": null
  }
}
```

### Settings (`settings` table / JSON)
```json
{
  "profile_context": "System Architecture & Automation Lead, Agentic AI builder, Founder of Shivam Academy",
  "generation_prompt": "<Master Prompt above>",
  "daily_run_time": "09:00",
  "cadence_days": 2,
  "timezone": "Asia/Kolkata",
  "default_format": "image",
  "tone_rotation": ["practical", "storytelling", "technical-yet-accessible"],
  "last_tone_index": 0,
  "llm_provider": "gemini | groq",
  "text_model": "gemini-3-flash-preview",
  "image_model": "gemini-nano-banana-2.1",
  "groq_model": "openai/gpt-oss-120b",
  "auto_generate_drafts": true
}
```

## 5. Maintenance Log
- *2026-12-02:* Constitution initialized (Draft).
- *2026-12-02:* Discovery completed; schemas, Master Prompt, 3-tone rotation, alternate-day 9:00 AM cadence, and CRUD + Manual Paste requirements finalized.
- *2026-12-03:* Phases 2–5 completed (Link handshakes, 3-Layer Build, Dashboard UI, Cloud Dockerfile + `render.yaml` + alternate-day 9:00 AM cron).
