"""Normalise the 12 promo plates onto ONE fixed ellipse, transparent background.

Sources (img/hero/plates/*.webp) are RGBA cutouts: plate + food, soft edge, no
photographic background. Each is warped so its plate rim lands on the same
ellipse in the 780x294 promo band, and written to img/hero/plates/norm/*.webp
with a transparent background: no fill, no feather, no clipping.

Ellipse: centre (CX,CY), full axes AX x AY, identical for all 12.
AX/AY is fixed at the design ratio; the size is chosen so that the tallest food
in ANY of the 12 still has >= MARGIN px of clear band above and below it.

Closed loop: warp -> measure the rendered alpha box in the OUTPUT -> correct the
scale per image so all 12 land on the same width -> re-warp from the source.
"""
import glob, os
import numpy as np, cv2

FW, FH = 780, 294
CX, CY = 199.0, 152.6
RATIO = 330.0 / 270.0          # plate shape, kept for all 12
BASE_AX, BASE_AY = 330.0, 270.0
MARGIN = 8.0                   # clear band required above and below the food
THR = 128

PL = {
 'cakes':(380.7,364.0),'chocolate':(379.3,316.0),'drinks':(379.7,360.9),
 'fatayer':(380.0,360.3),'feteer':(380.0,312.4),'nawashif':(380.0,339.6),
 'nuts':(379.8,315.9),'offers':(379.1,322.2),'pantry':(374.8,324.2),
 'pizza':(380.0,327.7),'sharqiya':(379.6,352.5),'western':(380.9,347.0),
}
RY_ = {'cakes':303.96,'chocolate':283.95,'drinks':289.86,'fatayer':338.38,
       'feteer':295.93,'nawashif':285.51,'nuts':307.66,'offers':312.83,
       'pantry':287.72,'pizza':312.28,'sharqiya':343.46,'western':304.49}
K = 0.97

def sil(img):
    m = (img[..., 3] > THR).astype(np.uint8)
    ys, xs = np.where(m > 0)
    return xs.min(), xs.max(), ys.min(), ys.max()

def build(name, s):
    """warp one plate at scale s (1.0 = the 330x270 design ellipse)."""
    src = cv2.imread('img/hero/plates/%s.webp' % name, cv2.IMREAD_UNCHANGED)
    if src.shape[2] == 3: src = cv2.cvtColor(src, cv2.COLOR_BGR2BGRA)
    pcx, pcy = PL[name]
    sy = ((BASE_AY * s) / 2.0 * K) / RY_[name]
    sx = ((BASE_AX * s) / 2.0 * K) / (sil(src)[1] - sil(src)[0] + 1) * 2
    out = None
    for _ in range(6):
        M = np.array([[sx, 0, CX - pcx * sx], [0, sy, CY - pcy * sy]], np.float64)
        out = cv2.warpAffine(src, M, (FW, FH), flags=cv2.INTER_LANCZOS4,
                             borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))
        x0, x1, y0, y1 = sil(out)
        w = x1 - x0 + 1
        if abs(w - BASE_AX * s) <= 1: break
        sx *= (BASE_AX * s) / float(w)
    return out

def with_shadow(img):
    """contact shadow: dark right at the rim, fading outwards, so the plate sits on
    the cloth instead of floating. Baked into each plate image so it crossfades
    with its own plate."""
    a = img[..., 3].astype(np.float32) / 255.0
    def shifted(sigma, dy):
        b = cv2.GaussianBlur(a, (0, 0), sigma)
        M = np.float32([[1, 0, 0], [0, 1, dy]])
        return cv2.warpAffine(b, M, (FW, FH), borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    far = shifted(8.0, 5.0) * 0.22
    near = shifted(3.0, 2.0) * 0.34
    sa = np.clip(far + near, 0.0, 1.0)
    out = np.zeros_like(img)
    out[..., 0], out[..., 1], out[..., 2] = 22, 18, 18
    out[..., 3] = (sa * 255).astype(np.uint8)
    top = img.astype(np.float32)
    ta = top[..., 3:4] / 255.0
    oa = out[..., 3:4].astype(np.float32) / 255.0
    alpha = ta + oa * (1 - ta)
    rgb = (top[..., :3] * ta + out[..., :3] * oa * (1 - ta)) / np.maximum(alpha, 1e-6)
    res = np.dstack([rgb, alpha * 255.0]).astype(np.uint8)
    return res

def probe(s):
    """per-image rendered top/bottom at scale s (must be unclipped to be valid)"""
    out = {}
    for n in PL:
        img = build(n, s)
        x0, x1, y0, y1 = sil(img)
        out[n] = (y0, y1)
    return out

def fit():
    s = 0.70
    p = probe(s)
    lo = min(v[0] for v in p.values()); hi = max(v[1] for v in p.values())
    assert lo > 0 and hi < FH - 1, 'probe clipped, lower the start scale'
    s_top = (CY - MARGIN) / (CY - lo) * s
    s_bot = ((FH - MARGIN) - CY) / (hi - CY) * s
    return min(s_top, s_bot), p

def main():
    s, p = fit()
    print('probe at 0.70: top %d bottom %d' % (min(v[0] for v in p.values()), max(v[1] for v in p.values())))
    print('chosen scale %.4f -> plate %.1f x %.1f px in the 780 band (%.1f px wide at 390)'
          % (s, BASE_AX * s, BASE_AY * s, BASE_AX * s / 2))
    worst = []
    for n in PL:
        img = build(n, s)
        x0, x1, y0, y1 = sil(img)
        cv2.imwrite('img/hero/plates/norm/%s.webp' % n, with_shadow(img),
                    [cv2.IMWRITE_WEBP_QUALITY, 92])
        worst.append((y0, FH - 1 - y1, n, x0, x1))
    for y0, gap, n, x0, x1 in sorted(worst):
        print('  %-10s top %3d (gap %2d)  bottom gap %2d  x %3d..%3d (w %d)'
              % (n, y0, y0, gap, x0, x1, x1 - x0 + 1))
    print('min top gap %d, min bottom gap %d, width spread %d..%d'
          % (min(w[0] for w in worst), min(w[1] for w in worst),
             min(w[4]-w[3]+1 for w in worst), max(w[4]-w[3]+1 for w in worst)))

if __name__ == '__main__':
    main()
