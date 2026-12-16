# Makes wall-plain.jpg, the picture on the plain walls that are rebuilt (the Tech room wall, the filler by the lift wall).
#
#   python make-wall.py             (in this folder; needs numpy and Pillow)
#
# A rebuilt wall drawn in one flat tone reads as a cut-out. A real painted wall under ceiling downlights is a little brighter
# across the middle, darker into the ceiling and floor corners, and ends in a skirting. This takes the tone and grain of the
# scanned wall (scan-wall.jpg) and adds that falloff and a 10 cm skirting like the scans show. The picture is one wall high
# (bottom edge = floor, top edge = 2.72 m false ceiling) and repeats sideways every 2 m.
import numpy as np
from PIL import Image

W, H, HEIGHT = 512, 1024, 2.72
src = np.asarray(Image.open("scan-wall.jpg").convert("RGB"), dtype=np.float32)
tone = np.median(src.reshape(-1, 3), axis=0)
rng = np.random.default_rng(11)
grain = rng.normal(0, 1.0, (H, W)).astype(np.float32)
y = (1 - (np.arange(H, dtype=np.float32) + 0.5) / H)[:, None] * HEIGHT          # metres above the floor, per row
x = (np.arange(W, dtype=np.float32)[None, :] + 0.5) / W
shade = 1.0 - 0.10 * np.exp(-((HEIGHT - y) / 0.35) ** 2) - 0.07 * np.exp(-(y / 0.45) ** 2)   # ceiling corner, floor corner
shade = shade * (1.0 + 0.025 * np.cos(2 * np.pi * x))                           # a soft pool of light every 2 m, as from downlights
out = tone[None, None, :] * 1.03 * shade[:, :, None] + grain[:, :, None]
skirt = (y < 0.10)[:, :, 0] if y.ndim == 3 else (y < 0.10)[:, 0]
out[skirt] = np.array([176, 174, 168], dtype=np.float32) + grain[skirt][:, :, None]
line = ((y >= 0.10) & (y < 0.112))[:, 0]; out[line] *= 0.82                      # the shadow line on top of the skirting
Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save("wall-plain.jpg", quality=90)
print("wall-plain.jpg", W, "x", H, "px; wall tone", tone.round())
