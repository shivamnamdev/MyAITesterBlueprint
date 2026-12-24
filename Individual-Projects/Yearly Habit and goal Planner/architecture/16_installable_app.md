# SOP 16: Installable web app
The planner installs to the home screen on Android, iPad and iPhone and opens full screen. It is the same site, so a deploy updates it.

- `web/manifest.json`: name "Not Another Planner", `display: standalone`, icons 192 and 512, plus a 512 maskable icon (mark inside the middle 80% so Android can crop it).
- iPhone and iPad read `apple-touch-icon` (180) and the `apple-mobile-web-app-*` tags in `index.html`, not the manifest icons.
- Icons live in `web/icons/`, drawn from the brand mark (white four-point star on accent orange).
- No offline support: the data lives on the server. No service worker is registered.
