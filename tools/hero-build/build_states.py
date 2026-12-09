#!/usr/bin/env python3
"""Mount Moo's plate composites on the clean background and add drinks in the green strip.

Background: img/hero/bg-clean-leaves-1925.png (rebuilt from hero-bg.webp, plates removed).
Composite scale: 817/818, right-aligned at x=879, y=0.
Drinks: pack-shot cutouts, sized to the relative scale of state #3 (tea 218, coffee 182).
"""
import numpy as np, cv2
from PIL import Image
from scipy import ndimage

W, H = 1925, 817
S = 817 / 818
BG = 'img/hero/bg-clean-leaves-1925.png'
D = 'tools/hero-build/drinks/'
FILES = {'karak': D+'drink-karak.png', 'nescafe': D+'drink-nescafe-cup.png',
         'lacnor': D+'drink-lacnor.png', 'milkco': D+'drink-milkco.png', 'water': D+'drink-water.png'}
SZ = {'karak': 218, 'nescafe': 182, 'lacnor': 323, 'milkco': 242, 'water': 300}

STATES = {
    'state-A-sharqiya.png': ('image-af3625fa.png', [('karak', 985, 520), ('nescafe', 985, 730)]),
    'state-B-gharbiya.png': ('image-f0854b25.png', [('lacnor', 990, 450), ('milkco', 940, 720)]),
    'state-D-fitayir.png':  ('image-55b61d4d.png', [('water', 990, 470), ('nescafe', 985, 760)]),
}

def cut(name, f=1.0):
    im = Image.open(FILES[name]).convert('RGBA')
    a = np.asarray(im)[..., 3]; ys, xs = np.where(a > 10)
    im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    h = int(round(SZ[name] * f)); k = h / im.height
    return im.resize((max(1, int(im.width * k)), h), Image.LANCZOS)

def render(bg, src, spots, out, f=1.0):
    im = Image.open(src).convert('RGBA'); nw, nh = round(im.width * S), round(im.height * S)
    small = im.resize((nw, nh), Image.LANCZOS); sx = W - nw
    tight = np.zeros((H, W), np.float32); wide = np.zeros((H, W), np.float32); placed = []
    for name, bx, by in spots:
        i = cut(name, f); x = bx - i.width // 2; y = by - i.height
        placed.append((i, x, y))
        cv2.ellipse(tight, (bx + 3, by - 3), (int(i.width * .44), int(i.width * .115)), 0, 0, 360, 1.0, -1)
        cv2.ellipse(wide, (bx + 6, by + 2), (int(i.width * .56), int(i.width * .16)), 0, 0, 360, 1.0, -1)
    sh = np.clip(ndimage.gaussian_filter(tight, 7) * .36 + ndimage.gaussian_filter(wide, 20) * .20, 0, .62)
    canvas = Image.fromarray((np.clip(bg * (1 - sh[..., None]), 0, 1) * 255).astype(np.uint8)).convert('RGBA')
    canvas.alpha_composite(small, (sx, 0))
    for i, x, y in placed:
        canvas.alpha_composite(i, (x, y))
    canvas.convert('RGB').save(out)
    print(out, [(n, 'x%d-%d' % (x, x + i.width), 'y%d-%d' % (y, y + i.height))
                for (i, x, y), (n, _, _) in zip(placed, spots)])

if __name__ == '__main__':
    bg = np.asarray(Image.open(BG).convert('RGB'), np.float32) / 255.
    for out, (src, spots) in STATES.items():
        render(bg, src, spots, out)
