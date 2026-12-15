"""The link preview (og.jpg, 1200 × 630) in the "Écran" look: the logo, as on the site's opening, the South Island in
phosphor lines with the trail in orange on the right, "TE ARAROA" stretched italic with its foot in lines and the
tube's split colours, "AVEC MOI" under it, and one line saying what the site is. Drawn in a browser, glowed with
OpenCV.   Needs Playwright (node) and opencv-python.   Usage: python3 scripts/brand/ecran-og.py"""
import json, math, os, subprocess, tempfile
import cv2

HERE = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.abspath(os.path.join(HERE, "../../web"))
NM = f"file://{WEB}/node_modules"
ring = json.load(open(os.path.join(HERE, "../guide/south-island.json")))["ring"]
trail = json.load(open(os.path.join(WEB, "src/data/trail-lite.json")))
K = math.cos(math.radians(-43.5))
W, H = 1200, 630

def island(cx, cy, size):
    xs = [a * K for a, _ in ring]; ys = [-b for _, b in ring]
    s = size / max(max(xs) - min(xs), max(ys) - min(ys))
    ox = cx - (max(xs) + min(xs)) / 2 * s; oy = cy - (max(ys) + min(ys)) / 2 * s
    P = lambda lng, lat: (ox + lng * K * s, oy - lat * s)
    land = "M" + " L".join("%.1f,%.1f" % P(a, b) for a, b in ring) + "Z"
    tr = " ".join("M" + " L".join("%.1f,%.1f" % P(a, b) for a, b, _ in part[::2]) for part in trail["parts"])
    gaps = " ".join("M%.1f,%.1f L%.1f,%.1f" % (*P(*a[-1][:2]), *P(*b[0][:2])) for a, b in zip(trail["parts"], trail["parts"][1:]))
    return land, tr, gaps, P(*trail["places"][0]["c"])

land, tr, gaps, ship = island(905, 318, 520)
venetian = "".join(f'<rect x="0" y="{y:.1f}" width="2000" height="{h:.2f}" fill="#fff"/>' for y, h in
                   [(-200 + 0, 200 - 44)] + [(-44 + i * 7, 7 * (0.86 - 0.62 * i / 7)) for i in range(7)])
html = f"""<!doctype html><html><head><meta charset="utf-8"><style>
@font-face {{ font-family: Arch; src: url({NM}/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2); font-weight: 100 900; font-stretch: 62% 125%; }}
@font-face {{ font-family: Arch; font-style: italic; src: url({NM}/@fontsource-variable/archivo/files/archivo-latin-wdth-italic.woff2); font-weight: 100 900; font-stretch: 62% 125%; }}
@font-face {{ font-family: Michroma; src: url({NM}/@fontsource/michroma/files/michroma-latin-400-normal.woff2); }}
html, body {{ margin: 0; background: #000; }}
</style></head><body>
<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="0.3" y2="1"><stop offset="0" stop-color="#4FF07E"/><stop offset=".5" stop-color="#1AD9B8"/><stop offset="1" stop-color="#2390F0"/></linearGradient>
    <linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".6" stop-color="#E3F8FF"/><stop offset="1" stop-color="#8FE4FF"/></linearGradient>
    <pattern id="b" width="10" height="9" patternUnits="userSpaceOnUse"><rect width="10" height="5.2" fill="#fff"/></pattern>
    <mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="{W}" height="{H}"><rect width="{W}" height="{H}" fill="url(#b)"/></mask>
    <mask id="v" maskUnits="userSpaceOnUse" x="-1000" y="-1000" width="4000" height="3000">{venetian}</mask>
  </defs>
  <rect width="{W}" height="{H}" fill="#020405"/>
  <path d="{land}" fill="url(#g)" mask="url(#m)"/>
  <path d="{land}" fill="none" stroke="url(#g)" stroke-width="2.6" stroke-linejoin="round"/>
  <g fill="none" stroke-linecap="round" stroke-linejoin="round">
    <path d="{tr} {gaps}" stroke="#000" stroke-width="15"/>
    <path d="{tr}" stroke="#FF5A0A" stroke-width="6"/>
    <path d="{gaps}" stroke="#FF5A0A" stroke-width="4.5" stroke-dasharray="2 9"/>
  </g>
  <circle cx="{ship[0]:.1f}" cy="{ship[1]:.1f}" r="14" fill="#000"/><circle cx="{ship[0]:.1f}" cy="{ship[1]:.1f}" r="9" fill="#FF5A0A"/>
  <g transform="translate(70 300)" mask="url(#v)">
    <text x="-3" y="0" font-family="Arch" font-style="italic" font-weight="900" font-stretch="125%" font-size="96" textLength="600" lengthAdjust="spacingAndGlyphs" fill="#FF2E60" opacity=".6">TE ARAROA</text>
    <text x="3" y="0" font-family="Arch" font-style="italic" font-weight="900" font-stretch="125%" font-size="96" textLength="600" lengthAdjust="spacingAndGlyphs" fill="#2AA8FF" opacity=".65">TE ARAROA</text>
    <text x="0" y="0" font-family="Arch" font-style="italic" font-weight="900" font-stretch="125%" font-size="96" textLength="600" lengthAdjust="spacingAndGlyphs" fill="url(#w)">TE ARAROA</text>
  </g>
  <text x="74" y="352" font-family="Michroma" font-size="21" letter-spacing="9" fill="#9FF3FF">AVEC MOI</text>
  <text x="72" y="452" font-family="Arch" font-weight="500" font-size="27" fill="#DDF4F6">1 334 km à pied sur l'île du Sud,</text>
  <text x="72" y="490" font-family="Arch" font-weight="500" font-size="27" fill="#DDF4F6">de Ship Cove à Bluff. Suivez-moi</text>
  <text x="72" y="528" font-family="Arch" font-weight="500" font-size="27" fill="#DDF4F6">jour après jour.</text>
</svg></body></html>"""
d = tempfile.mkdtemp(); hp, pp = os.path.join(d, "og.html"), os.path.join(d, "og.png")
open(hp, "w").write(html)
js = f"""const {{ chromium }} = await import(process.env.PW || "playwright");
const b = await chromium.launch(); const p = await b.newPage({{ viewport: {{ width: {W}, height: {H} }}, deviceScaleFactor: 2 }});
await p.goto("file://{hp}"); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
await p.locator("svg").screenshot({{ path: "{pp}" }}); await b.close();"""
subprocess.run(["node", "--input-type=module", "-e", js], check=True)
img = cv2.imread(pp)
g1 = cv2.GaussianBlur(img, (0, 0), 3)
small = cv2.resize(img, None, fx=0.25, fy=0.25, interpolation=cv2.INTER_AREA)
g2 = cv2.resize(cv2.GaussianBlur(small, (0, 0), 10), (img.shape[1], img.shape[0]))
img = cv2.add(cv2.addWeighted(img, 1.0, g1, 0.22, 0), cv2.convertScaleAbs(g2, alpha=0.35))
out = os.path.join(WEB, "public/og.jpg")
cv2.imwrite(out, cv2.resize(img, (W, H), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_JPEG_QUALITY, 88])
print("ok", out, os.path.getsize(out))
