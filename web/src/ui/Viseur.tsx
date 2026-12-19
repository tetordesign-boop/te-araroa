// "Le viseur": choosing a kilometre of the trail for its ticket (ui/Sponsors.tsx). Two scales, one needle:
//  - above, the whole trail as its skyline, 1 334 km in one width: a finger slides along it to get near (it holds on
//    to the passes), the part I've already walked is lit orange, and a lens shows the stretch that is magnified below;
//  - below, under a zoom callout from that lens, the loupe: about six kilometres at a time, each one a box with its
//    number, the relief drawn true to that stretch, the huts, passes and towns named, and the kilometres already
//    taken. It rolls under the finger like a strip of film, carries on with the flick and comes to rest on a
//    kilometre, centred on the needle; a tap on a box brings that one. Each kilometre passing the needle ticks, a
//    little higher in the mountains.
// Above both, the chosen kilometre's number (it rolls like a counter), ‹ › for one kilometre at a time, and a tap on
// the number to type one, or the name of a place ("Wānaka", "Arthur's Pass", a hut). The page's ticket follows the
// needle, and it's printed the first time it comes to rest.
// Everything moves through one number, the position under the needle (km k is centred on k − 0.5), driven by a spring:
// a finger sets it directly, a flick or a jump gives it a target and the spring takes it there.
import type { JSX } from "preact";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "preact/hooks";
import { da } from "../lib/da";
import { progressKm } from "../lib/data";
import { fmtInt } from "../lib/format";
import { profile } from "../lib/places";
import { play } from "../lib/sound";
import { heightAt, kmOf, landmarks, nearKm, passes, taken, totalKm, type Pass, type Spot } from "../lib/sponsors";
import { fold } from "../map/pois";
import { lang } from "../i18n";
import type { Lang } from "../types";

// ------------------------------------------------------------------ words
const W = {
  fr: {
    here: "Je suis ici. Glissez pour choisir votre km.",
    start: "Glissez pour choisir votre kilomètre",
    roll: "Faites rouler les kilomètres, ou touchez-en un",
    rollKeys: "Flèches : un kilomètre, Maj + flèches : dix",
    near: "près de", pass: "Col", type: "Taper un numéro ou un lieu", find: "Un numéro, ou un lieu : Wānaka, Arthur's Pass…",
    go: (k: string) => `Kilomètre ${k}`, none: "Rien de ce nom sur le sentier", prev: "Kilomètre précédent", next: "Kilomètre suivant",
    close: "Fermer", taken: "réservé", me: "moi", slider: "Le kilomètre choisi",
  },
  en: {
    here: "I'm here. Slide to choose your km.",
    start: "Slide to choose your kilometre",
    roll: "Roll the kilometres, or tap one",
    rollKeys: "Arrows: one kilometre, Shift + arrows: ten",
    near: "near", pass: "Pass", type: "Type a number or a place", find: "A number, or a place: Wānaka, Arthur's Pass…",
    go: (k: string) => `Kilometre ${k}`, none: "Nothing by that name on the trail", prev: "Previous kilometre", next: "Next kilometre",
    close: "Close", taken: "taken", me: "me", slider: "The chosen kilometre",
  },
};

const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** What a kilometre is: the pass on it (its name and height), or what it's near and its height in the middle of it.
 * The viseur says it, and the ticket too. */
export function kmMeta(k: number, l: Lang): { text: string; pass: boolean } {
  const pass = passes.peek().find((c) => kmOf(c.km) === k) ?? null;
  const h = pass?.alt ?? heightAt(k - 0.5);
  if (pass) return { text: `${W[l].pass} · ${pass.name}${h ? ` · ${fmtInt(h, l)} m` : ""}`, pass: true };
  const near = nearKm(k);
  return { text: [near ? `${W[l].near} ${near}` : null, h !== null ? `${fmtInt(h, l)} m` : null].filter(Boolean).join(" · "), pass: false };
}
const cellOf = (km: number) => km - 0.5;              // where the needle sits for km k
const kmAtPos = (c: number, total: number) => Math.min(total, Math.max(1, Math.floor(c) + 1));

// ------------------------------------------------------------------ the counter (also the ticket's number)
/** A number whose digits roll like a counter's wheels; columns are kept from the right, so 99 → 100 adds one. */
export function Odo({ value, class: cls }: { value: string; class?: string }) {
  const chars = [...value];
  return (
    <span class={`odo${cls ? ` ${cls}` : ""}`} aria-label={value} role="img">
      {chars.map((ch, i) => {
        const pos = chars.length - i;
        if (!/\d/.test(ch)) return <span key={`s${pos}`} class="odo__sep" aria-hidden="true">{ch}</span>;
        return (
          <span key={`d${pos}`} class="odo__d" aria-hidden="true">
            <span class="odo__s" style={{ "--d": ch, transitionDelay: `${(pos - 1) * 28}ms` } as JSX.CSSProperties}>
              {"0123456789".split("").map((n) => <span>{n}</span>)}
            </span>
            <span class="odo__w">0</span>
          </span>
        );
      })}
    </span>
  );
}

// ------------------------------------------------------------------ the spring
/** The position under the needle, moved by a finger, by a critically damped spring toward a target (a flick, a
 * step), or by a timed glide (a long way: it starts and lands softly, and takes under a second and a half). */
const easeInOut = (x: number) => (x < 0.5 ? 8 * x ** 4 : 1 - (-2 * x + 2) ** 4 / 2);
class Roller {
  c: number; v = 0;
  private t: number | null = null;
  private tw: { from: number; to: number; t0: number; ms: number } | null = null;
  private k = 170;
  private raf = 0;
  private last = 0;
  /** when the spring was given its target */
  private since = 0;
  constructor(c: number, public min: number, public max: number, private frame: (c: number, v: number) => void, private settle: (c: number) => void) {
    this.c = c;
  }
  get moving() { return this.raf !== 0; }
  /** a finger on it: straight there */
  set(c: number) {
    this.halt();
    this.c = c;
    this.frame(c, 0);
  }
  /** to a target, with this stiffness (and this speed to start, for a flick) */
  /** a long way: a timed glide */
  glide(target: number, ms: number) {
    const to = Math.min(this.max, Math.max(this.min, target));
    this.t = null;
    if (reduce()) { this.halt(); this.c = to; this.v = 0; this.frame(to, 0); this.settle(to); return; }
    this.tw = { from: this.c, to, t0: performance.now(), ms };
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  }
  to(target: number, k = 170, v0?: number) {
    this.tw = null;
    this.t = Math.min(this.max, Math.max(this.min, target));
    this.k = k;
    this.since = performance.now();
    if (v0 !== undefined) this.v = v0;
    if (reduce()) { this.halt(); this.c = this.t; this.v = 0; this.frame(this.c, 0); this.settle(this.c); return; }
    if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.tick); }
  }
  halt() { cancelAnimationFrame(this.raf); this.raf = 0; this.t = null; this.tw = null; }
  private tick = (now: number) => {
    const g = this.tw;
    if (g) {
      const k = Math.min(1, (now - g.t0) / g.ms), c = g.from + (g.to - g.from) * easeInOut(k);
      const dt = Math.max(1e-3, (now - this.last) / 1000);
      this.last = now;
      this.v = (c - this.c) / dt;
      this.c = c;
      if (k >= 1) { this.tw = null; this.v = 0; this.raf = 0; this.frame(c, 0); this.settle(c); return; }
      this.frame(c, this.v);
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    const T = this.t;
    if (T === null) { this.raf = 0; return; }
    // (real time, in small steps however few frames there are: on a busy phone it still arrives when it should)
    let dt = Math.min(1, (now - this.last) / 1000);
    this.last = now;
    const k = this.k, damp = 2 * Math.sqrt(k);
    while (dt > 1e-5) {
      const h = Math.min(1 / 240, dt);
      dt -= h;
      this.v += (k * (T - this.c) - damp * this.v) * h;
      this.c += this.v * h;
    }
    // at rest (or near enough, after long enough: a spring's last hundredth of a metre takes a while)
    if ((Math.abs(T - this.c) < 0.0015 && Math.abs(this.v) < 0.03) || (now - this.since > 2600 && Math.abs(T - this.c) < 0.02)) {
      this.c = T; this.v = 0; this.raf = 0; this.t = null;
      this.frame(this.c, 0);
      this.settle(this.c);
      return;
    }
    this.frame(this.c, this.v);
    this.raf = requestAnimationFrame(this.tick);
  };
}

// ------------------------------------------------------------------ colours, from the site's look
function palette(el: Element) {
  const s = getComputedStyle(el);
  const v = (n: string, f: string) => s.getPropertyValue(n).trim() || f;
  return {
    glacier: v("--glacier", "#5CD6E6"), marker: v("--marker", "#FF6B12"), hot: v("--marker-hot", "#FF8B3D"),
    ink: v("--ink", "#F3F6FB"), ink2: v("--ink-2", "#A9B6CC"), ink3: v("--ink-3", "#8292AD"),
  };
}
/** "#5CD6E6" + alpha → rgba() */
function alpha(hex: string, a: number) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

// ------------------------------------------------------------------ the viseur
const VW = 1000, VH = 200, TOP = 18;
const RULER_H = 120;

export function Viseur({ selected, onMove, onRest }: {
  selected: Spot | null;
  /** the kilometre under the needle changed (only once the visitor has touched it) */
  onMove: (km: number) => void;
  /** it came to rest on a kilometre the visitor chose */
  onRest: (km: number) => void;
}) {
  const l = lang.value, w = W[l];
  const total = totalKm.value;
  const prof = profile.value;
  const me = progressKm.value;

  // where it starts: on my kilometre (or the first one), not chosen yet
  const startKm = Math.max(1, Math.min(total, Math.ceil(me || 0.5)));
  const [km, setKm] = useState(selected?.km ?? startKm);
  const [engaged, setEngaged] = useState(!!selected);
  const engagedRef = useRef(!!selected);
  const kmRef = useRef(km);
  const [finding, setFinding] = useState(false);
  /** (the field is always there: it takes the focus inside the tap itself, or an iPhone keeps its keyboard down) */
  const findInput = useRef<HTMLInputElement>(null);
  const openFinder = () => { setFinding(true); findInput.current?.focus({ preventScroll: true }); };

  const plot = useRef<HTMLDivElement>(null);
  const cursor = useRef<HTMLSpanElement>(null);
  const lens = useRef<HTMLSpanElement>(null);
  const zoom = useRef<SVGPathElement>(null);
  const zoomEdge = useRef<SVGPathElement>(null);
  const rulerWrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const draw = useRef<() => void>(() => {});
  const ppk = useRef(52); // px per km in the loupe

  const passList = passes.value;
  const highest = Math.max(0, ...passList.map((c) => c.alt ?? 0));
  const passNear = (k: number): Pass | null => passList.find((c) => Math.abs(c.km - k) <= Math.max(3, total * 0.004)) ?? null;

  // the needle moved: the counter, the cursor up top, the lens and the callout, the loupe
  const lastTickKm = useRef(km);
  const onFrame = (c: number, v: number) => {
    const k = kmAtPos(c, total);
    if (k !== kmRef.current) {
      kmRef.current = k;
      setKm(k);
      if (engagedRef.current) onMove(k);
      // a tick per kilometre (not in a long jump), a little higher in the mountains
      if (Math.abs(v) < 40 && k !== lastTickKm.current) {
        const h = heightAt(k - 0.5) ?? 0;
        play("tap", 0.82 + Math.min(1, h / 1800) * 0.5);
      }
      lastTickKm.current = k;
    }
    place(c);
    draw.current();
  };
  const onSettle = (c: number) => {
    const k = kmAtPos(c, total);
    pulse.current = performance.now();
    draw.current();
    if (engagedRef.current) {
      onRest(k);
      try { navigator.vibrate?.(6); } catch (_) { /* not here */ }
    }
  };
  const roller = useMemo(() => new Roller(cellOf(selected?.km ?? startKm), 0.5, total - 0.5, (c, v) => onFrameRef.current(c, v), (c) => onSettleRef.current(c)), []);
  const onFrameRef = useRef(onFrame); onFrameRef.current = onFrame;
  const onSettleRef = useRef(onSettle); onSettleRef.current = onSettle;
  useEffect(() => () => roller.halt(), []);
  useEffect(() => { roller.max = total - 0.5; }, [total]);
  // before anything is touched, it follows me (my position can arrive after the page)
  useEffect(() => {
    if (engagedRef.current || roller.moving) return;
    roller.set(cellOf(startKm));
  }, [startKm]);

  const engage = () => { if (!engagedRef.current) { engagedRef.current = true; setEngaged(true); } };
  /** the kilometre it's on its way to (so that › › › goes three on) */
  const aim = useRef(km);
  /** to a kilometre: the spring's stiffness after the distance (a long way is a quick glide, not a slow crawl) */
  const goTo = (k: number, opts: { v0?: number } = {}) => {
    engage();
    const kk = Math.min(total, Math.max(1, k));
    const d = Math.abs(cellOf(kk) - roller.c);
    if (d > 12) play("whoosh", 1);
    aim.current = kk;
    if (d > 6) roller.glide(cellOf(kk), Math.min(1300, 560 + 170 * Math.log2(1 + d / 8)));
    else roller.to(cellOf(kk), 190, opts.v0);
  };

  // ---------------------------------------------------------------- the cursor, the lens and the callout
  const place = (c: number) => {
    const p = plot.current, r = rulerWrap.current;
    if (!p || !r) return;
    const pct = (c / total) * 100;
    if (cursor.current) cursor.current.style.left = `${pct}%`;
    const pw = p.clientWidth, span = r.clientWidth / ppk.current; // km in the loupe
    const half = Math.max(7, (span / total) * pw / 2);
    const x = (c / total) * pw;
    if (lens.current) { lens.current.style.left = `${x - half}px`; lens.current.style.width = `${half * 2}px`; }
    // the callout: from the lens down to the loupe's edges (its SVG is as wide as the plot, 20 px high)
    const W2 = pw, a = Math.max(0, x - half), b = Math.min(W2, x + half);
    zoom.current?.setAttribute("d", `M${a},0L${b},0L${W2},20L0,20Z`);
    zoomEdge.current?.setAttribute("d", `M${a},0L0,20M${b},0L${W2},20`);
  };

  // ---------------------------------------------------------------- the skyline up top
  const shape = useMemo(() => {
    if (!prof?.e.length) return null;
    const y = (e: number) => TOP + (VH - TOP) * (1 - Math.max(0, e) / 2000);
    const n = 360, per = prof.e.length / n;
    const pts: [number, number][] = [];
    for (let i = 0; i < n; i++) {
      let m = 0;
      for (let j = Math.floor(i * per); j < Math.min(prof.e.length, Math.floor((i + 1) * per)); j++) m = Math.max(m, prof.e[j]);
      pts.push([(i + 0.5) / n * VW, y(m)]);
    }
    const line = pts.map((p, i) => `${i ? "L" : "M"}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join("");
    return { line, area: `${line}L${VW},${VH}L0,${VH}Z`, y };
  }, [prof]);
  const yTop = (e: number) => TOP + (VH - TOP) * (1 - Math.max(0, e) / 2000);

  const fingerKm = (clientX: number) => {
    const r = plot.current!.getBoundingClientRect();
    return Math.min(total, Math.max(0, ((clientX - r.left) / r.width) * total));
  };
  /** the cell the finger points at up top, holding on to a pass nearby */
  const topTarget = (x: number) => { const k = fingerKm(x); const c = passNear(k); return kmOf(c?.km ?? k); };
  const topDrag = useRef<{ id: number; x: number; moved: boolean } | null>(null);
  const topDown = (e: PointerEvent) => {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    topDrag.current = { id: e.pointerId, x: e.clientX, moved: false };
  };
  const topMove = (e: PointerEvent) => {
    const d = topDrag.current;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.abs(e.clientX - d.x) < 4) return;
    d.moved = true;
    engage();
    // a stiff spring after the finger: it catches up at once, then follows it tightly
    const k = topTarget(e.clientX);
    aim.current = k;
    roller.to(cellOf(k), 520);
  };
  const topUp = (e: PointerEvent) => {
    const d = topDrag.current;
    topDrag.current = null;
    if (!d || d.id !== e.pointerId) return;
    const k = topTarget(e.clientX);
    if (d.moved) { aim.current = k; roller.to(cellOf(k), 260); return; }
    goTo(k); // a tap: it glides there
  };

  // ---------------------------------------------------------------- the loupe: drawing
  const pulse = useRef(0);
  const scale = useRef<{ lo: number; hi: number } | null>(null);
  const tk = taken.value;
  const marks = landmarks.value;
  // (the drawing reads them as they are now, not as they were when it started)
  const tkRef = useRef(tk); tkRef.current = tk;
  const marksRef = useRef(marks); marksRef.current = marks;
  useLayoutEffect(() => {
    const cv = canvas.current, wrap = rulerWrap.current;
    if (!cv || !wrap) return;
    const g = cv.getContext("2d");
    if (!g) return;
    let col = palette(cv);
    let cssW = 0, dpr = 1, raf = 0;
    const font = (wt: number, px: number) => `${wt} ${px}px "Archivo Variable", "Archivo", system-ui, sans-serif`;
    const elev = (x: number) => {
      const p = profile.peek();
      if (!p?.e.length) return 0;
      const f = Math.max(0, Math.min(p.e.length - 1, x / p.step)), i = Math.floor(f), t = f - i;
      return p.e[i] * (1 - t) + (p.e[Math.min(p.e.length - 1, i + 1)] ?? p.e[i]) * t;
    };
    const resize = () => {
      const w2 = wrap.clientWidth;
      if (!w2) return;
      dpr = Math.min(2.5, window.devicePixelRatio || 1);
      cssW = w2;
      cv.width = Math.round(w2 * dpr);
      cv.height = Math.round(RULER_H * dpr);
      cv.style.width = `${w2}px`;
      cv.style.height = `${RULER_H}px`;
      ppk.current = Math.max(44, Math.min(74, w2 / 6.4));
      place(roller.c);
    };

    const paint = (now: number) => {
      raf = 0;
      if (!cssW) return;
      const c = roller.c, P = ppk.current, H = RULER_H, Wd = cssW, tk = tkRef.current, marks = marksRef.current;
      const x0 = c - Wd / 2 / P, x1 = c + Wd / 2 / P;
      const X = (k: number) => Wd / 2 + (k - c) * P;
      // the height scale of this stretch (a little wider than what's shown), eased so it breathes rather than jumps
      let lo = Infinity, hi = -Infinity;
      for (let x = Math.max(0, x0 - 2.5); x <= Math.min(total, x1 + 2.5); x += 0.25) { const e = elev(x); lo = Math.min(lo, e); hi = Math.max(hi, e); }
      if (!isFinite(lo)) { lo = 0; hi = 100; }
      const pad = Math.max(0, 90 - (hi - lo)) / 2;
      const want = { lo: lo - pad - 12, hi: hi + pad + 14 };
      const s = scale.current ?? want;
      const ease = roller.moving ? 0.16 : 0.22;
      s.lo += (want.lo - s.lo) * ease; s.hi += (want.hi - s.hi) * ease;
      scale.current = s;
      const breathing = Math.abs(want.lo - s.lo) > 0.5 || Math.abs(want.hi - s.hi) > 0.5;
      const top = 30, bot = H - 34;
      const Y = (e: number) => top + (bot - top) * (1 - (e - s.lo) / (s.hi - s.lo));

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, Wd, H);
      const kSel = kmAtPos(c, total);
      const speed = Math.abs(roller.v);

      // the kilometres: boxes, the taken ones lit
      for (let k = Math.max(1, Math.floor(x0)); k <= Math.min(total, Math.ceil(x1) + 1); k++) {
        const a = X(k - 1), b = X(k);
        if (tk.has(`km-${k}`)) {
          g.fillStyle = alpha(col.glacier, 0.1);
          g.fillRect(a + 1, 6, b - a - 2, H - 12);
        }
      }
      // the relief
      g.beginPath();
      let first = true;
      for (let x = Math.max(0, Math.floor(x0 * 4) / 4 - 0.25); x <= Math.min(total, x1 + 0.25); x += 0.125) {
        const px = X(x), py = Y(elev(x));
        if (first) { g.moveTo(px, py); first = false; } else g.lineTo(px, py);
      }
      const lineEnd = X(Math.min(total, x1 + 0.25)), lineStart = X(Math.max(0, Math.floor(x0 * 4) / 4 - 0.25));
      g.save();
      g.lineTo(lineEnd, bot + 6); g.lineTo(lineStart, bot + 6); g.closePath();
      const fill = g.createLinearGradient(0, top, 0, bot + 6);
      fill.addColorStop(0, alpha(col.glacier, 0.26)); fill.addColorStop(1, alpha(col.glacier, 0));
      g.fillStyle = fill;
      g.fill();
      g.restore();
      // (the line again on its own, walked part orange)
      const stroke = (from: number, to: number, color: string, glow: string) => {
        if (to <= from) return;
        g.beginPath();
        let f = true;
        for (let x = from; x <= to + 1e-6; x += 0.125) { const px = X(x), py = Y(elev(x)); if (f) { g.moveTo(px, py); f = false; } else g.lineTo(px, py); }
        g.strokeStyle = color; g.lineWidth = 2; g.lineJoin = "round"; g.shadowColor = glow; g.shadowBlur = 8;
        g.stroke();
        g.shadowBlur = 0;
      };
      const s0 = Math.max(0, Math.floor(x0 * 8) / 8 - 0.25), s1 = Math.min(total, x1 + 0.25);
      const meK = progressKm.peek();
      stroke(s0, Math.min(s1, meK), col.marker, alpha(col.marker, 0.6));
      stroke(Math.max(s0, meK), s1, col.glacier, alpha(col.glacier, 0.55));

      // the boxes' edges and the tenths, along the foot
      g.lineWidth = 1;
      for (let k = Math.floor(x0); k <= Math.ceil(x1); k++) {
        const px = Math.round(X(k)) + 0.5;
        g.strokeStyle = alpha(col.ink, 0.16);
        g.beginPath(); g.moveTo(px, 10); g.lineTo(px, H - 6); g.stroke();
        g.strokeStyle = alpha(col.ink, 0.22);
        for (let q = 1; q < 4; q++) { const qx = Math.round(X(k + q / 4)) + 0.5; g.beginPath(); g.moveTo(qx, H - 30); g.lineTo(qx, H - (q === 2 ? 23 : 26)); g.stroke(); }
      }
      // the numbers (a streak when it runs fast)
      g.textAlign = "center"; g.textBaseline = "alphabetic";
      for (let k = Math.max(1, Math.floor(x0)); k <= Math.min(total, Math.ceil(x1) + 1); k++) {
        const mid = X(k - 0.5);
        const sel = k === kSel;
        const isTaken = tk.has(`km-${k}`);
        g.font = font(sel ? 820 : 650, sel ? 15 : 12.5);
        g.fillStyle = sel ? col.ink : isTaken ? col.glacier : col.ink3;
        if (speed > 25) {
          const ghost = Math.min(18, speed / 8) * Math.sign(roller.v);
          g.globalAlpha = 0.25; g.fillText(String(k), mid - ghost, H - 11); g.globalAlpha = 1;
        }
        g.fillText(String(k), mid, H - 11);
        if (isTaken && !sel) { g.fillStyle = col.glacier; g.beginPath(); g.arc(mid, H - 6, 1.8, 0, 7); g.fill(); }
      }

      // the places of this stretch: a dot on the relief, a name above, none on top of another
      const boxes: [number, number][] = [];
      const fits = (a: number, b: number) => boxes.every(([p, q]) => b < p - 6 || a > q + 6);
      g.font = font(680, 11.5);
      const vis = marks.filter((m) => m.km >= x0 - 0.5 && m.km <= x1 + 0.5);
      const rank = (m: { kind: string }) => (m.kind === "pass" ? 0 : m.kind === "stop" ? 1 : 2);
      for (const m of [...vis].sort((a, b) => rank(a) - rank(b))) {
        const px = X(m.km), py = Y(elev(m.km));
        const label = m.name.length > 22 ? `${m.name.slice(0, 21)}…` : m.name;
        const tw = g.measureText(label).width, a = px - tw / 2, b = px + tw / 2;
        g.fillStyle = m.kind === "pass" ? col.ink : col.ink2;
        g.beginPath(); g.arc(px, py, m.kind === "pass" ? 3.6 : 2.6, 0, 7); g.fill();
        if (!fits(a, b) || a < 2 || b > Wd - 2) continue;
        boxes.push([a, b]);
        g.globalAlpha = 0.9;
        g.fillText(label, px, 19);
        g.globalAlpha = 0.3; g.strokeStyle = col.ink2;
        g.beginPath(); g.moveTo(px, 23); g.lineTo(px, py - 5); g.stroke();
        g.globalAlpha = 1;
      }
      // me
      if (meK > 0 && meK >= x0 && meK <= x1) {
        const px = X(meK), py = Y(elev(meK));
        g.fillStyle = col.marker; g.shadowColor = alpha(col.marker, 0.8); g.shadowBlur = 10;
        g.beginPath(); g.arc(px, py, 5, 0, 7); g.fill(); g.shadowBlur = 0;
        g.strokeStyle = "#fff"; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 5, 0, 7); g.stroke();
      }

      // the chosen box: a bracket on it, and a ring when it lands
      const a = X(kSel - 1), b = X(kSel);
      g.lineWidth = 2;
      g.strokeStyle = engagedRef.current ? col.marker : alpha(col.marker, 0.45);
      g.fillStyle = alpha(col.marker, engagedRef.current ? 0.1 : 0.04);
      const r = 9;
      g.beginPath();
      if (g.roundRect) g.roundRect(a + 2, 4, b - a - 4, H - 8, r); else g.rect(a + 2, 4, b - a - 4, H - 8);
      g.fill(); g.stroke();
      const since = now - pulse.current;
      let ringing = false;
      if (pulse.current && since < 650 && !reduce()) {
        ringing = true;
        const t = since / 650, grow = 1 - Math.pow(1 - t, 3);
        g.strokeStyle = alpha(col.marker, 0.55 * (1 - t));
        g.lineWidth = 2;
        const ex = grow * 14;
        g.beginPath();
        if (g.roundRect) g.roundRect(a + 2 - ex, 4 - ex * 0.5, b - a - 4 + ex * 2, H - 8 + ex, r + ex); else g.rect(a + 2 - ex, 4 - ex * 0.5, b - a - 4 + ex * 2, H - 8 + ex);
        g.stroke();
      }
      if (breathing || ringing) raf = requestAnimationFrame(paint);
    };
    draw.current = () => { if (!raf) raf = requestAnimationFrame(paint); };

    resize();
    draw.current();
    const ro = new ResizeObserver(() => { resize(); draw.current(); });
    ro.observe(wrap);
    document.fonts?.ready.then(() => draw.current());
    const stopDa = da.subscribe(() => requestAnimationFrame(() => { col = palette(cv); draw.current(); }));
    return () => { ro.disconnect(); cancelAnimationFrame(raf); stopDa(); };
  }, [total]);
  // new data (taken kilometres, places, the profile): drawn again
  useEffect(() => { draw.current(); }, [tk, marks, prof, me]);

  // ---------------------------------------------------------------- the loupe: touching it
  const drag = useRef<{ id: number; x: number; y: number; c: number; on: boolean; s: { t: number; c: number }[] } | null>(null);
  const rubber = (c: number) => {
    const lo = 0.5, hi = total - 0.5;
    return c < lo ? lo - (lo - c) * 0.3 : c > hi ? hi + (c - hi) * 0.3 : c;
  };
  const rDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    roller.halt();
    drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, c: roller.c, on: false, s: [{ t: performance.now(), c: roller.c }] };
  };
  const rMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { drag.current = null; snapHere(); return; } // the page scrolls
      if (Math.abs(dx) < 5) return;
      d.on = true;
      engage();
      rulerWrap.current?.setPointerCapture(e.pointerId);
      rulerWrap.current?.classList.add("is-rolling");
    }
    const c = rubber(d.c - dx / ppk.current);
    roller.set(c);
    const now = performance.now();
    d.s.push({ t: now, c });
    while (d.s.length > 2 && now - d.s[0].t > 90) d.s.shift();
  };
  const snapHere = () => { const t = Math.floor(Math.min(total - 0.5, Math.max(0.5, roller.c))) + 0.5; aim.current = kmAtPos(t, total); roller.to(t, 190); };
  const rUp = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    rulerWrap.current?.classList.remove("is-rolling");
    if (!d || d.id !== e.pointerId) return;
    if (!d.on) {
      // a tap on a box: that kilometre
      const r = rulerWrap.current!.getBoundingClientRect();
      const at = roller.c + (e.clientX - r.left - r.width / 2) / ppk.current;
      goTo(kmAtPos(at, total));
      return;
    }
    // let go: it carries on with the flick, and comes to rest on the box it would have stopped at
    const s = d.s, a = s[0], b = s[s.length - 1];
    const v = b.t > a.t ? ((b.c - a.c) / (b.t - a.t)) * 1000 : 0;
    const vv = Math.max(-260, Math.min(260, v));
    const rest = Math.floor(Math.min(total - 0.5, Math.max(0.5, roller.c + vv * 0.34))) + 0.5;
    aim.current = kmAtPos(rest, total);
    roller.to(rest, Math.abs(vv) > 30 ? 46 : 120, vv);
  };
  const rCancel = () => { if (drag.current) { drag.current = null; rulerWrap.current?.classList.remove("is-rolling"); snapHere(); } };
  // a mouse wheel or a trackpad sideways rolls it too
  useEffect(() => {
    const el = rulerWrap.current;
    if (!el) return;
    let t = 0;
    const wheel = (e: WheelEvent) => {
      const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.shiftKey ? e.deltaY : 0;
      if (!d) return;
      e.preventDefault();
      engage();
      roller.set(rubber(roller.c + d / ppk.current));
      clearTimeout(t);
      t = window.setTimeout(snapHere, 140);
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => { el.removeEventListener("wheel", wheel); clearTimeout(t); };
  }, [total]);

  const from = () => (roller.moving ? aim.current : kmRef.current);
  const step = (n: number) => goTo(from() + n);
  // held down, ‹ › keep going, faster and faster
  const hold = useRef<{ t: number; n: number; fired: boolean } | null>(null);
  const holdStart = (n: number) => {
    holdStop();
    const h = { t: 0, n: 0, fired: false };
    hold.current = h;
    const again = (delay: number) => { h.t = window.setTimeout(() => { if (hold.current !== h) return; h.fired = true; h.n++; step(n); again(Math.max(45, delay * 0.82)); }, delay); };
    again(380);
  };
  const holdStop = () => { if (hold.current) { clearTimeout(hold.current.t); } };
  const stepClick = (n: number) => { const h = hold.current; hold.current = null; if (h?.fired) return; step(n); };
  useEffect(() => () => holdStop(), []);
  const key = (e: KeyboardEvent) => {
    const k0 = from(), big = e.shiftKey ? 10 : 1;
    let k: number | null = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") k = k0 + big;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") k = k0 - big;
    else if (e.key === "PageUp") k = k0 + 50;
    else if (e.key === "PageDown") k = k0 - 50;
    else if (e.key === "Home") k = 1;
    else if (e.key === "End") k = total;
    else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); engage(); onRest(k0); return; }
    if (k === null) return;
    e.preventDefault();
    goTo(Math.min(total, Math.max(1, k)));
  };

  // ---------------------------------------------------------------- what the head says
  const { text: meta, pass } = kmMeta(km, l);
  const isTaken = tk.has(`km-${km}`);
  const valueText = `${w.go(fmtInt(km, l))}${meta ? `, ${meta}` : ""}${isTaken ? `, ${w.taken}` : ""}`;
  const takenKms = useMemo(() => [...tk.keys()].map((id) => /^km-(\d+)$/.exec(id)).filter(Boolean).map((m) => +m![1]), [tk]);

  return (
    <section class={`viseur${engaged ? " is-engaged" : ""}`} aria-label={l === "fr" ? "Choisir son kilomètre" : "Choose your kilometre"}>
      <div class="viseur__head">
        <Finder l={l} open={finding} input={findInput} onPick={(k) => { setFinding(false); findInput.current?.blur(); goTo(k); }} onClose={() => setFinding(false)} />
        <div class={`viseur__show${finding ? " is-off" : ""}`}>
            <button class="viseur__km" type="button" data-sfx="tap" aria-label={`${valueText}. ${w.type}`} onClick={openFinder}>
              <span class="viseur__unit" aria-hidden="true">km</span>
              <Odo value={String(km)} class="viseur__num num" />
              <svg class="viseur__find" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="M15.2 15.2L20 20" /></svg>
            </button>
            <div class="viseur__steps">
              <button class="viseur__step" type="button" data-sfx="none" aria-label={w.prev} disabled={km <= 1}
                onPointerDown={() => holdStart(-1)} onPointerUp={holdStop} onPointerLeave={holdStop} onPointerCancel={holdStop} onClick={() => stepClick(-1)}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 6l-6 6 6 6" /></svg>
              </button>
              <button class="viseur__step" type="button" data-sfx="none" aria-label={w.next} disabled={km >= total}
                onPointerDown={() => holdStart(1)} onPointerUp={holdStop} onPointerLeave={holdStop} onPointerCancel={holdStop} onClick={() => stepClick(1)}>
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.5 6l6 6-6 6" /></svg>
              </button>
            </div>
        </div>
      </div>
      <p class={`viseur__meta${pass ? " is-pass" : ""}${isTaken ? " is-taken" : ""}${finding ? " is-hidden" : ""}`} aria-hidden="true">
        {engaged ? (meta || "\u00a0") : me > 0 ? w.here : w.start}
        {engaged && isTaken && <span class="viseur__flag">{w.taken}</span>}
      </p>

      {/* the whole trail */}
      <div ref={plot} class="viseur__plot" aria-hidden="true"
        onPointerDown={topDown} onPointerMove={topMove} onPointerUp={topUp} onPointerCancel={() => { topDrag.current = null; }}>
        <svg class="viseur__svg" viewBox={`0 0 ${VW} ${VH}`} preserveAspectRatio="none">
          <defs>
            <linearGradient id="vz-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stop-color="var(--glacier)" stop-opacity="0.3" />
              <stop offset="0.6" stop-color="var(--glacier)" stop-opacity="0.06" />
              <stop offset="1" stop-color="var(--glacier)" stop-opacity="0" />
            </linearGradient>
            <clipPath id="vz-walked"><rect x="0" y="0" width={(Math.min(me, total) / total) * VW} height={VH} /></clipPath>
          </defs>
          {shape && <path class="viseur__area" d={shape.area} fill="url(#vz-fill)" />}
          {shape && <path class="viseur__line" d={shape.line} />}
          {shape && me > 0 && <path class="viseur__line is-walked" d={shape.line} clip-path="url(#vz-walked)" />}
        </svg>
        {takenKms.map((k) => <span class="viseur__tick" style={{ left: `${(k - 0.5) / total * 100}%` }} />)}
        {passList.map((c) => {
          const id = `km-${kmOf(c.km)}`;
          return <span class={`viseur__col${tk.has(id) ? " is-taken" : ""}${c.alt === highest ? " is-top" : ""}${selected?.id === id ? " is-sel" : ""}`}
            style={{ left: `${(c.km / total) * 100}%`, top: `${(yTop(c.alt ?? 0) / VH) * 100}%` }} />;
        })}
        <span class="viseur__end viseur__end--a">Ship Cove</span>
        <span class="viseur__end viseur__end--b">Bluff · {fmtInt(total, l)} km</span>
        <span ref={lens} class="viseur__lens" />
        <span ref={cursor} class="viseur__cursor" />
      </div>

      {/* the callout, from the lens to the loupe */}
      <svg class="viseur__zoom" preserveAspectRatio="none" aria-hidden="true">
        <path ref={zoom} class="viseur__zoomfill" />
        <path ref={zoomEdge} class="viseur__zoomedge" />
      </svg>

      {/* the loupe */}
      <div ref={rulerWrap} class="viseur__ruler" role="slider" tabIndex={0}
        aria-label={w.slider} aria-valuemin={1} aria-valuemax={total} aria-valuenow={km} aria-valuetext={valueText} aria-describedby="viseur-keys"
        onPointerDown={rDown} onPointerMove={rMove} onPointerUp={rUp} onPointerCancel={rCancel} onKeyDown={key}>
        <canvas ref={canvas} class="viseur__canvas" />
        <span class="viseur__needle" aria-hidden="true" />
      </div>
      <p class="viseur__hint fine" aria-hidden="true">{w.roll}</p>
      <p class="sr-only" id="viseur-keys">{w.rollKeys}</p>
    </section>
  );
}

// ------------------------------------------------------------------ typing a number or a place
function Finder({ l, open, input, onPick, onClose }: { l: Lang; open: boolean; input: { current: HTMLInputElement | null }; onPick: (km: number) => void; onClose: () => void }) {
  const w = W[l];
  const total = totalKm.value;
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  // closed: empty again for next time
  useEffect(() => { if (!open) setQ(""); }, [open]);
  const marks = landmarks.value;
  const list = useMemo(() => {
    const t = q.trim();
    if (!t) return [];
    const n = /^\d{1,4}$/.test(t) ? parseInt(t, 10) : null;
    const out: { km: number; label: string; sub: string }[] = [];
    if (n !== null && n >= 1 && n <= total) {
      const near = nearKm(n);
      out.push({ km: n, label: w.go(fmtInt(n, l)), sub: near ? `${w.near} ${near}` : "" });
    }
    const f = fold(t);
    if (f.length >= 2) {
      const starts = marks.filter((m) => m.q.split(/[\s'’/-]+/).some((part) => part.startsWith(f)));
      const inside = marks.filter((m) => !starts.includes(m) && m.q.includes(f));
      for (const m of [...starts, ...inside].slice(0, 6 - out.length)) {
        const k = kmOf(m.km);
        out.push({ km: k, label: m.name, sub: `km ${fmtInt(k, l)}${m.alt ? ` · ${fmtInt(m.alt, l)} m` : ""}` });
      }
    }
    return out;
  }, [q, marks, l, total]);
  useEffect(() => setAt(0), [q]);
  const key = (e: KeyboardEvent) => {
    if (e.key === "Escape") { e.preventDefault(); onClose(); }
    else if (e.key === "ArrowDown") { e.preventDefault(); setAt((i) => Math.min(list.length - 1, i + 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setAt((i) => Math.max(0, i - 1)); }
    else if (e.key === "Enter") { e.preventDefault(); if (list[at]) onPick(list[at].km); }
  };
  return (
    <div class={`vfind${open ? " is-open" : ""}`} aria-hidden={!open}>
      <div class="vfind__field">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" /><path d="M15.2 15.2L20 20" /></svg>
        <input ref={input} class="vfind__input" type="search" enterKeyHint="go" autoComplete="off" autoCapitalize="none" spellcheck={false} tabIndex={open ? 0 : -1}
          onBlur={() => window.setTimeout(() => { if (document.activeElement !== input.current) onClose(); }, 160)}
          role="combobox" aria-expanded={list.length > 0} aria-controls="vfind-list" aria-activedescendant={list.length ? `vfind-${at}` : undefined}
          aria-label={w.type} placeholder={w.find} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} onKeyDown={key} />
        <button class="vfind__close" type="button" data-sfx="close" aria-label={w.close} tabIndex={open ? 0 : -1} onPointerDown={(e) => e.preventDefault()} onClick={() => { input.current?.blur(); onClose(); }}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
        </button>
      </div>
      {open && q.trim() && (
        <ul class="vfind__list" id="vfind-list" role="listbox">
          {list.length ? list.map((r, i) => (
            <li id={`vfind-${i}`} role="option" aria-selected={i === at} class={`vfind__opt${i === at ? " is-at" : ""}`}
              onPointerDown={(e) => e.preventDefault()} onClick={() => onPick(r.km)}>
              <b>{r.label}</b>{r.sub && <span>{r.sub}</span>}
            </li>
          )) : <li class="vfind__none" role="option" aria-disabled="true">{w.none}</li>}
        </ul>
      )}
    </div>
  );
}
