# SOP 02: Content Generation (`tools/content_generator.py`)

## Goal
Generate a high-engagement LinkedIn post JSON payload using the Master Prompt in `gemini.md`, rotating tones and alternating between Architecture Breakdowns and Career Insights.

## Inputs
- `trend`: `{title, url, source_name, summary}`
- `settings`: `profile_context`, `generation_prompt`, `tone_rotation`, `last_tone_index`, `llm_provider` (`gemini` | `groq`), `text_model`, `groq_model`, `default_format`
- Optional overrides: `format` (`text` | `image` | `video`), `tone`, `pillar`, `custom_topic`

## Deterministic Rules
1. **Tone Rotation:** Pick `tone_rotation[(last_tone_index + 1) % len(tone_rotation)]` and advance `last_tone_index` in settings.
2. **Pillar Alternation:** Alternate between `architecture_breakdown` and `career_insight` based on the previous post's pillar.
3. **Structured JSON Output:** Request strict JSON with `topic`, `hook`, `post_text`, `hashtags`, `media_prompt`, `captions_text`.
4. **Provider Fallback:** If primary provider (`gemini` or `groq`) fails, automatically fall back to the other configured provider.
5. **Initial Status:** Always save generated drafts as `pending_approval` — NEVER `approved` or `posted`.

