# Textures for the auditorium model, cut from the team's pictures of the room (15 Dec 2026).
#   python mktex.py <pictures dir> <out dir>
# Each texture is levelled (the phone's uneven light divided out), toned to a set reflectance, and made to repeat without a seam.
import sys, os, json, random
import numpy as np
from PIL import Image, ImageOps, ImageFilter, ImageDraw, ImageFont
src, out = sys.argv[1:3]; random.seed(7); rng = np.random.default_rng(7); META = {}
def pic(tag):
    n = [x for x in os.listdir(src) if x.startswith("IMG20261215" + tag)][0]
    return ImageOps.exif_transpose(Image.open(os.path.join(src, n))).convert("RGB")
def crop(im, x0, y0, x1, y1): W, H = im.size; return im.crop((int(x0 * W), int(y0 * H), int(x1 * W), int(y1 * H)))
def arr(im): return np.asarray(im).astype(np.float32) / 255
def img(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
def flatten(im, radius):
    """Divide out slow changes of brightness (glare, falloff), keeping the surface's own grain and colour."""
    a = arr(im); lum = a.mean(axis=2); small = Image.fromarray((lum * 255).astype(np.uint8)).resize((max(8, im.width // 8), max(8, im.height // 8)), Image.BILINEAR)
    low = arr(small.filter(ImageFilter.GaussianBlur(radius / 8)).resize(im.size, Image.BILINEAR)); return a * (lum.mean() / np.maximum(low, 0.02))[..., None]
def tone(a, rgb, contrast=1.0):
    t = np.array([int(rgb[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255; m = a.reshape(-1, 3).mean(axis=0); return (a - m) * contrast * (t / np.maximum(m, 1e-3)) + t
def tileable(a, o):
    H, W = a.shape[:2]; w = np.linspace(0, 1, o, dtype=np.float32)[None, :, None]
    b = a[:, :W - o].copy(); b[:, :o] = a[:, :o] * w + a[:, W - o:] * (1 - w)
    H2 = H - o; w = np.linspace(0, 1, o, dtype=np.float32)[:, None, None]; c = b[:H2].copy(); c[:o] = b[:o] * w + b[H2:] * (1 - w); return c
def save(name, a, metres, q=90):
    im = a if isinstance(a, Image.Image) else img(a); im.save(os.path.join(out, name), quality=q); META[name] = {"size": list(im.size), "metres": metres}; print(name, im.size, metres)
def rectify(im, corners, size):
    """corners: upper-left, upper-right, lower-right, lower-left, as fractions of the picture."""
    W, H = im.size; (ul, ur, lr, ll) = [(x * W, y * H) for x, y in corners]; return im.transform(size, Image.QUAD, (*ul, *ll, *lr, *ur), Image.BICUBIC)

# --- stage floor: walnut laminate planks, laid out afresh from the wood in the top-down picture -------------------------------
PX = 400                                                   # pixels per metre of the laid floor
wood = flatten(pic("163223"), 260); wood = np.rot90(wood)   # grain now runs across
sh = (round(wood.shape[1] / 3850 * PX), round(wood.shape[0] / 3850 * PX)); wood = arr(img(wood).resize(sh, Image.LANCZOS))   # the picture is about 3850 px per metre
edge = np.abs(np.diff(wood.mean(axis=2), axis=0)).mean(axis=1); best = (0, 80, 0)
for P in range(72, 90):
    for ph in range(P):
        s = edge[ph::P].mean()
        if s > best[0]: best = (s, P, ph)
_, P, ph = best; strips = [wood[y:y + P] for y in range(ph, wood.shape[0] - P + 1, P)]
strips = [tone(s_, "#84593d", 0.8) for s_ in strips] + [tone(s_[:, ::-1][:, : s_.shape[1] * 3 // 4], "#84593d", 0.8) for s_ in strips]   # every plank starts from the same walnut; they differ by grain; print("plank rows in the picture:", len(strips), "period", P, "px")
def lay(width_px, rows, row_px, length_px, name, target, metres):
    canvas = np.zeros((rows * row_px, width_px, 3), np.float32); per = width_px // length_px
    for r in range(rows):
        off = int(rng.integers(0, length_px)); y = r * row_px
        for k in range(per):
            s = strips[int(rng.integers(len(strips)))]; s = s[::-1] if rng.random() < 0.5 else s; s = s[:, ::-1] if rng.random() < 0.5 else s
            pl = arr(img(s).resize((length_px, row_px), Image.LANCZOS)) * float(rng.uniform(0.86, 1.12)) * np.array([1, float(rng.uniform(0.975, 1.025)), float(rng.uniform(0.95, 1.05))], np.float32)
            pl[:, 0] *= 0.62; pl[:, 1] *= 0.85; pl[0] *= 0.74; pl[1] *= 0.9                       # the joints: plank ends and long edges
            xs = (off + k * length_px + np.arange(length_px)) % width_px; canvas[y:y + row_px, xs] = pl
    save(name, tone(canvas, target, 1.0), metres)
lay(4096, 25, 82, 512, "planks.jpg", "#84593d", [4096 / PX, 25 * 82 / PX])
lay(2048, 2, 100, 512, "planks-front.jpg", "#7d5a40", [2048 / PX, 0.5])

# --- carpet, fabrics, plywood -----------------------------------------------------------------------------------------------
c = flatten(crop(pic("164406"), 0.56, 0.04, 0.96, 0.27), 200); c = arr(img(c).resize((1280, round(1280 * c.shape[0] / c.shape[1])), Image.LANCZOS))
save("carpet.jpg", tone(tileable(c, 200), "#8e8f8a", 1.25), [1.35, 1.35 * (c.shape[0] - 200) / (c.shape[1] - 200)])
wall = flatten(crop(pic("161825"), 0.66, 0.25, 0.85, 0.50), 36); wall = arr(img(wall).resize((1024, round(1024 * wall.shape[0] / wall.shape[1])), Image.LANCZOS)); wall = tileable(wall, 160)
for name, rgb, k in (("fabric-charcoal.jpg", "#464648", 1.5), ("fabric-panel.jpg", "#343437", 1.5), ("fabric-light.jpg", "#a39f98", 0.9), ("fabric-blue.jpg", "#2a4a92", 1.1), ("fabric-dark.jpg", "#3b3c3f", 1.5)):
    save(name, tone(wall, rgb, k), [1.0, 1.0 * wall.shape[0] / wall.shape[1]])
navy = flatten(crop(pic("164854"), 0.45, 0.55, 0.75, 0.82), 36); navy = tileable(arr(img(navy).resize((1024, round(1024 * navy.shape[0] / navy.shape[1])), Image.LANCZOS)), 160)
save("fabric-navy.jpg", tone(navy, "#181d2e", 1.4), [1.0, 1.0 * navy.shape[0] / navy.shape[1]])
cw = tileable(c, 200); save("fabric-lowwall.jpg", tone(cw, "#7c7d7b", 1.25), [1.35, 1.35 * cw.shape[0] / cw.shape[1]])   # the low wall wears the floor's carpet
ply = flatten(crop(pic("163129"), 0.50, 0.03, 0.98, 0.50), 220); ply = tileable(arr(img(ply).resize((1400, round(1400 * ply.shape[0] / ply.shape[1])), Image.LANCZOS)), 200)
save("plywood.jpg", tone(ply, "#c49d78", 1.1), [1.1, 1.1 * ply.shape[0] / ply.shape[1]])
v = np.ones((512, 512, 3), np.float32) * 0.5 + rng.normal(0, 0.035, (512, 512, 1)).astype(np.float32); v = arr(img(v).filter(ImageFilter.GaussianBlur(0.7))) + (rng.normal(0, 0.02, (1, 512, 1)).astype(np.float32))
save("velvet.jpg", tone(v, "#162a66", 1.0), [0.5, 0.5])

# --- pictures used whole: the side door, the riser's printed end, the exit sign --------------------------------------------------
d = pic("161749"); door = rectify(d, [(0.379, 0.2765), (0.565, 0.2765), (0.565, 0.567), (0.379, 0.567)], (1000, 2100)); a = arr(door)
a[1420:, 870:] = a[1420:, 130:0:-1]                                     # the speaker box stood in front of the lower corner: fill it from the other side
col = a[:, 150:850].mean(axis=(1, 2)); lowf = np.convolve(np.pad(col, 200, mode="edge"), np.ones(401) / 401, mode="valid"); a *= ((col.mean() / lowf) ** 0.7)[:, None, None]   # ease the dark band the camera's light left
save("door.jpg", tone(a, "#b08d62", 1.0), [1.0, 2.1])
save("exit.jpg", rectify(d, [(0.4595, 0.2435), (0.5135, 0.2435), (0.5135, 0.2645), (0.4595, 0.2645)], (640, 320)), [0.32, 0.16])
r = pic("163035"); end = arr(rectify(r, [(0.036, 0.345), (0.905, 0.342), (0.906, 0.502), (0.040, 0.505)], (2400, 620)))
save("riser-end.jpg", tone(end, "#b98f6a", 1.0), [1.2, 0.31])

# --- drawn: perforated ceiling tile, speaker grille, wall socket -------------------------------------------------------
S = 1024; t = np.ones((S, S, 3), np.float32) * np.array([0.80, 0.77, 0.70], np.float32) + rng.normal(0, 0.012, (S, S, 1)).astype(np.float32); im = img(t); dr = ImageDraw.Draw(im)
for i in range(18):
    for j in range(18):
        x, y = 120 + i * 46.1, 120 + j * 46.1; dr.ellipse([x - 7, y - 7, x + 7, y + 7], fill=(70, 66, 58))
dr.rectangle([0, 0, S - 1, 5], fill=(150, 144, 130)); dr.rectangle([0, 0, 5, S - 1], fill=(150, 144, 130)); save("ceiling-perf.jpg", im.filter(ImageFilter.GaussianBlur(1.2)), [0.6, 0.6])
g = Image.new("RGB", (512, 512), (46, 46, 49)); dr = ImageDraw.Draw(g)
for j in range(64):
    for i in range(64): x, y = i * 8 + (4 if j % 2 else 0), j * 8; dr.ellipse([x - 2.4, y - 2.4, x + 2.4, y + 2.4], fill=(8, 8, 9))
save("grille.jpg", g.filter(ImageFilter.GaussianBlur(0.6)), [0.16, 0.16])
s = Image.new("RGB", (400, 240), (236, 235, 230)); dr = ImageDraw.Draw(s); dr.rectangle([2, 2, 397, 237], outline=(190, 188, 182), width=3)
for cx in (110, 290):
    for (dx, dy, w, h) in ((0, -42, 16, 30), (-36, 22, 26, 14), (36, 22, 26, 14)): dr.rounded_rectangle([cx + dx - w / 2, 118 + dy - h / 2, cx + dx + w / 2, 118 + dy + h / 2], 3, fill=(40, 40, 42))
    dr.rounded_rectangle([cx - 14, 196, cx + 14, 222], 4, outline=(170, 168, 162), width=2)
save("socket.jpg", s, [0.15, 0.09])
v = Image.new("RGB", (512, 128), (226, 224, 218)); dr = ImageDraw.Draw(v); dr.rectangle([14, 14, 497, 113], fill=(52, 52, 54))          # ceiling air grille
for k in range(7): dr.rectangle([14, 20 + k * 14, 497, 27 + k * 14], fill=(206, 204, 198))
save("vent.jpg", v.filter(ImageFilter.GaussianBlur(0.7)), [0.8, 0.2])
w = pic("164303"); a, b = w.size          # the control room, seen through its window in the hall's rear wall: the opening alone
save("control-room.jpg", w.crop((int(0.118 * a), int(0.151 * b), int(0.927 * a), int(0.70 * b))).resize((2048, 1046), Image.LANCZOS), [1.35, 0.69])
f = Image.new("RGB", (256, 256), (188, 26, 22)); dr = ImageDraw.Draw(f); dr.rectangle([8, 8, 247, 247], outline=(240, 236, 228), width=6); dr.rounded_rectangle([104, 70, 152, 190], 14, fill=(240, 236, 228)); dr.rectangle([118, 46, 138, 72], fill=(240, 236, 228)); dr.line([138, 56, 178, 84], fill=(240, 236, 228), width=8)
save("fire-sign.jpg", f, [0.2, 0.2])
import math
pf = Image.new("RGB", (256, 256), (22, 22, 24)); dr = ImageDraw.Draw(pf); dr.ellipse([6, 6, 249, 249], fill=(30, 30, 33), outline=(12, 12, 13), width=6)
for ring, count, start in ((78, 9, 0.0), (30, 3, 0.5)):                                 # an LED can's face: nine lenses round three
    for i in range(count):
        a = 2 * math.pi * (i + start) / count; cx, cy = 128 + ring * math.cos(a), 128 + ring * math.sin(a)
        dr.ellipse([cx - 21, cy - 21, cx + 21, cy + 21], fill=(120, 124, 128), outline=(60, 62, 64), width=3); dr.ellipse([cx - 9, cy - 11, cx + 3, cy + 1], fill=(206, 210, 214))
save("par-face.jpg", pf.filter(ImageFilter.GaussianBlur(0.8)), [0.21, 0.21])
json.dump(META, open(os.path.join(out, "textures.json"), "w"), indent=1)
