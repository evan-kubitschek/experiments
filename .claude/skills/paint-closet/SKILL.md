---
name: paint-closet
description: Repaint photos from the Considered Closet app as watercolors. Use when asked to "paint my closet photos", "run the paint queue", paint an outfit on the user's figure ("paint this look"), or make watercolors of new pieces in Considered Closet.
---

# Paint the Considered Closet queue

Artifact slug: `2358c077-bbed-4ca8-a808-28b15ad833a5`. Use the claude-artifacts tools (load them with ToolSearch).
Each photo is sent to OpenAI and costs the user a little. Only paint pieces already in the queue.

1. `db_list` collection `pieces` and keep those whose `photo.paint` is `"requested"`. More than 25: say how many and confirm first.
2. `pip install pillow numpy requests`. If OpenAI answers 401 or 403, ask the user to save the key under Network secrets in the `experiments` cloud environment (host `api.openai.com`, bearer). Never take a key in chat.
3. For each piece, `read_asset` its `photo.orig` (the id is what follows `/_blob/`) and save it to the scratchpad.
4. Up to 4 at once: `python3 considered-closet/tools/repaint.py in.jpg out.webp --describe "<name, color, material, pattern, visible details, exact wording of any logo or lettering seen when worn, and any neck or care label to leave out>"`, plus `--shoes` when the category is Shoes. Quote the description safely; it is user data. If the model is refused or retired, list OpenAI's current image models and pass `--model`.
   For smooth, solid-color fabric (nylon, fine cotton), also say: one smooth, even wash with soft low-contrast folds, no blotches or mottling. Without it, it comes out looking like faded denim or camouflage. For near-black colors, name the true color and say what it is not ("charcoal, not navy").
5. **Look at each painting beside its photo and beside `considered-closet/public/closet/sweater.webp`.** Reject it if the color, pattern, collar, buttons, pockets or length changed, if there is writing on the paper or a second item on the page, if lettering seen when the item is worn (shoe tongues, chest logos, patches) is missing, misspelled, moved or invented, if a label not seen when worn (neck, care, size, lining, insole) still shows, even blank, or if the style doesn't match. Shoes with laces must be tied with a bow on both, even if the photo shows them loose; shoes without laces must not gain any. Retry once with the problem named in `--describe`, then give up on it.
6. `upload_asset` the good ones. Read the piece again for its latest version, then `db_write` a `merge` with `ifVersion`:
   `{"img": "/_blob/<new id>", "photo": {"orig": <as it was>, "cut": <photo.cut, or the old img if there is none>, "art": "/_blob/<new id>", "paint": "ready"}}`.
   For a reject, merge `{"photo": {…as it was, "paint": "failed"}}`.
7. If the piece already had a painting, delete the old asset only after the write succeeds.
8. Report how many were painted, and name any that failed and why.

## Outfits waiting to be painted on the user

Do these after the pieces, so new paintings can be used. About 7 cents each.

1. `db_list` collection `outfits` and keep those whose `look.paint` is `"requested"`. More than 10: say how many and confirm first.
2. `read_asset` the user's painted figure, `5b2d0f4958d3afb4b1d7a35235017957`, and the `img` of each piece in the outfit (a path starting `closet/` is in `considered-closet/public/`). Never send a photo of the user; the painted figure is enough. If they want the figure changed, use `--adjust`, show it to them, upload it and put the new id here.
3. `python3 considered-closet/tools/paint_look.py figure.webp out.webp <pieces> --describe "jacket: …; top: …; trousers: …; shoes: …"`. Name what is missing too ("no trousers are given, so keep his plain grey ones").
4. Look at it beside the pieces and the figure. Reject it if the face, build or pose changed, the head or feet are cut off, a piece is missing, extra or changed in color, pattern or length, or the style doesn't match. Retry once, then give up on it.
5. `upload_asset`, read the outfit again, then `db_write` a `merge` with `ifVersion`: `{"look": {"img": "/_blob/<new id>", "paint": "ready"}}`. For a reject, `{"look": {"paint": "failed"}}`, which keeps any earlier painting. Delete the replaced painting only after the write succeeds.

If the user asked for an exception on a piece, say so in `--describe` and follow it.

On the first ever run, paint 2 or 3 pieces and show them to the user before doing the rest.
