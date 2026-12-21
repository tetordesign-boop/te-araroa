// A look-ahead peak limiter on a rendered mix (the Web Audio compressor adds its own make-up gain, several dB, which
// pushed loud videos past 0 dBFS). The gain never lets a sample through above the ceiling: it is the smallest needed
// gain over ±`look` samples, averaged over `look` (so it bends down before a peak instead of stepping), and comes back
// up slowly (`releaseDbPerS`). Quiet passages are left exactly as they were.
export function limitPeaks(channels: Float32Array[], sampleRate: number, ceilingDb = -1, lookMs = 5, releaseDbPerS = 40): number {
  const n = channels[0]?.length ?? 0;
  if (!n) return 0;
  const ceiling = 10 ** (ceilingDb / 20);
  const L = Math.max(1, Math.round((lookMs / 1000) * sampleRate));
  // the gain each sample alone would need
  const need = new Float32Array(n);
  let touched = 0;
  for (let i = 0; i < n; i++) {
    let p = 0;
    for (const ch of channels) { const a = Math.abs(ch[i]); if (a > p) p = a; }
    need[i] = p > ceiling ? ceiling / p : 1;
    if (need[i] < 1) touched++;
  }
  if (!touched) return 0;
  // smallest over [i - L, i + L] (a sliding minimum)
  const win = new Float32Array(n);
  const dq = new Int32Array(n + 2 * L + 1);
  let h = 0, t = 0;
  for (let j = 0, i = -L; i < n; i++) {
    for (; j < n && j <= i + L; j++) {
      while (t > h && need[dq[t - 1]] >= need[j]) t--;
      dq[t++] = j;
    }
    while (t > h && dq[h] < i - L) h++;
    if (i >= 0) win[i] = need[dq[h]];
  }
  // averaged over L (still never above what any sample needs), then a slow way back up
  const up = 10 ** (releaseDbPerS / 20 / sampleRate);
  let sum = 0, g = 1;
  const half = L >> 1;
  for (let i = 0; i < Math.min(n, half); i++) sum += win[i];
  for (let i = 0; i < n; i++) {
    const add = i + half, drop = i - half - 1;
    if (add < n) sum += win[add];
    if (drop >= 0) sum -= win[drop];
    const count = Math.min(n - 1, i + half) - Math.max(0, i - half) + 1;
    const avg = sum / count;
    g = Math.min(avg, g * up, 1);
    if (g < 1) for (const ch of channels) ch[i] *= g;
  }
  return touched;
}
