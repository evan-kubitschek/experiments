#!/usr/bin/env python3
"""Repaint one clothing photo as a watercolor that matches the sample closet.

  python3 repaint.py in.jpg out.webp [--describe "teal jacket, tan corduroy collar"]

In a Claude Code cloud session the OpenAI key is a saved network secret that the proxy adds to the
request, so no key is needed here. Elsewhere, set OPENAI_API_KEY.
Needs: pip install pillow numpy requests
"""
import argparse, base64, io, os, sys
from pathlib import Path
import numpy as np, requests
from PIL import Image, ImageOps

ART = Path(__file__).resolve().parent.parent / 'public/closet'
# Shoes get shoe examples and everything else gets clothes: a shoe example once put loafers under a sweatshirt.
STYLE = {'shoes': ['loafers', 'sneakers', 'boots'], 'other': ['sweater', 'jacket', 'trousers']}
POSE = {'shoes': 'Show the pair side by side', 'other': 'Lay it flat, sleeves relaxed beside the body if it has them'}
PROMPT = """The first image is a photo of one clothing item. The other images show only the painting style to match: do not copy the garments in them.
Paint the item from the first image as a loose wet-on-wet watercolor by the same hand, on the same paper, in the same light as the style images.
{pose}, seen from directly above: whole, upright and centered, with a wide, even margin of bare paper all around.
This one item is the only thing on the page. Nothing from the style images may appear.
Remove the hanger, any person, hands, room and other objects.
Match the item's true color from the photo: the same hue, and just as deep and dark. Do not make it brighter, more orange or more saturated. Let the wash vary only slightly around that color.
Keep the item recognizable: same shape, length, colors, pattern, collar, buttons, zips and pockets. Otherwise do not add or remove details.
Labels and lettering follow one test: would it be seen while the item is worn?
If yes, it is part of the design, so keep it with the same words, place and size: lettering on shoe tongues and sides, chest logos, graphics, embroidery, waistband patches, pocket tabs, branded buttons, zips and buckles.
If no, leave it out completely and continue the plain fabric or lining in its place, with no blank tag: neck labels, care and size tags, lining labels, insole printing.
Never invent lettering.
Plain cream watercolor paper behind it: no shadow, border, signature, caption or marks on the paper itself."""

# Evan wants laced shoes shown tied, even when the photo has them loose.
SHOES = """
If the shoes have laces, show both shoes neatly tied: each with one small, even bow at the top of the lacing, two loops and two short ends resting on the shoe, in the laces' own color and thickness. Do this even if the laces are loose, untied or tucked in the photo. It is the one change allowed to the item. If the shoes have no laces, such as loafers, slip-ons, or zip or buckle styles, do not add any."""


def paint(photo, prompt, model, kind):
    files = [('image[]', ('item.jpg', photo, 'image/jpeg'))] + [('image[]', (f'{s}.webp', (ART / f'{s}.webp').read_bytes(), 'image/webp')) for s in STYLE[kind]]
    r = requests.post(os.environ.get('OPENAI_BASE_URL', 'https://api.openai.com/v1') + '/images/edits', timeout=240, files=files,
                      headers={'Authorization': 'Bearer ' + os.environ.get('OPENAI_API_KEY', 'placeholder')},
                      data={'model': model, 'size': '1024x1536', 'quality': 'high', 'output_format': 'png', 'prompt': prompt})
    if not r.ok: sys.exit(f'{r.status_code} from OpenAI: {r.text[:500]}')
    print('usage', r.json().get('usage'))
    return Image.open(io.BytesIO(base64.b64decode(r.json()['data'][0]['b64_json']))).convert('RGB')


def finish(im):
    """Trim to 3:4 and lift the paper to white, because the app multiplies added pictures onto its own paper."""
    im = ImageOps.fit(im, (768, 1024), Image.LANCZOS); a = np.asarray(im).astype(np.float32)
    edge = np.concatenate([a[:24].reshape(-1, 3), a[-24:].reshape(-1, 3), a[:, :24].reshape(-1, 3), a[:, -24:].reshape(-1, 3)])
    paper = np.percentile(edge, 35, axis=0)
    if paper.min() < 170: sys.exit('The background is too dark to be paper. Try again.')
    a = np.clip(a / paper, 0, 1) * 255; out = Image.fromarray(a.round().astype(np.uint8))
    # The sample paintings cover at most about 92% x 86% of the page, and 80% on average across both. Shrink to match, never enlarge.
    m = 255 - a.min(axis=2) > 38; ys, xs = np.where(m.sum(1) > 6)[0], np.where(m.sum(0) > 6)[0]
    if not len(xs) or not len(ys): sys.exit('Nothing was painted. Try again.')
    box = (max(xs[0] - 12, 0), max(ys[0] - 12, 0), min(xs[-1] + 13, 768), min(ys[-1] + 13, 1024)); w, h = (xs[-1] - xs[0]) / 768, (ys[-1] - ys[0]) / 1024
    k = min(1, .92 / w, .86 / h, .8 / (w * h) ** .5); g = out.crop(box); g = g.resize((round(g.width * k), round(g.height * k)), Image.LANCZOS)
    page = Image.new('RGB', (768, 1024), 'white'); page.paste(g, ((768 - g.width) // 2, (1024 - g.height) // 2)); return page


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('src'); p.add_argument('dst'); p.add_argument('--describe', default=''); p.add_argument('--shoes', action='store_true'); p.add_argument('--model', default='gpt-image-2.6-sunburst')
    o = p.parse_args(); kind = 'shoes' if o.shoes else 'other'
    im = ImageOps.exif_transpose(Image.open(o.src)).convert('RGB'); im.thumbnail((1536, 1536)); b = io.BytesIO(); im.save(b, 'JPEG', quality=92)
    finish(paint(b.getvalue(), PROMPT.replace('{pose}', POSE[kind]) + (SHOES if o.shoes else '') + (f'\nThe item is: {o.describe}' if o.describe else ''), o.model, kind)).save(o.dst, 'WEBP', quality=88)
    print('saved', o.dst)
