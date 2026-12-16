# Makes scan-side-door.jpg, the single door beside the top of each auditorium flight (the doors into the projector room).
#
#   python make-side-door.py        (in this folder; needs numpy and Pillow)
#
# scan-side-door-raw.png is the east landing's side door as the close-up scan has it, seen square on (1.5 m across, 2.3 m
# high in the picture): the wood, the vision panel and the lever handle are clear, but a third of the leaf is holes and
# filler. So the door is put back together from its own good parts: the leaf is laid in the plain wood from below the
# panel, repeated across, and the panel and the handle are set back where the scan has them. 0.89 m wide, 1.92 m high.
import numpy as np
from PIL import Image

raw = np.asarray(Image.open("scan-side-door-raw.png").convert("RGB"))
X0, X1, Y0, Y1 = 165, 700, 100, 850                      # the leaf in the picture
wood = raw[420:800, 440:560].astype(np.float32)          # plain wood, grain upright, clear of holes
col = np.concatenate([wood, wood[::-1]], axis=0)[: Y1 - Y0]
leaf = np.concatenate([col if k % 2 == 0 else col[:, ::-1] for k in range(5)], axis=1)[:, : X1 - X0].copy()
leaf[245 - Y0:400 - Y0, 425 - X0:595 - X0] = raw[245:400, 425:595]    # vision panel
leaf[470 - Y0:560 - Y0, 575 - X0:690 - X0] = raw[470:560, 575:690]    # lever handle and lock
for edge in (slice(0, 5), slice(-5, None)): leaf[:, edge] *= 0.72      # the leaf's edges against its frame
leaf[:5] *= 0.72
Image.fromarray(np.clip(leaf, 0, 255).astype(np.uint8)).resize((446, 960), Image.LANCZOS).save("scan-side-door.jpg", quality=92)
print("scan-side-door.jpg", leaf.shape)
