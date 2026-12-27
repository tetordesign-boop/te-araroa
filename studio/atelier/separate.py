# The voice out of the music: <dir>/audio.wav (16 kHz mono) → its voice alone (UVR MDX-Net, or Spleeter), written
# back as <dir>/audio.wav at 16 kHz (the mix kept as audio-mix.wav). Usage: separate.py <dir> [uvr|spleeter]
import sys, wave, time, os, numpy as np, sherpa_onnx
from scipy.signal import resample_poly
d = sys.argv[1]; which = sys.argv[2] if len(sys.argv) > 2 else "uvr"
M = "/tmp/sep/models"
src = f"{d}/audio-mix.wav" if os.path.exists(f"{d}/audio-mix.wav") else f"{d}/audio.wav"
with wave.open(src) as w:
    SR = w.getframerate(); x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
if which == "uvr":
    mc = sherpa_onnx.OfflineSourceSeparationModelConfig(uvr=sherpa_onnx.OfflineSourceSeparationUvrModelConfig(model=f"{M}/uvr.onnx"), num_threads=2)
else:
    S = f"{M}/sherpa-onnx-spleeter-2stems-fp16"
    mc = sherpa_onnx.OfflineSourceSeparationModelConfig(spleeter=sherpa_onnx.OfflineSourceSeparationSpleeterModelConfig(vocals=f"{S}/vocals.fp16.onnx", accompaniment=f"{S}/accompaniment.fp16.onnx"), num_threads=2)
sp = sherpa_onnx.OfflineSourceSeparation(sherpa_onnx.OfflineSourceSeparationConfig(model=mc))
y = resample_poly(x, 441, 160).astype(np.float32)          # the models work at 44.1 kHz, stereo
t0 = time.time()
# in pieces of 8 s overlapping by 1 s, crossfaded (whole, a long video doesn't fit in memory)
CH, OV = 8 * 44100, 44100
voc = np.zeros(len(y), np.float32); wsum = np.zeros(len(y), np.float32)
i = 0
while i < len(y):
    j = min(len(y), i + CH)
    seg = y[i:j]
    out = sp.process(sample_rate=44100, samples=np.stack([seg, seg]))
    assert out.sample_rate == 44100, out.sample_rate
    vs = np.asarray(out.stems[0].data, dtype=np.float32).mean(axis=0)[: j - i]
    if len(vs) < j - i: vs = np.pad(vs, (0, j - i - len(vs)))   # (Spleeter's output can be a few ms short)
    w = np.ones(j - i, np.float32)
    r = min(OV, j - i)
    if i > 0: w[:r] = np.linspace(0, 1, r)
    if j < len(y): w[-r:] = np.minimum(w[-r:], np.linspace(1, 0, r))
    voc[i:j] += vs * w; wsum[i:j] += w
    if j == len(y): break
    i = j - OV
voc /= np.maximum(wsum, 1e-6)
osr = 44100
v = resample_poly(voc, 160, 441).astype(np.float32)[: len(x)]
if not os.path.exists(f"{d}/audio-mix.wav"): os.rename(f"{d}/audio.wav", f"{d}/audio-mix.wav")
with wave.open(f"{d}/audio.wav", "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes((np.clip(v, -1, 1) * 32767).astype(np.int16).tobytes())
print(f"{which}: {len(x)/SR:.1f} s separated in {time.time()-t0:.1f} s (out {osr} Hz)")
