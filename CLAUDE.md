# Baregel

Baregel (ברגל) is a daily game about Tel Aviv's restaurants and bars: plain TypeScript and Vite in `src/`, a Cloudflare Worker in `worker/`. The README covers the rules, setup and the file layout.

The game's own code is in `src/baregel/`. `src/streets.ts`, `src/pin.ts`, `src/random.ts`, `src/dom.ts` and `src/data/` were copied from Landfall (omer-riv/find-countries) and are kept to what Baregel uses.

- All text goes in `src/baregel/words.ts`, in Hebrew and English.
- Each day's places must come from the day's seed (`src/baregel/daily.ts`), never `Math.random`, so everyone gets the same day.
- The three looks (`layla`, `shuk`, `tafrit`) are CSS variables at the top of `src/baregel/style.css`; a change to one look's styles should be checked in the other two.

## Checks

```sh
npm test
npm run typecheck
```

`npm run serve` runs the real Worker locally (standings); `npm run dev` runs the game alone.
