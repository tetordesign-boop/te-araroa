# Whisper turbo on chosen spans, on the voice and on the mix, French (and English where asked): for unclear bits.
# Usage: spans.py <dir> a-b[:en] ...
import sys, wave, numpy as np, sherpa_onnx
d = sys.argv[1]; SR = 16000
M = "/tmp/asr2/sherpa-onnx-whisper-turbo"
def R(lang):
    return sherpa_onnx.OfflineRecognizer.from_whisper(encoder=f"{M}/turbo-encoder.int8.onnx", decoder=f"{M}/turbo-decoder.int8.onnx",
        tokens=f"{M}/turbo-tokens.txt", language=lang, task="transcribe", num_threads=2, tail_paddings=2000)
recs = {"fr": R("fr")}
def rd(p):
    w = wave.open(p); return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
X = {"voice": rd(f"{d}/audio.wav"), "mix": rd(f"{d}/audio-mix.wav")}
for arg in sys.argv[2:]:
    span, _, lang = arg.partition(":")
    a, b = map(float, span.split("-"))
    for lg in ["fr"] + ([lang] if lang else []):
        if lg not in recs: recs[lg] = R(lg)
        for k, x in X.items():
            seg = x[int(a * SR): int(b * SR)]
            seg = seg / max(1e-3, np.max(np.abs(seg))) * 0.9
            s = recs[lg].create_stream(); s.set_option("max_tokens_per_second", "14"); s.accept_waveform(SR, seg); recs[lg].decode_stream(s)
            print(f"{a:6.1f}-{b:6.1f} {lg} {k:5s} | {s.result.text.strip()}", flush=True)
