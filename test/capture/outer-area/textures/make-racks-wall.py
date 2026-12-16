# The backing for the toilet corridor's wall with the network racks.
#
#   python make-racks-wall.py           (in this folder; writes scan-racks-wall.jpg)
#
# scan-racks-wall-raw.png is that wall as the corridor scan has it, seen square on (6.6 m across, floor to 2.8 m). The scan
# tore it open from floor to ceiling between the racks and the grey cabinet, and along its top; through the tears the plain
# outer wall showed, far behind and much whiter than this wall, which the scan has in its own warm, shadowed light.
# This is what stands just behind the scan there instead (blender/toilet-corridor.py): the wall's own colours with everything
# that is not wall taken out (racks, cables, doors, the tears themselves), filled across from the wall beside it and
# softened. Through a tear you then see the same wall carry on, in the same light.
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

raw = np.asarray(Image.open("scan-racks-wall-raw.png").convert("RGB"), dtype=np.float32)
luma, spread = raw @ np.array([0.299, 0.587, 0.114], dtype=np.float32), raw.max(axis=2) - raw.min(axis=2)
hole = raw.min(axis=2) >= 254
warm = raw[..., 0] - raw[..., 2]
wall = ~hole & (((luma > 203) & (spread < 30)) | ((luma > 150) & (warm > 7) & (spread < 45)))   # painted wall: lit (bright, colourless)
#                                                              or in shade (warm). The grey cabinet and racks are neither.
wall = ndi.binary_erosion(wall, iterations=3)               # not the soft edges of things on it
idx = ndi.distance_transform_edt(~wall, return_distances=False, return_indices=True)
out = raw[idx[0], idx[1]]
out = np.stack([ndi.gaussian_filter(ndi.median_filter(out[..., c], size=25), 18) for c in range(3)], axis=2)   # no small bright or dark spots
tint = np.median(raw[wall], axis=0); tint /= tint @ np.array([0.299, 0.587, 0.114], dtype=np.float32)      # the wall's own slight warmth
out = 0.45 * out + 0.55 * (out @ np.array([0.299, 0.587, 0.114], dtype=np.float32))[..., None] * tint   # and no other colour (a rack's red trim, a sign)
grain = np.random.default_rng(31).normal(0, 1.6, out.shape[:2]).astype(np.float32)[..., None]
Image.fromarray(np.clip(out + grain, 0, 255).astype(np.uint8)).resize((1024, 512), Image.LANCZOS).save("scan-racks-wall.jpg", quality=90)
print("scan-racks-wall.jpg; wall share of the picture", round(float(wall.mean()), 2))
