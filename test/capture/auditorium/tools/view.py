# Usage: python view.py <repo> <model.glb> <out.jpg> "x,y,z>tx,ty,tz[@fov][=label]" ...  — views of a lit model as the viewer will draw it
import sys, os
from urllib.parse import unquote
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw, ImageFont
repo, glb, outjpg = sys.argv[1:4]; here = os.path.dirname(os.path.abspath(__file__)); ims = []; f = ImageFont.truetype("arial.ttf", 20)
def serve(route):
    u = unquote(route.request.url.split("scan.local", 1)[1].split("?")[0])
    p = os.path.join(here, "view.html") if u == "/page" else os.path.join(repo, "node_modules", "three", u[7:]) if u.startswith("/three/") else glb if u == "/model.glb" else None
    if not p: return route.fulfill(status=404, body="")
    route.fulfill(status=200, body=open(p, "rb").read(), content_type="text/html" if p.endswith(".html") else "text/javascript" if p.endswith(".js") else "application/octet-stream")
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", headless=True, args=["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]); pg = b.new_page(viewport={"width": 1200, "height": 800})
    pg.route("http://scan.local/**", serve); pg.goto("http://scan.local/page"); pg.wait_for_function("window.ready === true"); pg.evaluate("window.loadModel('/model.glb')")
    for sp in sys.argv[4:]:
        label = sp.split("=")[1] if "=" in sp else sp; sp = sp.split("=")[0]; fov = float(sp.split("@")[1]) if "@" in sp else 62; a, t = sp.split("@")[0].split(">")
        pg.evaluate("([p,t,f]) => window.shot(p,t,f)", [[float(v) for v in a.split(",")], [float(v) for v in t.split(",")], fov]); tmp = outjpg + ".tmp.jpg"; pg.locator("canvas").screenshot(path=tmp, type="jpeg", quality=88)
        im = Image.open(tmp).copy(); ImageDraw.Draw(im).text((8, 6), label, fill=(255, 220, 0), font=f); ims.append(im); os.remove(tmp)
    b.close()
cols = 2 if len(ims) > 1 else 1; rows = (len(ims) + cols - 1) // cols; sheet = Image.new("RGB", (1200 * cols, 800 * rows), "black")
for i, im in enumerate(ims): sheet.paste(im, ((i % cols) * 1200, (i // cols) * 800))
sheet.save(outjpg, quality=86); print(sheet.size)
