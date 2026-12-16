# Makes scan-floor-tiles.jpg, the picture laid on the rebuilt floor.
#
#   python make-floor.py            (in this folder; needs numpy and Pillow)
#
# The floor is warm mid-grey vitrified tile, about 0.6 m square, polished, with faint joints and a soft pool of light under
# each ceiling downlight (photo-floor-low.jpg shows it from standing height: tone, gloss and how little the joints show). The scans show it only in torn patches, so the rebuilt floor carries this picture instead:
#   - the tile surface is the real one: three whole tiles straightened out of photo-floor.jpg (taken on site, 16 Dec 2026),
#     their glare evened out, laid in turn and turned or flipped at random so no two neighbours match. The tile with the
#     footprints is used sparingly, since a repeated footprint is the first thing the eye catches;
#   - joints are drawn on a 6 x 7 grid, which makes tiles of 0.64 x 0.63 m;
#   - a light pool sits under each downlight. The picture covers 2 x 2 coffers of the ceiling (3.85 x 4.38 m) and is laid
#     with the same turn and origin as the ceiling picture (see build.sh), so the pools fall under the lights.
import numpy as np
from PIL import Image, ImageFilter

SIZE, ACROSS, DOWN = 2048, 6, 7
COFFER = (1.925, 2.19)          # metres, one coffer of the ceiling picture
LIGHT = (0.556, 0.53)            # where the downlight is in scan-coffer.jpg (fraction across, fraction down)
rng = np.random.default_rng(7)
photo = Image.open("photo-floor.jpg").convert("RGB")
# three whole tiles in the photo: corners clockwise from top left, a few pixels inside the joints; and how often each is laid
TILES = [([(529, 378), (839, 376), (871, 626), (523, 626)], 0.47), ([(212, 378), (517, 378), (511, 626), (158, 626)], 0.45), ([(535, 174), (809, 171), (838, 364), (530, 366)], 0.08)]
TONE = np.array([156, 154, 150], dtype=np.float32)        # the warm mid-grey of photo-floor-low.jpg, against white walls
tiles = []
for (tl, tr, br, bl), _ in TILES:
    t = photo.transform((512, 512), Image.QUAD, (*tl, *bl, *br, *tr), Image.BICUBIC)
    a = np.asarray(t, dtype=np.float32); glare = np.asarray(t.filter(ImageFilter.GaussianBlur(90)), dtype=np.float32) + 1e-3
    tiles.append(Image.fromarray(np.clip(a / glare * TONE, 0, 255).astype(np.uint8)))

out = np.zeros((SIZE, SIZE, 3), dtype=np.float32)
xs = np.round(np.linspace(0, SIZE, ACROSS + 1)).astype(int); ys = np.round(np.linspace(0, SIZE, DOWN + 1)).astype(int)
for j in range(DOWN):
    for i in range(ACROSS):
        t = tiles[rng.choice(len(tiles), p=[p for _, p in TILES])].rotate(90 * int(rng.integers(0, 4)))
        if rng.random() < 0.5: t = t.transpose(Image.FLIP_LEFT_RIGHT)
        patch = np.asarray(t.resize((xs[i + 1] - xs[i], ys[j + 1] - ys[j]), Image.LANCZOS), dtype=np.float32)
        out[ys[j]:ys[j + 1], xs[i]:xs[i + 1]] = patch * rng.uniform(0.985, 1.015)

# joints: fine lines a little darker than the tile, softened (the picture repeats, so the first line of each grid wraps)
joint = np.zeros((SIZE, SIZE), dtype=np.float32)
for x in xs[:-1]: joint[:, [(x - 1) % SIZE, x % SIZE]] = 1
for y in ys[:-1]: joint[[(y - 1) % SIZE, y % SIZE], :] = 1
wrap = np.tile(joint, (3, 3)); soft = np.asarray(Image.fromarray((wrap * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8)), dtype=np.float32)[SIZE:2 * SIZE, SIZE:2 * SIZE] / 255
out *= (1 - 0.13 * np.clip(soft * 1.6, 0, 1))[:, :, None]   # faint: in photo-floor-low.jpg a joint is about 9% darker than the tile

# light pools: the ceiling picture's coordinates at each point of this one (it is the ceiling seen from above, twice the size)
v, u = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32) / SIZE
du = ((1.5 - 2 * u) - LIGHT[0] + 0.5) % 1 - 0.5; dv = ((2 * v - 0.5) - LIGHT[1] + 0.5) % 1 - 0.5
dist2 = (du * COFFER[0]) ** 2 + (dv * COFFER[1]) ** 2
out *= (1.0 + 0.11 * np.exp(-dist2 / (2 * 0.42 ** 2)))[:, :, None]

Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save("scan-floor-tiles.jpg", quality=88)
print("scan-floor-tiles.jpg", SIZE, "px,", ACROSS, "x", DOWN, "tiles of", round(2 * COFFER[0] / ACROSS, 3), "x", round(2 * COFFER[1] / DOWN, 3), "m; mean", np.round(out.reshape(-1, 3).mean(axis=0)))
