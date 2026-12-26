# Wardrobe

A personal wardrobe tracker that runs as a private Claude artifact.

- **Closet:** add photos in bulk. Each is cut out in the browser onto one shared background, and Claude suggests the details.
- **Wear:** tap what you wore each day.
- **Outfits:** describe the plan and weather, and Claude builds a look using your saved style. Hold pieces, swap them, or build your own.
- **Plan:** calendar of plans and past wears, plus trips with packing lists.
- **Decide:** cost per wear, neglected items, wishlist, and items on the way out.

## How it works

`app/` is plain HTML, CSS and JavaScript with no build step. Publish the folder's files as they are.

| File | What it does |
| --- | --- |
| `app.js` | Views, dialogs and saved data |
| `photo.js` | Reads a photo, applies the mask, centers and scales to 1000 × 1000 |
| `cutout-core.js`, `cutout-worker.js` | Run the U²-Net-P model in a web worker |
| `vendor/` | ONNX Runtime Web 1.22.0 (MIT) and `u2netp.onnx` (Apache 2.0, from the rembg v0.0.0 release) |

The artifact must declare `db`, `assets`, `sample` (with images), `downloads` and `ui`. The `db` rules allow only the owner to read or write.

| Collection | Document |
| --- | --- |
| `items/{id}` | Details, `status`, and `photo: {orig, cut, studio, use}` holding asset ids |
| `wears/{YYYY-MM-DD}` | `items` worn that day |
| `plans/{YYYY-MM-DD}` | `items` and `name` |
| `profile/me` | Style notes Claude reads with each suggestion |
| `outfits/{id}`, `trips/{id}` | Saved sets; trips also hold `packed` |

## Studio photos

New photos are queued to be redrawn as clean product shots by Gemini or OpenAI. The page can't call those services, so a Claude Code session does it: ask Claude to "run the studio queue" (see `.claude/skills/studio-queue`). `tools/studio.py` handles one photo at a time.
