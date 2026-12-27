# SOP 21 — Important days (birthdays, festivals)

## Data (see gemini.md)
Top-level `events`: `{id, title, kind: birthday|festival|other, yearly, dates[]}`. Yearly events store `MM-DD`, one-off events `YYYY-MM-DD`.

## API: `POST /api/event` (logic in `tools/events.py`)
- `add` `{title, kind, yearly, dates}` and `delete` `{id}`. To change one, delete it and add it again.
- Rules: title 1 to 60 characters; kind one of the three; 1 to 10 distinct valid dates (`02-29` allowed for yearly); at most 200 events. Bad input changes nothing (400). Unknown id on delete is 404.

## View (`web/extras_logic.js`, `web/days_marks.js`, `web/today_extras.js`)
- A black dot with a thin white ring marks an important day, so it shows on dark and light tiles alike.
- **Month → Daily tasks calendar:** a dot in the day's header and the event name under the day number.
- **Today:** an "Important days" card listing the next 90 days (name, date, "in N days"), a "＋ Add important day" form (name, kind, one or more dates, repeats every year) and a manage list with delete. The greeting line adds "<name> in N days" for the next one inside 7 days.
- **Annual:** an "Every day of the year" heatmap, one square per day, shaded by what was done that day (habits ticked plus tasks done, in five steps); important days carry the dot. The year follows the selected year chip.

## Update 2026-12-27
The Annual view no longer has its own heat map. Important days are a black dot on the existing day grid, and the day popup lists the day's events above the details. Today: the card sits next to the journal.
