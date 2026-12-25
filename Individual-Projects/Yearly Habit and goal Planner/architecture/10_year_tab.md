# SOP 10 — Year tab (every year, newest first)

## Problem
The tab was called after one year ("2026") and showed only `max(month years) <= today's calendar year`. Once the calendar turned to 2027 the 2026 detail would vanish from the tab, and the word of the year and the life wheel were single global values, so editing them for 2027 would overwrite 2026.

## Behaviour
- **Update (SOP 20):** the tab now shows one year at a time, picked with year chips (newest first, plus `＋ Year`), with that year's plan mindmap on top. The per-year word, wheel and heat map below are unchanged. The "one section per year" stack described here was replaced by this.
- The tab is labelled **Year**.
- It shows one section per year that has months (or the current calendar year when there are none), **newest year first**.
- Each section holds: that year's word and tagline, the life-wheel bars and radar, a summary line (months tracked, active days, habit completion), and the year-in-days heat map.
- Starting a new month in a new year (Start Jan 2027) adds that year's section on top. 2026 stays below, unchanged.
- Editing the word or the wheel in a section changes only that year.

## Data (see `gemini.md`)
`vitals.years["2026"] = {word, tagline, life_wheel}`.
The old flat fields `vitals.word_of_year`, `word_tagline`, `life_wheel` still exist for old data. They belong to the **legacy year**: the year that holds most of the planner's months (a tie goes to the later year). Reading uses the legacy fields only for that year when it has no `years` entry. The first write for any year moves the legacy fields into `years[legacy_year]`, so nothing is lost.

## API
`POST /api/vitals` accepts `year` (2000–2100) together with `word_of_year`, `word_tagline`, `life_wheel`. With `year` the values go into `vitals.years[year]`. Without it the old flat behaviour is kept. `life_wheel` values clamp to 1..10.

## Today view
The Year card shows the word of the current calendar year (falls back to the latest year that has one).

## Checks
Unit tests in `tests/test_year_profiles.py`; browser check with two years of data.
