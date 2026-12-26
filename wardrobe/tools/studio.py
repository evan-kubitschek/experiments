#!/usr/bin/env python3
"""Redraw one clothing photo as a clean product shot, then frame it like every other item.

  python3 studio.py in.jpg out.webp --provider gemini|openai [--describe "teal jacket, tan corduroy collar"]

In a Claude Code cloud session the API key is a saved network secret that the proxy adds to the
request, so no key is needed here. Elsewhere, set GEMINI_API_KEY or OPENAI_API_KEY.
Needs: pip install onnxruntime pillow numpy requests
"""
import argparse, base64, io, os, sys
from pathlib import Path
import numpy as np, onnxruntime as ort, requests
from PIL import Image, ImageOps

MODEL = Path(__file__).resolve().parent.parent / 'app/vendor/u2netp.onnx'
PROMPT = """Turn this photo into a professional e-commerce product photo of the exact same item.
{pose}
Remove the hanger, any person, hands, room and other objects.
Keep the item itself identical: same colours, fabric and texture, pattern scale and placement, collar, buttons, zips, pockets, stitching, labels, logos and lettering, and signs of wear. Do not add, remove, restyle or invent any detail. If it is open, keep it open; if it is fastened, keep it fastened.
Soft, even studio light. Plain flat light grey (#D4D4D4) background with no shadow, props or text. Square image with a margin around the item."""

POSE = {
    'flat': 'Show it as if it had been perfectly steamed and laid flat, photographed from directly above: centred, whole, upright and symmetrical, sleeves straight and relaxed beside the body, hems level, with no creases from handling or storage. Shoes: the pair, side by side. Bags and accessories: laid or standing naturally.',
    'mannequin': 'Show it front on, centred, whole and upright, as an invisible-mannequin shot with a natural worn shape: both sides hanging evenly, sleeves relaxed at the sides, with no creases from handling or storage. Shoes: the pair, side by side, three-quarter view. Bags and accessories: standing or laid naturally.',
}


def gemini(jpg, prompt, model):
    r = requests.post(f'https://generativelanguage.googleapis.com/v1beta/models/{model or "gemini-2.5-flash-image"}:generateContent',
                      headers={'x-goog-api-key': os.environ.get('GEMINI_API_KEY', 'placeholder')}, timeout=180,
                      json={'contents': [{'parts': [{'text': prompt}, {'inlineData': {'mimeType': 'image/jpeg', 'data': base64.b64encode(jpg).decode()}}]}],
                            'generationConfig': {'responseModalities': ['IMAGE'], 'imageConfig': {'aspectRatio': '1:1'}}})
    check(r)
    for c in r.json().get('candidates', []):
        for p in c.get('content', {}).get('parts', []):
            if 'inlineData' in p: return base64.b64decode(p['inlineData']['data'])
    sys.exit('Gemini returned no image: ' + r.text[:400])


def openai(jpg, prompt, model):
    # Ask for real transparency: it keeps white clothes intact, where a cutout model can lose them.
    data = {'model': model or 'gpt-image-2.6-sunburst', 'size': '1024x1024', 'quality': 'medium', 'output_format': 'png',
            'background': 'transparent', 'prompt': prompt.replace('Plain flat light grey (#D4D4D4) background', 'Fully transparent background')}
    def send():
        return requests.post(os.environ.get('OPENAI_BASE_URL', 'https://api.openai.com/v1') + '/images/edits', data=data, timeout=240,
                             headers={'Authorization': 'Bearer ' + os.environ.get('OPENAI_API_KEY', 'placeholder')}, files={'image': ('item.jpg', jpg, 'image/jpeg')})
    r = send()
    if r.status_code == 400 and 'background' in r.text:      # this model can't do transparency
        data.update(background='opaque', prompt=prompt); r = send()
    check(r)
    return base64.b64decode(r.json()['data'][0]['b64_json'])


def check(r):
    if not r.ok: sys.exit(f'{r.status_code} from {r.url.split("/")[2]}: {r.text[:500]}')


def cut_and_frame(im, size=1000, fill=.86):
    """Same framing as app/photo.js, so studio photos and cutouts line up."""
    if im.mode == 'RGBA' and np.asarray(im)[..., 3].min() < 10: return place(im, np.asarray(im)[..., 3], size, fill)
    im = im.convert('RGB')
    s = ort.InferenceSession(str(MODEL), providers=['CPUExecutionProvider'])
    a = np.asarray(im.resize((320, 320), Image.LANCZOS)).astype(np.float32); a /= max(a.max(), 1)
    x = ((a - [.485, .456, .406]) / [.229, .224, .225]).transpose(2, 0, 1)[None].astype(np.float32)
    m = s.run([s.get_outputs()[0].name], {s.get_inputs()[0].name: x})[0][0, 0]
    m = (m - m.min()) / (np.ptp(m) or 1)
    m = np.asarray(Image.fromarray((m * 255).astype(np.uint8)).resize(im.size, Image.BICUBIC)) / 255
    t = np.clip((m - .4) / .4, 0, 1); alpha = (255 * t * t * (3 - 2 * t)).astype(np.uint8)
    out = im.convert('RGBA'); out.putalpha(Image.fromarray(alpha))
    return place(out, alpha, size, fill)


def place(out, alpha, size, fill):
    ys, xs = np.where(alpha > 60)
    if not len(xs): sys.exit('Could not find the item in the generated picture.')
    out = out.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)); k = size * fill / max(out.size)
    out = out.resize((round(out.width * k), round(out.height * k)), Image.LANCZOS)
    card = Image.new('RGBA', (size, size)); card.paste(out, ((size - out.width) // 2, (size - out.height) // 2)); return card


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('src'); p.add_argument('dst')
    p.add_argument('--provider', choices=['gemini', 'openai'], required=True); p.add_argument('--model'); p.add_argument('--describe', default=''); p.add_argument('--pose', choices=list(POSE), default='flat')
    p.add_argument('--no-generate', action='store_true', help='only cut out and frame the input')
    o = p.parse_args()
    im = ImageOps.exif_transpose(Image.open(o.src)).convert('RGB'); im.thumbnail((1536, 1536))
    if not o.no_generate:
        b = io.BytesIO(); im.save(b, 'JPEG', quality=92)
        prompt = PROMPT.replace('{pose}', POSE[o.pose]) + (f'\nThe item is: {o.describe}' if o.describe else '')
        im = Image.open(io.BytesIO({'gemini': gemini, 'openai': openai}[o.provider](b.getvalue(), prompt, o.model)))
    cut_and_frame(im).save(o.dst, 'WEBP', quality=90)
    print('saved', o.dst)
