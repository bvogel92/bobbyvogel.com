# bobbyvogel.com

Home page and Prayers & Documents page for Fr. Bobby Vogel, served with GitHub Pages at https://bobbyvogel.com.

- `index.html` – home page
- `assets/today/` – the Today panel on the home page (day's celebration, indulgences, readings, Martyrology)
- `data/calendar/` – liturgical calendar for that panel, 2026–2035, built by `scripts/build_calendar.js`
- `data/ordo.json` and `data/ordo-notes.json` – each day's Ordo in plain words, its tags, a short blurb, and the Pope's monthly intentions, built by `scripts/build_ordo.py` with our own blurbs from `scripts/ordo_blurbs.tsv`; add a new year each fall
- `data/readings.json` – daily readings, updated by `.github/workflows/readings.yml`
- `documents/index.html` – Prayers & Documents (links to Google Drive files)
- `CNAME` – custom domain
