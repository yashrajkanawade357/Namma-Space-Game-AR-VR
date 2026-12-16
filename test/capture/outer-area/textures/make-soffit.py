# Makes soffit.jpg, the picture on the flat false ceiling along the lobby's lift wall and west wall.
#
#   python make-soffit.py           (in this folder; needs numpy and Pillow)
#
# The walkthrough video (IMG_2689.MOV 4:53, 6:39-6:46) shows that ceiling as plain white with a round downlight every
# couple of metres; the lift-wall scan has it too, but underexposed and in torn sheets. In the video it is clearly greyer than
# the walls (a ceiling gets only what bounces up to it) except in a pool around each light. So: a sheet a step greyer than
# the scanned walls, a pool of light round one downlight, and the unevenness of painted board (plaster.py), sized to one
# coffer of the ceiling grid (1.925 x 2.19 m) so the lights of the two ceilings stay in step.
import numpy as np
from PIL import Image
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))     # plaster.py is beside this script
from plaster import surface, warmth

SIZE, TILE = 1024, (1.925, 2.19)
v, u = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32) / SIZE
r = np.hypot((u - 0.5) * TILE[0], (v - 0.5) * TILE[1])                      # metres from the downlight
tone = np.array([190, 189, 183], dtype=np.float32)
glow = 0.13 * np.exp(-(r / 0.30) ** 2) + 0.09 * np.exp(-(r / 0.80) ** 2)    # light spilling on the ceiling around it: bright close in, a wide soft pool
disc = np.clip((0.085 - r) / 0.012, 0, 1)                                   # the lit face, 17 cm across
rim = np.clip(1 - np.abs(r - 0.098) / 0.012, 0, 1) * 0.10                   # its trim ring, slightly darker
out = tone * ((1 + glow - rim) * surface(SIZE, SIZE, SIZE / TILE[0], 3, strength=0.8, roller=False))[:, :, None] * warmth(SIZE, SIZE, SIZE / TILE[0], 4)
out = out * (1 - disc[:, :, None]) + np.array([255, 254, 248], dtype=np.float32) * disc[:, :, None]
Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save("soffit.jpg", quality=90)
print("soffit.jpg", SIZE, "px, one downlight per", TILE, "m")

# ceiling-grid.jpg: the corridors' ceiling. The video (IMG_2689.MOV 2:34-2:44) shows the toilet corridor and the long corridor
# with a tiled false ceiling, not the plain one: 0.6 m white tiles in a slim white grid, a round downlight set in a tile every
# couple of metres. The picture is 4 by 4 tiles (2.4 m) with one downlight, in the middle of the second tile each way.
N, TILE_M = 4, 0.6
px = SIZE / (N * TILE_M)                                                    # pixels per metre
v, u = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32) / px                     # metres
tu, tv = np.mod(u, TILE_M), np.mod(v, TILE_M)
edge = np.minimum(np.minimum(tu, TILE_M - tu), np.minimum(tv, TILE_M - tv)) # metres to the nearest grid line
rng = np.random.default_rng(8)
tile_tone = 1 + 0.012 * rng.normal(0, 1, (N, N)).astype(np.float32)[(v // TILE_M).astype(int) % N, (u // TILE_M).astype(int) % N]   # no two tiles quite alike
pits = (rng.random((SIZE, SIZE)) < 0.012).astype(np.float32)                # the pin-holes of a mineral-fibre tile
pits = np.clip(np.maximum(pits, np.roll(pits, 1, axis=1)) , 0, 1)
r = np.hypot(u - 1.5 * TILE_M, v - 1.5 * TILE_M)
glow = 0.13 * np.exp(-(r / 0.30) ** 2) + 0.09 * np.exp(-(r / 0.80) ** 2)
disc = np.clip((0.085 - r) / 0.012, 0, 1); rim = np.clip(1 - np.abs(r - 0.098) / 0.012, 0, 1) * 0.10
face = tile_tone * (1 - 0.10 * pits) * (1 - 0.06 * np.exp(-(edge / 0.012) ** 2))       # a tile, with the shadow where it sits in the grid
bar = np.clip((0.012 - edge) / 0.002, 0, 1)                                 # the grid's 24 mm bar
tone_grid = np.array([196, 195, 190], dtype=np.float32)
out = tone_grid * ((face * (1 - bar) + 1.05 * bar) * (1 + glow - rim) * surface(SIZE, SIZE, px, 9, strength=0.5, roller=False))[:, :, None] * warmth(SIZE, SIZE, px, 10)
out = out * (1 - disc[:, :, None]) + np.array([255, 254, 248], dtype=np.float32) * disc[:, :, None]
Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save("ceiling-grid.jpg", quality=91)
print("ceiling-grid.jpg", SIZE, "px,", N, "x", N, "tiles of", TILE_M, "m")
