"""La petite voix de Claude. Il ne babille plus syllabe par syllabe : il marmonne une fois, doucement, comme quelqu'un
qui parle dans sa barbe au fond d'un sac, et le texte fait le reste.
Des mots qui n'existent pas, dits par un modèle de parole libre (Kokoro, Apache 2.0), posés à une hauteur douce et sans aigus.
« bot-n* » : l'autre voix, quelques notes douces (synthétisées). Les bruits (ronflement, grognement) aussi.
python3 -I voix.py <dossier du modèle kokoro-int8-multi-lang-v1_1> <dossier de sortie>
Écrit bot-*.mp3 et affiche leurs lignes pour src/media/sfx-kit.ts. Le modèle : releases « tts-models » de k2-fsa/sherpa-onnx."""
import subprocess, sys
import numpy as np

SR = 48000
RNG = np.random.default_rng(7)
SID, F0 = 2, 196  # la voix de départ (145 Hz) et la hauteur visée : un petit bonhomme, mais jamais une souris (avant : 255 Hz)

# m1..m9 : ce qu'il marmonne, du plus court au plus long ; q1, q2 : les questions
MUM = {
    "m1": ("Bah doh.", 1.2), "m2": ("Doh lo mah.", 1.25), "m3": ("Mah boo.", 1.15),
    "m4": ("Bah lo doh, mah.", 1.2), "m5": ("Doh lah moe boo lo.", 1.25), "m6": ("Moe doh, bah loo.", 1.2),
    "m7": ("Bah doh lo mah, doh boo lah.", 1.25), "m8": ("Doh mah loo, bah lo doh, moe.", 1.25), "m9": ("Lo bah moe, doh lah boo mah lo.", 1.25),
    "q1": ("Bah lo doh?", 1.1), "q2": ("Doh moe loo bah?", 1.15),
}
SHOTS = {"hey": ("Hey.", 1.1), "huh": ("Huh?", 1.0), "oh": ("Oh.", 1.0), "ah": ("Ah!", 1.0), "laugh": ("Ha ha ha.", 1.15), "giggle": ("Heh heh, ha.", 1.2), "scream": ("Whoa whoa!", 1.1), "yay": ("Yay!", 1.0), "no": ("No, no.", 1.1), "hmm": ("Hmm.", .95), "wow": ("Wow.", 1.0), "ugh": ("Ugh.", 1.0)}


def env(n, a=.012, d=.05):
    t = np.arange(n) / SR; L = n / SR
    return np.sin(np.clip(t / a, 0, 1) * np.pi / 2) * np.clip((L - t) / d, 0, 1) ** .8


def noise(n, lo, hi):
    x = np.fft.rfft(RNG.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR); x *= np.exp(-((np.log(np.maximum(f, 1)) - np.log((lo * hi) ** .5)) / np.log(hi / lo) * 1.7) ** 2); y = np.fft.irfft(x, n); return y / (np.abs(y).max() + 1e-9)


def pitch(x, sr=SR):
    out = []
    for i in range(0, len(x) - 4096, 960):
        w = x[i:i + 4096] * np.hanning(4096)
        if np.sqrt(np.mean(w ** 2)) < .12 * np.sqrt(np.mean(x ** 2)): continue
        F = np.fft.rfft(w, 8192); ac = np.fft.irfft(np.abs(F) ** 2)[:4096]; lo, hi = sr // 420, sr // 65; k = lo + int(np.argmax(ac[lo:hi]))
        if ac[k] > .4 * ac[0]: out.append(sr / k)
    return float(np.median(out)) if out else 0


def soft(x):
    """un tout petit haut-parleur dans un sac : peu de grave (un téléphone ne le rend pas), un peu de
    présence vers 1,1 kHz pour qu'on l'entende, presque plus rien au-dessus de 3 kHz (là où une voix agace)"""
    n = len(x); X = np.fft.rfft(x, 2 * n); f = np.fft.rfftfreq(2 * n, 1 / SR)
    g = 1 / (1 + (190 / np.maximum(f, 1)) ** 3) / (1 + (f / 3300) ** 5) * (1 + 1.3 * np.exp(-((f - 1150) / 620) ** 2)); y = np.fft.irfft(X * g)[:n]
    k = int(.013 * SR); z = np.zeros(n); z[k:] = y[:-k]; return y + .1 * z


def flat(x):
    """les syllabes à la même force : un marmonnement, pas des attaques"""
    e = np.sqrt(np.convolve(x ** 2, np.ones(2400) / 2400, "same")) + 1e-6; m = np.percentile(e, 80); return x * (np.maximum(e, m * .12) / m) ** -.45


def trim(x, th=.05):
    e = np.sqrt(np.convolve(x ** 2, np.ones(480) / 480, "same")); on = np.where(e > th * e.max())[0]; return x[max(0, on[0] - 480):on[-1] + 480]


def main(model, out):
    import sherpa_onnx
    m = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
        model=f"{model}/model.int8.onnx", voices=f"{model}/voices.bin", tokens=f"{model}/tokens.txt", data_dir=f"{model}/espeak-ng-data", dict_dir=f"{model}/dict", lexicon=f"{model}/lexicon-us-en.txt"), num_threads=2)))

    def say(text, speed, up):
        a = m.generate(text, sid=SID, speed=speed / up); x = np.asarray(a.samples, np.float64); t = np.arange(0, len(x) - 1, a.sample_rate / SR * up); return trim(np.interp(t, np.arange(len(x)), x))
    base = pitch(say("Bah doh lo mah, doh boo lah.", 1.2, 1)); up = F0 / base; print("voix de départ", round(base), "Hz, montée de", round(up, 2)); S = {}
    for k, (w, sp) in {**MUM, **SHOTS}.items():
        x = say(w, sp, up * (1.12 if k in ("giggle", "yay") else 1)); S[k] = soft(flat(x)) * env(len(x), .02, .09)

    # l'autre voix : une note de piano électrique étouffée (la4 ; les autres par « rate »)
    n = int(.55 * SR); t = np.arange(n) / SR; f = 440.0
    S["n1"] = (np.sin(2 * np.pi * f * t + .55 * np.exp(-t * 9) * np.sin(2 * np.pi * f * t)) * np.exp(-t * 6.5) + .1 * np.sin(2 * np.pi * 4 * f * t) * np.exp(-t * 26)) * env(n, .006, .15)

    def glide(n, *p): return np.interp(np.linspace(0, 1, n), np.linspace(0, 1, len(p)), p)
    n = int(.7 * SR); a = S["ah"]; y = np.interp(np.linspace(0, len(a) - 1, n), np.arange(len(a)), a); S["sigh"] = (y * .6 + noise(n, 500, 2600) * .1) * np.linspace(1, .2, n) * env(n, .06, .35)
    t = np.arange(int(.8 * SR)) / SR; r = noise(len(t), 140, 1100) * (.5 + .5 * np.sin(2 * np.pi * 27 * t)) * env(len(t), .25, .2); w = noise(int(.5 * SR), 1500, 3200) * env(int(.5 * SR), .1, .25) * .22; S["snore"] = np.concatenate([r, np.zeros(int(.12 * SR)), w])
    t = np.arange(int(.5 * SR)) / SR; f = glide(len(t), 112, 136, 118); ph = np.cumsum(f) / SR; S["grr"] = soft(sum(np.sin(2 * np.pi * h * ph) / h ** .8 for h in range(1, 18)) * (.5 + .5 * np.sin(2 * np.pi * 27 * t))) * env(len(t), .03, .14)
    n = int(.62 * SR); t = np.arange(n) / SR; f = glide(n, 92, 74, 88, 52) * (1 + .1 * np.sin(2 * np.pi * 7.3 * t) + .05 * np.interp(t, np.linspace(0, .62, 40), RNG.standard_normal(40))); p = (np.cumsum(f) / SR) % 1
    S["prout"] = (np.exp(-p * 7.5) * np.sin(2 * np.pi * p * 5.2) + .5 * np.exp(-p * 5) * noise(n, 300, 2400)) * env(n, .012, .12)
    for k, x in S.items():
        e = np.sqrt(np.mean(np.sort(x ** 2)[-len(x) // 2:])); x = np.clip(np.concatenate([x, np.zeros(int(.03 * SR))]) * .14 / (e + 1e-9), -.9, .9)
        X = np.abs(np.fft.rfft(x)) ** 2; fr = np.fft.rfftfreq(len(x), 1 / SR)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-ar", "44100", "-c:a", "libmp3lame", "-b:a", "80k", f"{out}/bot-{k}.mp3"], input=x.astype(np.float32).tobytes(), check=True)
        print(f'  "bot-{k}": {{ at: 0, dur: {len(x) / SR:.3f} }},   // {pitch(x):.0f} Hz, centre {(X * fr).sum() / X.sum():.0f} Hz')


if __name__ == "__main__":
    main(*sys.argv[1:3])
