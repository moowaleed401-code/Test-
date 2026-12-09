#!/usr/bin/env python3
"""Portrait hero for phones: logo+text at the top, two plates and two drinks below.

Built from the same material as the desktop states (approved clean background,
the same plate layers and the same top-down drink cutouts), re-laid for a 4:5
canvas so nothing has to be cropped by object-fit:cover on a phone.
"""
import numpy as np, cv2
from PIL import Image
from scipy import ndimage

MW, MH = 800, 1100
BG = '/downloads/bg-clean-leaves-1925.png'      # 1925x817, logo + text baked on the left
LAYER = '/downloads/layer-plates-%s.png'                # transparent plate layers, 1925x817
OUT = '/downloads/m-%s.png'

# desktop slots in the layer canvas
SLOT = {'top': (1222.8, -87.1, 406.7), 'mid': (1278.6, 624.7, 204.9), 'right': (1674.5, 516.4, 335.7)}
EDGE_R = 1925.0                                   # right plate is cut by this edge

# portrait layout: (source role, radius, centre x, centre y)
PLATES = [('mid', 195.0, 215.0, 1020.0), ('right', 319.0, 638.0, 917.0)]  # same scale for both: the right plate keeps covering the mid plate's bite
DRINKS = [('/downloads/td-karak (1).png', '/downloads/td-nescafe (1).png'),
          ('/downloads/td-juice.png', '/downloads/td-choco.png'),
          [(654, 22, 869, 242), (36, 331, 235, 515)],
          ('/downloads/td-waterglass.png', '/downloads/td-nescafe (1).png')]
DRINK_SIZE = 185.0
DRINK_C = [(295.0, 560.0), (515.0, 560.0)]
TEXT_BOX = (40, 0, 840, 570)      # logo+text block inside the background
TEXT_W = 620                       # how wide that block is drawn on the phone


def alpha_paste(base, img, x, y):
    """alpha-composite a straight-alpha RGBA PIL image onto an RGB base at (x, y)"""
    w, h = img.size
    xs0, ys0 = max(0, x), max(0, y)
    xs1, ys1 = min(base.width, x + w), min(base.height, y + h)
    if xs1 <= xs0 or ys1 <= ys0:
        return
    sub = img.crop((xs0 - x, ys0 - y, xs1 - x, ys1 - y))
    region = base.crop((xs0, ys0, xs1, ys1))
    base.paste(Image.composite(sub, region, sub.split()[3]), (xs0, ys0))


def portrait_base():
    bg = Image.open(BG).convert('RGB')
    # plain green with leaves, taken from the right of the background (no text there)
    patch = bg.crop((1050, 0, 1850, 817)).resize((MW, MH), Image.LANCZOS)
    # logo + text block, drawn at TEXT_W wide, soft bottom edge so it melts into the patch
    tb = bg.crop(TEXT_BOX)
    th = int(round(tb.height * TEXT_W / tb.width))
    tb = tb.resize((TEXT_W, th), Image.LANCZOS)
    mask = Image.new('L', tb.size, 255)
    md = np.asarray(mask).astype(np.float32)
    fade = int(th * 0.18)
    md[-fade:, :] = np.linspace(255, 0, fade)[:, None]
    tb.putalpha(Image.fromarray(md.astype(np.uint8)))
    base = patch.copy()
    alpha_paste(base, tb, (MW - TEXT_W) // 2, 6)
    return base


def plate_crop(layer, role):
    cx, cy, r = SLOT[role]
    x0, y0 = int(max(0, cx - r)), int(max(0, cy - r))
    x1, y1 = int(min(layer.width, cx + r)), int(min(layer.height, cy + r))
    part = layer.crop((x0, y0, x1, y1))
    # keep only the plate disc: neighbouring plates can reach into this bounding box
    yy, xx = np.mgrid[0:part.height, 0:part.width]
    inside = ((xx + x0 - cx) ** 2 + (yy + y0 - cy) ** 2) <= (r - 1.0) ** 2
    a = np.asarray(part).copy()
    a[..., 3] = np.where(inside, a[..., 3], 0)
    return Image.fromarray(a, 'RGBA'), (cx - x0, cy - y0), r


def fit_drink(path, size):
    im = Image.open(path).convert('RGBA')
    a = np.asarray(im)
    ys, xs = np.where(a[..., 3] > 10)
    im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    k = size / max(im.width, im.height)
    return im.resize((max(1, int(round(im.width * k))), max(1, int(round(im.height * k)))), Image.LANCZOS)


def unsharp(im, amount=0.55, sigma=1.6):
    a = np.asarray(im).astype(np.float32)
    rgb, al = a[..., :3], a[..., 3:4] / 255.0
    blur = cv2.GaussianBlur(rgb, (0, 0), sigma)
    sharp = np.clip(rgb + amount * (rgb - blur), 0, 255)
    out = a.copy()
    out[..., :3] = np.clip(rgb * (1 - al) + sharp * al, 0, 255)
    return Image.fromarray(out.astype(np.uint8), 'RGBA')


base = portrait_base()
base.save('/downloads/m-bg.png')
print('bg', base.size)

for idx, tag in enumerate('ABCD'):
    layer = Image.open(LAYER % tag).convert('RGBA')
    canvas = base.copy()
    for role, tr, cx, cy in PLATES:
        part, (icx, icy), sr = plate_crop(layer, role)
        k = tr / sr
        part = part.resize((max(1, int(round(part.width * k))), max(1, int(round(part.height * k)))), Image.LANCZOS)
        if k > 1.001:
            part = unsharp(part)
        alpha_paste(canvas, part, int(round(cx - icx * k)), int(round(cy - icy * k)))
    src = DRINKS[idx]
    for i, dr in enumerate(src):
        if isinstance(dr, tuple):
            tmp = '/tmp/md_%s_%d.png' % (tag, i)
            Image.open({'A': '/downloads/image-af3625fa.png', 'B': '/downloads/image-f0854b25.png',
                        'C': '/downloads/image-82a13f26.png', 'D': '/downloads/image-55b61d4d.png'}[tag]).convert('RGBA').crop(dr).save(tmp)
            d = fit_drink(tmp, DRINK_SIZE)
        else:
            d = fit_drink(dr, DRINK_SIZE)
        cx, cy = DRINK_C[i]
        alpha_paste(canvas, d, int(round(cx - d.width / 2)), int(round(cy - d.height / 2)))
    canvas.save(OUT % tag)
    print(tag, canvas.size)
