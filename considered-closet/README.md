# Considered Closet

A personal closet tracker, outfit planner and wishlist. Pieces you wear stay vivid; forgotten ones slowly fade. React + TypeScript + Vite, with no server to run.

```
npm install
npm run dev      # local site
npm test         # rules: dates, fading, suggestions, learning, gaps
npm run build    # static site in dist/
```

On its private claude.ai page, the closet syncs between devices through that page's own database, which only its owner can read. Photos are stored beside it. Anywhere else, everything is saved only in this browser's localStorage, and clearing site data erases it. If storage is full or blocked, the app keeps working from memory and says so.

- `src/lib.ts`: dates, cost per wear, fading, saving, photo handling
- `src/sync.ts`: merging this device's changes with the synced copy (`useSync.ts` connects it to the app)
- `src/stylist.ts`: suggestions, learning, style summary, gaps
- `src/sample.ts`: the sample closet, and repair of saved data
- `public/closet/`: the sample watercolors, from the original Quiet Closet. Any 3:4 WebP with the same file name can replace one.
