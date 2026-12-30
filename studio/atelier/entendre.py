"""Le vrai instant de chaque mot (Parakeet TDT 0.6b v3, sherpa-onnx, 80 ms près) → mots.json, que habiller.py utilise tout seul.
Whisper (transcribe.py) écrit mieux le français mais ne donne pas l'instant des mots : au jour 4, des sous-titres étaient décalés
d'une demi-seconde et « 75 km » était sur la mauvaise phrase. python3 -I entendre.py <dossier>
Modèle : github.com/k2-fsa/sherpa-onnx/releases (asr-models, sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8) dans /tmp/asr3."""
import sys, wave, json, numpy as np, sherpa_onnx
SR, M = 16000, "/tmp/asr3/sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"


def lire(p):
    with wave.open(p) as w: return np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768


if __name__ == "__main__":
    d = sys.argv[1]; rec = sherpa_onnx.OfflineRecognizer.from_transducer(encoder=M + "/encoder.int8.onnx", decoder=M + "/decoder.int8.onnx", joiner=M + "/joiner.int8.onnx", tokens=M + "/tokens.txt", model_type="nemo_transducer", num_threads=4)
    x = lire(f"{d}/audio.wav"); s = rec.create_stream(); s.accept_waveform(SR, x / np.max(np.abs(x)) * .9); rec.decode_stream(s); W = []
    for k, t in zip(s.result.tokens, s.result.timestamps):
        if k.startswith((" ", "\u2581")) or not W: W.append([k.strip(" \u2581"), round(float(t), 2)])
        else: W[-1][0] += k
    # (il saute parfois un bout de phrase : les trous où il y a de la voix sont réécoutés seuls)
    def lit(a, b):
        y = x[int(max(0, a) * SR):int(b * SR)]; s = rec.create_stream(); s.accept_waveform(SR, y / max(1e-3, np.max(np.abs(y))) * .9); rec.decode_stream(s); L = []
        for k, t in zip(s.result.tokens, s.result.timestamps):
            if k.startswith((" ", "\u2581")) or not L: L.append([k.strip(" \u2581"), round(max(0, a) + float(t), 2)])
            else: L[-1][0] += k
        return L
    e = np.array([np.sqrt(np.mean(x[i:i + 800] ** 2)) for i in range(0, len(x), 800)]); seuil = np.percentile(e, 85) * .22; plus = []
    for g, d2 in zip([["", 0.0]] + W, W + [["", len(x) / SR]]):
        a, b = g[1] + .1 + .07 * len(g[0]), d2[1]
        if b - a > .8 and (e[int(a * 20):int(b * 20)] > seuil).mean() > .3: n = [w for w in lit(a - .5, b + .5) if a - .1 <= w[1] < b - .12]; plus += n; n and print(f"trou {a:.1f}-{b:.1f} :", " ".join(f"{w}@{t:.2f}" for w, t in n))
    W = sorted(W + plus, key=lambda w: w[1])
    W = [w for w in W if any(c.isalnum() for c in w[0])]; json.dump(W, open(f"{d}/mots.json", "w"), ensure_ascii=False); print(" ".join(f"{w}@{t:.2f}" for w, t in W))
