#!/usr/bin/env python3
"""v4 — four hero states on the owner-approved mount3 geometry, keeping each
source's own pixels (plate shadows, crumbs, beans) instead of re-cutting discs.

Reference: /downloads/image-82a13f26.png (mount3). Its three plate circles and
two drink slots are fixed; every other state's plate is scaled uniformly and
translated so its rim lands on the same circle. Nothing is invented: a plate
clipped by its own composite edge is placed with that cut edge on the frame
edge, and the top plate's centre may sit closer to the top than mount3's.
"""
import numpy as np, cv2, json
from PIL import Image
from scipy import ndimage

W, H = 1925, 817
S = 817 / 818
OFF = 879
BG = '/downloads/bg-clean-leaves-1925.png'
REF = '/downloads/image-82a13f26.png'

CREF = {'top': (344.4, 58.9, 293.8), 'mid': (351.0, 625.5, 205.2), 'right': (796.5, 517.0, 249.2)}
REF_DRINKS = [(654, 22, 869, 242), (36, 331, 235, 515)]
SLOT = {k: (v[0] + OFF, v[1] * S, v[2] * S) for k, v in CREF.items()}

STATES = {
    'A': dict(file='/downloads/image-af3625fa.png', out='/downloads/v4-state-A.png',
              drinks=['/downloads/td-karak (1).png', '/downloads/td-nescafe (1).png']),
    'B': dict(file='/downloads/image-f0854b25.png', out='/downloads/v4-state-B.png',
              drinks=['/downloads/td-juice.png', '/downloads/td-choco.png']),
    'C': dict(file=REF, out='/downloads/v4-state-C.png', ref=True,
              drinks=[REF_DRINKS[0], REF_DRINKS[1]]),
    'D': dict(file='/downloads/image-55b61d4d.png', out='/downloads/v4-state-D.png',
              drinks=['/downloads/td-nescafe.png', '/downloads/td-waterglass.png']),
}
DRINK_SHADOW = True
ALLM = {}


def fit_circle(pts):
    x, y = pts[:, 0], pts[:, 1]
    A = np.c_[2 * x, 2 * y, np.ones(len(x))]; b = x ** 2 + y ** 2
    sol, *_ = np.linalg.lstsq(A, b, rcond=None)
    cx, cy = sol[0], sol[1]; r = np.sqrt(sol[2] + cx ** 2 + cy ** 2)
    for _ in range(5):
        d = np.abs(np.hypot(x - cx, y - cy) - r)
        k = d < max(3, np.percentile(d, 85))
        A = np.c_[2 * x[k], 2 * y[k], np.ones(k.sum())]; b = x[k] ** 2 + y[k] ** 2
        sol, *_ = np.linalg.lstsq(A, b, rcond=None)
        cx, cy = sol[0], sol[1]; r = np.sqrt(sol[2] + cx ** 2 + cy ** 2)
    return cx, cy, r


def components(im, tag):
    a = np.asarray(im)[..., 3]; m = a > 20
    lab, n = ndimage.label(m)
    comps = [lab == i for i in range(1, n + 1) if int((lab == i).sum()) >= 200]
    if tag == 'C':
        big = [c for c in comps if c.sum() > 300000]
        rest = [c for c in comps if c.sum() <= 300000]
        if big:
            mm = big[0]; ys, xs = np.where(mm)
            c1 = (625.5, 351.0); c2 = (517.0, 796.5)
            d1 = (xs - c1[0]) ** 2 + (ys - c1[1]) ** 2; d2 = (xs - c2[0]) ** 2 + (ys - c2[1]) ** 2
            g1 = np.zeros_like(mm); g2 = np.zeros_like(mm)
            s1 = d1 <= d2
            g1[ys[s1], xs[s1]] = True; g2[ys[~s1], xs[~s1]] = True
            comps = rest + [g1, g2]
    return comps, m.shape


def classify(comps):
    info = [(c, np.where(c)[0].mean(), np.where(c)[1].mean(), c.sum()) for c in comps]
    plates = [i for i in info if i[3] > 120000]
    top = min(plates, key=lambda t: t[1])
    others = sorted([p for p in plates if p is not top], key=lambda t: t[2])
    return {'top': top[0], 'mid': others[0][0], 'right': others[1][0]}


def to_layer(rgba, mask, box, s, dst_cx, dst_cy, scx, scy):
    x0, y0, x1, y1 = box
    crop = rgba[y0:y1, x0:x1].copy()
    m = mask[y0:y1, x0:x1]
    crop[..., 3] = np.where(m, crop[..., 3], 0)
    nw = max(1, int(round(crop.shape[1] * s))); nh = max(1, int(round(crop.shape[0] * s)))
    small = cv2.resize(crop, (nw, nh), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_CUBIC)
    layer = np.zeros((H, W, 4), np.uint8)
    px = int(round(dst_cx - (scx - x0) * s)); py = int(round(dst_cy - (scy - y0) * s))
    xs0, ys0 = max(0, px), max(0, py)
    xs1, ys1 = min(W, px + nw), min(H, py + nh)
    if xs1 > xs0 and ys1 > ys0:
        layer[ys0:ys1, xs0:xs1] = small[ys0 - py:ys1 - py, xs0 - px:xs1 - px]
    return layer


def paste(canvas, img, px=0, py=0):
    h, w = img.shape[:2]
    ys0, ys1 = max(0, py), min(H, py + h); xs0, xs1 = max(0, px), min(W, px + w)
    if ys1 <= ys0 or xs1 <= xs0: return
    sub = img[ys0 - py:ys1 - py, xs0 - px:xs1 - px].astype(np.float32)
    sa = sub[..., 3:4] / 255.0
    dst = canvas[ys0:ys1, xs0:xs1].astype(np.float32)
    da = dst[..., 3:4] / 255.0
    oa = sa + da * (1 - sa)
    rgb = np.where(oa > 1e-6, (sub[..., :3] * sa + dst[..., :3] * da * (1 - sa)) / np.maximum(oa, 1e-6), 0)
    canvas[ys0:ys1, xs0:xs1, :3] = np.clip(rgb, 0, 255).astype(np.uint8)
    canvas[ys0:ys1, xs0:xs1, 3] = np.clip(oa[..., 0] * 255, 0, 255).astype(np.uint8)


def fit_drink(path, size):
    im = Image.open(path).convert('RGBA'); a = np.asarray(im)
    ys, xs = np.where(a[..., 3] > 10)
    im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    k = size / max(im.width, im.height)
    return im.resize((max(1, int(round(im.width * k))), max(1, int(round(im.height * k)))), Image.LANCZOS)


ref_rgba = np.asarray(Image.open(REF).convert('RGBA'))
ref_alpha = ref_rgba[..., 3]
DRINK_SLOTS = []
for (x0, y0, x1, y1) in REF_DRINKS:
    sub = ref_alpha[y0:y1, x0:x1]
    ys, xs = np.where(sub > 20)
    bx0, bx1, by0, by1 = xs.min() + x0, xs.max() + x0, ys.min() + y0, ys.max() + y0
    cx = (bx0 + bx1 + 1) / 2.0; cy = (by0 + by1 + 1) / 2.0
    md = max(bx1 - bx0 + 1, by1 - by0 + 1)
    DRINK_SLOTS.append((cx + OFF, cy * S, md))
print('drink slots (hero):', [(round(a, 1), round(b, 1), int(c)) for a, b, c in DRINK_SLOTS])

bg = np.asarray(Image.open(BG).convert('RGB')).astype(np.uint8)


def cleanup(canvas):
    """drop the stray cut-off plate fragment the source art carries in the green strip"""
    _m = np.abs(canvas.astype(np.int16) - bg.astype(np.int16)).sum(2) > 40
    _m[:690, :] = False; _m[:, :880] = False; _m[:, 1320:] = False
    _lab, _n = ndimage.label(_m)
    _big = np.zeros_like(_m); _small = np.zeros_like(_m)
    for _i in range(1, _n + 1):
        _c = _lab == _i
        if _c.sum() >= 4000: _big |= _c
        else: _small |= _c
    if _small.any():
        _erase = ndimage.binary_dilation(_small, iterations=3) & ~ndimage.binary_dilation(_big, iterations=1)
        _fringe = np.abs(canvas.astype(np.int16) - bg.astype(np.int16)).sum(2) > 8
        canvas[_erase & _fringe] = bg[_erase & _fringe]
    return canvas
report = {}
for tag, st in STATES.items():
    im = Image.open(st['file']).convert('RGBA'); rgba = np.asarray(im)
    comps, shape = components(im, tag)
    roles = classify(comps)
    plate_ids = {id(v) for v in roles.values()}
    canvas = np.zeros((H, W, 4), np.uint8)
    ref_full = bool(st.get('ref'))
    if ref_full:
        # the reference state is mount3 itself: paste its own pixels untouched
        paste(canvas, rgba, OFF, 0)
        ALLM[tag] = {}
        yy, xx = np.mgrid[0:H, 0:W]
        for role, (tcx, tcy, tr) in SLOT.items():
            ALLM[tag][role] = (((xx - tcx) ** 2 + (yy - tcy) ** 2) <= (tr - 1) ** 2) & (canvas[..., 3] > 40)
        Image.fromarray(canvas, 'RGBA').save('/downloads/v4-layer-%s.png' % tag)
        comp = bg.astype(np.float32)
        aa = canvas[..., 3:4].astype(np.float32) / 255.0
        comp = canvas[..., :3].astype(np.float32) * aa + comp * (1 - aa)
        out = np.clip(comp, 0, 255).astype(np.uint8)
        out = cleanup(out)
        Image.fromarray(out).save(st['out'])
        report[tag] = {'ref': 'mount3 pasted as-is'}
        print(tag, '-> reference pasted as-is ->', st['out'])
        continue

    # 1) everything that is not a plate and not a drink stays where it was (crumbs, beans, shadow flecks)
    amb = np.zeros(shape, bool)
    for c in comps:
        if id(c) in plate_ids:
            continue
        ys, xs = np.where(c)
        cy_, cx_ = ys.mean(), xs.mean()
        if any(bx0 <= cx_ <= bx1 and by0 <= cy_ <= by1 for (bx0, by0, bx1, by1) in REF_DRINKS):
            continue                      # a drink, replaced below
        if c.sum() > 120000:
            continue                      # a plate-sized blob that classify() did not claim
        amb |= c
    if amb.any():
        ys, xs = np.where(amb)
        box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
        to_layer_out = to_layer(rgba, amb, box, 1.0, 0, 0, -OFF, 0)   # identity, hero offset
        paste(canvas, to_layer_out)

    meas = {}
    layers = {}
    for role, mask in roles.items():
        tcx, tcy, tr = SLOT[role]
        if st.get('ref'):
            scx, scy, sr = CREF[role]
        else:
            ys, xs = np.where(mask)
            b = mask ^ ndimage.binary_erosion(mask)
            by, bx = np.where(b)
            keep = (by > 1) & (by < shape[0] - 2) & (bx > 1) & (bx < shape[1] - 2)
            scx, scy, sr = fit_circle(np.c_[bx[keep], by[keep]])
        s = tr / sr
        note = ''
        if role == 'top':
            ys_m, _ = np.where(mask)
            y_top = float(ys_m.min())
            tcy = (scy - y_top) * s
            note = 'cut row %d -> centre y %.1f (mount3 %.1f)' % (y_top, tcy, SLOT['top'][1])
        ys, xs = np.where(mask)
        box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
        layer = to_layer(rgba, mask, box, s, tcx, tcy, scx, scy)
        if s > 1.001:
            rgb = layer[..., :3].astype(np.float32)
            blur = cv2.GaussianBlur(rgb, (0, 0), 1.6)
            sharp = np.clip(rgb + 0.55 * (rgb - blur), 0, 255)
            al = (layer[..., 3:4].astype(np.float32) / 255.0)
            layer[..., :3] = np.clip(rgb * (1 - al) + sharp * al, 0, 255).astype(np.uint8)
        paste(canvas, layer)
        layers[role] = layer[..., 3] > 40
        meas[role] = dict(src_c=(round(float(scx), 1), round(float(scy), 1)), src_r=round(float(sr), 1),
                          scale=round(float(s), 4), target=(round(tcx, 1), round(tcy, 1), round(tr, 1)),
                          note=note)
    Image.fromarray(canvas, 'RGBA').save('/downloads/v4-layer-plates-%s.png' % tag)
    for i, dr in enumerate(st['drinks']):
        cx, cy, md = DRINK_SLOTS[i]
        if isinstance(dr, tuple):
            tmp = '/tmp/d_%s_%d.png' % (tag, i)
            Image.open(st['file']).convert('RGBA').crop(dr).save(tmp)
            d = fit_drink(tmp, md)
        else:
            d = fit_drink(dr, md)
        x, y = int(round(cx - d.width / 2)), int(round(cy - d.height / 2))
        if DRINK_SHADOW:
            sd = np.zeros((H, W), np.float32)
            cv2.ellipse(sd, (x + d.width // 2 + 4, y + d.height // 2 + 5),
                        (int(d.width * .46), int(d.height * .46)), 0, 0, 360, 1.0, -1)
            sd = np.clip(ndimage.gaussian_filter(sd, 13) * 0.34, 0, 0.5)
            paste(canvas, np.dstack([np.zeros((H, W, 3), np.uint8), np.clip(sd * 255, 0, 255).astype(np.uint8)]))
        paste(canvas, np.asarray(d), x, y)
    ALLM[tag] = layers
    Image.fromarray(canvas, 'RGBA').save('/downloads/v4-layer-%s.png' % tag)
    comp = bg.astype(np.float32)
    a = canvas[..., 3:4].astype(np.float32) / 255.0
    comp = canvas[..., :3].astype(np.float32) * a + comp * (1 - a)
    canvas = np.clip(comp, 0, 255).astype(np.uint8)
    canvas = cleanup(canvas)
    Image.fromarray(canvas).save(st['out'])
    report[tag] = meas
    print(tag, '->', st['out'])
    for k, v in meas.items():
        print('   %-5s src c%s r %s scale %.4f -> c(%s,%s) r %s %s'
              % (k, v['src_c'], v['src_r'], v['scale'], v['target'][0], v['target'][1], v['target'][2], v['note']))
json.dump(report, open('/downloads/v4-plate-fit.json', 'w'), indent=1)

col = {'A': (255, 60, 60), 'B': (255, 210, 40), 'C': (40, 230, 255), 'D': (255, 60, 220)}
ov = bg.astype(np.float32)
for tag, layers in ALLM.items():
    m = np.zeros((H, W), bool)
    for r, mm in layers.items(): m |= mm
    edge = m ^ ndimage.binary_erosion(m, iterations=3)
    ov[m] = ov[m] * 0.62 + np.array(col[tag], np.float32) * 0.38
    ov[edge] = np.array(col[tag], np.float32)
Image.fromarray(ov.astype(np.uint8)).save('/downloads/v4-overlay.png')

ca = Image.open('/downloads/v4-state-A.png').convert('RGB')
cc = Image.open('/downloads/v4-state-C.png').convert('RGB')
box = (int(SLOT['top'][0] - 310), 0, int(SLOT['top'][0] + 310), 620)
a1 = ca.crop(box); c1 = cc.crop(box)
sh = Image.new('RGB', (a1.width * 2 + 8, a1.height), (255, 255, 255))
sh.paste(a1, (0, 0)); sh.paste(c1, (a1.width + 8, 0))
sh.save('/downloads/v4-top-100.png')
print('overlay + top crop written')
