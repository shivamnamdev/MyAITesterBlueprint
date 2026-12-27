# SOP 23 — Appearance (styles and your own picture)

## Data (see gemini.md)
- Colour style: `localStorage.nap_theme`, applied as `body[data-theme]`. Twelve styles: the five existing (orange default, pink, blue, green, light) and seven new dark ones (ocean, forest, sunset, aurora, graphite, lavender, gold). Each only sets the accent and background variables in `web/styles.css`.
- Picture: `vitals.prefs.background = {url, blur, dim}` on the account (validated in `tools/dashboard_prefs.py`), cached in `localStorage.nap_bg` so it shows before the data loads.

## Rules
- The link must be http or https, at most 600 characters, with no spaces, quotes, brackets or backslashes. Blur 0 to 40 px, darken 0 to 80 %.
- The browser loads the image straight from that site, so that site can see the visit. The modal says so.
- The picture sits behind everything (a fixed layer, blurred and dimmed); the glass panels stay readable. If the image fails to load, nothing is shown and the normal theme remains.

## View (`web/appearance.js`)
- The existing 🎨 menu (`showThemeModal`) becomes "Appearance": a 12-style grid with live preview on tap, "Your own picture" (link, blur, darken, use, remove), then the existing Today dashboard choices.

## Update 2026-12-27
A link that fails to load is retried once with the origin referrer; four sample pictures are offered. A link is only saved after it loads.
