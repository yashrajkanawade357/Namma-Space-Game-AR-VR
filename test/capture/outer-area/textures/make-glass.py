# The glass wall's picture, and the paint swatch for its railing.
#
#   python make-glass.py            (in this folder; writes scan-glass.jpg and rail-paint.jpg)
#
# scan-glass-raw.png is the scanned glass wall seen square on from inside the lobby: 4.85 m across, floor to 3 m. The scan
# has the view outside well enough (trees, the building opposite, sky), but its frames and railing wave, it has holes, and
# its top is a dark smear. So the frames, the railing bars and the holes are painted out of the view (filled from the view
# beside them), and straight frames are drawn over it: nine panes across, one transom. The railing is rebuilt as solid bars
# in front of the glass (blender/toilet-corridor.py), which is what rail-paint.jpg is for.
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as ndi

raw = np.asarray(Image.open("scan-glass-raw.png").convert("RGB"), dtype=np.float32)
view = raw[100:760, 22:886]                                   # below the dark top, above the kerb, between the end frames
luma = view @ np.array([0.299, 0.587, 0.114], dtype=np.float32)
spread = view.max(axis=2) - view.min(axis=2)
hole = view.min(axis=2) >= 254                                # the render's white background: nothing scanned
frame = (luma < 85) & (spread < 45)                           # the dark frames
grey = (luma < 185) & (spread < 20); grey[220:] = False       # the grey smear of ceiling hanging into the top panes
scrap = np.zeros_like(hole); scrap[40:100, 75:200] = True     # a scrap of wall colour lying over the top-left pane
rows, cols = np.mgrid[0:view.shape[0], 0:view.shape[1]]
transom = np.abs(rows - (290 + cols * 52.0 / view.shape[1])) < 30   # the scanned transom sags across the wall; its shadow goes too
gone = ndi.binary_dilation(hole | frame | grey, iterations=7) | scrap | transom

def fill(img, mask, soft):
    """Each masked pixel takes the nearest unmasked one, then the filled part is softened so that it reads as out of focus."""
    idx = ndi.distance_transform_edt(mask, return_distances=False, return_indices=True)
    out = img[idx[0], idx[1]]
    blurred = np.stack([ndi.gaussian_filter(out[..., c], soft) for c in range(3)], axis=2)
    edge = ndi.gaussian_filter(mask.astype(np.float32), 2.0)[..., None]
    return out * (1 - edge) + blurred * edge
view = fill(view, gone, 7)

# The railing: thin grey bars across the lower panes. A tall median takes thin level lines out and leaves upright edges.
band = slice(350, 660)
lower = np.stack([ndi.median_filter(view[band, :, c], size=(41, 1)) for c in range(3)], axis=2)
lower = np.stack([ndi.median_filter(lower[..., c], size=(1, 15)) for c in range(3)], axis=2)       # and its thin posts
lower = np.stack([ndi.gaussian_filter(lower[..., c], 5) for c in range(3)], axis=2)                # medians leave blocks: softened
ramp = np.clip((np.arange(view.shape[0]) - 350) / 30.0, 0, 1)[band, None, None]
view[band] = view[band] * (1 - ramp) + lower * ramp
view = np.stack([ndi.gaussian_filter(view[..., c], 2.2) for c in range(3)], axis=2)   # the whole view a little out of focus, as one

W, H = 2048, 1024                                             # 5.20 m across, 2.50 m up (0.22 to 2.72 m)
im = Image.fromarray(np.clip(view, 0, 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)
d = ImageDraw.Draw(im)
DARK, LIGHT = (38, 37, 36), (96, 92, 86)
def bar(x0, y0, x1, y1):
    d.rectangle([x0, y0, x1, y1], fill=DARK)
    if x1 - x0 < y1 - y0: d.line([x0, y0, x0, y1], fill=LIGHT, width=2)      # a lit edge, so it reads as a section, not a line
    else: d.line([x0, y0, x1, y0], fill=LIGHT, width=2)
PX, PY = W / 5.20, H / 2.50
PANES, TRANSOM = 9, 1.40 - 0.22                               # the transom's height above the kerb
for k in range(1, PANES):
    x = W * k / PANES; bar(x - 0.025 * PX, 0, x + 0.025 * PX, H)
y = H - TRANSOM * PY; bar(0, y - 0.03 * PY, W, y + 0.03 * PY)
bar(0, 0, W, 0.06 * PY); bar(0, H - 0.07 * PY, W, H); bar(0, 0, 0.05 * PX, H); bar(W - 0.05 * PX, 0, W, H)
im.save("scan-glass.jpg", quality=90)

# rail-paint.jpg: four flat tones of the railing's off-white paint, side by side: facing the room, top, underside, ends.
sw = Image.new("RGB", (64, 16)); ds = ImageDraw.Draw(sw)
for i, tone in enumerate([(212, 212, 208), (238, 238, 234), (150, 150, 147), (186, 186, 182)]): ds.rectangle([i * 16, 0, i * 16 + 15, 15], fill=tone)
sw.save("rail-paint.jpg", quality=95)
print("scan-glass.jpg", im.size, "rail-paint.jpg", sw.size)
