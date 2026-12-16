# Makes soffit.jpg, the picture on the flat false ceiling along the lobby's lift wall and west wall.
#
#   python make-soffit.py           (in this folder; needs numpy and Pillow)
#
# The walkthrough video (IMG_2689.MOV 4:53, 6:39-6:46) shows that ceiling as plain white with a round downlight every
# couple of metres; the lift-wall scan has it too, but underexposed and in torn sheets. This is a plain sheet in the tone
# of the scanned walls with one downlight, sized to one coffer of the ceiling grid (1.925 x 2.19 m) so the lights of the
# two ceilings stay in step.
import numpy as np
from PIL import Image

SIZE, TILE = 1024, (1.925, 2.19)
v, u = np.mgrid[0:SIZE, 0:SIZE].astype(np.float32) / SIZE
r = np.hypot((u - 0.5) * TILE[0], (v - 0.5) * TILE[1])                      # metres from the downlight
tone = np.array([216, 215, 210], dtype=np.float32)
glow = 0.10 * np.exp(-(r / 0.55) ** 2)                                      # light spilling on the ceiling around it
disc = np.clip((0.085 - r) / 0.012, 0, 1)                                   # the lit face, 17 cm across
rim = np.clip(1 - np.abs(r - 0.098) / 0.012, 0, 1) * 0.10                   # its trim ring, slightly darker
rng = np.random.default_rng(3); grain = rng.normal(0, 1.2, (SIZE, SIZE)).astype(np.float32)
out = tone * (1 + glow - rim)[:, :, None] + grain[:, :, None]
out = out * (1 - disc[:, :, None]) + np.array([255, 254, 248], dtype=np.float32) * disc[:, :, None]
Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save("soffit.jpg", quality=90)
print("soffit.jpg", SIZE, "px, one downlight per", TILE, "m")
