# Usage: python zoomcrop.py <pictures dir> <out dir> tag:x0,y0,x1,y1[:name] ...   (fractions of the upright picture) — crop with a fine grid labelled in picture fractions
import sys, os
from PIL import Image, ImageOps, ImageDraw, ImageFont
src, out = sys.argv[1:3]; f = ImageFont.truetype("arial.ttf", 15)
for spec in sys.argv[3:]:
    parts = spec.split(":"); t = parts[0]; x0, y0, x1, y1 = [float(v) for v in parts[1].split(",")]; name = parts[2] if len(parts) > 2 else t
    n = [x for x in os.listdir(src) if x.startswith("IMG20261215" + t)][0]
    im = ImageOps.exif_transpose(Image.open(os.path.join(src, n))).convert("RGB"); W, H = im.size
    c = im.crop((int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H))); s = 1400 / max(c.size); c = c.resize((int(c.width * s), int(c.height * s)), Image.LANCZOS); d = ImageDraw.Draw(c)
    step = 0.01 if max(x1 - x0, y1 - y0) < 0.25 else 0.02 if max(x1 - x0, y1 - y0) < 0.5 else 0.05
    k = round(x0 / step) + 1
    while k * step < x1: X = (k * step - x0) / (x1 - x0) * c.width; d.line([X, 0, X, c.height], fill=(255, 255, 0), width=1); d.text((X + 2, 2), f"{k * step:.2f}", fill=(255, 255, 0), font=f); k += 1
    k = round(y0 / step) + 1
    while k * step < y1: Y = (k * step - y0) / (y1 - y0) * c.height; d.line([0, Y, c.width, Y], fill=(0, 255, 255), width=1); d.text((2, Y + 2), f"{k * step:.2f}", fill=(0, 255, 255), font=f); k += 1
    c.save(os.path.join(out, f"z-{name}.jpg"), quality=85); print(name, im.size, c.size)
