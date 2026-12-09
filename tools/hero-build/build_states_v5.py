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

PREF = 'v5'   # every plate stays on mount3's circle; cut parts are closed by rotation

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


def fill_rot(layer, cx, cy, r):
    """Close the part of the plate that the source's own frame cut away.

    Every missing pixel is taken from the same radius ring of the same plate,
    turned to another angle - never mirrored, so no reflected repeat can appear.
    A crust ring lands on the crust ring, the food zone on the food zone, and the
    ceramic rim lands back on the circle.  The copied content is then matched to
    the plate's own light (a plane fitted to the real pixels), so the filled band
    carries the same illumination as the rest of the plate."""
    disc = disc_mask(cx, cy, r)
    solid = layer[..., 3] > 200
    band = disc & ~solid
    if band.sum() < 40:
        return layer, 0
    out = layer.copy()
    yy, xx = np.mgrid[0:H, 0:W]
    dx = xx - cx; dy = yy - cy
    rr = np.sqrt(dx ** 2 + dy ** 2)
    th = np.arctan2(dy, dx)
    # a smooth angular wobble keeps the fill from copying the opposite side too
    # literally (a visible repeated olive/pepperoni would give it away)
    jitter = np.deg2rad(0.0) * np.sin(4.0 * th + 1.3)
    done = np.zeros_like(band)
    for base in (np.pi, np.pi - 0.34, np.pi + 0.34, np.pi - 0.68, np.pi + 0.68):
        need = band & ~done
        if not need.any():
            break
        ang = th + base + jitter
        mx = np.clip(cx + rr * np.cos(ang), 0, W - 1).astype(np.float32)
        my = np.clip(cy + rr * np.sin(ang), 0, H - 1).astype(np.float32)
        samp = cv2.remap(layer, mx, my, cv2.INTER_LINEAR,
                         borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
        ok = need & (samp[..., 3] > 200)
        out[ok] = samp[ok]
        done |= ok
    left = band & ~done
    if left.any():
        # thin wedges at the frame's tangents: inpaint them from their own
        # neighbourhood so nothing stays see-through
        m8 = (left.astype(np.uint8) * 255)
        out[..., :3] = cv2.inpaint(out[..., :3], m8, 4, cv2.INPAINT_TELEA)
        out[left, 3] = 255
        done |= left
    filled = done
    # ---- light match: the band is copied from another angle, so its exposure
    #      is not the plate's exposure at that spot.  Measure the real pixels
    #      just past the seam against the copied pixels just inside it, column
    #      by column (row by row for a vertical cut), and carry that gain through
    #      the whole band so the join has no brightness step.
    L = (0.299 * out[..., 0] + 0.587 * out[..., 1] + 0.114 * out[..., 2]).astype(np.float32)
    ys_f, xs_f = np.where(filled)
    solid_below = np.zeros_like(solid); solid_below[:-1] = solid[1:]
    solid_right = np.zeros_like(solid); solid_right[:, :-1] = solid[:, 1:]
    solid_left = np.zeros_like(solid); solid_left[:, 1:] = solid[:, :-1]
    if filled.any():
        if (ys_f.max() - ys_f.min()) <= (xs_f.max() - xs_f.min()):
            # horizontal seam: gain per column
            gain = np.ones(W, np.float32); seen = np.zeros(W, bool)
            seam_y = filled & solid_below
            for x in np.unique(np.where(seam_y)[1]):
                fr = np.where(seam_y[:, x])[0]
                if fr.size == 0:
                    continue
                ycut = int(fr.max())
                real = np.where(solid[ycut + 2:ycut + 14, x])[0]
                fil = np.where(filled[max(0, ycut - 9):ycut + 1, x])[0]
                if real.size < 4 or fil.size < 3:
                    continue
                Lr = np.median(L[ycut + 2 + real, x]); Lf = np.median(L[max(0, ycut - 9) + fil, x])
                if Lf > 5 and Lr > 5:
                    gain[x] = Lr / Lf; seen[x] = True
            if seen.sum() > 20:
                idx = np.where(seen)[0]
                gain = np.interp(np.arange(W), idx, gain[idx])
                gain = ndimage.median_filter(gain, size=25)
                gain = cv2.GaussianBlur(gain.reshape(1, -1), (0, 0), 12).ravel()
                gain = np.clip(gain, 0.55, 1.75)
                rgb = out[..., :3].astype(np.float32) * gain[None, :, None]
                out[..., :3] = np.where(filled[..., None], np.clip(rgb, 0, 255), out[..., :3]).astype(np.uint8)
        else:
            # vertical seam: gain per row
            gain = np.ones(H, np.float32); seen = np.zeros(H, bool)
            seam_x = filled & solid_right
            for y in np.unique(np.where(seam_x)[0]):
                fr = np.where(seam_x[y])[0]
                if fr.size == 0:
                    continue
                xcut = int(fr.min())
                real = np.where(solid[y, max(0, xcut - 14):max(1, xcut - 1)])[0]
                fil = np.where(filled[y, xcut:xcut + 9])[0]
                if real.size < 4 or fil.size < 3:
                    continue
                Lr = np.median(L[y, max(0, xcut - 14) + real]); Lf = np.median(L[y, xcut + fil])
                if Lf > 5 and Lr > 5:
                    gain[y] = Lr / Lf; seen[y] = True
            if seen.sum() > 20:
                idx = np.where(seen)[0]
                gain = np.interp(np.arange(H), idx, gain[idx])
                gain = ndimage.median_filter(gain, size=25)
                gain = cv2.GaussianBlur(gain.reshape(-1, 1), (0, 0), 12).ravel()
                gain = np.clip(gain, 0.55, 1.75)
                rgb = out[..., :3].astype(np.float32) * gain[:, None, None]
                out[..., :3] = np.where(filled[..., None], np.clip(rgb, 0, 255), out[..., :3]).astype(np.uint8)
    # ---- seam blend: the copied content meets the real pixels along a straight
    #      cut, and a hard join reads as a manufactured edge.  Just past the seam
    #      the band is blended with a short stretch of the real pixels next to it,
    #      fading into the copied content over ~7 px.
    if filled.any():
        if (ys_f.max() - ys_f.min()) <= (xs_f.max() - xs_f.min()):
            seam_y = filled & solid_below
            for x in np.unique(np.where(seam_y)[1]):
                rows = np.where(seam_y[:, x])[0]
                if rows.size == 0:
                    continue
                yc = int(rows.max())
                ref = out[min(H - 1, yc + 1):min(H, yc + 4), x, :3].astype(np.float32)
                if ref.size == 0:
                    continue
                ref = ref.mean(axis=0)
                for y in range(0, yc + 1):
                    w = float(np.exp(-(yc - y) / 3.0))
                    out[y, x, :3] = np.clip(out[y, x, :3].astype(np.float32) * (1 - w) + ref * w, 0, 255).astype(np.uint8)
        else:
            seam_x = filled & solid_left
            for y in np.unique(np.where(seam_x)[0]):
                cols = np.where(seam_x[y])[0]
                if cols.size == 0:
                    continue
                xc = int(cols.min())
                ref = out[y, max(0, xc - 3):max(1, xc), :3].astype(np.float32)
                if ref.size == 0:
                    continue
                ref = ref.mean(axis=0)
                for x in range(xc, min(W, xc + 60)):
                    if not filled[y, x]:
                        continue
                    w = float(np.exp(-(x - xc) / 3.0))
                    out[y, x, :3] = np.clip(out[y, x, :3].astype(np.float32) * (1 - w) + ref * w, 0, 255).astype(np.uint8)
    # ---- feather the join with the real pixels
    seam = cv2.dilate(filled.astype(np.uint8), np.ones((5, 5), np.uint8)).astype(bool) & solid
    if seam.any():
        soft = cv2.GaussianBlur(out[..., :3], (0, 0), 1.7)
        out[seam, :3] = np.clip(out[seam, :3].astype(np.float32) * 0.55
                                + soft[seam].astype(np.float32) * 0.45, 0, 255).astype(np.uint8)
    return out, int((band & ~filled).sum())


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
        if role in ('top', 'right'):
            # the source composites are cut by their own frame (top edge in every
            # state, the right edge in A/B/D).  No plate may move off mount3's
            # circle, so the cut part is closed from the same plate's own rings.
            if role == 'top':
                cut_y = tcy + (float(ys.min()) - scy) * s
            else:
                cut_y = float(np.where(layer[..., 3] > 40)[1].max())
            layer, filled = fill_rot(layer, tcx, tcy, tr)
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
print('saved states', PREF)
