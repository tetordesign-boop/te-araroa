"""Accrocher un motion à l'image : le mouvement de la caméra pendant un plan → une piste [x, y, échelle, angle] par image, que Rushs
rejoue (MotionLayer.track). Ce qu'on pose reste collé au décor au lieu de flotter dessus.
  suivre(petit.mp4, a, b, zone=(x0, y0, x1, y1), ancre=(x, y))   zone, ancre : 0..1 du cadre ; le bout du décor à suivre et le point où l'on pose
  tache(petit.mp4, a, b, teinte=(h0, h1))                        un objet d'une couleur franche (la balise orange) : son centre et sa taille
  contour(film_detoure.mp4, i0, n)                               le bord d'une personne, image par image, pour qu'elle passe DEVANT ce qu'on pose
Toujours regarder le résultat sur les images : un flou de bougé fait décrocher."""
import cv2, numpy as np
IPS = 30


def images(f, a, b):
    c = cv2.VideoCapture(f); c.set(cv2.CAP_PROP_POS_FRAMES, round(a * IPS)); n = round((b - a) * IPS); out = []
    while len(out) < n:
        ok, x = c.read()
        if not ok: break
        out.append(x)
    return out


def lisse(v, k=5):
    v = np.asarray(v, float); w = np.hanning(k + 2)[1:-1]; w /= w.sum(); return np.stack([np.convolve(np.pad(v[:, i], k // 2, mode="edge"), w, "valid") for i in range(v.shape[1])], 1)


def suivre(f, a, b, zone, ancre, ref=0, masque=None, doux=5):
    """masque(i) : image 0/255 de ce qu'il ne faut pas suivre (une personne)"""
    X = [cv2.cvtColor(x, cv2.COLOR_BGR2GRAY) for x in images(f, a, b)]; h, w = X[0].shape; M = [np.eye(3)]; bon = []
    x0, y0, x1, y1 = int(zone[0] * w), int(zone[1] * h), int(zone[2] * w), int(zone[3] * h)
    for i in range(1, len(X)):
        m = np.zeros((h, w), np.uint8); m[y0:y1, x0:x1] = 255
        if masque is not None: m[cv2.dilate(cv2.resize(masque(i - 1), (w, h)), np.ones((9, 9), np.uint8)) > 60] = 0
        p = cv2.goodFeaturesToTrack(X[i - 1], 260, .008, 7, mask=m); A = None
        if p is not None and len(p) > 8:
            q, s, _ = cv2.calcOpticalFlowPyrLK(X[i - 1], X[i], p, None, winSize=(25, 25), maxLevel=4); r, s2, _ = cv2.calcOpticalFlowPyrLK(X[i], X[i - 1], q, None, winSize=(25, 25), maxLevel=4)
            ok = (s[:, 0] == 1) & (s2[:, 0] == 1) & (np.linalg.norm((p - r)[:, 0], axis=1) < 1.2)
            if ok.sum() > 8: A, inl = cv2.estimateAffinePartial2D(p[ok], q[ok], method=cv2.RANSAC, ransacReprojThreshold=1.6, maxIters=3000, confidence=.995); bon.append(int(inl.sum()) if A is not None else 0)
        M.append((np.vstack([A, [0, 0, 1]]) if A is not None else np.eye(3)) @ M[-1])
    k = 1080 / w; R = np.linalg.inv(M[ref]); P = np.array([ancre[0] * w, ancre[1] * h, 1]); out = []
    for m in M:
        T = m @ R; q = T @ P; s = np.hypot(T[0, 0], T[1, 0]); out.append([q[0] * k, q[1] * k, s, np.arctan2(T[1, 0], T[0, 0])])
    print(f"suivi {a:.2f}-{b:.2f} : {len(out)} images, points fiables {min(bon)}..{max(bon)}, échelle {out[0][2]:.2f} → {out[-1][2]:.2f}"); return lisse(out, doux)


def tache(f, a, b, teinte=(3, 16), doux=3):
    out = []
    for x in images(f, a, b):
        v = cv2.cvtColor(x, cv2.COLOR_BGR2HSV); m = cv2.inRange(v, (teinte[0], 190, 120), (teinte[1], 255, 255)); m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)); n, _, st, ce = cv2.connectedComponentsWithStats(m); k = 1080 / x.shape[1]
        if n < 2 or st[1:, 4].max() < 25: out.append(None); continue
        j = 1 + int(st[1:, 4].argmax()); out.append([ce[j][0] * k, ce[j][1] * k, st[j][3] * k, 0.0])
    vus = [i for i, q in enumerate(out) if q]; print(f"tache {a:.2f}-{b:.2f} : vue {len(vus)}/{len(out)} images, dernière {vus[-1] if vus else '-'}")
    return lisse([q for q in out[:vus[-1] + 1] if q], doux) if vus else None


def contour(f, i0, n, points=30, bord=0.0):
    c = cv2.VideoCapture(f); c.set(cv2.CAP_PROP_POS_FRAMES, i0); out = []
    for _ in range(n):
        ok, x = c.read()
        if not ok: break
        g = cv2.GaussianBlur(x[:, :, 0], (3, 3), 0); cs, _ = cv2.findContours((g > 110).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); k = 1080 / x.shape[1]
        if not cs: out.append([]); continue
        q = max(cs, key=cv2.contourArea)[:, 0].astype(float); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(np.vstack([q, q[:1]]), axis=0), axis=1))]; t = np.linspace(0, d[-1], points, endpoint=False)
        out.append([round(float(v), 1) for u in t for v in ((np.interp(u, d, np.r_[q[:, 0], q[0, 0]]) + .5) * k, (np.interp(u, d, np.r_[q[:, 1], q[0, 1]]) + .5) * k)])
    return out


plat = lambda p: [round(float(v), d) for q in p for v, d in zip(q, (1, 1, 4, 4))]
