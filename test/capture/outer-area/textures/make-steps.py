# Makes the stone and carpet pictures for the two flights up to the auditorium, from a photo of the real ones.
#
#   python make-steps.py            (in this folder; needs numpy and Pillow)
#
# photo-landing.jpg (taken on site, 16 Dec 2026) shows the top of a flight from above: speckled granite treads and the grey
# loop-pile carpet of the landing. About 750 px to the metre there.
#   photo-granite-tread.jpg  0.6 m of tread, 0.3 m deep (two patches of the granite side by side, the second turned half round)
#   photo-granite-riser.jpg  0.6 m of riser, 0.14 m high, the same stone in shade
#   photo-carpet.jpg         1.07 m square of carpet (a 0.53 m patch mirrored both ways so it repeats without a seam)
import numpy as np
from PIL import Image, ImageFilter

src = Image.open("photo-landing.jpg").convert("RGB")
patch = src.crop((362, 232, 538, 432))                                 # clear of the anti-slip grooves at the nosing
# the photo is darker towards one side; even that out, or every repeat shows as a stripe down the flight
a = np.asarray(patch, dtype=np.float32); shade = np.asarray(patch.filter(ImageFilter.GaussianBlur(45)), dtype=np.float32) + 1e-3
even = a / shade
# Tone from photo-stairs.jpg, which shows a flight in its own light: against the wall beside it, the lit treads are about
# three quarters as bright and warm, and the risers, in the shade of the tread above, about 40%. That contrast between
# tread and riser is what makes a flight read as steps.
stone = np.clip(even * np.array([160, 154, 142], dtype=np.float32), 0, 255).astype(np.uint8)
shaded = np.clip(even * np.array([95, 92, 86], dtype=np.float32), 0, 255).astype(np.uint8)
tread = np.concatenate([stone, stone[::-1, ::-1]], axis=1)             # the second patch turned half round: mirrored, the speckle shows a butterfly
Image.fromarray(tread).resize((1024, 512), Image.LANCZOS).save("photo-granite-tread.jpg", quality=92)
strip = shaded[40:140]
Image.fromarray(np.concatenate([strip, shaded[::-1, ::-1][40:140]], axis=1)).resize((1024, 256), Image.LANCZOS).save("photo-granite-riser.jpg", quality=92)
pile = np.asarray(src.crop((640, 40, 1040, 440)))
carpet = np.concatenate([np.concatenate([pile, pile[:, ::-1]], axis=1), np.concatenate([pile[::-1], pile[::-1, ::-1]], axis=1)], axis=0)
Image.fromarray(carpet).resize((1024, 1024), Image.LANCZOS).save("photo-carpet.jpg", quality=90)
print("tread mean", stone.reshape(-1, 3).mean(axis=0).round(), "riser mean", shaded.reshape(-1, 3).mean(axis=0).round(), "carpet mean", pile.reshape(-1, 3).mean(axis=0).round())
