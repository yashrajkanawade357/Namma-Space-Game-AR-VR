# The glass wall's picture: the scan's own, straightened.
#
#   python make-glass.py [debug.png]           (in this folder; writes scan-glass.jpg)
#
# scan-glass-raw.png is the scanned glass wall seen square on from inside the lobby (4.85 m across, floor to 3 m, 1800 px
# each way). Everything in it is the scan's: the frames, the railing in front, the trees and the building outside. But the
# scan drifted as it went along the wall, so in the picture the transom, the top rail and the bottom frame sag 0.18 m from
# one end to the other, the mullions lean, and the top panes (scanned from further in) stand a little to one side of the
# panes under them. Nothing is repainted here except the holes; the picture is only pulled straight:
#   1. the transom, the top rail and the bottom frame are followed across the picture and each column is slid up or down so
#      that all three run level;
#   2. each mullion is followed along its length, bends and all, in the three bands it shows in (lower panes, upper panes, top
#      strip), and each row is slid sideways so that the mullion stands upright; where a mullion of one band has one close by in the band
#      under it, they are taken for the same mullion and brought into line;
#   3. holes are filled from the view beside them and softened, and the picture is cut to the glass (bottom frame to the top
#      of the top strip), with the top panes drawn 0.25 m taller.
import sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

raw = np.asarray(Image.open("scan-glass-raw.png").convert("RGB"), dtype=np.float32)
H, W = raw.shape[:2]; K = W / 900.0                          # the numbers below were read off a 900 px copy
k = lambda v: int(round(v * K))
GREY = np.array([0.299, 0.587, 0.114], dtype=np.float32)
hole = raw.min(axis=2) >= 254                                # the render's white background: nothing scanned

# 1. level lines
L = np.where(hole, 200.0, raw @ GREY)
def follow_level(y0, y1, thick):
    band = ndi.uniform_filter(L, size=(k(thick), k(25))); around = ndi.uniform_filter(L, size=(k(thick * 5), k(25)))
    score = around - band
    ys = np.array([k(y0) + int(np.argmax(score[k(y0):k(y1), x])) for x in range(W)], dtype=np.float32)
    ys = ndi.median_filter(ys, size=k(61)); ys[:k(30)] = ys[k(30)]; ys[W - k(30):] = ys[W - k(30) - 1]      # the picture's ends: no line to follow
    return ndi.gaussian_filter1d(ys, k(12))
transom, rail, bottom = follow_level(350, 470, 13), follow_level(460, 580, 9), follow_level(720, 830, 13)
TOP, T, RL, B = k(70), float(np.median(transom)), float(np.median(rail)), float(np.median(bottom))
rows = np.arange(H, dtype=np.float32)
src_y = np.stack([np.interp(rows, [0, TOP, T, RL, B, H - 1], [0, TOP, transom[x], rail[x], bottom[x], H - 1]) for x in range(W)], axis=1)
cols = np.tile(np.arange(W, dtype=np.float32), (H, 1))
def pull(img, ys, xs, order=1): return ndi.map_coordinates(img, [ys, xs], order=order, mode="nearest")
level = np.stack([pull(raw[..., c], src_y, cols) for c in range(3)], axis=2)
level_hole = pull(hole.astype(np.float32), src_y, cols) > 0.3

# 2. mullions, band by band
D = np.where(level_hole, 255.0, level @ GREY)
def follow_mullion(seed, y_from, y_to):
    """Follows the dark run that starts near the seed column at row y_from, row by row to y_to (up or down), however it leans
    or bends. Returns its column at every row of the picture (held level beyond its ends), or None if there is too little of it."""
    y_from, y_to = int(y_from), int(y_to); step = 1 if y_to > y_from else -1
    first = D[min(y_from, y_from + step * k(15)):max(y_from, y_from + step * k(15)) + 1, max(0, k(seed - 30)):k(seed + 30)]
    dark = np.where(first < 95)[1]
    if len(dark) < k(20): return None
    est = max(0, k(seed - 30)) + float(np.median(dark)); seen = {}
    for y in range(y_from, y_to, step):
        a = max(0, int(est) - k(14)); run = np.where(D[y, a:int(est) + k(14)] < 95)[0]
        if len(run) >= k(2): seen[y] = a + float(np.median(run)); est = 0.7 * est + 0.3 * seen[y]
    if len(seen) < 0.35 * abs(y_to - y_from): return None       # mostly hidden by a hole: nothing to go by
    ys = np.array(sorted(seen)); lo, hi = min(y_from, y_to), max(y_from, y_to)
    curve = np.interp(np.arange(lo, hi + 1), ys, [seen[y] for y in ys])
    curve = ndi.gaussian_filter1d(ndi.median_filter(curve, size=k(15), mode="nearest"), k(7), mode="nearest")
    return np.concatenate([np.full(lo, curve[0]), curve, np.full(H - hi - 1, curve[-1])])
S = k(205)                                                   # where the top strip meets the upper panes
BANDS = {"lower": (T + k(14), B - k(14), [20, 85, 190, 295, 460, 665, 780, 885]),         # followed from this row to that; seeds
         "upper": (T - k(14), S + k(12), [25, 195, 300, 440, 585, 715, 880]),            # (the seeds are where each starts)
         "strip": (S - k(15), TOP + k(8), [195, 310, 435, 615, 735])}
lines = {}
for name, (y0, y1, seeds) in BANDS.items():
    lines[name] = [(s, f) for s, f in ((s, follow_mullion(s, y0, y1)) for s in seeds) if f is not None]
def target_of(curve, y0, y1): return float(np.median(curve[int(min(y0, y1)):int(max(y0, y1))]))
targets = {"lower": [target_of(f, *BANDS["lower"][:2]) for _, f in lines["lower"]]}
for name, under in (("upper", "lower"), ("strip", "upper")):
    out = []
    for s, f in lines[name]:
        own = target_of(f, *BANDS[name][:2])
        near = [(abs(s - s2), t2) for (s2, _), t2 in zip(lines[under], targets[under]) if abs(s - s2) <= 42]
        out.append(min(near)[1] if near else own)
    targets[name] = out
def src_x_for(name):
    """For every row, the source column of each output column in this band's straightening."""
    out = np.empty((H, W), dtype=np.float32); xs = np.arange(W, dtype=np.float32)
    order = np.argsort(targets[name]); tg = np.array(targets[name])[order]
    for y in range(H):
        sx = np.array([lines[name][i][1][y] for i in order])
        sx = np.maximum.accumulate(np.clip(sx, 1, W - 2)); tgm = np.maximum.accumulate(tg + np.arange(len(tg)) * 1e-3)
        out[y] = np.interp(xs, np.concatenate([[0], tgm, [W - 1]]), np.concatenate([[0], sx, [W - 1]]))
    return out
sx = {name: src_x_for(name) for name in BANDS}
w_strip = np.clip((S + k(15) - rows) / k(30), 0, 1)[:, None]                 # the strip eases into the upper panes
upper_or_strip = sx["strip"] * w_strip + sx["upper"] * (1 - w_strip)
src_x = np.where(rows[:, None] < T, upper_or_strip, sx["lower"])            # the switch at the transom hides in the transom
yy = np.tile(rows[:, None], (1, W))
flat = np.stack([pull(level[..., c], yy, src_x) for c in range(3)], axis=2)
flat_hole = pull(level_hole.astype(np.float32), yy, src_x) > 0.3

# 3. holes, and the cut
luma, spread = flat @ GREY, flat.max(axis=2) - flat.min(axis=2)
smear = (luma < 185) & (spread < 20); smear[k(118):] = False; smear[:, k(240):] = False      # grey ceiling hanging into the top-left corner
frame = ndi.binary_dilation((luma < 95) & (spread < 45), iterations=k(2))                    # holes take the view's colours, never a frame's
scrap = np.zeros_like(smear); scrap[k(135):k(200), k(95):k(225)] = True                       # a scrap of wall colour lying over the top-left pane
gone = (ndi.binary_dilation(flat_hole | smear, iterations=k(3)) | scrap) & ~((luma < 95) & (spread < 45) & ~flat_hole)   # frames stay
idx = ndi.distance_transform_edt(gone | frame, return_distances=False, return_indices=True)
filled = np.where(gone[..., None], flat[idx[0], idx[1]], flat)
soft = np.stack([ndi.gaussian_filter(filled[..., c], k(13)) for c in range(3)], axis=2)
edge = ndi.gaussian_filter(gone.astype(np.float32), k(2.5))[..., None]
done = filled * (1 - edge) + soft * edge
x0, x1 = int(min(targets["lower"]) - k(9)), int(max(targets["lower"]) + k(9))
y0, y1 = TOP + k(6), int(B + k(11))
print("cut: columns", round(x0 / K), "to", round(x1 / K), "rows", round(y0 / K), "to", round(y1 / K), "(of 900)")
# The scan has the top panes only to 2.55 m; above that it is a dark smear of ceiling. The video shows the glass going on up to
# a white band under the slab. So the panes above the transom are drawn 0.25 m taller (a fifth), which leaves the transom,
# the railing and everything under them at their true heights.
glass = np.clip(done[y0:y1, x0:x1], 0, 255).astype(np.uint8); split = int(T) - y0; more = k(0.25 * 300)
upper = np.asarray(Image.fromarray(glass[:split]).resize((glass.shape[1], split + more), Image.LANCZOS))
glass = np.concatenate([upper, glass[split:]])
Image.fromarray(np.clip(glass, 0, 255).astype(np.uint8)).resize((2048, 1024), Image.LANCZOS).save("scan-glass.jpg", quality=92)

if len(sys.argv) > 1:                                        # what was followed, drawn on the raw picture and on the result
    a = Image.fromarray(raw.astype(np.uint8)); d = ImageDraw.Draw(a)
    for c, colour in ((transom, (255, 0, 0)), (rail, (255, 0, 255)), (bottom, (0, 0, 255))): d.line([(x, float(c[x])) for x in range(0, W, 4)], fill=colour, width=3)
    b = Image.fromarray(np.clip(level, 0, 255).astype(np.uint8)); d = ImageDraw.Draw(b)
    for name, (ya, yb, _) in BANDS.items():
        for (s, f), t in zip(lines[name], targets[name]):
            d.line([(float(f[y]), y) for y in range(int(min(ya, yb)), int(max(ya, yb)), 4)], fill=(255, 0, 0), width=3); d.line([(t, ya), (t, yb)], fill=(0, 200, 0), width=2)
    c = Image.fromarray(np.clip(done, 0, 255).astype(np.uint8))
    s = Image.new("RGB", (3 * 600 + 20, 600), "white")
    for i, im in enumerate((a, b, c)): s.paste(im.resize((600, 600)), (i * 610, 0))
    s.save(sys.argv[1])
    for name in BANDS: print(name, [(s, round(t / K)) for (s, _), t in zip(lines[name], targets[name])])
