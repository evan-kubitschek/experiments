#!/usr/bin/env python3
"""Dress the owner's painted figure in one outfit, or adjust the figure itself.

  python3 paint_look.py figure.webp out.webp piece1.webp piece2.webp ... --describe "jacket: ...; top: ...; shoes: ..."
  python3 paint_look.py figure.webp out.webp --adjust "a little broader in the shoulders"

Only paintings are sent, never a photo of a person. Setup and key are the same as repaint.py.
"""
import argparse, base64, io, os, sys
import numpy as np, requests
from PIL import Image

KEEP = """The first image is a loose watercolor of a man, the owner of this wardrobe app. Paint the same man again: same face, head, beard, skin, pose, size and place on the page, same loose wet-on-wet brushwork, with the face just as soft and lightly detailed.
"""
PAGE = """
Show the whole figure from the top of the head to the soles of the shoes, with bare paper all around. He is the only thing on the page: plain cream watercolor paper, no background, shadow, border, caption or signature."""
DRESS = """The other images are paintings of his own clothes, one item each. Dress him in exactly these items and nothing else from them.
Keep every item recognizable: same color and depth, pattern and its placement, collar, buttons, zips, pockets and length. Drape them naturally on his body in a regular fit: he is 5 feet 10, 190 pounds, average build with slightly athletic shoulders, a lean flat chest and lean, unmuscled arms.
Wear a jacket or coat open over the top, so both can be seen. Laced shoes are tied. Trousers fall to the shoes; boots are worn under them.
Lettering or logos that show when worn stay, spelled the same. Neck labels and care tags do not show.
If there is no top, bottom or pair of shoes among the items, keep the plain one he already has on."""


def main():
    p = argparse.ArgumentParser(); p.add_argument('figure'); p.add_argument('dst'); p.add_argument('pieces', nargs='*'); p.add_argument('--describe', default=''); p.add_argument('--adjust', default=''); p.add_argument('--model', default='gpt-image-2.6-sunburst')
    o = p.parse_args()
    if bool(o.pieces) == bool(o.adjust): sys.exit('Give either pieces to wear or --adjust.')
    def png(f):
        im = Image.open(f).convert('RGB'); im.thumbnail((1536, 1536)); b = io.BytesIO(); im.save(b, 'PNG'); return b.getvalue()
    files = [('image[]', (f'{i}.png', png(f), 'image/png')) for i, f in enumerate([o.figure, *o.pieces])]
    prompt = KEEP + (f'Change only this: {o.adjust}' if o.adjust else DRESS + (f'\nThe items are: {o.describe}' if o.describe else '')) + PAGE
    r = requests.post(os.environ.get('OPENAI_BASE_URL', 'https://api.openai.com/v1') + '/images/edits', timeout=240, files=files, headers={'Authorization': 'Bearer ' + os.environ.get('OPENAI_API_KEY', 'placeholder')},
                      data={'model': o.model, 'size': '1024x1536', 'quality': 'high', 'output_format': 'png', 'prompt': prompt})
    if not r.ok: sys.exit(f'{r.status_code} from OpenAI: {r.text[:500]}')
    print('usage', r.json().get('usage'))
    a = np.asarray(Image.open(io.BytesIO(base64.b64decode(r.json()['data'][0]['b64_json']))).convert('RGB')).astype(np.float32)
    # Lift the paper to white, as for the pieces, and widen the page to 3:4 instead of cropping, which would cut off the head and feet.
    paper = np.percentile(np.concatenate([a[:24].reshape(-1, 3), a[:, :24].reshape(-1, 3), a[:, -24:].reshape(-1, 3)]), 35, axis=0)
    if paper.min() < 170: sys.exit('The background is too dark to be paper. Try again.')
    im = Image.fromarray((np.clip(a / paper, 0, 1) * 255).round().astype(np.uint8)); im = im.resize((round(im.width * 1024 / im.height), 1024), Image.LANCZOS)
    page = Image.new('RGB', (768, 1024), 'white'); page.paste(im, ((768 - im.width) // 2, 0)); page.save(o.dst, 'WEBP', quality=90); print('saved', o.dst)


if __name__ == '__main__': main()
