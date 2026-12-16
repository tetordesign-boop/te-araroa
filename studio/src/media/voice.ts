// Where someone speaks in a rush, measured from its sound alone, on the phone (no transcription).
//
// Speech, close to the phone's microphone, has three things the trail's other sounds rarely have together:
//   · it is well above the rush's own background (the quietest fifth of it);
//   · much of its energy sits in the voice band (250–3500 Hz), where wind and footsteps put little;
//   · it comes and goes four or five times a second (syllables), where a river or a stove is steady.
// Each tenth of a second gets a score from 0 to 1; the montage brain (brain/derush.ts) turns it into phrases.

export const VSTEP = 0.1;
const FRAME = 0.01; // 10 ms

export class VoiceMeter {
  private frameLen: number;
  // one-pole filters: a high-pass at 250 Hz then a low-pass at 3500 Hz make the voice band
  private hpA: number;
  private lpA: number;
  private hpPrevX = 0;
  private hpPrevY = 0;
  private lpY = 0;
  private accT = 0;
  private accB = 0;
  private n = 0;
  /** per 10 ms frame: voice-band level (dB) and its share of the whole */
  private bandDb: number[] = [];
  private ratio: number[] = [];

  constructor(sampleRate: number) {
    this.frameLen = Math.max(1, Math.round(sampleRate * FRAME));
    const dt = 1 / sampleRate;
    const rcH = 1 / (2 * Math.PI * 250);
    this.hpA = rcH / (rcH + dt);
    const rcL = 1 / (2 * Math.PI * 3500);
    this.lpA = dt / (rcL + dt);
  }

  /** Mono samples starting at `timestamp` seconds (buffers come in order). */
  push(x: Float32Array, timestamp: number) {
    // (sound that starts late, or a gap: silent frames up to where this buffer starts)
    const at = Math.round(timestamp / FRAME);
    if (!this.n) while (this.bandDb.length < at) { this.bandDb.push(-100); this.ratio.push(0); }
    for (let i = 0; i < x.length; i++) {
      const v = x[i];
      const hp = this.hpA * (this.hpPrevY + v - this.hpPrevX);
      this.hpPrevX = v;
      this.hpPrevY = hp;
      this.lpY += this.lpA * (hp - this.lpY);
      this.accT += v * v;
      this.accB += this.lpY * this.lpY;
      if (++this.n >= this.frameLen) this.flush();
    }
  }

  private flush() {
    const t = this.accT / this.n;
    const b = this.accB / this.n;
    this.bandDb.push(10 * Math.log10(b + 1e-12));
    this.ratio.push(t > 1e-12 ? Math.min(1, b / t) : 0);
    this.accT = 0;
    this.accB = 0;
    this.n = 0;
  }

  /** One score per VSTEP seconds over the rush. */
  result(duration: number): number[] {
    if (this.n) this.flush();
    const per = Math.round(VSTEP / FRAME);
    const cells = Math.max(1, Math.ceil(duration / VSTEP));
    return voiceScores(this.bandDb, this.ratio, per, cells);
  }
}

/** The scores from the per-frame measures (exported for the tests). */
export function voiceScores(bandDb: number[], ratio: number[], per: number, cells: number): number[] {
  const out: number[] = new Array(cells).fill(0);
  if (!bandDb.length) return out;
  // the background: the quietest fifth of the rush (or a very quiet room if the whole rush is speech)
  const sorted = [...bandDb].filter((v) => v > -99).sort((a, b) => a - b);
  if (!sorted.length) return out;
  const floor = Math.min(sorted[Math.floor(sorted.length * 0.2)], sorted[Math.floor(sorted.length * 0.5)] - 6);
  const cellDb: number[] = [];
  const cellRatio: number[] = [];
  for (let c = 0; c < cells; c++) {
    let e = 0, r = 0, k = 0;
    for (let f = c * per; f < (c + 1) * per && f < bandDb.length; f++) { e += Math.pow(10, bandDb[f] / 10); r += ratio[f]; k++; }
    cellDb.push(k ? 10 * Math.log10(e / k + 1e-12) : -100);
    cellRatio.push(k ? r / k : 0);
  }
  // syllables: how much the voice band's level moves over the 0.6 s around each cell
  const W = Math.round(0.3 / (per * FRAME)) * per;
  for (let c = 0; c < cells; c++) {
    const a = Math.max(0, c * per - W), b = Math.min(bandDb.length, (c + 1) * per + W);
    let s = 0, s2 = 0, k = 0;
    for (let f = a; f < b; f++) { const v = Math.max(bandDb[f], floor - 10); s += v; s2 += v * v; k++; }
    const mod = k > 1 ? Math.sqrt(Math.max(0, s2 / k - (s / k) * (s / k))) : 0;
    const above = cellDb[c] - floor;
    const loud = smoothstep(6, 14, above) * smoothstep(-62, -50, cellDb[c]);
    const band = smoothstep(0.22, 0.45, cellRatio[c]);
    const syll = smoothstep(2.5, 5.5, mod);
    out[c] = loud * band * (0.35 + 0.65 * syll);
  }
  // the short silences between syllables and words belong to the phrase: each cell takes the best score within
  // 0.2 s (a real pause, half a second or more, stays a pause)
  return out.map((_, c) => Math.round(Math.max(...out.slice(Math.max(0, c - 2), c + 3)) * 100) / 100);
}

function smoothstep(a: number, b: number, x: number) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
