# SOP 22 — Challenges

## Data (see gemini.md)
Top-level `challenges`: `{id, title, icon, days, level: easy|steady|bold, started, done_dates[]}`.

## API: `POST /api/challenge` (logic in `tools/challenges.py`)
- `start` `{title, days, level, icon?, started?}` · `done` `{id, date?}` toggles that date on or off (default today) · `delete` `{id}`.
- Rules: title 1 to 60 characters; days 1 to 365; at most 20 challenges; a date must be valid and not after tomorrow (a timezone allowance). Bad input changes nothing.

## Behaviour
- Progress is days ticked out of `days`. Missing a day never resets anything: you just tick later days.
- Finished when ticked days reach `days` (the card shows "Done" and can be removed).

## View (`web/today_extras.js`)
- A "Challenges" card on Today lists active challenges with a bar ("12 of 30 days", "18 to go", streak) and a "Done today" button.
- "Browse" opens the Challenges pop-up: category chips, your active challenges, and a catalogue of presets (alcohol-free weekdays, 7-day morning routine, 21-day daily walk, 30-day no-spend streak, phone-free evenings, read 15 pages daily) tagged Easy, Steady or Bold, plus "Make your own".

## Update 2026-12-27
Op `edit` {id, title, days, level, icon}: changes the challenge, keeps ticked days. Edit pencil on each row.
