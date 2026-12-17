# The chair's baked picture, coloured as one of the hall's two kinds of seat and saved as a JPEG:
#   python -I atlas2jpg.py <seat-atlas.npy> <out.jpg> navy|charcoal [size]
# The bake (blender/seat-bake.py) is linear light, unclipped, of the chair as supplied: bright blue cloth, mid-grey plastic, wooden arms.
# The hall's seats are darker (pictures of 15 Dec 2026): navy or charcoal cloth on alternate seats, near-black shells and seat pans,
# mid-brown arms. Each of the three materials is found by its colour and brought to the tone it has in those pictures, keeping the
# baked light and weave; what is still brighter than 0.6 is eased towards white instead of being cut off.
import sys, numpy as np
from PIL import Image
src, out, kind = sys.argv[1], sys.argv[2], sys.argv[3]; size = int(sys.argv[4]) if len(sys.argv) > 4 else 0
lin_of = lambda rgb: np.where(np.array(rgb) / 255 <= 0.04045, np.array(rgb) / 255 / 12.92, ((np.array(rgb) / 255 + 0.055) / 1.055) ** 2.4).astype(np.float32)
CLOTH = {"navy": lin_of((35, 50, 108)), "charcoal": lin_of((66, 68, 74))}[kind]; SHELL = lin_of((46, 47, 51)); WOOD_GAIN = 0.62          # a well-lit face of each, as the pictures show it
lin = np.load(src).astype(np.float32); total = lin.sum(axis=2, keepdims=True) + 1e-6; lit = total[..., 0] > 0.03
step = lambda a, b, x: np.clip((x - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((x - a) / (b - a), 0, 1))
cloth = step(1.12, 1.35, 3 * lin[..., 2:3] / total); wood = step(1.2, 1.5, 3 * lin[..., 0:1] / total); shell = np.clip(1 - cloth - wood, 0, 1)
lum = (lin * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(axis=2, keepdims=True)
def well_lit(w):          # how bright that material's well-lit faces came out of the bake: the 85th percentile, since much of the chair is in shade
    v = lum[..., 0][lit & (w[..., 0] > 0.5)]; return float(np.percentile(v, 85))
l_cloth, l_shell = well_lit(cloth), well_lit(shell)
res = cloth * (lum / l_cloth) * CLOTH + shell * (lum / l_shell) * SHELL + wood * lin * WOOD_GAIN          # cloth and shell: the baked light, in the pictures' colour
knee = 0.6; over = np.maximum(res - knee, 0); res = np.where(res > knee, knee + (1 - knee) * (1 - np.exp(-over / (1 - knee))), res)
a = np.where(res <= 0.0031308, res * 12.92, 1.055 * np.clip(res, 0, 1) ** (1 / 2.4) - 0.055)
im = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
if size and size != im.width: im = im.resize((size, size), Image.LANCZOS)
im.save(out, quality=90)
print(out, im.size, kind, "well-lit cloth", round(l_cloth, 3), "shell", round(l_shell, 3))
