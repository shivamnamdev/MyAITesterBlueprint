# SOP 03: Media & Captions Generation (`tools/media_generator.py`)

## Goal
Generate professional visual assets for `image` and `video` posts, including burned-in captions for silent viewing.

## Inputs
- `content_id`, `format` (`text` | `image` | `video`), `media_prompt`, `captions_text`, `image_model` (default `gemini-nano-banana-2.1`)

## Logic
1. **`text` format:** No media generated (`type: "none"`).
2. **`image` format:**
   - Call Gemini Nano Banana (`gemini-nano-banana-2.1`, fallback `gemini-2.5-flash-image`) with `responseModalities: ["IMAGE"]`.
   - Save PNG to `.tmp/media/{content_id}.png` (and serve via `/media/{content_id}.png`).
3. **`video` format:**
   - First generate 1–2 high-res visual frames via Nano Banana (or a clean branded slide if image gen is unavailable).
   - Use `ffmpeg` (if installed) to render a 1080x1080 or 1080x1350 MP4 motion clip (gentle Ken Burns zoom) with **professionally styled, high-contrast burned-in captions** from `captions_text` so silent LinkedIn viewers can read every word.
   - If `ffmpeg` is not available in the environment, gracefully fall back to saving the captioned PNG and log a warning.

