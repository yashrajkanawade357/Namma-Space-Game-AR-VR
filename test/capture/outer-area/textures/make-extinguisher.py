# The fire extinguisher on the Tech room wall, as pictures for a solid model of it.
#
#   python make-extinguisher.py [debug.png]     (in this folder; writes scan-extinguisher-body.jpg, scan-extinguisher-sign.jpg
#                                                and extinguisher-parts.jpg, and prints the sizes the model needs)
#
# scan-extinguisher-raw.png is the extinguisher and its sign as the doors-wall scan has them, seen square on (0.8 m across,
# 0.85 to 2.15 m up; 1800 px each way). In the scan the whole thing is a flat picture on the wall, leaning and bulging.
# The model (blender/toilet-corridor.py) is a real cylinder standing off the wall, wearing the same picture:
#   body  the red body with its label, straightened (it leans in the scan), and unrolled: what the picture shows
#         across the body's width is the front half of the cylinder seen from in front, so it is spread back out over that
#         half; the half towards the wall is the body's own red.
#   sign  the sign above it, cut square.
#   parts flat tones for the pieces that are modelled plain: hose, valve, strap, the red of the top and bottom.
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

raw = np.asarray(Image.open("scan-extinguisher-raw.png").convert("RGB"), dtype=np.float32)
H, W = raw.shape[:2]; PX, PY, Y_TOP = W / 0.8, H / 1.3, 2.15            # pixels per metre across and up; height of the top row
R_, G_, B_ = raw[..., 0], raw[..., 1], raw[..., 2]
red = (R_ > 110) & (R_ - G_ > 55) & (R_ - B_ > 45)
red = ndi.binary_opening(red, iterations=3)
# The body's outline. It leans in the scan, and its label's pale patches run to its edge, so the edges cannot be found by
# colour; they are two straight lines read off the picture (fractions of its width and height), over the straight-sided
# part of the body only (not the rounded shoulder and base).
Y0, Y1 = 0.405, 0.765
yf = np.arange(H) / H
left, right = (0.419 - 0.152 * (yf - 0.389)) * W, (0.659 - 0.137 * (yf - 0.394)) * W
y0, y1 = int(Y0 * H), int(Y1 * H)
diameter, height = float(np.median((right - left)[y0:y1])) / PX, (y1 - y0) / PY
centre_x = float(np.median(((left + right) / 2)[y0:y1])); bottom_m = Y_TOP - y1 / PY

TW, TH = 1024, 768                                                       # once round the body; bottom to top of its straight part
body_red = np.median(raw[red & (np.arange(H)[:, None] > y0) & (np.arange(H)[:, None] < y1)], axis=0)
tex = np.tile(body_red, (TH, TW, 1)).astype(np.float32)
ys = np.linspace(y0, y1, TH)
phi = (np.arange(TW // 2) + 0.5) / (TW // 2) * np.pi - np.pi / 2         # the front half: -90 to +90 degrees from straight ahead
across = (np.sin(phi) + 1) / 2 * 0.94 + 0.03                              # where that angle shows across the body's width (edges trimmed)
for j, y in enumerate(ys):
    l, r = np.interp(y, np.arange(H), left), np.interp(y, np.arange(H), right)
    xs = l + across * (r - l)
    for c in range(3): tex[j, TW // 4:TW // 4 + TW // 2, c] = ndi.map_coordinates(raw[..., c], [np.full_like(xs, y), xs], order=1)
edge = np.clip(np.minimum(np.arange(TW // 2), TW // 2 - 1 - np.arange(TW // 2)) / 40.0, 0, 1)[None, :, None]   # ease into the plain red
tex[:, TW // 4:TW // 4 + TW // 2] = tex[:, TW // 4:TW // 4 + TW // 2] * edge + body_red * (1 - edge)
Image.fromarray(np.clip(tex, 0, 255).astype(np.uint8)).save("scan-extinguisher-body.jpg", quality=92)

# the sign above the body, cut square (its box read off the picture: fractions of the picture's width and height)
bx0, bx1, by0, by1 = int(0.470 * W), int(0.662 * W), int(0.172 * H), int(0.303 * H)
sign = Image.fromarray(raw[by0:by1, bx0:bx1].astype(np.uint8))
sign_w, sign_h = (bx1 - bx0) / PX, (by1 - by0) / PY
sign.resize((512, int(512 * sign_h / sign_w)), Image.LANCZOS).save("scan-extinguisher-sign.jpg", quality=92)

parts = Image.new("RGB", (64, 16))
for i, tone in enumerate([(26, 26, 28), (70, 70, 72), tuple(int(v) for v in body_red), tuple(int(v * 0.72) for v in body_red)]): parts.paste(tone, (i * 16, 0, i * 16 + 16, 16))
parts.save("extinguisher-parts.jpg", quality=95)
print(f"body: diameter {diameter:.3f} m, straight part {height:.3f} m, its bottom {bottom_m:.3f} m up, centre {(centre_x - W / 2) / PX:+.3f} m from the picture's middle")
print(f"sign: {sign_w:.3f} x {sign_h:.3f} m, centre {((bx0 + bx1) / 2 - W / 2) / PX:+.3f} m across, {Y_TOP - (by0 + by1) / 2 / PY:.3f} m up")
if len(sys.argv) > 1:
    dbg = raw.copy().astype(np.uint8)
    for y in range(y0, y1): dbg[y, int(left[y]) - 3:int(left[y]) + 3] = (0, 255, 0); dbg[y, int(right[y]) - 3:int(right[y]) + 3] = (0, 255, 0)
    dbg[by0:by1, bx0:bx0 + 5] = dbg[by0:by1, bx1 - 5:bx1] = (0, 0, 255); dbg[by0:by0 + 5, bx0:bx1] = dbg[by1 - 5:by1, bx0:bx1] = (0, 0, 255)
    s = Image.new("RGB", (380 + 680 + 20, 620), "white"); s.paste(Image.fromarray(dbg).resize((380, 618)), (0, 0)); s.paste(Image.open("scan-extinguisher-body.jpg").resize((680, 510)), (390, 0)); s.paste(Image.open("scan-extinguisher-sign.jpg").resize((100, int(100 * sign_h / sign_w))), (390, 515)); s.save(sys.argv[1])
