# Printable QR codes for a venue's tagged places: one to stick at each place, at about chest height, on the wall there.
#   python -I qr-sheets.py <repo> <venue id> <site, e.g. https://example.org> <out.pdf> [id,id,...]
# With a list of ids, only those: a dozen codes at the doors, stairs and junctions keep a guide that counts steps on course.
# Scanning one with a tablet's camera opens the AR guide already standing at that place and facing it (the visitor is in
# front of the code, looking at it), so nothing is filled in or lined up: they choose where to go and press Start.
import sys, json, os, qrcode
from PIL import Image, ImageDraw, ImageFont
repo, venue, site, out = sys.argv[1:5]; only = sys.argv[5].split(",") if len(sys.argv) > 5 else None          # [ids]: just those places, in that order
d = json.load(open(os.path.join(repo, "public/venues", venue, "pois.json"), encoding="utf-8")); places = d["pois"] if isinstance(d, dict) else d
if only: places = [next(p for p in places if p["id"] == i) for i in only]
name = json.load(open(os.path.join(repo, "public/venues", venue, "venue.json"), encoding="utf-8"))["name"]
B = lambda n: ImageFont.truetype("arialbd.ttf", n); F = lambda n: ImageFont.truetype("arial.ttf", n)
W, H, COLS, ROWS = 2480, 3508, 2, 3          # A4 at 300 dpi
pages = []
for k in range(0, len(places), COLS * ROWS):
    page = Image.new("RGB", (W, H), "white"); g = ImageDraw.Draw(page)
    for i, p in enumerate(places[k:k + COLS * ROWS]):
        cx = W // COLS * (i % COLS) + W // COLS // 2; top = 120 + (H - 240) // ROWS * (i // COLS)
        url = f"{site}/experience/?venue={venue}&ar=1&from={p['id']}&scan=1"
        q = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M, box_size=10, border=2); q.add_data(url); q.make(fit=True)
        im = q.make_image(fill_color="black", back_color="white").convert("RGB").resize((760, 760), Image.NEAREST)
        page.paste(im, (cx - 380, top)); g.text((cx, top + 810), p["name"], fill=(16, 38, 33), font=B(62), anchor="mm")
        g.text((cx, top + 880), f"Doorway · {name}", fill=(18, 128, 92), font=F(34), anchor="mm"); g.text((cx, top + 930), "Face this code, scan it, choose where to go", fill=(110, 118, 114), font=F(30), anchor="mm")
        g.rectangle([cx - 520, top - 50, cx + 520, top + 990], outline=(200, 204, 200), width=3)
    pages.append(page)
pages[0].save(out, save_all=True, append_images=pages[1:], resolution=300)
print(out, len(places), "codes on", len(pages), "pages")
