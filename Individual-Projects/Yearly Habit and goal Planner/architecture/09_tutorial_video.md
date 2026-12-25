# SOP 09 — Tutorial video

`tools/tutorial/make_tutorial.mjs` records a narrated walkthrough of every feature from the real app, so the video can be rebuilt whenever the UI changes.

## What it does
1. Starts a **fake backend** (`tools/tutorial/fake_backend.py`: the same fake Google and Upstash used by the tests) with one pre-filled **fictional** planner (`tools/tutorial/sample_data.py`).
2. Starts the real server in cloud mode against it, and a headless Chrome at 1280x720 (captured at 1.5x, so frames are 1920x1080).
3. Walks through the scenes below with **real mouse clicks and typing**. The page clock is fixed to Fri 18 Dec 2026, 9:05 am so the video never depends on the day it is made. A drawn cursor, a caption bar and title cards are injected into the page itself.
4. Narrates each scene with the macOS `say` voice (offline), stretches each scene's frames to the length of its narration, and joins everything with `ffmpeg` into one MP4.

## Rules
- **No real data.** Only the fictional planner is used; the owner's `data/planner_data.json` and `.env` are never read. The Google button is a stand-in drawn like the real one; the real Google pop-up is not recorded.
- Every scene must do the thing it narrates. If a selector is missing the run fails loudly instead of recording a lie.
- Output goes to `.tmp/tutorial/` (gitignored): `habit-planner-tutorial.mp4`, `captions.vtt` and the per-scene narration text.
- Needs: Node 22+, ffmpeg, macOS `say`, Google Chrome.

## Scenes (about 4 to 5 minutes)
1 Intro. 2 Sign in with Google. 3 Start your first month. 4 Add habits and tick days. 5 Add daily, monthly and weekly tasks. 6 Add any month. (sign out, "a few weeks later", sign in to a busy planner) 7 Today at a glance. 8 Clear your head command bar. 9 Today's plan and Top 3. 10 Water, sleep and move. 11 Habits, streaks and reading. 12 Mood, energy and one line a day. 13 The List, streaks, side quests. 14 Week. 15 The year. 16 Month calendar. 17 Day habit matrix. 18 Goals. 19 Removing things. 20 Themes and backup. 21 Privacy and sign out. 22 Outro.

## Run
```bash
node tools/tutorial/make_tutorial.mjs            # writes .tmp/tutorial/habit-planner-tutorial.mp4
```

## Update (2026-12-22)
The sample planner now also holds Dec 2025 (a quieter month with its own word, "BEGIN"), so the **day popup** scene can show the same-day comparison across years (SOP 11). Scenes: 24, about 4.8 minutes.

## Update (2026-12-23): the glass look (SOP 14d)
Recorded at 1440x810 (captured at 4/3, so still 1920x1080), wide enough for the folded window, the right-hand cards and the top bar. The page no longer scrolls, so the recorder scrolls the panes around each target, and it fails if the target is covered by something else. A **top bar** scene follows Today. The address bar is shown with the live site's name, not the local test address.

## Update (2026-12-24): editing and installing (SOP 15, 16)
An **edit** scene follows the habit matrix (rename a habit and change its goal; reword a daily, monthly and weekly task), and an **install** title card comes before the outro. The install menu belongs to the browser, so it is described, not recorded.
