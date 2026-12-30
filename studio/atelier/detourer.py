"""Détourer Ewan : de petit.mp4 (dans le .zip) aux petits films noir et blanc que Rushs pose sur sa vidéo (v.doc).
    python3 -I detourer.py petit.mp4 <dossier de sortie> <nom> 12.4-18.0 31.2-35.5 [--dur 16.1-17.1]
Un fichier par passage (288 px de large, environ 25 Ko par seconde) ; imprime la liste à donner à v.doc(plans, [...]).
--dur : un bout de décor reste collé à lui (poteau, panneau) → bords durs pendant ce passage.
Modèle : Robust Video Matting (resnet50, ONNX), à télécharger une fois :
    curl -L -o rvm_resnet50_fp32.onnx https://github.com/PeterL1n/RobustVideoMatting/releases/download/v1.0.0/rvm_resnet50_fp32.onnx
Il suit une personne d'une image à l'autre ; il ne sait pas détourer un objet ou une bête. Toujours regarder le résultat."""
import os, subprocess, sys, time
import numpy as np, onnxruntime as ort
from scipy import ndimage as nd

MODELE = os.environ.get("RVM", "rvm_resnet50_fp32.onnx"); IPS = 30


def taille(f):
    w, h = map(int, subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=p=0", f], capture_output=True, text=True, check=True).stdout.strip().strip(",").split(",")[:2]); return w, h


def nettoie(a, dur):
    """verres de lunettes bouchés, miettes loin de lui enlevées"""
    if dur: a = (np.clip((a.astype(float) - 165) / 80, 0, 1) * 255).astype(np.uint8)
    fort = a > 110; plein = nd.binary_fill_holes(nd.binary_closing(np.pad(fort, 9, mode="edge"), iterations=3)[9:-9, 9:-9] | fort); lab, n = nd.label(a > 60)
    if n > 1: s = nd.sum(np.ones_like(a), lab, range(1, n + 1)); a = np.where(nd.binary_dilation(lab == 1 + int(np.argmax(s)), iterations=3), a, 0)
    f = nd.gaussian_filter((plein & ~fort & nd.binary_erosion(plein, border_value=1)).astype(float), .7); return np.maximum(a, f * 255).clip(0, 255).astype(np.uint8)


def passage(ses, src, sortie, a, b, durs):
    w, h = taille(src); k = 720 / min(w, h); W, H = (int(round(v * k / 16)) * 16 for v in (w, h)); elan = min(a, 1.0); w2 = 288; h2 = int(round(288 * h / w / 2)) * 2
    r = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", str(a - elan), "-t", str(b - a + elan), "-i", src, "-vf", f"scale={W}:{H},fps={IPS}", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], stdout=subprocess.PIPE)
    e = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "gray", "-s", f"{w2}x{h2}", "-r", str(IPS), "-i", "-", "-c:v", "libx264", "-crf", "24", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", sortie], stdin=subprocess.PIPE)
    vide = lambda: [np.zeros((1, 1, 1, 1), np.float32)] * 4; rec = vide(); avant = None; i = -round(elan * IPS)
    while len(x := r.stdout.read(W * H * 3)) == W * H * 3:
        x = np.frombuffer(x, np.uint8).reshape(H, W, 3); p = x[::16, ::16].astype(float).mean(2); coupe = avant is None or np.abs(p - avant).mean() > 22; avant = p
        if coupe: rec = vide()  # (une coupe : il oublie, puis regarde trois fois la première image)
        t = x.astype(np.float32).transpose(2, 0, 1)[None] / 255
        for _ in range(3 if coupe else 1): o = ses.run(None, {"src": t, "r1i": rec[0], "r2i": rec[1], "r3i": rec[2], "r4i": rec[3], "downsample_ratio": np.array([.4], np.float32)}); rec = o[2:]
        i += 1
        if i <= 0: continue  # (une seconde d'élan avant le passage : il a déjà compris)
        m = nd.zoom(np.clip(o[1][0, 0], 0, 1), (h2 / H, w2 / W), order=1)[:h2, :w2]; e.stdin.write(nettoie((m * 255).astype(np.uint8), any(c <= a + (i - 1) / IPS < d for c, d in durs)).tobytes())
    e.stdin.close(); e.wait(); return i


if __name__ == "__main__":
    src, dos, nom, *pas = sys.argv[1:]; deux = lambda s: tuple(map(float, s.split("-"))); k = pas.index("--dur") if "--dur" in pas else len(pas); durs = [deux(s) for s in pas[k + 1:]]; os.makedirs(dos, exist_ok=True)
    ses = ort.InferenceSession(MODELE, providers=["CPUExecutionProvider"]); L = []
    for n, (a, b) in enumerate(map(deux, pas[:k]), 1):
        f = f"{nom}-{n}.mp4"; t0 = time.time(); i = passage(ses, src, f"{dos}/{f}", a, b, durs); L.append((f, a)); print(f"{f} : {i} images, {os.path.getsize(f'{dos}/{f}') // 1000} Ko, {(time.time() - t0) / max(1, i):.2f} s par image", flush=True)
    print("v.doc(plans,", L, ")")
