"""Le son fini, sommé comme dans l'appli (voix coupée par les pauses + musique + effets) : pour mesurer avant de publier.
python3 mix.py <dossier de la vidéo> <pack.json> <dossier de sortie>  → voix.wav effets.wav claude.wav musique.wav mix.wav et leurs niveaux"""
import json, os, re, subprocess, sys
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from musique import lire, lufs, SR
ICI = os.path.dirname(os.path.abspath(__file__)); AT = {k: float(a) for k, a in re.findall(r'"([a-z0-9-]+)": \{ at: ([\d.]+)', open(f"{ICI}/../src/media/sfx-kit.ts").read())}


def main(d, pack, out):
    P = json.load(open(pack))["edit"]; os.makedirs(out, exist_ok=True); src = f"{d}/audio-mix.wav" if os.path.exists(f"{d}/audio-mix.wav") else f"{d}/audio.wav"
    if P.get("voice"): subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-af", "highpass=f=95,highpass=f=95,equalizer=f=2900:t=q:w=0.8:g=3", f"{out}/net.wav"], check=True); src = f"{out}/net.wav"
    v = lire(src); dur = json.load(open(f"{d}/meta.json"))["video"]["duration"]; pz = sorted((p["at"], p["len"]) for p in P.get("pauses", [])); L = dur + sum(l for _, l in pz)
    N = int(L * SR); S = {k: np.zeros((N, 2)) for k in ("voix", "effets", "claude", "musique")}; a = shift = 0
    if P.get("voice"): t, g = zip(*P["voice"]); v = v * 10 ** (np.interp(np.arange(len(v)) / SR, t, g) / 20)[:, None]
    for at, l in pz + [(dur, 0)]:
        x = v[int(a * SR):int(at * SR)]; i = int((a + shift) * SR); S["voix"][i:i + len(x)] += x[:N - i]; a = at; shift += l
    cache = {}
    for c in P["sfx"]:
        k = c["kind"]; cache.setdefault(k, lire(f"{ICI}/../public/sfx/{k}.mp3")); b = cache[k]; r = c.get("rate", 1)
        if r != 1: q = np.arange(0, len(b) - 1, r); b = np.stack([np.interp(q, np.arange(len(b)), b[:, j]) for j in (0, 1)], 1)
        i = int((c["t"] - AT[k] / r) * SR); b = b[max(0, -i):]; i = max(0, i); b = b[:N - i] * c["gain"] * .8; S["claude" if k.startswith("bot-") else "effets"][i:i + len(b)] += b
    if P.get("music"): m = lire(os.path.join(os.path.dirname(pack), P["music"]["file"]))[:N]; S["musique"][:len(m)] += m
    S["mix"] = sum(S.values())
    for k, x in S.items():
        f = f"{out}/{k}.wav"; subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-", f], input=x.astype(np.float32).tobytes(), check=True)
        print(f"{k:8} {lufs(f) if np.abs(x).max() > 1e-4 else 0:6.1f} LUFS  pic {20 * np.log10(np.abs(x).max() + 1e-9):6.1f} dB")


if __name__ == "__main__": main(*sys.argv[1:4])
