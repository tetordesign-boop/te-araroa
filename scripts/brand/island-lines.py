"""The South Island in phosphor lines, for the "Écran" look's map (web/src/map/island.ts): horizontal lines clipped
to the island's outline, each with k (0 in the north, 1 in the south: its colour, green to turquoise to blue), and
the outline itself. From the public-domain Natural Earth outline in scripts/guide/south-island.json.
Writes web/public/data/island-lines.json.   Usage: python3 scripts/brand/island-lines.py"""
import json, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
ring = json.load(open(os.path.join(HERE, "../guide/south-island.json")))["ring"]
if ring[0] != ring[-1]:
    ring = ring + [ring[0]]
lats = [p[1] for p in ring]
top, bottom = max(lats), min(lats)
STEP = 0.06  # degrees of latitude between lines: about 6 px apart over the whole island on a phone

def simplify(pts, tol):
    """Douglas-Peucker, in degrees (longitude scaled to the island's latitude)."""
    k = math.cos(math.radians(-43.5))
    def dist(p, a, b):
        ax, ay, bx, by, px, py = a[0] * k, a[1], b[0] * k, b[1], p[0] * k, p[1]
        dx, dy = bx - ax, by - ay
        if dx == dy == 0:
            return math.hypot(px - ax, py - ay)
        t = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
        return math.hypot(px - ax - t * dx, py - ay - t * dy)
    keep = [False] * len(pts); keep[0] = keep[-1] = True
    stack = [(0, len(pts) - 1)]
    while stack:
        i, j = stack.pop()
        best, bi = 0, -1
        for m in range(i + 1, j):
            d = dist(pts[m], pts[i], pts[j])
            if d > best:
                best, bi = d, m
        if best > tol and bi > 0:
            keep[bi] = True
            stack += [(i, bi), (bi, j)]
    return [p for p, kk in zip(pts, keep) if kk]

features = []
y = top - STEP / 2
while y > bottom:
    xs = []
    for (x0, y0), (x1, y1) in zip(ring, ring[1:]):
        if (y0 > y) != (y1 > y):
            xs.append(x0 + (y - y0) * (x1 - x0) / (y1 - y0))
    xs.sort()
    segs = [[[round(xs[i], 4), round(y, 4)], [round(xs[i + 1], 4), round(y, 4)]] for i in range(0, len(xs) - 1, 2) if xs[i + 1] - xs[i] > 0.01]
    if segs:
        features.append({"type": "Feature", "properties": {"k": round((top - y) / (top - bottom), 3)},
                         "geometry": {"type": "MultiLineString", "coordinates": segs}})
    y -= STEP
coast = [[round(a, 4), round(b, 4)] for a, b in simplify(ring, 0.006)]
features.append({"type": "Feature", "properties": {"coast": 1}, "geometry": {"type": "LineString", "coordinates": coast}})
out = os.path.join(HERE, "../../web/public/data/island-lines.json")
json.dump({"type": "FeatureCollection", "features": features}, open(out, "w"), separators=(",", ":"))
print(len(features) - 1, "lines,", len(coast), "points of coast,", os.path.getsize(out), "bytes")
