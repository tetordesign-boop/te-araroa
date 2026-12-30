# Whisper turbo over long windows (phrases merged up to ~25 s: Whisper's own context), on the separated voice and on
# the mix, to read what's said where the short phrases come out cut. Usage: longpass.py <dir>
import sys, json, wave, numpy as np, sherpa_onnx
d = sys.argv[1]; SR = 16000
M = "/tmp/asr2/sherpa-onnx-whisper-turbo"
rec = sherpa_onnx.OfflineRecognizer.from_whisper(encoder=f"{M}/turbo-encoder.int8.onnx", decoder=f"{M}/turbo-decoder.int8.onnx",
    tokens=f"{M}/turbo-tokens.txt", language="fr", task="transcribe", num_threads=2, tail_paddings=2000)
def rd(p):
    w = wave.open(p); return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
T = json.load(open(f"{d}/transcript.json"))
groups, cur = [], None
for r in T:
    if cur and r["in"] - cur[1] < 2.0 and r["out"] - cur[0] <= 25:
        cur[1] = r["out"]
    else:
        if cur: groups.append(cur)
        cur = [r["in"], r["out"]]
groups.append(cur)
out = []
for name in ("audio.wav", "audio-mix.wav"):
    x = rd(f"{d}/{name}")
    for a, b in groups:
        s = rec.create_stream(); s.set_option("max_tokens_per_second", "14")
        seg = x[max(0, int((a - 0.3) * SR)): int((b + 0.4) * SR)]
        seg = seg / max(1e-3, np.max(np.abs(seg))) * 0.9
        s.accept_waveform(SR, seg); rec.decode_stream(s)
        out.append({"src": name, "in": a, "out": b, "text": s.result.text.strip()})
        print(f"{name[:9]:9s} {a:6.2f}-{b:6.2f}  {s.result.text.strip()}", flush=True)
json.dump(out, open(f"{d}/longpass.json", "w"), ensure_ascii=False, indent=1)
