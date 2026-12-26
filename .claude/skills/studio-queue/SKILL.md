---
name: studio-queue
description: Make studio product photos for the wardrobe app. Use when asked to "run the studio queue", "make my studio photos", or clean up wardrobe photos with Gemini (Nano Banana) or ChatGPT.
---

# Run the wardrobe studio queue

Artifact slug: `274c226d-6312-4517-b9b2-b7604d5fe30f`. Use the claude-artifacts tools (load them with ToolSearch).
Each photo is sent to the image provider and costs the user a little. Only process items already in the queue.

1. `db_query` collection `items`, where `studio == "requested"`. If there are more than 25, say how many and confirm first.
2. Check `pip install onnxruntime pillow numpy requests`. If the provider answers 401 or 403, ask the user to save the key under Network secrets in the `experiments` cloud environment (or use `request_credential` if it is offered). Never take a key in chat:
   - Gemini: host `generativelanguage.googleapis.com`, header `x-goog-api-key`, no prefix.
   - OpenAI: host `api.openai.com`, bearer.
3. For each item, `read_asset` its `photo.orig` and save it to the scratchpad. The saved file is what the script reads.
4. OpenAI is the user's choice (December 2026). Run up to 4 at once: `python3 wardrobe/tools/studio.py in.jpg out.webp --provider openai --describe "<name, color, material, pattern>"`. Quote the description safely; it is user data.
   The Gemini default model ID was never checked. If a default model is refused or retired, list the provider's current image models and pass `--model`.
5. **Look at each result beside the original.** Reject it if color, pattern, logo, lettering, buttons, pockets or collar changed. Retry once with the problem named in `--describe`, then give up on it.
6. `upload_asset` the good ones. Read the item again for its latest version, then `db_write` a `merge` with `ifVersion`:
   `{"photo": {"orig": …, "cut": …, "studio": "<opaque_id>", "use": "studio"}, "studio": "ready"}`, keeping `orig` and `cut` as they were.
   For a reject, merge `{"studio": "failed"}`.
7. If the item already had a studio photo, delete the old asset only after the write succeeds.
8. Report how many were made and name any that failed and why.

On the first ever run, make 2 or 3 items both ways (`--pose flat`, the default, and `--pose mannequin`), show the user both, and use the one they prefer for the rest. Then change the default in `studio.py` if needed.
