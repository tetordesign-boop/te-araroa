"""The app's icons for the "Écran" look: the South Island in phosphor lines (green to turquoise to blue, north to
south), Ewan's trail in orange cut out of them, Ship Cove lit, on the black of a switched-on screen, with the
screen's glow. Drawn once in SVG at 1024 px in a browser, glowed with OpenCV, then scaled down.
Needs Playwright (node) and opencv-python.   Usage: python3 scripts/brand/ecran-icons.py
Writes web/public/icons/ecran/{favicon,apple-touch-icon,icon-192,icon-512,icon-maskable-512}.png"""
import json, math, os, subprocess, tempfile
import numpy as np
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "../../web/public/icons/ecran")
ring = json.load(open(os.path.join(HERE, "../guide/south-island.json")))["ring"]
trail = json.load(open(os.path.join(HERE, "../../web/src/data/trail-lite.json")))
K = math.cos(math.radians(-43.5))

def svg(size=1024, fill=0.84):
    xs = [a * K for a, _ in ring]; ys = [-b for _, b in ring]
    s = size * fill / max(max(xs) - min(xs), max(ys) - min(ys))
    ox = size / 2 - (max(xs) + min(xs)) / 2 * s; oy = size / 2 - (max(ys) + min(ys)) / 2 * s
    P = lambda lng, lat: (ox + lng * K * s, oy - lat * s)
    land = "M" + " L".join("%.1f,%.1f" % P(a, b) for a, b in ring) + "Z"
    tr = " ".join("M" + " L".join("%.1f,%.1f" % P(a, b) for a, b, _ in part[::3]) for part in trail["parts"])
    gaps = " ".join("M%.1f,%.1f L%.1f,%.1f" % (*P(*a[-1][:2]), *P(*b[0][:2])) for a, b in zip(trail["parts"], trail["parts"][1:]))
    ship = P(*trail["places"][0]["c"])
    period, line = size * 0.026, size * 0.016
    w = size / 512  # strokes are written for 512 px
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="0 0 {size} {size}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#3FE46E"/><stop offset=".5" stop-color="#12C6A6"/><stop offset="1" stop-color="#1F78E6"/></linearGradient>
    <pattern id="b" width="10" height="{period:.2f}" patternUnits="userSpaceOnUse"><rect width="10" height="{line:.2f}" fill="#fff"/></pattern>
    <mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="{size}" height="{size}"><rect width="{size}" height="{size}" fill="url(#b)"/></mask>
  </defs>
  <rect width="{size}" height="{size}" fill="#000"/>
  <path d="{land}" fill="url(#g)" mask="url(#m)"/>
  <path d="{land}" fill="none" stroke="url(#g)" stroke-width="{4 * w:.1f}" stroke-linejoin="round"/>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="{tr} {gaps}" stroke="#000" stroke-width="{30 * w:.1f}"/>
    <path d="{tr} {gaps}" stroke="#F24A00" stroke-width="{13 * w:.1f}"/>
  </g>
  <circle cx="{ship[0]:.1f}" cy="{ship[1]:.1f}" r="{26 * w:.1f}" fill="#000"/>
  <circle cx="{ship[0]:.1f}" cy="{ship[1]:.1f}" r="{17 * w:.1f}" fill="#F24A00"/>
</svg>"""

def shoot(markup, size):
    d = tempfile.mkdtemp()
    html, png = os.path.join(d, "i.html"), os.path.join(d, "i.png")
    open(html, "w").write(f"<!doctype html><html><body style='margin:0;background:#000'>{markup}</body></html>")
    js = f"""const {{ chromium }} = await import(process.env.PW || "playwright");
const b = await chromium.launch(); const p = await b.newPage({{ viewport: {{ width: {size}, height: {size} }} }});
await p.goto("file://{html}"); await p.locator("svg").screenshot({{ path: "{png}" }}); await b.close();"""
    subprocess.run(["node", "--input-type=module", "-e", js], check=True)
    return cv2.imread(png)

def glow(img):
    """the phosphor's bloom: a tight glow and a wide one, added to the picture"""
    g1 = cv2.GaussianBlur(img, (0, 0), img.shape[0] / 240)
    small = cv2.resize(img, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
    g2 = cv2.resize(cv2.GaussianBlur(small, (0, 0), img.shape[0] / 4 / 40), (img.shape[1], img.shape[0]))
    return cv2.add(cv2.addWeighted(img, 1.0, g1, 0.3, 0), cv2.convertScaleAbs(g2, alpha=0.4))

os.makedirs(OUT, exist_ok=True)
full = glow(shoot(svg(1024, 0.84), 1024))
safe = glow(shoot(svg(1024, 0.62), 1024))  # the maskable icon keeps its drawing inside the safe circle
for name, img, px in [("icon-512", full, 512), ("icon-192", full, 192), ("apple-touch-icon", full, 180), ("favicon", full, 64), ("icon-maskable-512", safe, 512)]:
    cv2.imwrite(os.path.join(OUT, name + ".png"), cv2.resize(img, (px, px), interpolation=cv2.INTER_AREA))
print("ok", sorted(os.listdir(OUT)))
