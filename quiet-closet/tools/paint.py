"""Paints the sample garments as loose watercolors. Usage: python3 tools/paint.py [id ...]
Needs numpy, scipy and pillow. Shapes live on a 100 x 133 sheet and are laid down as warped, layered washes."""
import sys, zlib
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter as blur, map_coordinates, zoom

W, H, K = 768, 1024, 7.68
OUT = Path(__file__).parent.parent / 'public' / 'closet'
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

def noise(rng, cell, octaves=4):
    out, amp = np.zeros((H, W), np.float32), 1.
    for _ in range(octaves):
        g = rng.standard_normal((int(H / cell) + 4, int(W / cell) + 4)).astype(np.float32)
        z = zoom(g, cell, order=3)[:H, :W] if cell > 1.5 else rng.standard_normal((H, W)).astype(np.float32)
        out += amp * z; amp *= .5; cell = max(1, cell / 2)
    return out / out.std()

def rgb(h): return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def mirror(half): return [(50 + x, y) for x, y in half] + [(50 - x, y) for x, y in reversed(half)]
def curve(pts, closed=True, n=10):
    p = np.array(pts, float); N = len(p); out = []
    for i in range(N if closed else N - 1):
        a, b, c, d = (p[(i + j) % N] if closed else p[min(max(i + j, 0), N - 1)] for j in (-1, 0, 1, 2))
        for t in np.linspace(0, 1, n, endpoint=False):
            m1, m2 = (c - a) * .28, (d - b) * .28
            out.append((2*t**3 - 3*t**2 + 1) * b + (t**3 - 2*t**2 + t) * m1 + (-2*t**3 + 3*t**2) * c + (t**3 - t**2) * m2)
    if not closed: out.append(p[-1])
    return [tuple(q * K) for q in out]
def fill(*shapes):
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im)
    for s in shapes: d.polygon(curve(s), fill=255)
    return np.asarray(im, np.float32) / 255
def line(pts, w):
    im = Image.new('L', (W, H)); d = ImageDraw.Draw(im); q = curve(pts, False)
    d.line(q, fill=255, width=max(1, int(w * K)), joint='curve')
    return np.asarray(im, np.float32) / 255

class Sheet:
    def __init__(self, name):
        self.r = np.random.default_rng(zlib.crc32(name.encode())); self.ab = np.zeros((H, W, 3), np.float32)
        self.grain = noise(self.r, 5, 3)
    def warp(self, m, amt, cell):
        return map_coordinates(m, [yy + noise(self.r, cell) * amt, xx + noise(self.r, cell) * amt], order=1, mode='constant')
    def wash(self, shapes, a, b=None, strength=1., rag=3.2, soft=2.2, bleed=.13):
        """A wet body of color: a drifts into b, pigment pools at the edge, a little escapes."""
        base = fill(*shapes); a, b = rgb(a), rgb(b or a)
        mix = np.clip(.5 + noise(self.r, 170, 3) * .38, 0, 1)[..., None]
        pigment = -np.log(np.clip(a * mix + b * (1 - mix), .02, .995))
        dens = np.zeros((H, W), np.float32)
        for i in range(3):
            m = blur(self.warp(base, rag * (1 + i * .55), 64), soft * (1 + i * .8))
            dens += m * np.clip(.34 + .15 * noise(self.r, 120, 4), .06, .8)
        m = blur(self.warp(base, rag, 50), soft)
        rim = np.clip(m - blur(m, 11), 0, 1) * np.clip(.6 + .5 * noise(self.r, 90, 2), 0, 1.6)
        for _ in range(3):   # blooms: water pushes pigment outward and leaves a pale flower
            ys, xs = np.nonzero(base > .5); j = self.r.integers(len(ys)); rad = self.r.uniform(35, 80)
            d = np.hypot(xx - xs[j], yy - ys[j]) + noise(self.r, 40, 3) * 11
            dens *= 1 - .42 * np.exp(-(d / rad) ** 4); dens += m * .16 * np.exp(-((d - rad * 1.08) / 7) ** 2)
        halo = blur(self.warp(base, 16, 90), 17) * np.clip(noise(self.r, 80, 3) * .6, 0, 1) * bleed
        dens = (dens + rim * .75 + halo) * (1 + self.grain * .085)
        self.ab += np.clip(dens, 0, None)[..., None] * pigment * strength
    def stroke(self, pts, w, c, strength=.6, soft=1.6):
        m = blur(self.warp(line(pts, w), 2.4, 40), soft) * np.clip(.75 + .32 * noise(self.r, 60, 3), .1, 1.5)
        self.ab += (m * (1 + self.grain * .08))[..., None] * -np.log(np.clip(rgb(c), .02, .995)) * strength
    def lift(self, pts, w, amt=.5, soft=2.5):
        self.ab *= (1 - amt * blur(self.warp(line(pts, w), 2, 40), soft))[..., None]
    def both(self, f, pts, *a, **k):
        flip = lambda q: [(100 - x, y) for x, y in q]
        f(pts, *a, **k); f([flip(q) for q in pts] if isinstance(pts[0], list) else flip(pts), *a, **k)
    def drops(self, c, n=7):
        for _ in range(n):
            x, y, r = self.r.uniform(12, 88), self.r.uniform(16, 122), self.r.uniform(.25, .75)
            self.ab += (blur(((xx - x*K) ** 2 + (yy - y*K) ** 2 < (r*K) ** 2).astype(np.float32), 1.2) * .3)[..., None] * -np.log(rgb(c))
    def save(self, name):
        t = np.random.default_rng(7); tooth = blur(t.standard_normal((H, W)).astype(np.float32), 1.3); tooth /= tooth.std()
        near = np.clip(blur(self.ab.sum(2), 60) * 2.2, 0, 1)      # paper tooth shows near paint and fades to clean margins
        img = np.exp(-self.ab) * (1 - np.clip(tooth, -2, 2) * .011 * near)[..., None]
        Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(OUT / f'{name}.webp', quality=84, method=6)

LONG = [(0, 27), (8, 24), (23, 29), (31, 42), (39, 86), (31, 90), (23.5, 53), (24.5, 103), (0, 105)]
def folds(s, c, k=.3):
    s.both(s.stroke, [(27, 52), (30, 66), (28, 84)], 1.6, c, k, 6); s.both(s.stroke, [(36, 90), (40, 96), (37, 101)], 1.8, c, k, 7)
def sleeves(s, c, k=.5): s.both(s.stroke, [(27, 47), (26.5, 60), (26, 78)], .8, c, k, 2.5)

def shirt(s):
    d = '#2a3f7e'; s.wash([mirror(LONG)], '#4a68ad', '#6f86c4'); sleeves(s, d); folds(s, d)
    s.both(s.wash, [[(50, 34), (41, 24), (45, 21.5), (52, 28)]], '#3c559b', strength=.8, rag=1.2, soft=1.3, bleed=0)
    s.stroke([(50, 32), (50.4, 66), (50, 103)], .8, d, .6); [s.stroke([(51.8, y), (52.3, y + .2)], .9, d, .9, 1) for y in (42, 54, 66, 78, 90)]
    s.stroke([(55, 48), (64, 48), (63.5, 58), (59.5, 60), (55.5, 58), (55, 48)], .5, d, .4)
def knit(s, a, b, d, neck):
    L = [(0, 27), (9, 24.5), (25, 30), (34, 44), (42, 88), (32, 93), (25.5, 57), (26, 100), (0, 102)]
    s.wash([mirror(L)], a, b, rag=4); sleeves(s, d); folds(s, d, .35)
    s.wash([mirror([(0, 99), (26, 97), (25, 105), (0, 107)])], a, strength=.7, rag=2, bleed=0)
    s.both(s.wash, [[(8, 86), (18, 91), (17, 97), (7, 92)]], a, strength=.7, rag=2, bleed=0)
    for x in range(27, 75, 4): s.stroke([(x, 99.5), (x, 105)], .5, d, .4)
    for x in (36, 43, 57, 64): s.stroke([(x, 44), (x + .8, 66), (x - .4, 95)], .7, d, .22, 3)
    if neck == 'crew': s.stroke([(41.5, 25), (45, 30.5), (50, 32), (55, 30.5), (58.5, 25)], 2.4, d, .5)
    else:
        s.wash([[(42, 13), (58, 13), (59.5, 28), (50, 32), (40.5, 28)]], a, b, strength=1.1, rag=2, bleed=0)
        s.stroke([(41.5, 21), (50, 23.5), (58.5, 21)], .9, d, .55); s.stroke([(41, 28), (50, 32), (59, 28)], .8, d, .55)
def sweater(s): knit(s, '#d9c19b', '#e5d3b4', '#a58457', 'crew')
def turtleneck(s): knit(s, '#9298a2', '#b0b3b9', '#565d6b', 'roll')
def coat(s):
    d = '#23262f'; s.wash([mirror([(0, 22), (9, 18), (25, 24), (33, 40), (40, 88), (31, 91), (25, 54), (29, 118), (0, 120)])], '#5a5f6c', '#7b7d88', 1.15); sleeves(s, d); folds(s, d, .4)
    s.both(s.wash, [[(50, 58), (39, 40), (37, 30), (42, 19), (46, 25)]], '#434853', strength=.8, rag=1.5, soft=1.5, bleed=0)
    s.stroke([(50, 58), (51, 86), (50.5, 119)], .9, d, .6)
    for x, y in ((46, 64), (55, 64), (46, 76), (55, 76)): s.stroke([(x, y), (x + .5, y + .3)], 1.7, d, 1, 1.2)
    s.both(s.stroke, [(30, 86), (41, 84)], 1.3, d, .55)
def cardigan(s):
    d = '#5f7350'; s.wash([mirror([(0, 52), (8, 25), (23, 29), (32, 43), (40, 88), (31, 92), (24, 55), (25, 101), (0, 103)])], '#a3b290', '#c0c8ad'); sleeves(s, d); folds(s, d)
    s.lift([(50, 46), (50, 104)], 1, .6); s.both(s.stroke, [(41, 25), (45, 40), (48.2, 53), (48.2, 102)], 1.9, d, .42)
    for y in (57, 67, 77, 87, 97): s.stroke([(51.6, y), (52, y + .2)], 1.4, '#5b4630', .8, 1)
    s.both(s.stroke, [(31, 83), (43, 83)], .8, d, .5)
def tee(s):
    d = '#8792a8'; s.wash([mirror([(0, 32), (9, 25), (24, 30), (40, 51), (30, 59), (24, 51), (25, 104), (0, 106)])], '#d5dae4', '#e6e1da', 1.05, bleed=.22)
    s.both(s.stroke, [(26, 49), (25.5, 62)], .9, d, .5, 2.5); s.both(s.stroke, [(12, 50), (21, 57.5)], .5, d, .5); folds(s, d, .32)
    s.stroke([(41, 26), (45, 32.5), (50, 34), (55, 32.5), (59, 26)], 1.5, d, .5); s.stroke([(26, 103), (50, 104.5), (74, 103)], .5, d, .5)
def legs(s, a, b, d, hip, hem, inner, crease=True):
    s.wash([mirror([(0, 19), (14.5, 18), (hip, 42), (hem, 118), (inner, 119.5), (1.2, 56)])], a, b, 1.05); s.stroke([(35.5, 22.5), (50, 23.5), (64.5, 22.5)], .7, d, .55)
    s.stroke([(50, 24), (50.4, 40), (50, 55)], .8, d, .6); s.both(s.stroke, [(47, 56), (44, 70), (45, 88)], 1.6, d, .32, 6); s.both(s.stroke, [(40, 25), (34.5, 36)], .7, d, .5)
    if crease: s.both(s.stroke, [(41, 32), (50 - (hem + inner) / 2, 117)], .8, d, .38, 2.5)
def trousers(s): legs(s, '#34456f', '#566893', '#18223f', 20, 28, 5); s.both(s.stroke, [(43, 26), (42, 40)], .7, '#18223f', .5)
def chinos(s): legs(s, '#dccaa6', '#e9dcc3', '#a68c60', 20, 28, 5)
def jeans(s):
    legs(s, '#8db0d3', '#aec8e0', '#4c739f', 18.5, 17.5, 5.5, False); s.both(s.lift, [(40, 48), (41, 64), (40, 84)], 6, .4, 14)
    s.both(s.stroke, [(33.5, 115.5), (44, 116.5)], .6, '#4c739f', .6); s.stroke([(50, 21), (50.4, 21.2)], 1.5, '#8a5a33', .9, 1)
def skirt(s):
    d = '#4c5227'; s.wash([mirror([(0, 32), (14, 31), (20, 52), (34, 104), (17, 108), (0, 109)])], '#7f8548', '#a0a26c'); s.stroke([(36, 36), (50, 37), (64, 36)], .8, d, .6)
    for i in range(-5, 6): s.stroke([(50 + i * 2.4, 38), (50 + i * 4, 68), (50 + i * 6.1, 107)], 1, d, .42, 2.2)
def jacket(s):
    d = '#233f6b'; s.wash([mirror([(0, 28), (9, 24), (26, 29), (34, 44), (41, 87), (32, 91), (26, 55), (27, 98), (0, 100)])], '#4a6d9f', '#7191ba', 1.1); sleeves(s, d, .6); folds(s, d)
    s.both(s.wash, [[(50, 35), (40, 24), (45, 21), (52, 29)]], '#3b5b8c', strength=.8, rag=1.2, soft=1.3, bleed=0); s.stroke([(50, 33), (50.4, 66), (50, 99)], .9, d, .65)
    for y in (41, 54, 67, 80, 92): s.stroke([(52, y), (52.4, y + .2)], 1.4, '#9a6a3a', .9, 1)
    for box in ([(29, 72), (43, 72), (43, 90), (29, 90), (29, 72)], [(57, 72), (71, 72), (71, 90), (57, 90), (57, 72)], [(57, 44), (68, 44), (68, 56), (57, 56), (57, 44)]): s.stroke(box, .6, d, .5)
def pair(s, f): f(-1); f(1)
def sole(c, k): return [(c + k * x, y) for x, y in [(-1, 28), (8, 31), (13, 44), (11, 62), (9.5, 78), (10, 94), (5, 104), (-5, 104), (-9.5, 94), (-9, 78), (-11, 60), (-10, 42)]]
def sneakers(s):
    d = '#7f8898'
    def one(k):
        c = 50 + k * 17; s.wash([sole(c, k)], '#d9dbe0', '#e7dfd2', 1.15, bleed=.2); s.stroke(sole(c, k) + [sole(c, k)[0]], 1.1, d, .5, 2)
        s.wash([[(c - 5.5, 74), (c + 5.5, 74), (c + 6, 94), (c, 99), (c - 6, 94)]], '#a4a9b6', '#c0b8ac', 1.1, 1.6, bleed=0); s.stroke([(c - 8.5, 45), (c, 40.5), (c + 8.5, 45)], .9, d, .6)
        s.stroke([(c - 4.5, 50), (c - 5, 74)], .7, d, .4); s.stroke([(c + 4.5, 50), (c + 5, 74)], .7, d, .4)
        for y in (52, 57.5, 63, 68.5): s.stroke([(c - 5.5, y), (c + 5.5, y + 2.6)], .8, '#5c6a8c', .55, 1.2); s.stroke([(c + 5.5, y), (c - 5.5, y + 2.6)], .7, '#5c6a8c', .4, 1.2)
    pair(s, one)
def loafers(s):
    d = '#4a2713'
    def one(k):
        c = 50 + k * 17; s.wash([sole(c, k)], '#94603a', '#b48056', 1.2); s.wash([[(c - 6, 64), (c, 60), (c + 6, 64), (c + 6.2, 92), (c, 99), (c - 6.2, 92)]], '#5a3520', '#7a5138', 1.15, 1.6, bleed=0)
        s.stroke([(c - 9.5, 56), (c, 52.5), (c + 9.5, 56)], 3.2, d, .55); s.stroke([(c - 7.5, 49), (c - 6, 38), (c, 34.5), (c + 6, 38), (c + 7.5, 49)], .8, d, .6); s.lift([(c - 4, 40), (c - 4.5, 47)], 1.6, .35)
    pair(s, one)
def boots(s):
    d = '#0e0f14'
    for dx, dy in ((-24, -13), (17, 5)):
        q = lambda p: [(50 + (x - 58) * .82 + dx + 2, 66 + (y - 62) * .95 + dy) for x, y in p]
        s.wash([q([(39, 28), (58, 28), (58, 58), (62, 70), (76, 76), (82, 84), (81, 90), (38, 90), (37, 74), (40, 56)])], '#3b3d49', '#5d5f6e', 1.15, 2.2)
        s.stroke(q([(37, 91), (60, 91), (82, 90.5)]), 1.6, d, .7); s.stroke(q([(39, 93.5), (47, 93.5)]), 2.2, d, .7)
        s.wash([q([(46, 36), (54, 36), (53, 60), (47, 62)])], d, strength=.5, rag=1.2, bleed=0); s.lift(q([(66, 77), (74, 81)]), 1.8, .4)
def scarf(s):
    d = '#5f86b4'
    s.wash([[(41, 16), (55, 14), (70, 17), (72, 40), (69, 66), (73, 92), (70, 109), (54, 111), (52, 90), (50, 60), (43, 38)]], '#b3cee7', '#cfdff0', 1, 3.4)
    s.wash([[(31, 20), (45, 14), (57, 16), (56, 40), (51, 64), (50, 90), (47, 117), (30, 116), (28, 92), (32, 66), (29, 42)]], '#a4c4e2', '#c3d8ec', 1, 3.4)
    for p in ([(38, 20), (36, 44), (39, 68), (35, 92), (36, 114)], [(46, 18), (47, 42), (43, 68), (43, 114)], [(62, 18), (64, 44), (60, 70), (64, 108)], [(55, 18), (55, 42), (51.5, 64), (51, 88)]): s.stroke(p, 1.1, d, .4, 2.8)
    for x in range(31, 48, 2): s.stroke([(x, 115), (x - .3, 121)], .4, d, .5, .9)
    for x in range(55, 71, 2): s.stroke([(x, 109), (x + .3, 115)], .4, d, .5, .9)
def tote(s):
    d = '#8a6b42'
    for w, k in ((2.2, .85), (1, .5)): s.stroke([(35, 60), (36, 30), (43, 17), (50, 14.5), (57, 17), (64, 30), (65, 60)], w, '#8d5a34', k, 1.6)
    s.wash([[(24, 46), (50, 47), (76, 46), (80, 108), (50, 112), (20, 108)]], '#dfcdab', '#ebdfc8', 1.1); s.stroke([(24.5, 51), (50, 52), (75.5, 51)], .6, d, .5)
    s.both(s.stroke, [(35, 45), (35, 63)], 3, '#7c4b29', .85, 1.4); s.both(s.stroke, [(25, 104), (31, 92), (30, 74)], 1.6, d, .3, 6); s.stroke([(42, 108), (52, 98), (61, 108)], 1.6, d, .25, 7)

SETS = dict(shirt=shirt, sweater=sweater, coat=coat, cardigan=cardigan, tee=tee, trousers=trousers, skirt=skirt, jeans=jeans, jacket=jacket, sneakers=sneakers, loafers=loafers, scarf=scarf, turtleneck=turtleneck, boots=boots, chinos=chinos, tote=tote)
DROP = dict(shirt='#6f86c4', coat='#7b7d88', cardigan='#a9b98a', trousers='#566893', skirt='#a0a26c', jeans='#8db0d3', jacket='#7191ba', loafers='#b48056', scarf='#a4c4e2', boots='#5d5f6e')
if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for n in sys.argv[1:] or SETS: s = Sheet(n); SETS[n](s); n in DROP and s.drops(DROP[n]); s.save(n)
