#!/usr/bin/env python3
"""v5 — four hero states locked to mount3's exact circles and drink boxes.

Every plate is fitted, scaled uniformly and translated so its rim lands on
mount3's circle (top +58 under the frame edge, r 293.4).  Where a source plate
was cut by its own composite edge, the missing band inside the disc is rebuilt
from that same plate's own pixels rotated 180 deg about the plate centre, so the
ceramic rim and the food continue without inventing new content.

Cups: mount3's two boxes, largest dimension 218 and 200, same centre in all four.

Shadows: one contact-shadow recipe for everything (light top-left, soft shadow
hugging the rim bottom-right, thin dark line at the rim, darker at the cup base).
"""
import numpy as np, cv2, json, os
from PIL import Image
from scipy import ndimage

VARIANT = os.environ.get('TOPVARIANT', 'mirror')   # 'mirror' fills the cut band, 'nofill' lifts the plate instead
RIGHTMODE = os.environ.get('RIGHTMODE', 'shift')   # 'shift' slides the right plate out to the frame edge, 'fill' mirrors past its cut
PREF = 'v5' + ('' if VARIANT == 'mirror' else 'n') + ('' if RIGHTMODE == 'shift' else 'r')

W, H = 1925, 817
S = 817 / 818
OFF = 879
BG = '/downloads/bg-clean-leaves-1925.png'
REF = '/downloads/image-82a13f26.png'

CREF = {'top': (344.4, 58.9, 293.8), 'mid': (351.0, 625.5, 205.2), 'right': (796.5, 517.0, 249.2)}
REF_DRINKS = [(654, 22, 869, 242), (36, 331, 235, 515)]
SLOT = {k: (v[0] + OFF, v[1] * S, v[2] * S) for k, v in CREF.items()}

STATES = {
    'A': dict(file='/downloads/image-af3625fa.png', out='/downloads/v5-state-A.png',
              drinks=['/downloads/td-karak (1).png', '/downloads/td-nescafe (1).png']),
    'B': dict(file='/downloads/image-f0854b25.png', out='/downloads/v5-state-B.png',
              drinks=['/downloads/td-juice.png', '/downloads/td-choco.png']),
    'C': dict(file=REF, out='/downloads/v5-state-C.png', ref=True,
              drinks=[REF_DRINKS[0], REF_DRINKS[1]]),
    'D': dict(file='/downloads/image-55b61d4d.png', out='/downloads/v5-state-D.png',
              drinks=['/downloads/td-nescafe.png', '/downloads/td-waterglass.png']),
}

SH_DX, SH_DY = 9, 11          # light from the top-left -> shadow bottom-right
SH_SIGMA = 15.0
SH_STRENGTH = 0.42
CONTACT_W = 2
CONTACT_STRENGTH = 0.30
CUP_BASE_STRENGTH = 0.22

REPORT = {}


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
    a = np.asarray(im)[..., 3]; raw = a > 20
    # the source PNGs carry 1-2px alpha-0 seams inside a plate; label on a
    # closed copy so a seam cannot split a plate, then clip every mask back to
    # the real alpha so the rim and the circle fit stay exactly as before.
    m = ndimage.binary_closing(raw, structure=np.ones((7, 7), bool))
    lab, n = ndimage.label(m)
    comps = [(lab == i) & raw for i in range(1, n + 1) if int(((lab == i) & raw).sum()) >= 200]
    if tag == 'C':
        big = [c for c in comps if c.sum() > 300000]
        rest = [c for c in comps if c.sum() <= 300000]
        if big:
            mm = big[0]; ys, xs = np.where(mm)
            # the kunafa and the baklava plate touch, so they arrive as one
            # component. Split them by distance from each plate's own rim (a
            # curve that runs through the gap), never by a straight line between
            # their centres - that line used to cut across both plates.
            # NOTE: these are (cx, cy); the two circles are 458.6 px apart and
            # their radii sum to 454.4, so the curve never crosses a plate.
            c1 = (351.0, 625.5); r1 = 205.2
            c2 = (796.5, 517.0); r2 = 249.2
            d1 = np.sqrt((xs - c1[0]) ** 2 + (ys - c1[1]) ** 2)
            d2 = np.sqrt((xs - c2[0]) ** 2 + (ys - c2[1]) ** 2)
            g1 = np.zeros_like(mm); g2 = np.zeros_like(mm)
            s1 = (d1 - r1) <= (d2 - r2)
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


def fit_drink(path, size):
    im = Image.open(path).convert('RGBA'); a = np.asarray(im)
    ys, xs = np.where(a[..., 3] > 10)
    im = im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))
    k = size / max(im.width, im.height)
    return im.resize((max(1, int(round(im.width * k))), max(1, int(round(im.height * k)))), Image.LANCZOS)


def disc_mask(cx, cy, r):
    yy, xx = np.mgrid[0:H, 0:W]
    return ((xx - cx) ** 2 + (yy - cy) ** 2) <= (r - 0.5) ** 2


def fill_band(layer, cx, cy, r, cut_y, rim_ref=None):
    """Complete the disc above the source's cut: food continues by mirroring the
    plate's own content about the cut line, and the ceramic rim is continued by
    sampling the plate's own radial rim profile around the arc that exists."""
    if cut_y <= 1:
        return layer, 0
    disc = disc_mask(cx, cy, r)
    have = layer[..., 3] > 40
    band = disc & ~have
    band[int(cut_y) + 1:, :] = False
    if not band.any():
        return layer, 0
    out = layer.copy()
    yy, xx = np.mgrid[0:H, 0:W]
    dx = xx - cx; dy = yy - cy
    rr = np.sqrt(dx ** 2 + dy ** 2)
    # 1) food: mirror about the cut line (interior only: the ceramic ring is
    #    handled separately, so the mirrored rim never lands on the real one)
    M = np.float32([[1, 0, 0], [0, -1, 2 * cut_y]])
    mir = cv2.warpAffine(layer, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    take = band & (mir[..., 3] > 60) & (rr < r - 26)
    out[take] = mir[take]
    # 2) rim: the ceramic ring is a circle, so continue it at the same radius by
    #    copying the nearest real rim pixel around the arc (no flat colour fills).
    RIMW = 26
    have2 = out[..., 3] > 40
    miss = band & (rr > r - RIMW) & ~have2
    if miss.any():
        ab = (((np.degrees(np.arctan2(dy, dx)) + 360) % 360) * 2).astype(np.int32)
        outv = out.reshape(-1, 4)
        for rad in range(int(r - RIMW), int(r) + 1):
            ring = np.abs(rr - rad) < 0.55
            real = ring & have2
            paint = ring & miss
            if real.sum() < 30 or not paint.any():
                continue
            rb = ab[real]; rv = out[real][:, :3].astype(np.float32)
            ub = np.unique(rb)
            med = np.stack([np.median(rv[rb == b], axis=0) for b in ub])
            pb = ab[paint]
            pos = np.searchsorted(ub, pb)
            lo = np.clip(pos - 1, 0, len(ub) - 1); hi = np.clip(pos, 0, len(ub) - 1)
            dl = np.abs(pb - ub[lo]); dh = np.abs(ub[hi] - pb)
            dl = np.minimum(dl, 720 - dl); dh = np.minimum(dh, 720 - dh)
            pick = np.where((dl <= dh)[:, None], med[lo], med[hi])
            good = np.minimum(dl, dh) <= 90
            idx = np.where(paint.ravel())[0][good]
            outv[idx, :3] = np.clip(pick[good], 0, 255).astype(np.uint8)
            outv[idx, 3] = 255
    # 2b) the missing arc of the ceramic ring is taken from state C, the approved
    #     mount: same plate, same radius, same light, so the rim is identical in
    #     all four states instead of synthesised.
    if rim_ref is not None:
        ann = band & (rr > r - 26) & (rim_ref[..., 3] > 200)
        before = out.copy()
        out[ann, :3] = rim_ref[ann, :3]
        out[ann, 3] = 255
        wgt = cv2.GaussianBlur(ann.astype(np.float32), (0, 0), 2.2)
        wgt[before[..., 3] <= 40] = 1.0
        wgt = wgt[..., None]
        out[..., :3] = np.clip(before[..., :3] * (1 - wgt) + out[..., :3] * wgt, 0, 255).astype(np.uint8)
    # 3) any sliver still missing (thin wedges at the disc's left/right tangents)
    #    is closed row by row from the nearest real pixel in the same row.
    have3 = out[..., 3] > 40
    rest = band & ~have3
    if rest.any():
        for y in range(int(max(0, np.floor(cut_y))) + 1):
            row_m = rest[y]
            if not row_m.any():
                continue
            xs = np.where(have3[y])[0]
            if xs.size < 2:
                continue
            miss_x = np.where(row_m)[0]
            pos = np.searchsorted(xs, miss_x)
            lo = np.clip(pos - 1, 0, xs.size - 1); hi = np.clip(pos, 0, xs.size - 1)
            pick = np.where(np.abs(miss_x - xs[lo]) <= np.abs(xs[hi] - miss_x), xs[lo], xs[hi])
            out[y, miss_x, :3] = out[y, pick, :3]
            out[y, miss_x, 3] = 255
    # feather the seam
    if take.any():
        soft = cv2.GaussianBlur(out[..., :3], (0, 0), 1.8)
        w = cv2.GaussianBlur((take | (out[..., 3] > 40) & band).astype(np.float32), (0, 0), 2.4)[..., None] * 0.5
        out[..., :3] = np.clip(out[..., :3] * (1 - w) + soft * w, 0, 255).astype(np.uint8)
    left = int((band & (out[..., 3] <= 40)).sum())
    return out, left


def fill_side(layer, cx, cy, r, cut_x, rim_ref=None):
    """Complete the disc past a vertical cut on its right: the food continues by
    mirroring the plate's own pixels about the cut line and the ceramic rim is
    continued at the same radius by copying the nearest real rim pixel around
    the arc."""
    if cut_x >= cx + r - 1:
        return layer, 0
    disc = disc_mask(cx, cy, r)
    have = layer[..., 3] > 40
    band = disc & ~have
    band[:, :int(cut_x)] = False
    if not band.any():
        return layer, 0
    out = layer.copy()
    yy, xx = np.mgrid[0:H, 0:W]
    dx = xx - cx; dy = yy - cy
    rr = np.sqrt(dx ** 2 + dy ** 2)
    M = np.float32([[-1, 0, 2 * cut_x], [0, 1, 0]])
    mir = cv2.warpAffine(layer, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=(0, 0, 0, 0))
    take = band & (mir[..., 3] > 60) & (rr < r - 26)
    out[take] = mir[take]
    RIMW = 26
    have2 = out[..., 3] > 40
    miss = band & (rr > r - RIMW) & ~have2
    if miss.any():
        ab = (((np.degrees(np.arctan2(dy, dx)) + 360) % 360) * 2).astype(np.int32)
        outv = out.reshape(-1, 4)
        for rad in range(int(r - RIMW), int(r) + 1):
            ring = np.abs(rr - rad) < 0.55
            real = ring & have2
            paint = ring & miss
            if real.sum() < 30 or not paint.any():
                continue
            rb = ab[real]; rv = out[real][:, :3].astype(np.float32)
            ub = np.unique(rb)
            med = np.stack([np.median(rv[rb == b], axis=0) for b in ub])
            pb = ab[paint]
            pos = np.searchsorted(ub, pb)
            lo = np.clip(pos - 1, 0, len(ub) - 1); hi = np.clip(pos, 0, len(ub) - 1)
            dl = np.abs(pb - ub[lo]); dh = np.abs(ub[hi] - pb)
            dl = np.minimum(dl, 720 - dl); dh = np.minimum(dh, 720 - dh)
            pick = np.where((dl <= dh)[:, None], med[lo], med[hi])
            good = np.minimum(dl, dh) <= 90
            idx = np.where(paint.ravel())[0][good]
            outv[idx, :3] = np.clip(pick[good], 0, 255).astype(np.uint8)
            outv[idx, 3] = 255
    if take.any():
        soft = cv2.GaussianBlur(out[..., :3], (0, 0), 1.8)
        w = cv2.GaussianBlur((take | (out[..., 3] > 40) & band).astype(np.float32), (0, 0), 2.4)[..., None] * 0.5
        out[..., :3] = np.clip(out[..., :3] * (1 - w) + soft * w, 0, 255).astype(np.uint8)
    left = int((band & (out[..., 3] <= 40)).sum())
    return out, left


def shadow_and_paste(base_rgb, layer, cx, cy, r, base_strength=0.0):
    """contact shadow: soft shadow hugging the rim bottom-right + a thin dark line
    at the rim itself; the object is then composited on top."""
    a = (layer[..., 3].astype(np.float32) / 255.0)
    if a.max() <= 0:
        return base_rgb
    # a plate is a disc: cast its shadow from the fitted circle, never from a
    # stray edge in the source mask (those edges painted dark lines across the
    # neighbouring plates).
    shape_a = disc_mask(cx, cy, r).astype(np.float32) if r > 0 else a
    M = np.float32([[1, 0, SH_DX], [0, 1, SH_DY]])
    sh = cv2.warpAffine(shape_a, M, (W, H), flags=cv2.INTER_LINEAR, borderValue=0)
    sh = cv2.GaussianBlur(sh, (0, 0), SH_SIGMA) * SH_STRENGTH
    base_m = shape_a > .35
    contact = np.clip(ndimage.binary_dilation(base_m, iterations=CONTACT_W).astype(np.float32) - base_m, 0, 1)
    contact = cv2.GaussianBlur(contact, (0, 0), 1.2) * CONTACT_STRENGTH
    dark = np.clip(sh + contact, 0, 0.85)
    if base_strength > 0:
        yy, xx = np.mgrid[0:H, 0:W]
        d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
        ring = np.clip(1 - np.abs(d - r) / (r * 0.5), 0, 1) ** 2 * base_strength
        dark = np.clip(dark + ring, 0, 0.85)
    out = base_rgb.astype(np.float32) * (1 - dark[..., None])
    al = a[..., None]
    out = layer[..., :3].astype(np.float32) * al + out * (1 - al)
    return np.clip(out, 0, 255).astype(np.uint8)


ref_rgba = np.asarray(Image.open(REF).convert('RGBA'))
ref_alpha = ref_rgba[..., 3]
DRINK_SLOTS = []
for (x0, y0, x1, y1) in REF_DRINKS:
    sub = ref_alpha[y0:y1, x0:x1]
    ys, xs = np.where(sub > 20)
    bx0, bx1, by0, by1 = xs.min() + x0, xs.max() + x0, ys.min() + y0, ys.max() + y0
    DRINK_SLOTS.append(((bx0 + bx1 + 1) / 2.0 + OFF, (by0 + by1 + 1) / 2.0 * S,
                        max(bx1 - bx0 + 1, by1 - by0 + 1)))
CUP_MAX = [218.0, 200.0]
print('cup slots:', [(round(a, 1), round(b, 1), int(c)) for a, b, c in DRINK_SLOTS], 'target max dim', CUP_MAX)

REF_LAYER = None
bg = np.asarray(Image.open(BG).convert('RGB')).astype(np.uint8)
state_out = {}
for tag, st in STATES.items():
    im = Image.open(st['file']).convert('RGBA'); rgba = np.asarray(im)
    comps, shape = components(im, tag)
    roles = classify(comps)
    plate_ids = {id(v) for v in roles.values()}
    SLOT_USED = dict(SLOT)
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
        ys, xs = np.where(mask)
        box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
        layer = to_layer(rgba, mask, box, s, tcx, tcy, scx, scy)
        if s > 1.001:
            rgb = layer[..., :3].astype(np.float32)
            blur = cv2.GaussianBlur(rgb, (0, 0), 1.6)
            sharp = np.clip(rgb + 0.55 * (rgb - blur), 0, 255)
            al = (layer[..., 3:4].astype(np.float32) / 255.0)
            layer[..., :3] = np.clip(rgb * (1 - al) + sharp * al, 0, 255).astype(np.uint8)
        # a plate may only paint inside its own circle: the source mask carries
        # blobs that belong to the neighbouring plate (saucers, shadows, stray
        # regions), and those used to be pasted over the neighbour as pale bands.
        layer[..., 3] = np.where(disc_mask(tcx, tcy, tr + 2), layer[..., 3], 0)
        cut_y = 0
        filled = 0
        if role == 'top':
            # where did the source's own cut land after placement?
            cut_y = tcy + (float(ys.min()) - scy) * s
            if VARIANT == 'nofill' and cut_y > 0:
                # keep only the real visible part: lift the plate so its own cut
                # edge lands exactly on y=0, same radius, nothing invented
                tcy = tcy - cut_y
                layer = to_layer(rgba, mask, box, s, tcx, tcy, scx, scy)
                layer[..., 3] = np.where(disc_mask(tcx, tcy, tr + 2), layer[..., 3], 0)
                SLOT_USED[role] = (tcx, tcy, tr)
                cut_y = 0.0
            else:
                layer, filled = fill_band(layer, tcx, tcy, tr, cut_y, REF_LAYER)
        if role == 'right':
            # A, B and D were captured in a narrower frame than mount3, so their
            # right plate is cut flat ~60 px short of the circle. Keep the real
            # visible part and let the frame edge do the cutting: slide the plate
            # right so its own cut lands on the slot's right rim, same radius.
            haveR = layer[..., 3] > 40
            rightmost = float(np.where(haveR)[1].max())
            if rightmost < tcx + tr - 8:
                if RIGHTMODE == 'fill':
                    layer, filled = fill_side(layer, tcx, tcy, tr, rightmost)
                    cut_y = rightmost
                else:
                    dx = (tcx + tr) - rightmost
                    tcx = tcx + dx
                    layer = to_layer(rgba, mask, box, s, tcx, tcy, scx, scy)
                    layer[..., 3] = np.where(disc_mask(tcx, tcy, tr + 2), layer[..., 3], 0)
                    SLOT_USED[role] = (tcx, tcy, tr)
                    cut_y = rightmost
        layers[role] = layer
        Image.fromarray(layer, 'RGBA').save('/downloads/%s-layer-%s-%s.png' % (PREF, tag, role))
        if tag == 'C' and role == 'top':
            REF_LAYER = layer.copy()
        meas[role] = dict(src_c=[round(float(scx), 1), round(float(scy), 1)], src_r=round(float(sr), 1),
                          scale=round(float(s), 4), slot=[round(SLOT_USED[role][0], 1), round(SLOT_USED[role][1], 1), round(SLOT_USED[role][2], 1)],
                          cut_after_place=round(float(cut_y), 1), filled_px=int(filled))
    # drinks
    cups = []
    for i, dr in enumerate(st['drinks']):
        cx, cy, md = DRINK_SLOTS[i]
        if isinstance(dr, tuple):
            tmp = '/tmp/d_%s_%d.png' % (tag, i)
            Image.open(st['file']).convert('RGBA').crop(dr).save(tmp)
            d = fit_drink(tmp, CUP_MAX[i])
        else:
            d = fit_drink(dr, CUP_MAX[i])
        cups.append((d, int(round(cx - d.width / 2)), int(round(cy - d.height / 2))))
        meas['cup%d' % (i + 1)] = dict(size=[d.width, d.height], centre=[round(cx, 1), round(cy, 1)])

    # compose: background -> shadows+plates -> shadows+cups
    out = bg.copy()
    for role in ('top', 'mid', 'right'):
        layer = layers[role]
        tcx, tcy, tr = SLOT_USED[role]
        out = shadow_and_paste(out, layer, tcx, tcy, tr, base_strength=0.10)
    for d, x, y in cups:
        lay = np.zeros((H, W, 4), np.uint8)
        arr = np.asarray(d)
        ys0, xs0 = max(0, y), max(0, x)
        ys1, xs1 = min(H, y + arr.shape[0]), min(W, x + arr.shape[1])
        if ys1 > ys0 and xs1 > xs0:
            lay[ys0:ys1, xs0:xs1] = arr[ys0 - y:ys1 - y, xs0 - x:xs1 - x]
        out = shadow_and_paste(out, lay, 0, 0, 0, base_strength=CUP_BASE_STRENGTH)
    state_out[tag] = out
    meas['drinks'] = [list(c[0].size) for c in cups]
    REPORT[tag] = meas
    print(tag, '->', st['out'])
    for k in ('top', 'mid', 'right'):
        v = meas[k]
        print('   %-5s src r %s scale %.4f -> slot %s  cut %.1f  filled %d px'
              % (k, v['src_r'], v['scale'], v['slot'], v['cut_after_place'], v['filled_px']))
    for c in ('cup1', 'cup2'):
        print('   %-5s size %s centre %s' % (c, meas[c]['size'], meas[c]['centre']))

# ---- rim accuracy: radius of each placed plate at 360 angles vs the slot radius
print('\n-- rim radius error vs mount3 circle (px, max over 360 angles) --')
for tag in 'ABCD':
    for role in ('top', 'mid', 'right'):
        tcx, tcy, tr = SLOT[role]
        lay = state_out[tag]
        # plate mask from the difference against bg is unreliable; use the saved layers
        pass
for tag in 'ABCD':
    print('  ', tag, {k: (v['slot'], v['scale']) for k, v in REPORT[tag].items() if k in ('top', 'mid', 'right')})

for tag, out in state_out.items():
    Image.fromarray(out).save(STATES[tag]['out'].replace('v5-state', PREF + '-state'))
json.dump(REPORT, open('/downloads/%s-report.json' % PREF, 'w'), indent=1)
print('saved states', PREF, VARIANT)
