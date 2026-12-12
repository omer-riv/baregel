# Baregel

**Baregel** (ברגל, "on foot") is a daily game about where Tel Aviv eats and drinks: five places a day, a pin on the map for each, and every miss counted in minutes on foot. It started inside [Landfall](https://github.com/omer-riv/find-countries) and uses a copy of Landfall's street map, venue list and seeded random choices, but shares nothing with it at runtime.

- **A day** is five places from the Tel Aviv-Jaffa restaurants and bars list, 3 restaurants and 2 bars, the same for everyone. Days change at midnight in Tel Aviv. Every place comes up once before any comes up again (10 days for 50 places), and each cycle deals them in a new order (`src/baregel/daily.ts`).
- **A miss** is counted in minutes on foot: the straight-line distance from the pin, 1.3 times longer for real streets, at 4.8 km/h, and no more than 60 (a taxi). A day's result is the five misses added up, and fewer is better (`src/baregel/score.ts`).
- **The title** at the end is about how the day went: one bad miss among good ones, bars found but not restaurants, every guess too far north, and so on, before the plain ones by total (`titleFor`).
- **Sharing** gives the day, the total, a mark for each place and the title, never the places. The shared link carries the total, so whoever opens it that day is asked to beat it.
- **Standings**: a finished day is sent to `/api/baregel/results`, which keeps one total per player and day in D1 and answers with how many players walked more.
- **Looks**: the game has three design languages to compare, picked on the first and last screens or with `?look=`: `layla` (a night out: dark, neon), `shuk` (the market: yellow, black outlines, stickers) and `tafrit` (the menu: paper, ink, serif). They are sets of CSS variables at the top of `src/baregel/style.css`.
- `?lang=he` or `?lang=en` sets the language, and `?day=3` replays an earlier day without counting it toward the streak.

## Setup

Node.js 20.19+ or 22.12+.

```sh
npm install
npm run dev         # the game alone, at http://localhost:5173/
npm test
npm run typecheck
npm run build       # production build in dist/
npm run serve       # build, then run it with the Worker and a local D1 database at http://localhost:8787/
npm run deploy      # build and deploy to Cloudflare
```

`npm run dev` runs the game without the Worker, so the result screen has no standings. `npm run serve` runs the real Worker with a local D1 database (in `.wrangler/`).

The code is plain TypeScript and Vite, with d3 for the map and no UI framework.

| Path | Contents |
| --- | --- |
| `index.html` | The page; sets the saved look and language before it draws |
| `src/baregel/main.ts` | Screens, the day's flow, sharing and standings |
| `src/baregel/map.ts` | The SVG street map: zoom and pan, pins and the lines from each pin to the place |
| `src/baregel/daily.ts` | Day numbers in Tel Aviv time, and each day's five places |
| `src/baregel/score.ts` | Minutes on foot, grades, titles, streaks and the shared text |
| `src/baregel/store.ts` | What is kept in the browser (`localStorage`, `baregel:v1`) |
| `src/baregel/words.ts` | All the text, in Hebrew and English |
| `src/baregel/style.css` | The three looks and everything else |
| `src/streets.ts` | Which streets show at each zoom, how thick, and where their names go |
| `src/pin.ts`, `src/random.ts`, `src/dom.ts` | Distance between two points, a seeded random source, a tiny element builder |
| `src/data/food.json` | The 50 places, in English and Hebrew, with their kind, what they serve, coordinates, neighborhood, region and a fact |
| `src/data/tel-aviv.json`, `src/data/tel-aviv-neighborhoods.json` | Tel Aviv-Jaffa's outline and neighborhoods |
| `src/data/tel-aviv-streets.json` | The street map: streets (ranked, named in English and Hebrew), parks, beaches and water |
| `worker/index.ts` | The Cloudflare Worker: `/api/baregel/results`, and the built page for everything else |
| `wrangler.jsonc` | The Worker's config: one D1 database (`DB`) and static assets from `dist/` |

The data files are generated, and their build scripts stay in Landfall (`scripts/build-tel-aviv.mjs` and `scripts/build-streets.py`); copy a rebuilt file over to update it here. Restaurants close and move, so corrections are welcome in `src/data/food.json`; `npm test` checks that every place is near a street.

## Data sources

- Tel Aviv-Jaffa neighborhood boundaries: the [Tel Aviv-Yafo municipality's GIS](https://gisn.tel-aviv.gov.il/arcgis/rest/services/IView2/MapServer/511) (neighborhoods layer).
- Street map: [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL), by way of [Overture Maps](https://overturemaps.org/)' transportation and base data, read from the 2026-10-21 release.
- Restaurant and bar positions: [Overture Maps](https://overturemaps.org/) places (CDLA Permissive 2.0, with OpenStreetMap and Meta sources), read once from the 2026-10-21 release. The list, names and facts were written for Landfall.
