"""Une tyrolienne pour Claude sur un vrai câble de l'image (jour 7) : la ligne du câble, image par image, puis sa poulie qui glisse dessus.
  L = cable(petit.mp4, a, b)                       un câble à peu près droit qui traverse le cadre : [y à xa, y à xb] par image (0..1080 de large)
  track, pente = tyrolienne(L, a, t0, [(t, x)])    où est la poulie (x en unités de 1080, t depuis t0) → v.claude(enter="zip", track=, data=)
Toujours regarder la ligne sur les images : un flou de bougé, ou la caméra qui plonge, et elle décroche."""
import cv2, numpy as np
from suivre import images, lisse, plat
XA, XB = .3, .995


def cable(f, a, b, haut=.05, bas=.81):
    F = images(f, a, b); H, W = F[0].shape[:2]; xa, xb = int(XA * W), int(XB * W); xs = np.arange(xa, xb, 3); ys = np.arange(int(haut * H), int(bas * H), 3); pentes = np.arange(-.7 * W, .14 * W, 6); R = []
    for x in F:
        g = cv2.GaussianBlur(cv2.cvtColor(x, cv2.COLOR_BGR2GRAY), (3, 3), 0).astype(np.float32); m = np.zeros((H, W), np.float32)
        for d in (5, 7):  # (une crête mince, claire ou sombre)
            u, v = np.roll(g, d, 0), np.roll(g, -d, 0); m = np.maximum(m, np.maximum(np.maximum(0, np.minimum(g - u, g - v)), .9 * np.maximum(0, np.minimum(u - g, v - g))))
        s = np.minimum(cv2.GaussianBlur(m, (1, 5), 0), 22); Y = (ys[:, None, None] + pentes[None, :, None] * ((xs - xa) / (xb - xa))[None, None, :]).astype(int); R.append(np.where((Y > 8) & (Y < H - 8), s[np.clip(Y, 0, H - 1), xs], 2).mean(2))
    D = [R[0]]  # (d'une image à l'autre, la ligne ne saute pas)
    for r in R[1:]: D.append(cv2.dilate(D[-1].astype(np.float32), np.ones((19, 15), np.uint8)) + r)
    i, j = np.unravel_index(D[-1].argmax(), D[-1].shape); P = [(i, j)]
    for d in D[-2::-1]:
        y0, x0 = max(0, i - 9), max(0, j - 7); q = d[y0:i + 10, x0:j + 8]; p, r = np.unravel_index(q.argmax(), q.shape); i, j = y0 + p, x0 + r; P.append((i, j))
    P = P[::-1]; print("câble : netteté", " ".join(f"{R[k][P[k]]:.0f}" for k in range(0, len(P), 15)), "(sous 10 : perdu)"); return lisse(np.array([[ys[i], ys[i] + pentes[j]] for i, j in P]) * 1080 / W, 7)


def tyrolienne(L, a, t0, chemin, file=None):
    """file : l'instant (depuis t0) où l'image perd le câble ; il continue sur sa lancée"""
    from scipy.interpolate import PchipInterpolator
    n = round(chemin[-1][0] * 30); t = np.arange(n) / 30; x = PchipInterpolator(*zip(*chemin))(t); ax = np.convolve(np.pad(np.gradient(np.gradient(x, 1 / 30), 1 / 30), 3, mode="edge"), np.ones(7) / 7, "valid"); th = w = 0.0; out, pente = [], []
    for i in range(n):  # (il se balance quand il freine)
        w += (-26 * np.sin(th) - 2.6 * w + ax[i] / 230) / 30; th += w / 30; ya, yb = L[min(len(L) - 1, round((t0 - a) * 30) + i)]; s = (yb - ya) / ((XB - XA) * 1080); y = ya + s * (x[i] - XA * 1080)
        if file and t[i] > file: y, s = out[-1][1] + (out[-1][1] - out[-2][1]) * .9, pente[-1]
        out.append([x[i], y, 1.0, float(np.clip(th, -.75, .75))]); pente.append(round(float(np.arctan(s)), 3))
    return plat(out), pente
