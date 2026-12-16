# Turn Cycles' baked light (lm-<group>.npy, linear, as multiples of full light) into the .jpg "light pictures" the viewer lays over the textures.
#   python light-pictures.py <dir> [exposure]
# The viewer shows texture x light x 2, so 1.0 here is half-way up the picture's range and lamps' hot spots keep some headroom.
import sys, os, glob
import numpy as np
from PIL import Image, ImageFilter
RADIUS = 1.6
def blur(a):
    taps = np.arange(-int(RADIUS * 3), int(RADIUS * 3) + 1); w = np.exp(-taps ** 2 / (2 * RADIUS ** 2)); w /= w.sum()
    for axis in (0, 1):
        pad = [(0, 0)] * a.ndim; pad[axis] = (len(taps) // 2, len(taps) // 2); p = np.pad(a, pad, mode="edge"); n = a.shape[axis]
        a = sum(wk * np.take(p, range(i, i + n), axis=axis) for i, wk in enumerate(w))
    return a
d = sys.argv[1]; files = sorted(glob.glob(os.path.join(d, "lm-*.npy"))); maps = {os.path.basename(f)[3:-4]: np.load(f).astype(np.float32) for f in files}
if len(sys.argv) > 2: k = float(sys.argv[2])
else:
    ref = maps["stage-floor"]; lum = ref.mean(axis=2); k = 0.9 / float(np.median(lum[lum > 1e-4]))      # set the exposure by the stage floor's typical light
print("exposure", round(k, 3))
for name, a in maps.items():
    lum = a.sum(axis=2); hole = lum <= 1e-6
    soft = blur((~hole).astype(np.float32)); a = blur(a * (~hole)[..., None]) / np.maximum(soft, 1e-4)[..., None]   # smooth the render's grain, without letting the unused black parts leak in
    im = np.clip(a * k / 2.0, 0, 1)
    enc = np.where(im <= 0.0031308, im * 12.92, 1.055 * np.power(np.maximum(im, 1e-9), 1 / 2.4) - 0.055)
    img = Image.fromarray((enc * 255 + 0.5).astype(np.uint8))
    if hole.any():                                                                                       # spread the lit texels out over the unused parts so no black bleeds in at the edges
        mask = Image.fromarray((~hole * 255).astype(np.uint8)); cur = img
        for _ in range(10):
            grown = cur.filter(ImageFilter.MaxFilter(3)); gmask = mask.filter(ImageFilter.MaxFilter(3)); cur = Image.composite(cur, grown, mask); mask = gmask
        img = cur
    img.save(os.path.join(d, f"lm-{name}.jpg"), quality=90); print(name, img.size, "typical light", round(float(np.median(lum[~hole]) / 3 * k), 2))
