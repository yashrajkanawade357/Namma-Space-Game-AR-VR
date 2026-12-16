# Makes video-stairs-door.jpg (the double door at the top of each flight) and wall-cream.jpg (the cream walls around it).
#
#   python make-door.py             (in this folder; needs numpy and Pillow)
#
# video-stairs-door-frame.jpg is part of a frame of the walkthrough video (IMG_2689.MOV at 1:20) looking up the east flight:
# a light-oak double door in a cream recess. The frame cuts the door off 1.4 m up, so the picture is that lower part as
# filmed, and above it the same two leaves carried on to 2.1 m from the wood below, with a top rail like the side ones. The door with its frame is 1.56 m wide.
# The cream is the recess wall's colour in the same frame, taken against the white pier beside it (about 3% redder and 13%
# less blue than the white) and applied to the scanned white wall's tone, with a falloff into the ceiling and floor corners.
import numpy as np
from PIL import Image
import os, sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))     # plaster.py is beside this script
from plaster import surface, warmth, scuffs

frame = np.asarray(Image.open("video-stairs-door-frame.jpg").convert("RGB"))
lower = frame[0:742, 214:1026]                                  # frame edge to frame edge, down to the threshold
# above the frame's edge: first the top 176 rows turned over, so the pull handles and the light carry on without a break
# (the handles come out 0.7 m long), then plain wood from lower down, brought to the brightness it has to meet
handles = lower[0:176][::-1].astype(np.float32); plain = lower[330:506][::-1].astype(np.float32)
plain *= handles[:12].reshape(-1, 3).mean(axis=0) / plain[-12:].reshape(-1, 3).mean(axis=0)
ramp = np.linspace(0, 1, 60, dtype=np.float32)[:, None, None]           # ease the plain wood into the handle part over 60 rows
plain[-60:] = plain[-60:] * (1 - ramp) + handles[:60][::-1] * ramp
upper = np.clip(np.concatenate([plain, handles], axis=0), 0, 255).astype(np.uint8)
upper[:22] = (lower[200:222, 0:22].mean(axis=(0, 1)) * 0.96).astype(np.uint8)   # top rail, the colour of the side frame
door = np.concatenate([upper, lower], axis=0)
Image.fromarray(door).resize((512, 690), Image.LANCZOS).save("video-stairs-door.jpg", quality=92)

W, H, HEIGHT = 512, 1024, 3.5
white = np.median(np.asarray(Image.open("scan-wall.jpg").convert("RGB"), dtype=np.float32).reshape(-1, 3), axis=0)
cream = white * np.array([1.03, 0.99, 0.87], dtype=np.float32)
y = (1 - (np.arange(H, dtype=np.float32) + 0.5) / H)[:, None] * HEIGHT
# lit from the lobby side: brightest across the middle, darker above 2.6 m and into the corners; painted plaster, as plaster.py
shade = (1.0 - 0.16 * np.clip((y - 2.55) / 0.5, 0, 1) - 0.07 * np.exp(-(y / 0.3) ** 2)) * (0.93 + 0.07 * np.clip(y / 1.4, 0, 1))
out = cream[None, None, :] * (shade * surface(H, W, W / 2.0, 5) * scuffs(H, W, W / 2.0, 6, y))[:, :, None] * warmth(H, W, W / 2.0, 7)
Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save("wall-cream.jpg", quality=90)
print("door", door.shape, "cream", cream.round())
