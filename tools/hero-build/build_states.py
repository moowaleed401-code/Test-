#!/usr/bin/env python3
"""Build the four hero states with identical plate geometry (canonical = state #3).

Each composite is split into its three plate groups; a circle is fitted to each
plate rim; the group is scaled uniformly (no stretch) and translated so its rim
lands exactly on the canonical slot of image-82a13f26 (#3).

Where a plate was cut by its own composite edge, the missing part inside the
canonical disc is rebuilt by rotating the visible content about the plate centre
(a round plate maps onto itself, so the rim stays exact and the food continues
plausibly).  Two drinks per state go in one canonical drink slot.
"""
import numpy as np, cv2, json
from PIL import Image
from scipy import ndimage

W, H = 1925, 817
S = 817 / 818
OFF = 879
BG = '/downloads/bg-clean-leaves-1925.png'

# canonical slots, hero coords.
# top : reference = the biggest top plate (D, r 406.7) -> its cut sits exactly on y=0
#       and every other plate scaled up to it has its cut above the frame.
# mid : #3's own slot (all mid plates are complete circles, no clipping issue).
# right: radius grown until the deepest-clipped right plate (D) reaches the frame edge
#        at #3's centre, so no state needs content it never had.
SLOT = {'top': (1222.8, -87.1, 406.7), 'mid': (1278.6, 624.7, 204.9), 'right': (1674.5, 516.4, 335.7)}
def hero_slot(k):
    return SLOT[k]

STATES = {
    'A': dict(file='/downloads/image-af3625fa.png', out='/downloads/state-A-sharqiya.png',
              drinks=['/downloads/td-karak (1).png', '/downloads/td-nescafe (1).png']),
    'B': dict(file='/downloads/image-f0854b25.png', out='/downloads/state-B-gharbiya.png',
              drinks=['/downloads/td-juice.png', '/downloads/td-choco.png']),
    'C': dict(file='/downloads/image-82a13f26.png', out='/downloads/state-C-nut.png', ref=True,
              drinks=[(654, 22, 869, 242), (36, 331, 235, 515)]),
    'D': dict(file='/downloads/image-55b61d4d.png', out='/downloads/state-D-fitayir.png',
              drinks=['/downloads/td-waterglass.png', '/downloads/td-nescafe (1).png']),
}
FILL = True
ALLM = {}
VER = {}
GAPS = []
DRINK_SIZE = 230.0
DRINK_C = [(1015.0, 400.0), (935.0, 690.0)]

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

def plate_groups(im, tag):
    a = np.asarray(im)[..., 3]; m = a > 20; hh, ww = m.shape
    lab, n = ndimage.label(m); comps = []
    for i in range(1, n + 1):
        mm = lab == i
        if int(mm.sum()) < 15000: continue
        comps.append(mm)
    if tag == 'C':
        big = [c for c in comps if c.sum() > 300000]
        rest = [c for c in comps if c.sum() <= 300000]
        if big:
            mm = big[0]; ys, xs = np.where(mm)
            c1 = (625.5, 351.0); c2 = (517.0, 796.5)   # composite-space plate centres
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
    layer[ys0:ys1, xs0:xs1] = small[ys0 - py:ys1 - py, xs0 - px:xs1 - px]
    return layer

def chord_fill(layer, cx, cy, r):
    """Rebuild the part of the canonical disc that the source composite clipped,
    by mirroring the plate's own content across the cut chord, then feathering."""
    yy, xx = np.mgrid[0:H, 0:W]
    disc = ((xx - cx) ** 2 + (yy - cy) ** 2) <= (r - 1.5) ** 2
    have = layer[..., 3] > 40
    missing = disc & ~have
    if not missing.any():
        return layer, 0
    out = layer.copy()
    for _ in range(4):
        need = disc & (out[..., 3] <= 40)
        if not need.any(): break
        ys, xs = np.where(need)
        # cut chord = the edge of the existing content nearest to this hole
        top = ys.mean() < cy
        side = xs.mean() > cx
        if top or ys.mean() < cy:
            cy_cut = ys.max() + 1 if top else ys.min() - 1
            M = np.float32([[1, 0, 0], [0, -1, 2 * cy_cut]])
        else:
            cx_cut = xs.min() - 1 if not side else xs.max() + 1
            M = np.float32([[-1, 0, 2 * cx_cut], [0, 1, 0]])
        mir = cv2.warpAffine(out, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
        take = need & (mir[..., 3] > 40)
        if not take.any():
            # try the other axis
            if top or ys.mean() < cy:
                cx_cut = xs.min() - 1
                M = np.float32([[-1, 0, 2 * cx_cut], [0, 1, 0]])
            else:
                cy_cut = ys.min() - 1
                M = np.float32([[1, 0, 0], [0, -1, 2 * cy_cut]])
            mir = cv2.warpAffine(out, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
            take = need & (mir[..., 3] > 40)
        if not take.any(): break
        out[take] = mir[take]
    filled = disc & (out[..., 3] > 40) & ~have
    soft = cv2.GaussianBlur(out[..., :3], (0, 0), 2.0)
    w = cv2.GaussianBlur(filled.astype(np.float32), (0, 0), 6.0)[..., None]
    out[..., :3] = (out[..., :3] * (1 - w) + soft * w).astype(np.uint8)
    out[..., 3] = np.where(disc & (out[..., 3] <= 40) & filled, 255, out[..., 3])
    return out, int((disc & (out[..., 3] <= 40)).sum())

def paste(canvas, img, px=0, py=0):
    """alpha-composite a straight-alpha RGBA image onto a straight-alpha RGBA canvas"""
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

bg = np.asarray(Image.open(BG).convert('RGB')).astype(np.uint8)
report = {}
for tag, st in STATES.items():
    im = Image.open(st['file']).convert('RGBA'); rgba = np.asarray(im)
    comps, shape = plate_groups(im, tag)
    roles = classify(comps)
    canvas = np.zeros((H, W, 4), np.uint8)
    sh = np.zeros((H, W), np.float32)
    for role in roles:
        cx, cy, r = hero_slot(role)
        cv2.ellipse(sh, (int(cx + 8), int(cy + 6)), (int(r * .85), int(r * .85 * .97)), 0, 0, 360, 1.0, -1)
    sh = np.clip(ndimage.gaussian_filter(sh, 24) * 0.30, 0, 0.42)
    canvas[..., 3] = np.clip(sh * 255, 0, 255).astype(np.uint8)
    meas = {}
    layers = {}
    CREF = {'top': (344.4, 58.9, 293.8), 'mid': (351.0, 625.5, 205.2), 'right': (796.5, 517.0, 249.2)}
    for role, mask in roles.items():
        tcx, tcy, tr = hero_slot(role)
        if True:
            pass
        if st.get('ref'):
            scx, scy, sr = CREF[role]
        else:
            ys, xs = np.where(mask)
            b = mask ^ ndimage.binary_erosion(mask)
            by, bx = np.where(b)
            keep = (by > 1) & (by < shape[0] - 2) & (bx > 1) & (bx < shape[1] - 2)
            scx, scy, sr = fit_circle(np.c_[bx[keep], by[keep]])
        # exact disc mask: the plate is the fitted circle, so scaling maps rim onto rim
        yy2, xx2 = np.mgrid[0:shape[0], 0:shape[1]]
        disc = ((xx2 - scx) ** 2 + (yy2 - scy) ** 2) <= (sr - 0.5) ** 2
        mask = disc & (rgba[..., 3] > 20)
        ys, xs = np.where(mask)
        if len(xs) == 0:
            continue
        box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
        s = tr / sr
        layer = to_layer(rgba, mask, box, s, tcx, tcy, scx, scy)
        if s > 1.001:
            # mild unsharp mask on plates that were scaled up (Moo's request)
            rgb = layer[..., :3].astype(np.float32)
            blur = cv2.GaussianBlur(rgb, (0, 0), 1.6)
            sharp = np.clip(rgb + 0.55 * (rgb - blur), 0, 255)
            al = (layer[..., 3:4].astype(np.float32) / 255.0)
            layer[..., :3] = np.clip(rgb * (1 - al) + sharp * al, 0, 255).astype(np.uint8)
        if FILL:
            layer, holes = chord_fill(layer, tcx, tcy, tr)
        else:
            yy3, xx3 = np.mgrid[0:H, 0:W]
            dd = ((xx3 - tcx) ** 2 + (yy3 - tcy) ** 2) <= (tr - 2) ** 2
            holes = int((dd & (layer[..., 3] <= 40)).sum()); GAPS.append((tag, role, dd & (layer[..., 3] <= 40), tr))
        paste(canvas, layer)
        layers[role] = layer[..., 3] > 40
        meas[role] = dict(src_c=(round(float(scx), 1), round(float(scy), 1)), src_r=round(float(sr), 1),
                          scale=round(float(s), 4), rebuilt=holes)
    Image.fromarray(canvas, 'RGBA').save('/downloads/layer-plates-%s.png' % tag)   # plates only, no drinks
    for i, dr in enumerate(st['drinks']):
        if isinstance(dr, tuple):
            tmp = '/tmp/d_%s_%d.png' % (tag, i)
            Image.open(st['file']).convert('RGBA').crop(dr).save(tmp)
            d = fit_drink(tmp, DRINK_SIZE)
        else:
            d = fit_drink(dr, DRINK_SIZE)
        cx, cy = DRINK_C[i]
        x, y = int(round(cx - d.width / 2)), int(round(cy - d.height / 2))
        sd = np.zeros((H, W), np.float32)
        cv2.ellipse(sd, (x + d.width // 2 + 4, y + d.height // 2 + 5),
                    (int(d.width * .46), int(d.height * .46)), 0, 0, 360, 1.0, -1)
        sd = np.clip(ndimage.gaussian_filter(sd, 13) * 0.34, 0, 0.5)
        shadow = np.zeros((H, W, 4), np.uint8); shadow[..., 3] = np.clip(sd * 255, 0, 255).astype(np.uint8)
        paste(canvas, shadow)
        paste(canvas, np.asarray(d), x, y)
    ALLM[tag] = layers
    Image.fromarray(canvas, 'RGBA').save('/downloads/layer-%s.png' % tag)
    comp = bg.astype(np.float32)
    a = canvas[..., 3:4].astype(np.float32) / 255.0
    comp = canvas[..., :3].astype(np.float32) * a + comp * (1 - a)
    canvas = np.clip(comp, 0, 255).astype(np.uint8)
    # drop small stray islands in the bottom strip: a cut-off plate fragment left
    # over from the source artwork (hard rectangular edge, isolated in the green);
    # nothing legitimate in that strip is this small
    _m = np.abs(canvas.astype(np.int16) - bg.astype(np.int16)).sum(2) > 40
    _m[:690, :] = False; _m[:, :880] = False; _m[:, 1320:] = False
    _lab, _n = ndimage.label(_m)
    _big = np.zeros_like(_m); _small = np.zeros_like(_m)
    for _i in range(1, _n + 1):
        _c = _lab == _i
        if _c.sum() >= 4000: _big |= _c
        else: _small |= _c
    if _small.any():
        # also take the antialiased fringe around the island, but never the drink/plate
        _erase = ndimage.binary_dilation(_small, iterations=3) & ~ndimage.binary_dilation(_big, iterations=1)
        _fringe = np.abs(canvas.astype(np.int16) - bg.astype(np.int16)).sum(2) > 8
        _take = _erase & _fringe
        canvas[_take] = bg[_take]
    Image.fromarray(canvas).save(st['out'])
    if not FILL:
        hi = canvas.copy()
        for t2, r2, gm, rr in GAPS:
            if t2 == tag:
                hi[gm] = (hi[gm] * 0.35 + np.array([255, 30, 30]) * 0.65).astype(np.uint8)
        Image.fromarray(hi).save(st['out'].replace('.png', '-gap.png'))
    report[tag] = meas
    print(tag, '->', st['out'])
    for k, v in meas.items():
        t = hero_slot(k)
        print('   %-5s src c(%s,%s) r %s scale %.4f -> target c(%.1f,%.1f) r %.1f rebuilt_px %d'
              % (k, v['src_c'][0], v['src_c'][1], v['src_r'], v['scale'], t[0], t[1], t[2], v['rebuilt']))
json.dump(report, open('/downloads/plate-fit.json', 'w'), indent=1)
print('\n-- rim alignment: outer radius per angle vs state C (px) --')
import math
def radial(mask, cx, cy, rmax):
    out = np.full(360, np.nan)
    for a in range(360):
        th = math.radians(a)
        for rr in np.arange(rmax + 6, 0, -0.5):
            x = int(round(cx + rr * math.cos(th))); y = int(round(cy + rr * math.sin(th)))
            if 0 <= x < W and 0 <= y < H and mask[y, x]:
                out[a] = rr; break
    return out
for role in ('top', 'mid', 'right'):
    tcx, tcy, tr = hero_slot(role)
    rc = radial(ALLM['C'][role], tcx, tcy, tr)
    for tag in ('A', 'B', 'D'):
        rs = radial(ALLM[tag][role], tcx, tcy, tr)
        ok = ~np.isnan(rc) & ~np.isnan(rs)
        d = np.abs(rc[ok] - rs[ok])
        miss = int(np.isnan(rs).sum())
        print('   %-5s %-5s  angles compared %3d  median %.1f  p95 %.1f  max %.1f   angles with no content %d'
              % (tag, role, ok.sum(), np.median(d), np.percentile(d, 95), d.max(), miss))
print('\n-- placed-centre fit (biased where the plate is cut; construction is exact) --')
for tag in ('A', 'B', 'D'):
    print('  ', tag, VER.get(tag))

# ---- plate overlay: all four states, same canonical slots
col = {'A': (255, 60, 60), 'B': (255, 210, 40), 'C': (40, 230, 255), 'D': (255, 60, 220)}
ov = bg.astype(np.float32)
for tag, layers in ALLM.items():
    m = np.zeros((H, W), bool)
    for r, mm in layers.items(): m |= mm
    edge = m ^ ndimage.binary_erosion(m, iterations=3)
    ov[m] = ov[m] * 0.62 + np.array(col[tag], np.float32) * 0.38
    ov[edge] = np.array(col[tag], np.float32)
Image.fromarray(ov.astype(np.uint8)).save('/downloads/overlay-plates.png')
print('overlay written')
# ---- boundary distance of every state's plate outline vs C
ref = ALLM['C']
for role in ('top', 'mid', 'right'):
    rb = ref[role] ^ ndimage.binary_erosion(ref[role])
    dt = ndimage.distance_transform_edt(~rb)
    for tag in ('A', 'B', 'D'):
        mb = ALLM[tag][role] ^ ndimage.binary_erosion(ALLM[tag][role])
        d = dt[mb]
        print('   %-5s vs C  %-5s  boundary pts %6d  median %.1f px  p95 %.1f px  max %.1f px'
              % (tag, role, mb.sum(), np.median(d), np.percentile(d, 95), d.max()))
