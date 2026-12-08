"""Band cloth layer: the real napkin from the old .pr-bg photo, bottom-left only.

One napkin, bottom-left, running off the band's left and bottom edges so no cut
edge shows inside the strip. The old banner's plate sits on that napkin in the
source photo, so the napkin's inner edge there is the old plate's rim: that part
stays behind our own plate. Where the crop does not reach the band's bottom edge
it is extended by mirroring the cloth (never a flat fill), and every edge is
feathered over ~20 px so nothing reads as a cut.

Output: img/promo/cloth.webp (780x294, transparent outside the napkin).
"""
import numpy as np, cv2

K = 0.85                      # napkin scale relative to the old photo
PLATE_C = (480.0, 300.0)      # old banner plate centre, photo px (placement anchor)
BITE_C = (480.0, 302.0)
BITE = (404.0, 282.0)         # old plate + rim, removed from the mask
BAND = 780.0 / 1600.0         # photo -> band scale
FW, FH = 780, 294
PAD_X, PAD_TOP, PAD_BOT = 110, 60, 126          # work on a bigger canvas, crop later
CW, CH = FW + 2 * PAD_X, FH + PAD_TOP + PAD_BOT
PLATE_C_BAND = (177.0, 147.0)
SRC, OUT = 'img/promo/bg-original.jpg', 'img/promo/cloth.webp'
FEATHER = 14.0                # sigma -> ~20 px soft edge

def build():
    img = cv2.imread(SRC)
    h, w = img.shape[:2]
    b, g, r = img[..., 0].astype(int), img[..., 1].astype(int), img[..., 2].astype(int)
    red = ((r > 110) & (r - g > 55) & (r - b > 55)).astype(np.uint8)
    red = cv2.morphologyEx(red, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    cloth = cv2.morphologyEx(red, cv2.MORPH_CLOSE,
                             cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (75, 75)))
    cloth = cv2.morphologyEx(cloth, cv2.MORPH_OPEN,
                             cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (25, 25)))
    # the folds the old plate shadowed are too dark for the red test and left holes in
    # the napkin; close every enclosed gap so the cloth is one solid piece
    inv = (1 - cloth).astype(np.uint8)
    ff = inv.copy()
    fm = np.zeros((h + 2, w + 2), np.uint8)
    cv2.floodFill(ff, fm, (0, 0), 0)
    holes = (ff == 1).astype(np.uint8)
    n2, lab2, st2, _ = cv2.connectedComponentsWithStats(holes, 8)
    for i in range(1, n2):
        if st2[i, cv2.CC_STAT_AREA] > 4000:
            continue                                  # a big hole is the old plate itself
        cx = st2[i, cv2.CC_STAT_LEFT] + st2[i, cv2.CC_STAT_WIDTH] / 2.0
        cy = st2[i, cv2.CC_STAT_TOP] + st2[i, cv2.CC_STAT_HEIGHT] / 2.0
        if ((cx - BITE_C[0]) / (BITE[0] * 1.3)) ** 2 + ((cy - BITE_C[1]) / (BITE[1] * 1.3)) ** 2 < 1:
            continue                                  # gaps between the old plate's food
        cloth[lab2 == i] = 1                          # fold shadows the red test missed

    yy, xx = np.mgrid[0:h, 0:w]
    cloth[~((yy > 472 - 0.3177 * xx) & (xx < 995))] = 0
    bite = np.zeros((h, w), np.uint8)
    cv2.ellipse(bite, (int(BITE_C[0]), int(BITE_C[1])), (int(BITE[0]), int(BITE[1])), 0, 0, 360, 1, -1)
    cloth[bite > 0] = 0
    n, lab, stats, _ = cv2.connectedComponentsWithStats(cloth, 8)
    if n > 1:                                   # the big corner only, no floating flap
        cloth = (lab == 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))).astype(np.uint8)

    rgba = np.dstack([img.astype(np.float32), cloth.astype(np.float32) * 255]).astype(np.uint8)
    k = K * BAND
    M = np.array([[k, 0, PAD_X + PLATE_C_BAND[0] - PLATE_C[0] * k],
                  [0, k, PAD_TOP + PLATE_C_BAND[1] - PLATE_C[1] * k]], np.float64)
    canvas = cv2.warpAffine(rgba, M, (CW, CH), flags=cv2.INTER_LANCZOS4,
                            borderMode=cv2.BORDER_CONSTANT, borderValue=(0, 0, 0, 0))

    # mirror-extend each column downwards until the cloth runs past the band's bottom
    # edge, so no cut edge and no second piece shows inside the strip
    band_bottom = PAD_TOP + FH + 4
    filled = np.zeros(canvas.shape[:2], bool)
    al = canvas[..., 3]
    for x in range(CW):
        col = np.where(al[:, x] > 8)[0]
        if len(col) == 0:
            continue
        ymax = int(col.max())
        if ymax >= band_bottom or ymax < band_bottom - 45:
            continue
        for y in range(ymax + 1, min(band_bottom, CH)):
            sy = max(0, 2 * ymax - y - 30)   # skip the rim/hem rows at the crop
            if canvas[sy, x, 3] < 200:       # never copy the old plate's pixels
                break
            canvas[y, x] = canvas[sy, x]
            filled[y, x] = True
    # ... and each row leftwards past the band's left edge
    al = canvas[..., 3]
    for y in range(CH):
        row = np.where(al[y] > 8)[0]
        if len(row) == 0:
            continue
        xmin = int(row.min())
        if xmin <= PAD_X - 2:
            continue
        for x in range(xmin - 1, max(-1, PAD_X - 4), -1):
            sx = min(CW - 1, 2 * xmin - x)
            if canvas[y, sx, 3] < 200:
                break
            canvas[y, x] = canvas[y, sx]
            filled[y, x] = True

    # the continuation is cloth, so it is opaque; a half-transparent copy lets the leaf
    # show through and reads as haze
    canvas[filled, 3] = 255
    # keep the mirrored continuation crisp: blurring it turns it into a grey smear

    # the napkin's only visible boundary is its own edge, a straight fabric edge that
    # leaves the band through the bottom; nothing else is allowed to end inside the strip
    yy2, xx2 = np.mgrid[0:CH, 0:CW]
    edge = (yy2 > (PAD_TOP + 191) + 0.3177 * (xx2 - PAD_X)).astype(np.float32)
    canvas[..., 3] = (canvas[..., 3].astype(np.float32) * edge)
    a = cv2.GaussianBlur(canvas[..., 3].astype(np.float32), (0, 0), FEATHER)
    # fade the napkin into the strip's left edge so its white hem does not end in a
    # sharp triangle against the green
    ramp = np.clip((np.arange(CW) - PAD_X) / 26.0, 0.0, 1.0)
    a = a * (0.45 + 0.55 * ramp)[None, :]
    out = canvas[PAD_TOP:PAD_TOP + FH, PAD_X:PAD_X + FW].copy()
    a = a[PAD_TOP:PAD_TOP + FH, PAD_X:PAD_X + FW]
    # the old banner's plate threw a near-black shadow on this cloth; lifted a little so
    # those folds read as cloth in shade instead of a hole in the napkin
    hsv = cv2.cvtColor(np.clip(out[..., :3], 0, 255).astype(np.uint8), cv2.COLOR_BGR2HSV).astype(np.float32)
    v = hsv[..., 2] / 255.0
    hsv[..., 2] = np.where(v < 0.55, 0.55 + (v - 0.55) * 0.35, v) * 255.0
    out[..., :3] = cv2.cvtColor(np.clip(hsv, 0, 255).astype(np.uint8), cv2.COLOR_HSV2BGR)
    out[..., 3] = a.astype(np.uint8)
    cv2.imwrite(OUT, out, [cv2.IMWRITE_WEBP_QUALITY, 92])
    ys, xs = np.where(out[..., 3] > 20)
    print('cloth bbox x %d..%d y %d..%d (%dx%d)' % (xs.min(), xs.max(), ys.min(), ys.max(),
          xs.max() - xs.min() + 1, ys.max() - ys.min() + 1))
    return out

def preview():
    cloth = cv2.imread(OUT, cv2.IMREAD_UNCHANGED).astype(np.float32)
    leaf = cv2.resize(cv2.imread('img/hero/hero-bg-780.webp'), (FW, FH),
                      interpolation=cv2.INTER_LANCZOS4).astype(np.float32)
    a = cloth[..., 3:4] / 255.0
    band = cloth[..., :3] * a + leaf * (1 - a)
    plate = cv2.imread('img/hero/plates/norm/sharqiya.webp', cv2.IMREAD_UNCHANGED).astype(np.float32)
    pa = plate[..., 3:4] / 255.0
    band = plate[..., :3] * pa + band * (1 - pa)
    cv2.imwrite('/tmp/CLOTHPREV.png', band.astype(np.uint8))
    print('preview written')

if __name__ == '__main__':
    build(); preview()
