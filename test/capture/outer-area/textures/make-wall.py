# Makes the pictures on the rebuilt white walls: wall-plain.jpg and wall-tall.jpg.
#
#   python make-wall.py             (in this folder; needs numpy, scipy and Pillow)
#
# Both take their white from the scanned wall (scan-wall.jpg's middle tone) and nothing else from it. What makes them read as
# walls is in plaster.py: uneven plaster and roller paint, and light that comes from somewhere.
# (A darker, warmer grey matched to a close-up photograph of a wall was tried and dropped: beside the scans' own white walls
# it read as a different building.)
#   wall-plain.jpg  a wall under the flat false ceiling: floor to 2.72 m, repeating every 2 m. Arches of light from the
#                   downlights, shade into the ceiling and floor corners, scuffs low down, a 10 cm skirting.
#   wall-tall.jpg   a wall that runs past the false ceiling to the slab: floor to 3.5 m, repeating every 3.5 m (the stairs'
#                   walls and piers, the reception's curved wall, the fascias). Lit more evenly below, and darker above
#                   2.6 m, where the downlights do not reach.
import numpy as np
from PIL import Image
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))     # plaster.py is beside this script
from plaster import surface, warmth, scuffs, downlights

tone = np.median(np.asarray(Image.open("scan-wall.jpg").convert("RGB"), dtype=np.float32).reshape(-1, 3), axis=0) * 1.05
def grid(w, h, width_m, height_m):
    y = (1 - (np.arange(h, dtype=np.float32) + 0.5) / h)[:, None] * height_m        # metres above the floor
    x = (np.arange(w, dtype=np.float32)[None, :] + 0.5) / w * width_m
    return x, y
def skirting(out, y, seed):
    rows = (y < 0.10)[:, 0]; grain = np.random.default_rng(seed).normal(0, 1.5, (int(rows.sum()), out.shape[1], 1))
    out[rows] = np.array([168, 166, 160], dtype=np.float32) * (0.94 + 0.06 * (y[rows] / 0.10))[:, :, None] + grain
    out[((y >= 0.10) & (y < 0.118))[:, 0]] *= 0.74                                   # the shadow line on top of it
def save(name, out): Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(name, quality=91); print(name, out.shape[1], "x", out.shape[0])

# wall-plain.jpg
W, H, WIDTH, HEIGHT = 1024, 1392, 2.0, 2.72
x, y = grid(W, H, WIDTH, HEIGHT)
light = 0.84 + 0.16 * downlights(x, y, HEIGHT, WIDTH)
light *= 1 - 0.20 * np.exp(-((HEIGHT - y) / 0.09) ** 2) - 0.06 * np.exp(-((HEIGHT - y) / 0.45) ** 2)   # into the ceiling corner
light *= (0.93 + 0.07 * np.clip(y / 1.4, 0, 1)) * (1 - 0.09 * np.exp(-(y / 0.22) ** 2))               # down the wall; into the floor corner
out = tone * (light * surface(H, W, W / WIDTH, 11) * scuffs(H, W, W / WIDTH, 12, y))[:, :, None] * warmth(H, W, W / WIDTH, 13)
skirting(out, y, 14); save("wall-plain.jpg", out)

# wall-tall.jpg
W, H, WIDTH, HEIGHT = 1536, 1536, 3.5, 3.5
x, y = grid(W, H, WIDTH, HEIGHT)
light = 0.90 + 0.07 * downlights(x, y, 2.72, WIDTH / 2, offset=1.3)                  # two soft pools per 3.5 m, from further off
light *= 1 - 0.09 * np.clip((y - 2.55) / 0.35, 0, 1) - 0.05 * np.exp(-((HEIGHT - y) / 0.15) ** 2)      # above the false ceiling's level
light *= (0.93 + 0.07 * np.clip(y / 1.4, 0, 1)) * (1 - 0.09 * np.exp(-(y / 0.22) ** 2))
out = tone * (light * surface(H, W, W / WIDTH, 21) * scuffs(H, W, W / WIDTH, 22, y))[:, :, None] * warmth(H, W, W / WIDTH, 23)
skirting(out, y, 24); save("wall-tall.jpg", out)
