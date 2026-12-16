# The door on the long corridor's stairs-side wall, straightened.
#
#   python make-corridor-door.py            (in this folder; writes scan-corridor-door.jpg)
#
# scan-corridor-door-raw.png is that door as the corridor scan has it, seen square on (150 px per metre across, 300 up):
# the leaf's upper two thirds are clean (grain, handle, the room number pencilled on it), but the frame bulges, and the
# bottom third is a smear. The picture made here is 1.30 m by 2.28 m at 400 px per metre: the clean part of the leaf as it
# is, its lower part continued in the same grain (a clean band of it, mirrored down), and a straight frame in the frame's
# own wood.
import numpy as np
from PIL import Image

raw = np.asarray(Image.open("scan-corridor-door-raw.png").convert("RGB"), dtype=np.float32)
X0, X1 = 45, 192                                             # the leaf, between the jambs
TOP, CLEAN, BAND = 60, 448, (448, 500)                       # leaf top; clean down to here; the band of plain grain that follows
PX = 400; W, H, JAMB, HEAD = int(1.30 * PX), int(2.28 * PX), int(0.14 * PX), int(0.14 * PX)
def scaled(a, w, h): return np.asarray(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).resize((w, h), Image.LANCZOS), dtype=np.float32)

leaf_w, leaf_h = W - 2 * JAMB, H - HEAD
upper = scaled(raw[TOP:CLEAN, X0:X1], leaf_w, int((CLEAN - TOP) / 300 * PX))
band = scaled(raw[BAND[0]:BAND[1], X0:X1], leaf_w, int((BAND[1] - BAND[0]) / 300 * PX))
rows = [upper]; flip = False                                 # the band first as it is (it follows on), then mirrored, and so on
while sum(r.shape[0] for r in rows) < leaf_h: rows.append(band[::-1] if flip else band); flip = not flip
leaf = np.concatenate(rows)[:leaf_h]
jamb = scaled(raw[70:330, 22:36], JAMB, H)                   # the left jamb's wood, where it is straight
head = scaled(raw[32:54, X0:X1], W, HEAD)
door = np.zeros((H, W, 3), dtype=np.float32)
door[:, :JAMB] = jamb; door[:, W - JAMB:] = jamb[:, ::-1]; door[:HEAD] = head; door[HEAD:, JAMB:W - JAMB] = leaf
for x in (JAMB, W - JAMB - 1): door[HEAD:, x - 1:x + 2] *= 0.55      # the shadow line between frame and leaf
door[HEAD - 1:HEAD + 2, JAMB:W - JAMB] *= 0.55
Image.fromarray(np.clip(door, 0, 255).astype(np.uint8)).save("scan-corridor-door.jpg", quality=90)
print("scan-corridor-door.jpg", (W, H))
