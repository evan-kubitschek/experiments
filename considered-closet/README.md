# Considered Closet

A personal closet tracker, outfit and week planner, spending review and wishlist. Pieces you wear stay vivid; forgotten ones slowly fade. React + TypeScript + Vite, with no server to run.

```
npm install
npm run dev      # local site
npm test         # rules: dates, fading, suggestions, learning, gaps
npm run build    # static site in dist/
```

On its private claude.ai page, the closet syncs between devices through that page's own database, which only its owner can read. Photos are stored beside it. Anywhere else, everything is saved only in this browser's localStorage, and clearing site data erases it. If storage is full or blocked, the app keeps working from memory and says so.

Weather comes from [Open-Meteo](https://open-meteo.com/) (no key). claude.ai pages can't call other sites, so there Claude looks the forecast up when asked. It can always be typed in by hand.

Photos have their background removed in the browser (`public/cutout/`, shared with `wardrobe/app/`). On claude.ai, Claude can fill in the details from the photo. Watercolors are painted by OpenAI in a Claude Code session: pieces wait in a queue until someone runs the `paint-closet` skill, which uses `tools/repaint.py`. The same skill paints saved outfits on the owner's watercolor figure with `tools/paint_look.py`; the figure is kept with the synced closet, not in this repository.

- `src/lib.ts`: dates, seasons, cost per wear, fading, saving, photo handling
- `src/stylist.ts`: suggestions, learning, style summary, gaps
- `src/weather.ts`: reading forecasts, and how well a piece suits the weather
- `src/insights.ts`: spending, letting go, year in review, streaks, earning a wish
- `src/sync.ts`: merging this device's changes with the synced copy (`useSync.ts` connects it to the app)
- `src/sample.ts`: the sample closet, and repair of saved data
- `public/closet/`: the sample watercolors, from the original Quiet Closet. Any 3:4 WebP with the same file name can replace one.

Headings use Hanken Book (SIL Open Font License, see `src/assets/HANKEN-LICENSE.txt`).
