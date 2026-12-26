# Considered Closet

A personal closet tracker, outfit planner and wishlist. Pieces you wear stay vivid; forgotten ones slowly fade. React + TypeScript + Vite, with no backend or accounts.

```
npm install
npm run dev      # local site
npm test         # rules: dates, fading, suggestions, learning, gaps
npm run build    # static site in dist/
```

Everything is saved in this browser's localStorage, so it doesn't sync between devices, and clearing site data erases it. If storage is full or blocked, the app keeps working from memory and says so.

- `src/lib.ts`: dates, cost per wear, fading, saving, photo handling
- `src/stylist.ts`: suggestions, learning, style summary, gaps
- `src/sample.ts`: the sample closet, and repair of saved data
- `tools/paint.py`: paints the sample watercolors into `public/closet/` (needs numpy, scipy and pillow). Any 3:4 WebP with the same file name can replace one.
