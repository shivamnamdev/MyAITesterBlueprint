# SOP 24 — One line for today (Journal) and Quote of the day

## Journal
- Same data as before: `vitals.days[d].one_line`. The card is now titled "One line for today - Journal".
- Shows "N days written in <year>" (days of that year with a non-empty line) and a small bar per month.
- 🎤 button: browser speech-to-text (Web Speech API). Text appears live in the box; tap again to stop; the line saves like a typed one. Not shown where the browser has no speech recognition. Chrome and Safari send the audio to their vendor's servers to transcribe; the card says so on first use.

## Quote of the day
- A built-in list of short original lines (no attributed quotes), picked by day of the year. "Another" shows the next one for this visit only.
- "Use my own" stores `vitals.prefs.quote.text` (1 to 200 characters); clearing it returns to the built-in quote.

## Code
- Pure helpers (quote pick, days written, month counts) live in `web/extras_logic.js` and are tested in `tests/extras_logic.test.js`.

## Update 2026-12-27
The quote is plain text in the side panel under Life (wide screens only), not a tile. The journal and Important days sit right under the quick tiles, above Today's plan.
