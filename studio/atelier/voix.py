"""La petite voix de Claude : des syllabes dites par un modèle de parole libre (Kokoro, Apache 2.0), montées dans l'aigu
et passées dans un petit haut-parleur de robot. Les bruits (ronflement, langue tirée, grognement) sont synthétisés.
python3 -I voix.py <dossier du modèle kokoro-int8-multi-lang-v1_1> <dossier de sortie>
Écrit bot-*.mp3 et affiche leurs lignes pour src/media/sfx-kit.ts. Le modèle : releases « tts-models » de k2-fsa/sherpa-onnx."""
import subprocess, sys
import numpy as np

SR = 48000
RNG = np.random.default_rng(7)
UP = 1.52  # de combien il est monté

# (nom, ce que dit le modèle, durée visée en s ou None)
SAY = {
    "a1": "bah", "a2": "pa", "a3": "ma", "e1": "bay", "e2": "tay", "e3": "day", "i1": "bee", "i2": "tee", "i3": "knee",
    "o1": "boh", "o2": "dough", "o3": "toe", "u1": "boo", "u2": "two", "u3": "moo", "y1": "dew", "y2": "you", "y3": "new",
}
SHOTS = {"hey": "Hey!", "huh": "Huh?", "oh": "Oh.", "ah": "Ah!", "laugh": "Ha ha ha ha!", "giggle": "He he he he!", "scream": "Whoa whoa!", "yay": "Yay!", "no": "No no.", "hmm": "Hmm.", "wow": "Wow!", "ugh": "Ugh."}


def env(n, a=.004, d=.03):
    t = np.arange(n) / SR; L = n / SR
    return np.clip(t / a, 0, 1) * np.clip((L - t) / d, 0, 1) ** .8


def noise(n, lo, hi):
    x = np.fft.rfft(RNG.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR); x *= np.exp(-((np.log(np.maximum(f, 1)) - np.log((lo * hi) ** .5)) / np.log(hi / lo) * 1.7) ** 2); y = np.fft.irfft(x, n); return y / (np.abs(y).max() + 1e-9)


def box(x, metal=.22):
    """le petit haut-parleur : ni grave ni extrême aigu, une résonance de plastique, un filet de métal (un peigne très court)"""
    y = x.copy(); k = int(.0031 * SR); y[k:] += metal * x[:-k]; n = len(y); X = np.fft.rfft(y, 2 * n); f = np.fft.rfftfreq(2 * n, 1 / SR)
    g = 1 / (1 + (260 / np.maximum(f, 1)) ** 4) / (1 + (f / 8200) ** 4) * (1 + .55 * np.exp(-((f - 1900) / 480) ** 2)); y = np.fft.irfft(X * g)[:n]
    for d, l in ((.0117, .13), (.0197, .08)):
        k = int(d * SR); z = np.zeros(n); z[k:] = y[:-k]; y = y + l * z
    return y


def trim(x, th=.045):
    e = np.sqrt(np.convolve(x ** 2, np.ones(480) / 480, "same")); on = np.where(e > th * e.max())[0]; return x[max(0, on[0] - 240):on[-1] + 240]


def main(model, out):
    import sherpa_onnx
    m = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
        model=f"{model}/model.int8.onnx", voices=f"{model}/voices.bin", tokens=f"{model}/tokens.txt", data_dir=f"{model}/espeak-ng-data", dict_dir=f"{model}/dict", lexicon=f"{model}/lexicon-us-en.txt"), num_threads=2)))

    def say(text, speed=1.0, sid=1):
        a = m.generate(text, sid=sid, speed=speed); x = np.asarray(a.samples, np.float64); t = np.arange(0, len(x) - 1, a.sample_rate / SR); return trim(np.interp(t, np.arange(len(x)), x))
    S = {}
    for k, w in SAY.items():
        x = say(w + ".", 1.25); x = np.interp(np.arange(0, len(x) - 1, UP), np.arange(len(x)), x); n = min(len(x), int(.128 * SR)); S[k] = x[:n] * env(n, d=.045)
    for k, w in SHOTS.items():
        x = say(w, 1.1); up = {"laugh": 1.45, "giggle": 1.6, "scream": 1.5, "ugh": 1.25, "hmm": 1.35}.get(k, UP); x = np.interp(np.arange(0, len(x) - 1, up), np.arange(len(x)), x); S[k] = x * env(len(x), d=.06)

    def glide(n, *p): return np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(p)), p)
    # le soupir : son « ah » étiré, soufflé
    n = int(.62 * SR); a = S["ah"]; y = np.interp(np.linspace(0, len(a) - 1, n) * 1.0, np.arange(len(a)), a); S["sigh"] = (y * .7 + noise(n, 900, 5200) * .16) * np.linspace(1, .25, n) * env(n, .05, .3)
    # ronfler, grogner, tirer la langue
    t = np.arange(int(.8 * SR)) / SR; r = noise(len(t), 160, 1500) * (.5 + .5 * np.sin(2 * np.pi * 27 * t)) * env(len(t), .25, .2); w = noise(int(.5 * SR), 2600, 5200) * env(int(.5 * SR), .1, .25) * .3; S["snore"] = np.concatenate([r, np.zeros(int(.12 * SR)), w])
    t = np.arange(int(.5 * SR)) / SR; f = glide(len(t), 120, 150, 128); ph = np.cumsum(f) / SR; S["grr"] = sum(np.sin(2 * np.pi * h * ph) / h ** .6 for h in range(1, 26)) * (.45 + .55 * (np.sin(2 * np.pi * 31 * t) > -.2)) * env(len(t), .02, .1)
    n = int(.62 * SR); t = np.arange(n) / SR; f = glide(n, 92, 74, 88, 52) * (1 + .1 * np.sin(2 * np.pi * 7.3 * t) + .05 * np.interp(t, np.linspace(0, .62, 40), RNG.standard_normal(40))); p = (np.cumsum(f) / SR) % 1
    S["prout"] = (np.exp(-p * 7.5) * np.sin(2 * np.pi * p * 5.2) + .5 * np.exp(-p * 5) * noise(n, 300, 2400)) * env(n, .012, .12)
    for k, x in S.items():
        x = box(np.concatenate([x, np.zeros(int(.025 * SR))])) if k != "prout" else x
        e = np.sqrt(np.mean(np.sort(x ** 2)[-len(x) // 2:])); x = np.clip(x * .16 / (e + 1e-9), -.9, .9)  # toutes à la même force
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "80k", f"{out}/bot-{k}.mp3"], input=x.astype(np.float32).tobytes(), check=True)
        print(f'  "bot-{k}": {{ at: 0, dur: {len(x) / SR:.3f} }},')


if __name__ == "__main__":
    main(*sys.argv[1:3])
