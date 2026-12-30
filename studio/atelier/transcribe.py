# Finish mode, my side: the sound Rushs sent (audio.wav, 16 kHz mono) → phrases (Silero VAD, short pauses split them)
# → their words (Whisper small, French) → a time for each word: this Whisper gives no word times, so the words of a
# phrase are spread over its voiced frames (pauses skipped), by their letters. transcript.json next to it.
# He talks fast: Whisper's limit (6 pieces of word a second) is raised, or the ends of his sentences are lost.
# Usage: transcribe.py <dir>
import sys, json, wave, re
import numpy as np
import sherpa_onnx

d = sys.argv[1]
SR = 16000
# first the voice alone, out of his music (UVR MDX-Net, separate.py): as good as the clean voice with music at
# -12 or -6 dB under it (tested), and the phrase times stay right; a voice without music isn't hurt by it
import os, subprocess
if not os.path.exists(f"{d}/audio-mix.wav") and "--no-sep" not in sys.argv:
    subprocess.run([sys.executable, "-I", os.path.join(os.path.dirname(os.path.abspath(__file__)), "separate.py"), d, "uvr"], check=True)
# Whisper large-v3 turbo when it's there (far better French), small otherwise ("--small" forces it)
TURBO = "/tmp/asr2/sherpa-onnx-whisper-turbo"
if os.path.exists(f"{TURBO}/turbo-encoder.int8.onnx") and "--small" not in sys.argv:
    M, P = TURBO, "turbo"
else:
    M, P = "/tmp/asr/sherpa-onnx-whisper-small", "small"
rec = sherpa_onnx.OfflineRecognizer.from_whisper(
    encoder=f"{M}/{P}-encoder.int8.onnx", decoder=f"{M}/{P}-decoder.int8.onnx", tokens=f"{M}/{P}-tokens.txt",
    language="fr", task="transcribe", num_threads=2, tail_paddings=800)
with wave.open(f"{d}/audio.wav") as w:
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768

def vad_segments(min_sil):
    cfg = sherpa_onnx.VadModelConfig()
    cfg.silero_vad.model = "/tmp/asr/silero_vad.onnx"
    cfg.silero_vad.min_silence_duration = min_sil
    cfg.silero_vad.min_speech_duration = 0.2
    cfg.silero_vad.threshold = 0.45
    cfg.sample_rate = SR
    vad = sherpa_onnx.VoiceActivityDetector(cfg, buffer_size_in_seconds=int(len(x) / SR) + 30)
    out = []
    def drain():
        while not vad.empty():
            s = vad.front; out.append((s.start / SR, s.start / SR + len(s.samples) / SR)); vad.pop()
    win = cfg.silero_vad.window_size
    for i in range(0, len(x), win):
        vad.accept_waveform(x[i:i + win]); drain()
    vad.flush(); drain()
    return out

# frame energy (10 ms), for spreading the words over the voiced part of each phrase, and for splitting long ones
hop = SR // 100
E = np.array([np.sqrt(np.mean(x[i:i + hop] ** 2) + 1e-12) for i in range(0, len(x), hop)])
Es = np.convolve(E, np.ones(5) / 5, mode="same")

def split_long(a, b, longest=4.5):
    """A phrase longer than `longest` s is cut at its deepest short pauses (breaths between clauses)."""
    if b - a <= longest:
        return [(a, b)]
    fa, fb = int(a * 100), int(b * 100)
    e = Es[fa:fb]
    med = np.median(e)
    # candidate cuts: local minima well under the phrase's level, not too close to its ends
    cands = [i for i in range(40, len(e) - 40) if e[i] == e[max(0, i - 12):i + 13].min() and e[i] < med * 0.45]
    if not cands:
        mid = (a + b) / 2
        return split_long(a, mid, longest) + split_long(mid, b, longest)
    # the cut nearest the middle of the phrase (by time), then each half again
    i = min(cands, key=lambda c: abs(c - len(e) / 2) + e[c] / max(med, 1e-6) * 30)
    t = a + i / 100
    return split_long(a, t, longest) + split_long(t, b, longest)

segs = [p for a, b in vad_segments(0.12) for p in split_long(a, b)]
rows = []
for a, b in segs:
    pa, pb = max(0, int((a - 0.15) * SR)), min(len(x), int((b + 0.15) * SR))
    st = rec.create_stream(); st.set_option("max_tokens_per_second", "14"); st.accept_waveform(SR, x[pa:pb]); rec.decode_stream(st)
    text = re.sub(r"\s+", " ", st.result.text).strip()
    if not text:
        continue
    words = text.split(" ")
    fa, fb = int(a * 100), max(int(a * 100) + 1, int(b * 100))
    e = E[fa:fb]
    voiced = (e > max(np.median(e) * 0.35, 0.004)).astype(float)
    cum = np.cumsum(voiced); total = cum[-1] if len(cum) and cum[-1] > 0 else 1
    w8 = [max(1, len(re.sub(r"[^\wÀ-ÿ']", "", w))) + 1 for w in words]
    acc = np.cumsum([0] + w8[:-1]) / sum(w8)
    times = []
    for f in acc:
        i = int(np.searchsorted(cum, f * total))
        times.append(round(a + min(i, len(e) - 1) / 100, 2))
    rows.append({"in": round(a, 2), "out": round(b, 2), "text": text, "words": [{"w": w, "at": t} for w, t in zip(words, times)]})
    print(f"{a:7.2f}-{b:7.2f}  {text}", flush=True)
json.dump(rows, open(f"{d}/transcript.json", "w"), ensure_ascii=False, indent=1)
