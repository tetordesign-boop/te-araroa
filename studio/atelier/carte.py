"""La carte en relief d'un jour (scènes `brief` et `relief`) : la côte (grille terre/eau à 30 m, ASTER Water Bodies, NASA/METI, données
ouvertes : S42E173.zip… dans DEM), la ligne officielle du jour, son profil.
    carte(ligne, km, profil) → de quoi faire v.scene("brief", a, b, km=..., gain=..., **carte(...))
ligne  : [[lng, lat], ...] dans le sens de la marche ; elle sort de private.trail_tracks (colonne geom ; `name`, `descr` donnent l'ordre)
profil : [[km, altitude], ...], la colonne days.track->'p' du site"""
import io, math, os, zipfile
import cv2, numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None; DEM = os.environ.get("DEM", "/tmp/dem")


def hav(a, b):
    p, q = math.radians(a[1]), math.radians(b[1]); s = math.sin((q - p) / 2) ** 2 + math.cos(p) * math.cos(q) * math.sin(math.radians(b[0] - a[0]) / 2) ** 2
    return 2 * 6371008.8 * math.asin(math.sqrt(s))


def terre(W, E, S, N):
    """les contours de la terre dans ce cadre (il peut toucher plusieurs carreaux d'un degré)"""
    pas = 3600; w, h = int(round((E - W) * pas)), int(round((N - S) * pas)); c = np.ones((h, w), np.uint8)
    for lat in range(math.floor(S), math.floor(N) + 1):
        for lng in range(math.floor(W), math.floor(E) + 1):
            t = f"S{-lat:02d}E{lng}"; f = f"{DEM}/{t}.zip"
            if not os.path.exists(f): print(f"  ! pas de {t}.zip : terre partout dans ce carreau"); continue
            g = (np.array(Image.open(io.BytesIO(zipfile.ZipFile(f).read(f"ASTWBDV001_{t}_att.tif")))) == 0).astype(np.uint8); x0, y0 = int(round((W - lng) * pas)), int(round((lat + 1 - N) * pas))
            a0, a1, b0, b1 = max(0, x0), min(3600, x0 + w), max(0, y0), min(3600, y0 + h)
            if a1 > a0 and b1 > b0: c[b0 - y0:b1 - y0, a0 - x0:a1 - x0] = g[b0:b1, a0:a1]
    c = cv2.copyMakeBorder(cv2.morphologyEx(c, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8)), 1, 1, 1, 1, cv2.BORDER_CONSTANT, value=0)
    gros = (cv2.GaussianBlur(cv2.resize(c * 255, None, fx=2, fy=2, interpolation=cv2.INTER_LINEAR), (0, 0), 1.6) > 127).astype(np.uint8); R = []
    for q in cv2.findContours(gros, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)[0]:
        if cv2.contourArea(q) < 260: continue
        a = cv2.approxPolyDP(q, 1.7, True)[:, 0, :].astype(float)
        if len(a) > 3: R.append([[round(W + (x / 2 - 1) / pas, 5), round(N - (y / 2 - 1) / pas, 5)] for x, y in a])
    return R


def carte(ligne, km, profil, marge=1.16, points=240):
    cum = [0]
    for p, q in zip(ligne, ligne[1:]): cum.append(cum[-1] + hav(p, q))
    print(f"ligne {cum[-1] / 1000:.2f} km (site {km})"); assert abs(cum[-1] / 1000 - km) < .04 * km + .3, "la ligne n'a pas la longueur du jour"
    P, j = [], 0
    for k in range(points):
        s = cum[-1] * k / (points - 1)
        while j < len(cum) - 2 and cum[j + 1] < s: j += 1
        f = (s - cum[j]) / max(1e-9, cum[j + 1] - cum[j]); P.append([round(ligne[j][i] + (ligne[j + 1][i] - ligne[j][i]) * f, 5) for i in (0, 1)])
    x, y = [p[0] for p in P], [p[1] for p in P]; cx, cy = (min(x) + max(x)) / 2, (min(y) + max(y)) / 2; R = marge * max(hav([cx, cy], p) for p in P) / 1000
    dy = R / 111.2; dx = dy / math.cos(math.radians(cy)); return dict(data=[round(cx, 4), round(cy, 4), round(R, 2)], path=P, elev=[round(e) for _, e in profil], land=terre(cx - dx, cx + dx, cy - dy, cy + dy))
