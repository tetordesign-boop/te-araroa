// Motion design, third generation: scenes rather than labels. Each one acts out what is being said (semolina pours and
// piles up, possums open their eyes in the dark, a fuse blows, error windows fall when he says "drop it"), with depth
// (extruded letters, a turning relief model of the map, stacks, shadows), physics in closed form (so any frame can be
// drawn on its own: the preview, a scrub and the export are the same) and cues on the voice (`marks`, in seconds from the
// scene's start). Everything is written in units of a 1080-wide frame: the context is scaled once, in drawMotion3.
// Recurring sign: the orange triangle, New Zealand's track marker.

import type { MotionLayer, MotionPin } from "../types";
import { archivo, setFace as face } from "./faces";

type Ctx = CanvasRenderingContext2D;
type V2 = [number, number];

/** device pixels per unit, the frame's height in units */
let U = 1, VH = 1920;
const VW = 1080;

const C = {
  navy: "#0C1526", ink: "#070E1B", deep: "#16243F", orange: "#FF6B12", orange2: "#FF9A52", rust: "#B8430A", rust2: "#7A2A05",
  teal: "#5CD6E6", white: "#F6F9FF", muted: "#A9B6CC", red: "#FF4338", gold: "#F4C361", yellow: "#FFC52E", paper: "#F8F3E6",
};

// ------------------------------------------------------------------ time and maths
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const seg = (t: number, a: number, d: number) => clamp((t - a) / d);
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const easeOutExpo = (x: number) => { const t = clamp(x); return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); };
const easeIn = (x: number) => Math.pow(clamp(x), 3);
const easeInOut = (x: number) => { const t = clamp(x); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const easeInBack = (x: number) => { const t = clamp(x), c = 1.9; return (c + 1) * t * t * t - c * t * t; };
/** a damped spring from 0 to 1: w how fast, z how much it rings (lower = more) */
function spring(t: number, w = 15, z = 0.45): number {
  if (t <= 0) return 0;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
}
/** a hit's vibration: 1 at the hit, ringing down */
const ring = (t: number, w = 30, d = 8) => (t <= 0 ? 0 : Math.exp(-d * t) * Math.cos(w * t));
const hash = (i: number, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s); };
const gauss = (i: number, k = 0) => (hash(i, k) + hash(i, k + 1) + hash(i, k + 2) - 1.5) * 1.15;
const noise = (t: number, s: number) => Math.sin(t * 61.7 + s * 12.9) * 0.6 + Math.sin(t * 37.3 + s * 4.1) * 0.4;
const exitOf = (t: number, len: number, d: number) => clamp((t - (len - d)) / d);
const mark = (m: MotionLayer, i: number, dflt: number) => m.marks?.[i] ?? dflt;
function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], clamp(t)))).join(",")})`;
}
const fr = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");
const parts = (s = "") => { const [a = "", b = ""] = s.split("|"); return [a.trim(), b.trim()] as const; };

// ------------------------------------------------------------------ drawing helpers
function font(c: Ctx, px: number, weight = 900, width = 125, italic = false) {
  face(c, `${italic ? "italic " : ""}${weight} ${Math.max(1, px).toFixed(1)}px ${archivo(width)}`);
}
function shadow(c: Ctx, color: string, blur: number, dy = 0, dx = 0) { c.shadowColor = color; c.shadowBlur = blur * U; c.shadowOffsetX = dx * U; c.shadowOffsetY = dy * U; }
function flat(c: Ctx) { c.shadowColor = "transparent"; c.shadowBlur = 0; c.shadowOffsetX = 0; c.shadowOffsetY = 0; }
function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k); c.arcTo(x + w, y + h, x, y + h, k); c.arcTo(x, y + h, x, y, k); c.arcTo(x, y, x + w, y, k);
  c.closePath();
}
/** letters spaced by `tr`, from x; returns the width */
function track(c: Ctx, s: string, x: number, y: number, tr: number, draw = true): number {
  let w = 0;
  const ch = [...s];
  ch.forEach((k, i) => { if (draw) c.fillText(k, x + w, y); w += c.measureText(k).width + (i < ch.length - 1 ? tr : 0); });
  return w;
}
/** spaced letters, centred, coming up one after the other from t0 (and going the same way before `out`) */
function cascade(c: Ctx, s: string, cx: number, y: number, px: number, tr: number, color: string, t: number, t0: number, out = 0, max = VW * 0.9) {
  font(c, px, 800, 125);
  let w = track(c, s, 0, 0, tr, false);
  if (w > max) { const k = max / w; px *= k; tr *= k; font(c, px, 800, 125); w = track(c, s, 0, 0, tr, false); }
  let x = cx - w / 2;
  c.textAlign = "left"; c.textBaseline = "alphabetic";
  const step = Math.min(0.024, 0.5 / Math.max(1, s.length));
  [...s].forEach((k, i) => {
    const p = easeOut((t - t0 - i * step) / 0.24) * (1 - easeIn(out * 1.4 - i * 0.01));
    if (p > 0.01) {
      c.save();
      c.globalAlpha *= p;
      shadow(c, "rgba(6,12,26,0.6)", 30, 3); c.fillStyle = color; c.fillText(k, x, y + (1 - p) * px * 0.7);
      shadow(c, "rgba(6,12,26,0.85)", 9, 2);
      c.fillText(k, x, y + (1 - p) * px * 0.7);
      c.restore();
    }
    x += c.measureText(k).width + tr;
  });
}
/** Letters with thickness: the extrusion goes down and a little right, darkening; the face is lit from above. */
function block(c: Ctx, s: string, x: number, y: number, px: number, depth: number, top = C.white, low = "#D3DEF2", side = C.orange, dark = C.rust2) {
  const n = Math.max(2, Math.ceil((depth * U) / 1.3));
  for (let i = n; i > 0; i--) {
    const k = i / n;
    c.fillStyle = mix(side, dark, k * 0.95);
    if (i === n) shadow(c, "rgba(0,0,0,0.5)", 30, 16); else if (i === n - 1) flat(c);
    c.fillText(s, x + k * depth * 0.32, y + k * depth);
  }
  flat(c);
  const g = c.createLinearGradient(0, y - px * 0.74, 0, y);
  g.addColorStop(0, top); g.addColorStop(1, low);
  c.fillStyle = g;
  c.fillText(s, x, y);
}
/** a rounded triangle, point up, centred on its centroid, `s` its side */
function tri(c: Ctx, s: number, r = s * 0.1, k = 1) {
  const h = s * 0.866;
  const p: V2[] = [[0, -h * 0.62 * k], [s / 2 * k, h * 0.38 * k], [-s / 2 * k, h * 0.38 * k]];
  c.beginPath();
  c.moveTo((p[2][0] + p[0][0]) / 2, (p[2][1] + p[0][1]) / 2);
  for (let i = 0; i < 3; i++) c.arcTo(p[i][0], p[i][1], p[(i + 1) % 3][0], p[(i + 1) % 3][1], r);
  c.closePath();
}
/** sparks / bits thrown from a point, in closed form */
function burst(c: Ctx, x: number, y: number, t: number, n: number, seed: number, o: { v: number; g: number; life: number; size: number; colors: string[]; streak?: boolean }) {
  if (t <= 0 || t >= o.life) return;
  c.save();
  c.lineCap = "round";
  for (let i = 0; i < n; i++) {
    const a = hash(i, seed) * Math.PI * 2, v = o.v * (0.35 + 0.65 * hash(i, seed + 1)), life = o.life * (0.5 + 0.5 * hash(i, seed + 2));
    if (t > life) continue;
    const vx = Math.cos(a) * v, vy = Math.sin(a) * v - o.v * 0.25;
    const drag = (1 - Math.exp(-2.2 * t)) / 2.2;
    const px = x + vx * drag, py = y + vy * drag + 0.5 * o.g * t * t;
    const s = o.size * (0.5 + hash(i, seed + 3)) * (1 - t / life);
    c.globalAlpha = 1 - Math.pow(t / life, 3);
    c.fillStyle = c.strokeStyle = o.colors[i % o.colors.length];
    if (o.streak) {
      const e = Math.exp(-2.2 * t), k = 0.028;
      c.lineWidth = s; c.beginPath(); c.moveTo(px, py); c.lineTo(px - vx * e * k, py - (vy * e + o.g * t) * k); c.stroke();
    } else { c.save(); c.translate(px, py); c.rotate(t * 9 * (hash(i, seed + 4) - 0.5)); c.fillRect(-s, -s * 0.6, s * 2, s * 1.2); c.restore(); }
  }
  c.restore();
}
function canvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  if (typeof document !== "undefined") return Object.assign(document.createElement("canvas"), { width: w, height: h });
  return new OffscreenCanvas(w, h);
}
/** a dark solid plate with a thin light edge (readable on any picture) */
function plate(c: Ctx, x: number, y: number, w: number, h: number, r: number, a = 0.94) {
  c.save();
  shadow(c, "rgba(0,0,0,0.45)", 34, 14);
  rr(c, x, y, w, h, r);
  const g = c.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, `rgba(27,43,74,${a})`); g.addColorStop(1, `rgba(10,17,32,${a})`);
  c.fillStyle = g; c.fill();
  flat(c);
  c.strokeStyle = "rgba(255,255,255,0.17)"; c.lineWidth = 2; c.stroke();
  c.restore();
}

// ------------------------------------------------------------------ day: "JOUR" in thick letters, the number on a track marker
function day(c: Ctx, m: MotionLayer, t: number, len: number) {
  const word = (m.items?.[0] ?? "JOUR").toUpperCase(), num = m.items?.[1] ?? "";
  const S = m.size, cx = m.x * VW, cy = m.y * VH, px = 196 * S, T = 330 * S;
  font(c, px, 900, 125, true);
  const ch = [...word], ws = ch.map((k) => c.measureText(k).width), ww = ws.reduce((a, b) => a + b, 0);
  const total = ww + T * 0.94, x0 = cx - total / 2, base = cy + px * 0.36;
  let x = x0;
  const out = exitOf(t, len, 0.46);
  ch.forEach((k, i) => {
    const ti = 0.03 + i * 0.06, p = spring(t - ti, 15, 0.42), q = easeInBack(clamp((t - (len - 0.46) - i * 0.035) / 0.3));
    if (t > ti) {
      const rot = (1 - clamp(p)) * 1.35 + q * 1.5;
      c.save();
      c.globalAlpha = clamp((t - ti) / 0.07) * (1 - clamp(q));
      c.translate(x + ws[i] / 2, base - px * 0.36 - (1 - p) * 330 + q * 60);
      c.scale(1, Math.max(0.02, Math.cos(rot)));
      font(c, px, 900, 125, true); c.textAlign = "center"; c.textBaseline = "alphabetic";
      block(c, k, 0, px * 0.36, px, 24 * S);
      c.restore();
    }
    x += ws[i];
  });
  // the marker spins in around its nail axis and lands on the number
  const t0 = 0.3, land = 0.86, tt = t - t0;
  if (tt > 0) {
    const tx = x0 + ww + T * 0.5, ty = cy + 6 * S;
    const a = (1 - easeOut(tt / (land - t0))) * Math.PI * 3, q = easeInBack(clamp(out * 1.25));
    const k = spring(tt, 13, 0.5) * (1 - q), after = t - land;
    if (after > 0) for (let i = 0; i < 2; i++) {
      const w = after - i * 0.1;
      if (w <= 0 || w > 0.55) continue;
      c.save(); c.translate(tx, ty); c.globalAlpha = (1 - w / 0.55) * 0.8;
      tri(c, T * (1 + w * 1.5)); c.strokeStyle = i ? C.white : C.orange; c.lineWidth = 7 * (1 - w); c.stroke(); c.restore();
    }
    c.save();
    c.translate(tx, ty);
    // ("tombe": one of its nails gives way, it swings from the other)
    if (m.items?.[2] === "tombe") { const f = t - mark(m, 0, 1.45); if (f > 0) { const px = -T * 0.4, py = T * 0.24, ang = -1.12 * (1 - Math.exp(-2.6 * f) * Math.cos(6.4 * f)); c.translate(px, py); c.rotate(ang); c.translate(-px, -py); } }
    c.rotate(ring(after, 26, 7) * 0.09 + (1 - k) * 0.4);
    c.scale(Math.max(0, k), Math.max(0, k));
    const sx = Math.cos(a), th = Math.sin(a) * 34 * S, layers = Math.max(1, Math.ceil(Math.abs(th) * U / 2));
    for (let i = 0; i <= layers; i++) {
      c.save(); c.translate(lerp(-th / 2, th / 2, i / layers) , i === layers ? 0 : 0); c.scale(Math.max(0.03, Math.abs(sx)), 1);
      if (i === 0) shadow(c, "rgba(0,0,0,0.5)", 34, 18);
      tri(c, T);
      if (i < layers) c.fillStyle = C.rust;
      else { const g = c.createLinearGradient(0, -T * 0.55, 0, T * 0.35); g.addColorStop(0, sx > 0 ? "#FF8A3A" : C.rust); g.addColorStop(1, sx > 0 ? C.orange : C.rust2); c.fillStyle = g; }
      c.fill(); flat(c);
      if (i === layers && sx > 0) {
        c.strokeStyle = "rgba(255,255,255,0.35)"; c.lineWidth = 4; tri(c, T, T * 0.08, 0.9); c.stroke();
        for (const ny of [-0.37, 0.27]) { c.beginPath(); c.arc(0, T * ny, 7 * S, 0, 7); c.fillStyle = "#3A1604"; c.fill(); c.beginPath(); c.arc(-1.5, T * ny - 1.5, 4 * S, 0, 7); c.fillStyle = "#D8DEE8"; c.fill(); }
        font(c, T * 0.56, 900, 110, true); c.textAlign = "center"; c.textBaseline = "alphabetic";
        for (let d = 8; d > 0; d -= 2) { c.fillStyle = C.rust; c.fillText(num, -4 * S + d * 0.4, T * 0.215 + d); }
        c.fillStyle = C.white; c.fillText(num, -4 * S, T * 0.215);
        // a glint crossing the marker once it has landed
        const gl = seg(t, land + 0.25, 0.6);
        if (gl > 0 && gl < 1) { c.save(); tri(c, T); c.clip(); const gx = lerp(-T, T, gl); const g = c.createLinearGradient(gx - 60, -40, gx + 60, 40); g.addColorStop(0, "rgba(255,255,255,0)"); g.addColorStop(0.5, "rgba(255,255,255,0.6)"); g.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g; c.fillRect(-T, -T, 2 * T, 2 * T); c.restore(); }
      }
      c.restore();
    }
    c.restore();
    burst(c, tx, ty, after, 16, 5, { v: 900, g: 900, life: 0.6, size: 9, colors: [C.orange, C.white, C.orange2], streak: true });
  }
  if (m.text) cascade(c, m.text.toUpperCase(), cx, cy + 214 * S, 46 * S, 6 * S, C.white, t, 0.75, out);
  if (m.sub) cascade(c, m.sub.toUpperCase(), cx, cy + 272 * S, 40 * S, 8 * S, "#FFC63D", t, 0.95, out);
}

// ------------------------------------------------------------------ pour: grains fall, bounce and pile up on a sign, which tips over
function pour(c: Ctx, m: MotionLayer, t: number, len: number) {
  const S = m.size, cx = m.x * VW, cy = m.y * VH, text = (m.text ?? "").toUpperCase(), sub = (m.sub ?? "").toUpperCase();
  font(c, 66 * S, 900, 125, true);
  const tw = c.measureText(text).width;
  font(c, 30 * S, 800, 125);
  const sw = track(c, sub, 0, 0, 6, false), w = Math.max(tw, sw) + 90 * S, h = 148 * S, top = cy - h / 2;
  const tip = easeIn(exitOf(t, len, 0.62)), enter = spring(t, 12, 0.5);
  const v0 = 500, G = 2300, fall = (-v0 + Math.sqrt(v0 * v0 + 2 * G * (top + 60))) / G;
  const pourLen = Math.max(0.8, len - 1.7), N = 380, sig = w * 0.17, H = 118 * S;
  const F = clamp((t - 0.1 - fall) / pourLen);
  const hill = (x: number) => H * Math.pow(F, 0.62) * Math.exp(-(((x - cx) / sig) ** 2) / 2);
  const G3 = [C.gold, "#E0A63F", "#FFDD92"];
  c.save();
  c.translate(cx - w * 0.42, cy + h / 2); c.rotate(-tip * 1.15); c.translate(-(cx - w * 0.42), -(cy + h / 2)); c.translate(0, tip * tip * 520 + (1 - enter) * 260);
  c.globalAlpha = clamp(t / 0.12) * (1 - clamp((tip - 0.55) / 0.4));
  // the pile, behind the sign's top edge
  if (F > 0) {
    c.beginPath(); c.moveTo(cx - sig * 2.7, top + 6);
    for (let x = cx - sig * 2.7; x <= cx + sig * 2.7; x += 9) c.lineTo(x, top + 4 - hill(x) - hash(Math.round(x), 9) * 4);
    c.lineTo(cx + sig * 2.7, top + 6); c.closePath();
    const g = c.createLinearGradient(0, top - H, 0, top); g.addColorStop(0, "#FFE3A3"); g.addColorStop(1, "#C98A2B");
    shadow(c, "rgba(0,0,0,0.35)", 16, 4); c.fillStyle = g; c.fill(); flat(c);
    for (let i = 0; i < 330; i++) {
      const x = cx + gauss(i, 40) * sig * 1.7, hh = hill(x);
      if (hh < 5 || hash(i, 44) > F * 1.4) continue;
      c.fillStyle = G3[i % 3]; c.beginPath(); c.arc(x, top + 2 - hh * hash(i, 45), 2.6 + 2.6 * hash(i, 46), 0, 7); c.fill();
    }
  }
  const jolt = F > 0 && F < 1 ? noise(t, 3) * 1.6 : 0;
  c.translate(0, jolt);
  plate(c, cx - w / 2, top, w, h, 20 * S, 0.97);
  c.fillStyle = C.gold; rr(c, cx - w / 2, top, w, 7 * S, 4); c.fill();
  c.textAlign = "center"; c.textBaseline = "alphabetic";
  font(c, 66 * S, 900, 125, true); c.fillStyle = C.white; c.fillText(text, cx, cy + 16 * S);
  font(c, 30 * S, 800, 125); c.textAlign = "left"; c.fillStyle = C.gold; track(c, sub, cx - sw / 2, cy + 56 * S, 6);
  c.restore();
  // the stream and what bounces off
  c.save();
  c.lineCap = "round";
  for (let i = 0; i < N; i++) {
    const s0 = 0.1 + (i / N) * pourLen, a = t - s0;
    if (a < 0) continue;
    const gx = cx + gauss(i) * sig * 0.55 + Math.sin(s0 * 3.1) * w * 0.1, size = 6 + 6 * hash(i, 7);
    const land = top - hill(gx);
    c.strokeStyle = c.fillStyle = G3[i % 3];
    if (a < fall) {
      const y = -60 + v0 * a + 0.5 * G * a * a, v = v0 + G * a;
      if (y > land) continue;
      c.globalAlpha = 0.95; c.lineWidth = size * 0.9;
      c.beginPath(); c.moveTo(gx, y); c.lineTo(gx, y - Math.min(46, v * 0.014)); c.stroke();
    } else if (hash(i, 8) < 0.62) {
      const b = a - fall, dir = hash(i, 9) < 0.5 ? -1 : 1, vx = dir * (110 + 520 * hash(i, 10)), vy = -(180 + 460 * hash(i, 11));
      const x = gx + vx * b, y = land + vy * b + 0.5 * G * b * b;
      if (y > VH * 0.755 || (y > top && Math.abs(x - cx) < w / 2 && tip < 0.1)) continue;
      c.globalAlpha = clamp((VH * 0.755 - y) / 90);
      c.beginPath(); c.arc(x, y, size * 0.55, 0, 7); c.fill();
    }
  }
  // the pile slides off as the sign tips
  if (tip > 0) for (let i = 0; i < 170; i++) {
    const b = exitOf(t, len, 0.62) * 0.62 - hash(i, 60) * 0.18;
    if (b <= 0) continue;
    const x0 = cx + gauss(i, 61) * sig * 1.6, x = x0 - (160 + 420 * hash(i, 64)) * b, y = top - H * 0.7 * hash(i, 65) - 160 * b + 0.5 * G * b * b;
    if (y > VH * 0.755) continue;
    c.globalAlpha = clamp((VH * 0.755 - y) / 90) * (1 - exitOf(t, len, 0.12)); c.fillStyle = G3[i % 3];
    c.beginPath(); c.arc(x, y, 3 + 4 * hash(i, 66), 0, 7); c.fill();
  }
  c.restore();
}

// ------------------------------------------------------------------ night: the frame goes dark, eyes open on a branch
function possum(c: Ctx, x: number, y: number, s: number, open: number, look: number, seed: number, t: number, hang = false) {
  c.save();
  c.translate(x, y);
  if (hang) c.rotate(Math.PI + Math.sin(t * 2.4) * 0.05);
  c.scale(s, s);
  const rim = "rgba(150,190,240,0.42)";
  c.lineWidth = 3; c.strokeStyle = rim; c.fillStyle = "#0E1729";
  if (!hang) { // the body and the curled tail
    c.beginPath(); c.ellipse(0, 62, 62, 58, 0, 0, 7); c.fill(); c.stroke();
    c.save(); c.lineWidth = 13; c.strokeStyle = "#0E1729"; c.beginPath(); c.moveTo(48, 104); c.bezierCurveTo(92, 150, 60, 210, 22, 186); c.stroke(); c.lineWidth = 2.5; c.strokeStyle = rim; c.stroke(); c.restore();
  } else { c.save(); c.lineWidth = 26; c.strokeStyle = "#0E1729"; c.beginPath(); c.moveTo(0, 30); c.lineTo(0, 900); c.stroke(); c.restore(); c.beginPath(); c.ellipse(0, 118, 74, 92, 0, 0, 7); c.fill(); c.stroke(); }
  for (const d of [-1, 1]) { // the ears
    c.save(); c.translate(d * 40, -40); c.rotate(d * 0.42 + Math.sin(t * 5 + seed) * 0.03); c.beginPath(); c.ellipse(0, -18, 21, 33, 0, 0, 7); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(0, -14, 10, 19, 0, 0, 7); c.fillStyle = "#4A3444"; c.fill(); c.restore(); c.fillStyle = "#0E1729";
  }
  c.beginPath(); c.moveTo(-54, -18); c.bezierCurveTo(-52, -62, 52, -62, 54, -18); c.bezierCurveTo(54, 22, 22, 50, 0, 54); c.bezierCurveTo(-22, 50, -54, 22, -54, -18); c.closePath(); c.fill(); c.stroke();
  const o = clamp(open);
  for (const d of [-1, 1]) {
    const ex = d * 25, ey = -9;
    if (o > 0.02) {
      const g = c.createRadialGradient(ex, ey, 0, ex, ey, 58); g.addColorStop(0, `rgba(255,196,84,${0.6 * o})`); g.addColorStop(1, "rgba(255,170,60,0)");
      c.fillStyle = g; c.fillRect(ex - 58, ey - 58, 116, 116);
      c.beginPath(); c.ellipse(ex, ey, 17, 17 * o, 0, 0, 7); c.fillStyle = "#FFD27A"; c.fill();
      c.save(); c.clip(); c.beginPath(); c.arc(ex + look * 6, ey + 1, 9.5, 0, 7); c.fillStyle = "#160B02"; c.fill(); c.beginPath(); c.arc(ex + look * 6 - 4, ey - 5, 3.4, 0, 7); c.fillStyle = "#FFF"; c.fill(); c.restore();
    }
  }
  c.beginPath(); c.ellipse(0, 34, 8.5, 6.5, 0, 0, 7); c.fillStyle = "#E58A94"; c.fill();
  c.restore();
}
function night(c: Ctx, m: MotionLayer, t: number, len: number) {
  const a = easeInOut(t / 0.42) * (1 - easeInOut(exitOf(t, len, 0.42))), H = VH * 0.775;
  if (a <= 0.003) return;
  c.save();
  c.globalAlpha = a;
  const g = c.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "rgba(6,11,24,0.96)"); g.addColorStop(0.7, "rgba(6,11,24,0.93)"); g.addColorStop(0.88, "rgba(6,11,24,0.6)"); g.addColorStop(1, "rgba(6,11,24,0)");
  c.fillStyle = g; c.fillRect(0, 0, VW, H);
  for (let i = 0; i < 64; i++) { c.globalAlpha = a * (0.25 + 0.6 * Math.abs(Math.sin(t * 2 + i))) ; c.fillStyle = "#DCE8FF"; c.beginPath(); c.arc(hash(i, 1) * VW, hash(i, 2) * VH * 0.4, 1.4 + 2.2 * hash(i, 3), 0, 7); c.fill(); }
  c.globalAlpha = a;
  // the moon comes up
  const my = lerp(520, 235, easeOut(t / 1.1)), mg = c.createRadialGradient(845, my, 20, 845, my, 330);
  mg.addColorStop(0, "rgba(190,215,255,0.5)"); mg.addColorStop(1, "rgba(120,160,230,0)");
  c.fillStyle = mg; c.fillRect(500, my - 340, 580, 680);
  c.fillStyle = "#EEF4FF"; c.beginPath(); c.arc(845, my, 74, 0, 7); c.fill();
  c.fillStyle = "rgba(140,165,205,0.45)"; for (const [dx, dy, r] of [[-24, -18, 15], [20, 8, 20], [-14, 30, 10]]) { c.beginPath(); c.arc(845 + dx, my + dy, r, 0, 7); c.fill(); }
  // the branch
  const by = (x: number) => VH * 0.405 + Math.sin(x * 0.0042 + 0.6) * 46 + (x - 540) * 0.05;
  c.beginPath(); c.moveTo(-20, by(-20) - 26); for (let x = -20; x <= 1100; x += 40) c.lineTo(x, by(x) - 24 + 12 * (x / 1080)); for (let x = 1100; x >= -20; x -= 40) c.lineTo(x, by(x) + 26 - 12 * (x / 1080)); c.closePath();
  c.fillStyle = "#0A1222"; c.fill(); c.strokeStyle = "rgba(150,190,240,0.32)"; c.lineWidth = 3; c.stroke();
  for (let i = 0; i < 20; i++) { const x = 40 + i * 54, up = i % 2 ? 1 : -1; c.save(); c.translate(x, by(x) + up * 22); c.rotate(up * 1.1 + Math.sin(t * 1.6 + i) * 0.08); c.beginPath(); c.ellipse(34, 0, 34, 11, 0, 0, 7); c.fillStyle = "#0C1729"; c.fill(); c.strokeStyle = "rgba(150,190,240,0.18)"; c.stroke(); c.restore(); }
  const blink = (o: number, k: number) => { const b = (t * 0.9 + k * 0.37) % 1; return b < 0.06 ? o * Math.abs(1 - b / 0.03) : o; };
  const spots: [number, number, number][] = [[250, 0.98, 0], [560, 0.86, 1], [820, 1.02, 2]];
  spots.forEach(([x, s, i]) => { const t0 = mark(m, i, 0.4 + i * 0.35), o = spring(t - t0, 20, 0.5); possum(c, x, by(x) - 118 * s, s * 1.12, blink(o, i), Math.sin(t * 2.2 + i * 2) * 0.9, i, t); });
  // the last one drops from the top, upside down, very close
  const t1 = mark(m, 3, 1.6), d = spring(t - t1, 11, 0.42);
  if (t > t1) possum(c, 540, lerp(-420, VH * 0.275, d), 2.7, blink(1.08, 7), Math.sin(t * 3) * 0.5, 9, t, true);
  c.restore();
  const out = exitOf(t, len, 0.4);
  if (m.text) cascade(c, m.text.toUpperCase(), 540, VH * 0.585, 56, 6, C.white, t, 0.55, out);
  if (m.sub) cascade(c, m.sub.toUpperCase(), 540, VH * 0.585 + 58, 34, 6, "#FFD27A", t, 0.7, out);
}

// ------------------------------------------------------------------ list: a page of his notebook, ticked by hand
function list(c: Ctx, m: MotionLayer, t: number, len: number) {
  const S = m.size, items = m.items ?? [], w = 700 * S, rowH = 112 * S, h = 150 * S + items.length * rowH;
  const cx = m.x * VW, cy = m.y * VH, k = spring(t, 15, 0.52), out = easeInBack(exitOf(t, len, 0.36));
  c.save();
  c.globalAlpha = clamp(t / 0.09);
  c.translate(cx - out * 1100, cy + (1 - k) * -90); c.rotate(-0.045 + (1 - k) * -0.32 - out * 0.4); c.scale(lerp(1.35, 1, k), lerp(1.35, 1, k));
  c.save(); shadow(c, "rgba(0,0,0,0.42)", 40, 22); rr(c, -w / 2, -h / 2, w, h, 10); c.fillStyle = C.paper; c.fill(); c.restore();
  c.save(); rr(c, -w / 2, -h / 2, w, h, 10); c.clip();
  c.strokeStyle = "rgba(80,130,190,0.28)"; c.lineWidth = 2.5; for (let y = -h / 2 + 132 * S; y < h / 2; y += rowH / 2) { c.beginPath(); c.moveTo(-w / 2, y); c.lineTo(w / 2, y); c.stroke(); }
  c.strokeStyle = "rgba(230,80,60,0.45)"; c.beginPath(); c.moveTo(-w / 2 + 128 * S, -h / 2); c.lineTo(-w / 2 + 128 * S, h / 2); c.stroke();
  c.restore();
  c.save(); c.translate(0, -h / 2 - 2); c.rotate(0.03); c.fillStyle = "rgba(255,107,18,0.88)"; c.fillRect(-105, -25, 210, 50); c.fillStyle = "rgba(255,255,255,0.18)"; c.fillRect(-105, -25, 210, 12); c.restore();
  const [ti, te] = parts(m.text);
  c.textAlign = "left"; c.textBaseline = "alphabetic";
  face(c, `700 ${72 * S}px "Caveat"`); c.fillStyle = "#14213A"; c.fillText(ti, -w / 2 + 150 * S, -h / 2 + 100 * S);
  const tw = c.measureText(ti).width; face(c, `700 ${46 * S}px "Caveat"`); c.fillStyle = "#D8560C"; c.fillText(te, -w / 2 + 150 * S + tw + 22 * S, -h / 2 + 100 * S);
  items.forEach((raw, i) => {
    const bad = raw.startsWith("!"), [a, b] = parts(bad ? raw.slice(1) : raw), y = -h / 2 + 150 * S + i * rowH + rowH * 0.66, x = -w / 2 + 156 * S;
    const w0 = easeOut((t - 0.12 - i * 0.09) / 0.3);
    c.save(); c.globalAlpha *= w0;
    face(c, `700 ${82 * S}px "Caveat"`); c.fillStyle = "#14213A"; c.fillText(a, x, y);
    // the second name stays on the paper, whatever the face
    const aw = c.measureText(a).width; face(c, `700 ${50 * S}px "Caveat"`); const room = w / 2 - 24 * S - (x + aw + 22 * S), nat = c.measureText(b).width, bw = Math.min(nat, Math.max(40, room));
    c.save(); c.translate(x + aw + 22 * S, y); c.scale(bw / Math.max(1, nat), 1); c.fillStyle = "#6A7892"; c.fillText(b, 0, 0); c.restore();
    c.strokeStyle = "#14213A"; c.lineWidth = 5 * S; c.lineJoin = c.lineCap = "round";
    const bx = -w / 2 + 42 * S, bY = y - 52 * S, q = 54 * S; c.beginPath(); c.moveTo(bx + 2, bY + 3); c.lineTo(bx + q, bY); c.lineTo(bx + q - 3, bY + q); c.lineTo(bx - 2, bY + q - 2); c.closePath(); c.stroke();
    c.restore();
    const p = seg(t, mark(m, i, 0.7 + i * 0.45), bad ? 0.42 : 0.24);
    if (p <= 0) return;
    const pen = (pts: V2[], f: number, col: string, lw: number) => {
      let L = 0; const d = pts.slice(1).map((q2, j) => Math.hypot(q2[0] - pts[j][0], q2[1] - pts[j][1])); const goal = d.reduce((s, v) => s + v, 0) * clamp(f);
      c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
      for (let j = 0; j < d.length; j++) { if (L + d[j] <= goal) { c.lineTo(pts[j + 1][0], pts[j + 1][1]); L += d[j]; } else { const g = (goal - L) / d[j]; c.lineTo(lerp(pts[j][0], pts[j + 1][0], g), lerp(pts[j][1], pts[j + 1][1], g)); break; } }
      c.strokeStyle = col; c.lineWidth = lw; c.lineJoin = c.lineCap = "round"; c.stroke();
    };
    if (!bad) pen([[bx + 4, bY + 22 * S], [bx + 22 * S, bY + 46 * S], [bx + 82 * S, bY - 30 * S]], easeOut(p), C.orange, 13 * S);
    else {
      const Z: V2[] = []; for (let j = 0; j <= 9; j++) Z.push([x - 14 + (aw + bw + 50 * S) * (j / 9), y - 24 * S + (j % 2 ? -17 : 17) * S]);
      pen([[bx, bY - 4], [bx + q, bY + q + 4]], p * 3, C.red, 11 * S); pen([[bx + q, bY - 4], [bx, bY + q + 4]], p * 3 - 1, C.red, 11 * S); pen(Z, p * 1.5 - 0.5, C.red, 9 * S);
    }
  });
  c.restore();
}

// ------------------------------------------------------------------ tape: two bands of hazard tape across the frame
function tape(c: Ctx, m: MotionLayer, t: number, len: number) {
  const words = (m.text ?? "DANGER").toUpperCase().split("/").map((s) => s.trim()), h = 118 * m.size;
  const bands = [{ y: m.y - 0.045, r: 0.09, d: -1, t0: 0.09 }, { y: m.y, r: -0.1, d: 1, t0: 0 }].sort((a, b) => b.t0 - a.t0);
  for (const b of bands) {
    const p = easeOutExpo((t - b.t0) / 0.34), q = easeIn(exitOf(t, len, 0.26));
    if (p <= 0) continue;
    c.save();
    c.translate(540, b.y * VH + noise(t * 0.35, b.d) * 3); c.rotate(b.r);
    const L = 1500, x0 = b.d > 0 ? -L / 2 : lerp(L / 2, -L / 2, p), x1 = b.d > 0 ? lerp(-L / 2, L / 2, p) : L / 2;
    const c0 = b.d > 0 ? lerp(x0, L / 2, q) : x0, c1 = b.d > 0 ? x1 : lerp(x1, -L / 2, q);
    if (c1 - c0 < 2) { c.restore(); continue; }
    c.save(); shadow(c, "rgba(0,0,0,0.5)", 26, 14); c.fillStyle = C.yellow; c.fillRect(c0, -h / 2, c1 - c0, h); c.restore();
    c.beginPath(); c.rect(c0, -h / 2, c1 - c0, h); c.clip();
    c.fillStyle = C.ink;
    const s = h * 0.19, off = ((t * 250 * b.d) % (s * 2.2)); // the slanted stripes along both edges
    for (let x = -L / 2 - 80 + off; x < L / 2 + 80; x += s * 2.2) for (const yy of [-h / 2, h / 2 - s]) { c.beginPath(); c.moveTo(x, yy + s); c.lineTo(x + s, yy + s); c.lineTo(x + s * 2, yy); c.lineTo(x + s, yy); c.closePath(); c.fill(); }
    font(c, h * 0.5, 900, 125, true); c.textBaseline = "alphabetic"; c.textAlign = "left";
    const unit = words.reduce((a, k) => a + c.measureText(k).width + h * 1.25, 0);
    let x = -L / 2 - unit + (((t * 250 * b.d) % unit) + unit) % unit;
    for (let i = 0; x < L / 2 + 50; i++) {
      const k = words[i % words.length]; c.fillStyle = C.ink; c.fillText(k, x, h * 0.18); x += c.measureText(k).width + h * 0.62;
      c.save(); c.translate(x, h * 0.04); tri(c, h * 0.52, 7); c.fill(); c.fillStyle = C.yellow; c.fillRect(-3.5, -h * 0.14, 7, h * 0.17); c.beginPath(); c.arc(0, h * 0.1, 4.5, 0, 7); c.fill(); c.restore();
      x += h * 0.63;
    }
    const g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, "rgba(255,255,255,0.28)"); g.addColorStop(0.45, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(0,0,0,0.16)");
    c.fillStyle = g; c.fillRect(-L / 2, -h / 2, L, h);
    c.restore();
  }
}

// ------------------------------------------------------------------ wall: a hiker climbs a wall of a mountain, the metres count with him
function hiker(c: Ctx, x: number, y: number, s: number, phase: number, lean: number) {
  c.save();
  c.translate(x, y); c.rotate(lean); c.scale(s / 100, s / 100);
  c.lineCap = c.lineJoin = "round";
  shadow(c, "rgba(0,0,0,0.5)", 10, 4);
  const sw = Math.sin(phase), leg = (a: number, col: string) => { const kx = Math.sin(a) * 24, ky = -26; c.strokeStyle = col; c.lineWidth = 12; c.beginPath(); c.moveTo(0, -50); c.lineTo(kx + 5, ky); c.lineTo(Math.sin(a) * 34 - (a < 0 ? 9 : 0), -Math.max(0, a) * 9); c.stroke(); };
  leg(-sw * 0.75, "#B9C6DC"); leg(sw * 0.75, C.white);
  c.strokeStyle = C.white; c.lineWidth = 19; c.beginPath(); c.moveTo(0, -52); c.lineTo(9, -92); c.stroke();
  c.fillStyle = C.orange; rr(c, -32, -104, 30, 50, 9); c.fill();
  c.fillStyle = C.rust; c.fillRect(-32, -78, 30, 6);
  const px = 36 + sw * 13; c.strokeStyle = C.white; c.lineWidth = 9; c.beginPath(); c.moveTo(9, -86); c.lineTo(px - 6, -64); c.stroke();
  c.lineWidth = 4; c.strokeStyle = "#D9E2F0"; c.beginPath(); c.moveTo(px - 4, -72); c.lineTo(px + 11, 2); c.stroke();
  c.fillStyle = C.white; c.beginPath(); c.arc(14, -112, 14, 0, 7); c.fill();
  c.fillStyle = "#5C93B4"; c.beginPath(); c.arc(14, -115, 15, Math.PI, 0); c.fill(); c.fillRect(20, -119, 21, 6);
  c.restore();
}
/** a smooth line through points (Catmull-Rom), n samples a stretch */
function smooth(p: V2[], n = 14): V2[] {
  const out: V2[] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], d = p[i + 1], e = p[Math.min(p.length - 1, i + 2)];
    for (let k = 0; k < n; k++) { const t = k / n, t2 = t * t, t3 = t2 * t; const f = (j: 0 | 1) => 0.5 * (2 * b[j] + (d[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * t2 + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * t3); out.push([f(0), f(1)]); }
  }
  out.push(p[p.length - 1]);
  return out;
}
function wall(c: Ctx, m: MotionLayer, t: number, len: number) {
  const top = m.y * VH, h = 470 * m.size, S = m.size;
  const line = smooth([[-40, 1], [190, 0.99], [370, 0.97], [520, 0.92], [622, 0.8], [680, 0.63], [734, 0.46], [800, 0.33], [874, 0.27], [980, 0.24], [1120, 0.22]].map(([x, y]) => [x, top + y * h] as V2));
  const enter = easeOutExpo(t / 0.6), out = easeIn(exitOf(t, len, 0.4)), dy = (1 - enter) * 420 + out * 420;
  const cum = [0]; for (let i = 1; i < line.length; i++) cum.push(cum[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const L = cum[cum.length - 1], a0 = mark(m, 0, 0.5), a1 = mark(m, 1, len - 1);
  const walk = clamp((t - a0) / (a1 - a0)), goal = L * lerp(0.17, 0.81, walk < 1 ? 0.55 * walk + 0.45 * easeInOut(walk) : 1);
  let k = 1; while (k < line.length - 1 && cum[k] < goal) k++;
  const f = (goal - cum[k - 1]) / (cum[k] - cum[k - 1]), P: V2 = [lerp(line[k - 1][0], line[k][0], f), lerp(line[k - 1][1], line[k][1], f)];
  const alt = clamp((line[0][1] - P[1] - 0.04 * h) / (0.69 * h));
  c.save();
  c.globalAlpha = clamp(t / 0.15) * (1 - out);
  c.translate(0, dy);
  // the mountain: its face, then its strata (the ridge line repeated down, fading)
  c.beginPath(); c.moveTo(-40, top + h + 260); line.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(1120, top + h + 260); c.closePath();
  const g = c.createLinearGradient(0, top, 0, top + h + 240); g.addColorStop(0, "rgba(16,27,49,0.96)"); g.addColorStop(0.62, "rgba(16,27,49,0.8)"); g.addColorStop(1, "rgba(16,27,49,0)");
  c.fillStyle = g; c.fill();
  c.save(); c.clip();
  for (let i = 1; i < 15; i++) { c.beginPath(); line.forEach(([x, y], j) => { const yy = y + i * 25 + Math.sin(x * 0.02 + i * 1.7) * 4; if (j) c.lineTo(x, yy); else c.moveTo(x, yy); }); c.strokeStyle = `rgba(92,214,230,${0.3 * (1 - i / 15)})`; c.lineWidth = 2.5; c.stroke(); }
  c.restore();
  c.lineJoin = c.lineCap = "round";
  c.beginPath(); line.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.strokeStyle = "rgba(255,255,255,0.5)"; c.lineWidth = 5; c.stroke();
  c.beginPath(); c.moveTo(line[0][0], line[0][1]); for (let i = 1; i < k; i++) c.lineTo(line[i][0], line[i][1]); c.lineTo(P[0], P[1]);
  shadow(c, "rgba(255,107,18,0.9)", 24); c.strokeStyle = C.orange; c.lineWidth = 11; c.stroke(); flat(c);
  const slope = Math.atan2(line[k][1] - line[k - 1][1], line[k][0] - line[k - 1][0]);
  hiker(c, P[0], P[1] - 5, 104 * S, walk < 1 ? (t - a0) * 13 : 1.2, slope * 0.38);
  // sweat, on the steep part
  if (slope < -0.7) for (let i = 0; i < 5; i++) { const a = (t * 1.7 + i / 5) % 1; c.globalAlpha = (1 - a) * (1 - out); c.fillStyle = C.teal; c.beginPath(); c.ellipse(P[0] - 34 - a * 60, P[1] - 118 - a * 46 + a * a * 110, 5, 8, 0.6, 0, 7); c.fill(); }
  c.globalAlpha = clamp(t / 0.15) * (1 - out);
  const fl = spring(t - a1, 14, 0.4);
  if (fl > 0) { const [fx, fy] = line[Math.round(line.length * 0.86)]; c.save(); c.translate(fx, fy); c.scale(fl, fl); c.strokeStyle = C.white; c.lineWidth = 7; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -92); c.stroke(); c.translate(0, -92); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(34, -14 + Math.sin(t * 9) * 8, 74, 22); c.lineTo(0, 46); c.closePath(); c.fillStyle = C.orange; c.fill(); c.restore(); }
  c.restore();
  // the metres
  const nIn = spring(t - 0.2, 14, 0.5), n = Math.round((m.to ?? 400) * alt);
  c.save();
  c.globalAlpha = clamp((t - 0.2) / 0.1) * (1 - out);
  c.translate(64, top + 150 * S); c.scale(lerp(0.6, 1, nIn), lerp(0.6, 1, nIn));
  c.textAlign = "left"; c.textBaseline = "alphabetic";
  const px = 160 * S; font(c, px, 900, 118, true);
  const str = `+${n}`; block(c, str, 0, 0, px, 18 * S);
  const nw = c.measureText(str).width; font(c, px * 0.36, 900, 125, true); block(c, "M", nw + 20 * S, 0, px * 0.36, 9 * S);
  c.restore();
  if (m.text) { font(c, 44 * S, 900, 125, true); c.save(); c.globalAlpha = easeOut((t - 0.4) / 0.3) * (1 - out); c.textAlign = "left"; c.textBaseline = "alphabetic"; shadow(c, "rgba(0,0,0,0.6)", 14, 3); c.fillStyle = C.white; c.fillText(m.text.toUpperCase(), 68, top + 222 * S); const w = c.measureText(m.text.toUpperCase()).width; c.fillStyle = C.teal; font(c, 34 * S, 800, 125); c.fillText((m.sub ?? "").toUpperCase(), 68 + w + 20, top + 222 * S); c.restore(); }
}

// ------------------------------------------------------------------ relief: a model of the map, cut like wood, turning; the day stands on it
interface Tex { water: CanvasImageSource; side: CanvasImageSource; top: CanvasImageSource }
const texOf = new WeakMap<object, Tex>();
const TS = 1200;
/** the model's textures, seen from above: the water (with its halo along the coast and its names), the land's cut edge, the land's top */
function textures(m: MotionLayer, x: (lng: number) => number, y: (lat: number) => number): Tex | null {
  const land = m.land;
  if (!land) return null;
  const known = texOf.get(land);
  if (known) return known;
  const path = new Path2D();
  for (const r of land) { r.forEach(([a, b], i) => (i ? path.lineTo(x(a), y(b)) : path.moveTo(x(a), y(b)))); path.closePath(); }
  const layer = (draw: (c: Ctx) => void) => { const cv = canvas(TS, TS), c = cv.getContext("2d") as Ctx; c.beginPath(); c.arc(TS / 2, TS / 2, TS / 2 - 2, 0, 7); c.clip(); draw(c); return cv as CanvasImageSource; };
  const water = layer((c) => {
    const g = c.createRadialGradient(TS * 0.4, TS * 0.35, 40, TS / 2, TS / 2, TS * 0.6); g.addColorStop(0, "#1C93A6"); g.addColorStop(1, "#0B4A66"); c.fillStyle = g; c.fillRect(0, 0, TS, TS);
    c.lineJoin = "round"; for (const [w, a] of [[74, 0.1], [48, 0.13], [26, 0.18], [12, 0.3]]) { c.strokeStyle = `rgba(140,236,244,${a})`; c.lineWidth = w; c.stroke(path); }
      });
  const side = layer((c) => { c.fillStyle = "#31486F"; c.fill(path, "evenodd"); });
  const top = layer((c) => {
    c.save(); c.clip(path, "evenodd");
    const g = c.createLinearGradient(0, 0, TS, TS); g.addColorStop(0, "#2B436F"); g.addColorStop(1, "#182745"); c.fillStyle = g; c.fillRect(0, 0, TS, TS);
    for (let i = 0; i < 5200; i++) { const a = hash(i, 1) * TS, b = hash(i, 2) * TS; c.fillStyle = hash(i, 3) > 0.5 ? "rgba(150,190,240,0.13)" : "rgba(4,9,20,0.2)"; c.beginPath(); c.arc(a, b, 1.6 + 2.4 * hash(i, 4), 0, 7); c.fill(); }
    c.restore(); c.strokeStyle = "#A9C6F2"; c.lineWidth = 3.4; c.stroke(path);
    // the names of the waters, written over everything as on a chart
    c.textAlign = "center"; c.textBaseline = "middle"; c.lineJoin = "round";
    for (const p of m.pins ?? []) if (p.tone === "water") { c.save(); c.translate(x(p.at[0]), y(p.at[1])); c.rotate(p.rot ?? 0); face(c, 'italic 400 66px "Instrument Serif"'); const s = [...p.text].join("\u200a"); c.strokeStyle = "rgba(8,40,58,0.75)"; c.lineWidth = 9; c.strokeText(s, 0, 0); c.fillStyle = "#EAFDFF"; c.fillText(s, 0, 0); c.restore(); }
  });
  const tex = { water, side, top };
  texOf.set(land, tex);
  return tex;
}
function relief(c: Ctx, m: MotionLayer, t: number, len: number) {
  const [lng0, lat0, Rkm] = m.data ?? [];
  if (lng0 === undefined || lat0 === undefined || !Rkm) return;
  const K = Math.cos((lat0 * Math.PI) / 180) * 111.32, S = m.size, R = 500 * S;
  const kmx = (lng: number) => (lng - lng0) * K, kmy = (lat: number) => -(lat - lat0) * 110.57;
  const tex = textures(m, (l) => (kmx(l) / Rkm / 2 + 0.5) * TS, (l) => (kmy(l) / Rkm / 2 + 0.5) * TS);
  if (!tex) return;
  const p0 = spring(t, 9, 0.62), out = easeInOut(exitOf(t, len, 0.5));
  const cx = m.x * VW, cy = m.y * VH + (1 - p0) * 560 - out * 260;
  const sq = 0.54, up = 0.84, yaw = (m.from ?? -0.3) + 0.44 * (t / len) - (1 - easeOut(t / 0.9)) * 1.9 + out * 1.6, k0 = Math.max(0.01, lerp(0.35, 1, p0) * (1 - out));
  const cs = Math.cos(yaw), sn = Math.sin(yaw);
  c.save();
  c.globalAlpha = clamp(t / 0.12) * (1 - clamp(out * 1.6 - 0.6));
  c.translate(cx, cy); c.scale(k0, k0);
  // its shadow in the air, its base (a thick disc), the water
  c.save(); shadow(c, "rgba(0,0,0,0.55)", 60, 40); c.fillStyle = "#081a2b"; c.beginPath(); c.ellipse(0, 52, R, R * sq, 0, 0, 7); c.fill(); c.restore();
  const bg = c.createLinearGradient(-R, 0, R, 0); bg.addColorStop(0, "#0A2C40"); bg.addColorStop(0.35, "#1B6177"); bg.addColorStop(1, "#071C2C");
  c.fillStyle = bg; c.beginPath(); c.ellipse(0, 52, R, R * sq, 0, 0, Math.PI); c.lineTo(-R, 0); c.ellipse(0, 0, R, R * sq, 0, Math.PI, 0, true); c.closePath(); c.fill();
  const lay = (img: CanvasImageSource, dy: number) => { c.save(); c.translate(0, dy); c.scale(1, sq); c.rotate(yaw); c.drawImage(img, -R, -R, 2 * R, 2 * R); c.restore(); };
  lay(tex.water, 0);
  // light moving on the water
  c.save(); c.beginPath(); c.ellipse(0, 0, R, R * sq, 0, 0, 7); c.clip(); c.globalAlpha *= 0.5; const lx = Math.sin(t * 0.9) * R * 0.5, lg = c.createRadialGradient(lx, -R * 0.1, 0, lx, -R * 0.1, R * 0.6); lg.addColorStop(0, "rgba(190,250,255,0.4)"); lg.addColorStop(1, "rgba(190,250,255,0)"); c.fillStyle = lg; c.fillRect(-R, -R * sq, 2 * R, 2 * R * sq); c.restore();
  const TH = 22; for (let h = 0; h < TH; h += 3) lay(tex.side, -h);
  lay(tex.top, -TH);
  c.save(); c.strokeStyle = "rgba(220,240,255,0.5)"; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, R, R * sq, 0, 0, 7); c.stroke(); c.restore();
  const at = (lng: number, lat: number, h = 0): V2 => { const a = (kmx(lng) / Rkm) * R, b = (kmy(lat) / Rkm) * R; return [a * cs - b * sn, (a * sn + b * cs) * sq - TH - h * up]; };
  // the day: a curtain standing on the trail, as high as the path (the site's own profile), growing with the voice
  const path = m.path ?? [], elev = m.elev ?? [], g0 = mark(m, 0, 0.7), g1 = mark(m, 1, len - 1.1), p = easeInOut((t - g0) / Math.max(0.2, g1 - g0));
  const hMax = Math.max(1, ...elev), eAt = (f: number) => { const i = f * (elev.length - 1), j = Math.floor(i); return elev.length ? lerp(elev[j], elev[Math.min(elev.length - 1, j + 1)], i - j) : 0; };
  let head: V2 | null = null, headE = 0;
  if (path.length > 1) {
    const n = path.length, g = path.map(([a, b]) => at(a, b)), hh = path.map((_, i) => (eAt(i / (n - 1)) / hMax) * 150 * S * up);
    c.lineJoin = c.lineCap = "round";
    c.save(); c.strokeStyle = "rgba(255,255,255,0.75)"; c.lineWidth = 4; c.setLineDash([3, 11]); c.beginPath(); g.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.stroke(); c.restore();
    const last = p * (n - 1), q: number[] = []; for (let i = 0; i < Math.floor(last); i++) q.push(i);
    q.sort((a, b) => g[a][1] - g[b][1]);
    for (const i of q) {
      const [ax, ay] = g[i], [bx, by] = g[i + 1], l = Math.abs(bx - ax) / (Math.hypot(bx - ax, by - ay) + 1e-6);
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx + 0.6, by); c.lineTo(bx + 0.6, by - hh[i + 1]); c.lineTo(ax, ay - hh[i]); c.closePath();
      c.fillStyle = mix(C.rust, C.orange, 0.15 + 0.85 * l); c.globalAlpha = 0.93 * (1 - out); c.fill();
    }
    c.globalAlpha = 1 - out;
    if (last > 0) {
      c.save(); c.beginPath(); for (let i = 0; i <= Math.floor(last); i++) { const y = g[i][1] - hh[i]; if (i) c.lineTo(g[i][0], y); else c.moveTo(g[i][0], y); }
      shadow(c, "rgba(255,150,60,0.9)", 16); c.strokeStyle = "#FFE0C4"; c.lineWidth = 6; c.stroke(); c.restore();
      const j = Math.min(n - 1, Math.round(last)); head = [g[j][0], g[j][1] - hh[j]]; headE = eAt(p);
      if (p < 1) { const pg = (t * 2) % 1; c.save(); c.strokeStyle = C.white; c.globalAlpha *= 1 - pg; c.lineWidth = 4; c.beginPath(); c.arc(head[0], head[1], 14 + 34 * pg, 0, 7); c.stroke(); c.restore(); c.fillStyle = C.white; shadow(c, "rgba(255,255,255,0.9)", 20); c.beginPath(); c.arc(head[0], head[1], 13, 0, 7); c.fill(); flat(c); }
    }
  }
  // a dashed look from one pin to another ("we see Picton from here")
  const pins = (m.pins ?? []).filter((q) => q.tone !== "water");
  if (m.full && pins.length > 1) {
    const [a, b] = [at(...(pins[0].at as V2), 40), at(...(pins[1].at as V2), 40)], q = easeInOut((t - mark(m, 2, 1.2)) / 0.6);
    if (q > 0) { const mx = (a[0] + b[0]) / 2, my = Math.min(a[1], b[1]) - 150, pt = (s: number): V2 => [(1 - s) ** 2 * a[0] + 2 * s * (1 - s) * mx + s * s * b[0], (1 - s) ** 2 * a[1] + 2 * s * (1 - s) * my + s * s * b[1]]; c.save(); c.lineCap = "round"; for (let i = 0; i < 26 * q; i++) { const [x, y] = pt(i / 26), w = 0.5 + 0.5 * Math.sin(i * 0.9 - t * 9); c.fillStyle = mix("#FFFFFF", C.teal, w); c.beginPath(); c.arc(x, y, 5 + 2.5 * w, 0, 7); c.fill(); } c.restore(); }
  }
  // the pins: a stick, a ball, a name facing us
  pins.map((q) => ({ q, g: at(q.at[0], q.at[1]) })).sort((a, b) => a.g[1] - b.g[1]).forEach(({ q, g }) => pin(c, q, g, t, out));
  c.restore();
  // the title above, the figures below
  const ex = exitOf(t, len, 0.4);
  if (m.text) cascade(c, m.text.toUpperCase(), cx, m.y * VH - R * sq - 200 * S, 46 * S, 8, C.white, t, 0.35, ex);
  if (m.km !== undefined) {
    const y = m.y * VH + R * sq + 218 * S, a = easeOut((t - g0) / 0.3) * (1 - easeIn(ex));
    const cells: [string, string, string][] = [[(m.km * p).toFixed(1).replace(".", ","), "KM", C.orange2], [`${Math.round(headE)}`, "M ALT.", C.white]];
    c.save(); c.globalAlpha = a; plate(c, 72, y - 128 * S, VW - 144, 172 * S, 34, 0.9); c.textBaseline = "alphabetic"; c.textAlign = "left";
    cells.forEach(([v, un, col], i) => { const px = 112 * S; font(c, px, 900, 118, true); const x = i ? 552 : 118; block(c, v, x, y, px, 13 * S, col, col === C.white ? "#D3DEF2" : C.orange, C.deep, C.ink); const w = c.measureText(v.replace(/\d/g, "0")).width; font(c, 34 * S, 900, 125); shadow(c, "rgba(0,0,0,0.6)", 12, 2); c.fillStyle = C.white; c.fillText(un, x + w + 16, y); flat(c); });
    c.restore();
  }
}
function pin(c: Ctx, q: MotionPin, g: V2, t: number, out: number) {
  const t0 = q.t ?? 0.8, p = spring(t - t0, 15, 0.42) * (1 - out);
  if (p <= 0.01) return;
  const h = (q.h ?? 120) * p, col = q.tone === "glacier" ? C.teal : C.orange;
  c.save(); c.translate(g[0], g[1]);
  const w = t - t0; if (w > 0.05 && w < 0.8) { c.save(); c.globalAlpha *= 1 - w / 0.8; c.strokeStyle = col; c.lineWidth = 5; c.beginPath(); c.ellipse(0, 0, 70 * easeOut(w / 0.8), 38 * easeOut(w / 0.8), 0, 0, 7); c.stroke(); c.restore(); }
  c.fillStyle = "rgba(0,0,0,0.4)"; c.beginPath(); c.ellipse(3, 2, 11, 6, 0, 0, 7); c.fill();
  c.strokeStyle = C.white; c.lineWidth = 5; c.lineCap = "round"; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -h); c.stroke();
  font(c, 34, 900, 125, true); const [a, b] = parts(q.text), wa = c.measureText(a).width; font(c, 24, 800, 125); const wb = b ? c.measureText(b).width : 0, W = Math.max(wa, wb) + 46, H = b ? 84 : 58, k = easeOut((t - t0 - 0.1) / 0.25);
  const side = q.side ?? 0, X = side * (W / 2 + 6) - W / 2;
  c.translate(0, -h); c.scale(k, k); shadow(c, "rgba(0,0,0,0.45)", 20, 9);
  rr(c, X, -H, W, H, 14); c.fillStyle = col; c.fill(); flat(c); c.beginPath(); c.moveTo(-10, -2); c.lineTo(10, -2); c.lineTo(0, 12); c.closePath(); c.fill();
  c.fillStyle = q.tone === "glacier" ? C.ink : C.white; c.textAlign = "center"; c.textBaseline = "alphabetic"; font(c, 34, 900, 125, true); c.fillText(a, X + W / 2, -H + 40); if (b) { font(c, 24, 800, 125); c.fillText(b, X + W / 2, -H + 70); }
  c.restore();
}

// ------------------------------------------------------------------ loupe: a lens on the water, its colour lifted onto a swatch
function loupe(c: Ctx, m: MotionLayer, t: number, len: number) {
  const [ax = 0.6, ay = 0.64] = m.at ?? [], S = m.size, X = ax * VW, Y = ay * VH, col = m.items?.[0] ?? "#4F9DA3";
  const p = spring(t, 9, 0.62), out = easeIn(exitOf(t, len, 0.36)), R = 128 * S, x = lerp(1300, X, p) + Math.sin(t * 1.7) * 10 + out * 700, y = lerp(Y + 260, Y, p) + Math.cos(t * 1.3) * 8;
  c.save();
  // the picture under the lens, three times bigger
  c.save(); c.beginPath(); c.arc(x, y, R, 0, 7); c.clip();
  const z = 2.6, sr = R / z; try { c.imageSmoothingEnabled = true; c.drawImage(c.canvas as CanvasImageSource, (x - sr) * U, (y - sr) * U, sr * 2 * U, sr * 2 * U, x - R, y - R, 2 * R, 2 * R); } catch (_) { /* (a canvas that can't be read back) */ }
  const g = c.createRadialGradient(x - R * 0.4, y - R * 0.5, 0, x, y, R); g.addColorStop(0, "rgba(255,255,255,0.35)"); g.addColorStop(0.4, "rgba(255,255,255,0)"); g.addColorStop(1, "rgba(5,20,30,0.32)"); c.fillStyle = g; c.fillRect(x - R, y - R, 2 * R, 2 * R); c.restore();
  c.strokeStyle = C.white; c.lineWidth = 15 * S; shadow(c, "rgba(0,0,0,0.5)", 30, 14); c.beginPath(); c.arc(x, y, R, 0, 7); c.stroke();
  c.save(); c.translate(x, y); c.rotate(0.72); c.fillStyle = C.orange; rr(c, R + 8, -19 * S, 150 * S, 38 * S, 18 * S); c.fill(); flat(c); c.fillStyle = "rgba(255,255,255,0.3)"; rr(c, R + 16, -13 * S, 134 * S, 9 * S, 5); c.fill(); c.restore(); flat(c);
  c.strokeStyle = C.white; c.lineWidth = 4; c.beginPath(); c.moveTo(x - 20, y); c.lineTo(x + 20, y); c.moveTo(x, y - 20); c.lineTo(x, y + 20); c.stroke();
  // the colour travels up to the card
  const t1 = mark(m, 0, 0.75), cx = m.x * VW, cy = m.y * VH, w = 600 * S, h = 390 * S, fly = easeInOut((t - t1) / 0.42);
  if (t > t1) {
    if (fly < 1) { const a = fly, qx = lerp(x, cx, a), qy = lerp(y, cy, a) - Math.sin(a * Math.PI) * 120; c.fillStyle = col; shadow(c, "rgba(0,0,0,0.4)", 20, 8); c.beginPath(); c.arc(qx, qy, 30 + 26 * Math.sin(a * Math.PI), 0, 7); c.fill(); flat(c); }
    const k = spring(t - t1 - 0.36, 14, 0.5);
    if (k > 0) {
      c.save(); c.translate(cx, cy - out * 700); c.rotate(-0.04 + (1 - k) * 0.3 - out * 0.2); c.scale(k, k);
      shadow(c, "rgba(0,0,0,0.45)", 44, 24); rr(c, -w / 2, -h / 2, w, h, 16); c.fillStyle = "#FBFBF8"; c.fill(); flat(c);
      const fill = easeOut((t - t1 - 0.42) / 0.4), ch = h - 142 * S; c.save(); rr(c, -w / 2 + 18, -h / 2 + 18, w - 36, ch - 18, 8); c.clip(); c.fillStyle = "#E9ECEA"; c.fillRect(-w / 2, -h / 2, w, h); c.fillStyle = col; c.beginPath(); c.arc(0, -40, fill * w * 0.75, 0, 7); c.fill();
      c.strokeStyle = "rgba(255,255,255,0.22)"; c.lineWidth = 6; for (let i = 0; i < 7; i++) { c.beginPath(); for (let q = -w / 2; q <= w / 2; q += 16) { const yy = -h / 2 + 40 + i * 36 + Math.sin(q * 0.02 + t * 2.2 + i) * 8; if (q === -w / 2) c.moveTo(q, yy); else c.lineTo(q, yy); } c.globalAlpha = fill; c.stroke(); } c.restore();
      c.textAlign = "left"; c.textBaseline = "alphabetic"; const fit = (s: string, px: number, wd: number) => { font(c, px, wd, 118); const q = c.measureText(s).width; if (q > w - 48) font(c, px * (w - 48) / q, wd, 118); };
      c.fillStyle = C.ink; fit((m.text ?? "").toUpperCase(), 42 * S, 900); c.fillText((m.text ?? "").toUpperCase(), -w / 2 + 24, h / 2 - 74 * S);
      c.fillStyle = "#5A6880"; fit((m.sub ?? "").toUpperCase(), 27 * S, 800); c.fillText((m.sub ?? "").toUpperCase(), -w / 2 + 24, h / 2 - 30 * S);
      c.restore();
    }
  }
  c.restore();
}

// ------------------------------------------------------------------ fuse: energy fills a glass fuse, too much of it, and it blows
function fuse(c: Ctx, m: MotionLayer, t: number, len: number) {
  const S = m.size, cx = m.x * VW, cy = m.y * VH, w = 900 * S, h = 128 * S, t1 = mark(m, 0, 1.2), snap = mark(m, 1, 2.6), k = spring(t, 13, 0.55), out = easeIn(exitOf(t, len, 0.24)), a = t - snap;
  const e = t < t1 ? easeInOut((t - 0.25) / (t1 - 0.25)) : 1 + 0.6 * easeIn((t - t1) / (snap - t1)), hot = clamp((e - 0.9) / 0.6), amp = a < 0 ? hot * 9 : 26 * Math.exp(-7 * a);
  const jx = noise(t, 1) * amp, jy = noise(t, 2) * amp, [wt, we] = parts(m.items?.[0] ?? "PLOMB PÉTÉ|FUSE BLOWN");
  c.save();
  c.globalAlpha = clamp(t / 0.1) * (1 - out);
  c.translate(cx + jx, cy + jy + (1 - k) * -260); c.rotate(jx * 0.0011);
  // the glow of it
  if (a < 0 && e > 0.02) { const g = c.createRadialGradient(0, 0, 30, 0, 0, w * 0.62); g.addColorStop(0, `rgba(255,140,40,${0.16 + 0.42 * hot})`); g.addColorStop(1, "rgba(255,120,20,0)"); c.fillStyle = g; c.fillRect(-w * 0.62, -w * 0.62, w * 1.24, w * 1.24); }
  const iw = w - 210 * S, ix = -iw / 2;
  c.save(); shadow(c, "rgba(0,0,0,0.45)", 34, 16); rr(c, ix - 22, -h / 2, iw + 44, h, h * 0.3); c.fillStyle = "rgba(14,24,44,0.74)"; c.fill(); c.restore();
  c.save(); rr(c, ix - 22, -h / 2, iw + 44, h, h * 0.3); c.clip();
  if (a < 0) { const fw = iw * clamp(e), g = c.createLinearGradient(ix, 0, ix + iw, 0); g.addColorStop(0, C.orange); g.addColorStop(0.7, mix(C.orange2, "#FFFFFF", hot)); g.addColorStop(1, mix("#FFD9A0", "#FFFFFF", hot)); c.fillStyle = g; c.globalAlpha *= 0.86; c.fillRect(ix - 22, -h / 2, fw + 22, h); c.globalAlpha /= 0.86; for (let i = 0; i < 26; i++) { const f = (hash(i, 3) + t * (0.4 + hash(i, 4))) % 1; if (f * iw > fw) continue; c.fillStyle = "rgba(255,255,255,0.6)"; c.beginPath(); c.arc(ix + f * iw, (hash(i, 5) - 0.5) * h * 0.8, 2 + 5 * hash(i, 6), 0, 7); c.fill(); } }
  else { const g = c.createRadialGradient(0, 0, 0, 0, 0, iw * 0.45); g.addColorStop(0, "rgba(10,8,8,0.92)"); g.addColorStop(1, "rgba(40,30,30,0.35)"); c.fillStyle = g; c.fillRect(ix - 22, -h / 2, iw + 44, h); }
  // the wire: a wave, straight, then broken in two curls
  c.lineCap = "round"; c.lineWidth = 9 * S; c.strokeStyle = a < 0 ? mix("#8FA3C4", "#FFFFFF", hot) : "#7F8AA0"; if (a < 0 && hot > 0) shadow(c, "rgba(255,220,150,1)", 30 * hot);
  const wave = (x0: number, x1: number, curl: number) => { c.beginPath(); for (let i = 0; i <= 50; i++) { const f = i / 50, x = lerp(x0, x1, f), y = Math.sin(f * 12 + t * (4 + 30 * hot)) * (10 + 10 * hot) * (1 - curl * 0.5) + curl * Math.pow(f, 3) * 40; if (i) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); };
  if (a < 0) wave(ix - 10, ix + iw + 10, 0); else { const q = easeOut(a / 0.2); wave(ix - 10, lerp(0, -iw * 0.27, q), q); wave(ix + iw + 10, lerp(0, iw * 0.27, q), -q); }
  flat(c); const gl = c.createLinearGradient(0, -h / 2, 0, h / 2); gl.addColorStop(0, "rgba(255,255,255,0.5)"); gl.addColorStop(0.28, "rgba(255,255,255,0.06)"); gl.addColorStop(0.8, "rgba(255,255,255,0)"); gl.addColorStop(1, "rgba(255,255,255,0.2)"); c.fillStyle = gl; c.fillRect(ix - 22, -h / 2, iw + 44, h);
  if (a >= 0) { c.strokeStyle = "rgba(255,255,255,0.8)"; c.lineWidth = 3.5; for (let i = 0; i < 9; i++) { const an = (i / 9) * 6.28 + hash(i, 1), r = 60 + 190 * hash(i, 2); c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(an) * r * 0.5 + 12, Math.sin(an) * r * 0.3); c.lineTo(Math.cos(an + 0.2) * r, Math.sin(an) * r * 0.7); c.stroke(); } }
  c.restore();
  for (const d of [-1, 1]) { const g = c.createLinearGradient(0, -h * 0.6, 0, h * 0.6); g.addColorStop(0, "#F3F6FB"); g.addColorStop(0.3, "#AEB9CB"); g.addColorStop(0.55, "#E6ECF5"); g.addColorStop(1, "#5D6980"); c.save(); shadow(c, "rgba(0,0,0,0.4)", 18, 9); rr(c, d < 0 ? -w / 2 : w / 2 - 118 * S, -h * 0.59, 118 * S, h * 1.18, 14); c.fillStyle = g; c.fill(); flat(c); c.fillStyle = "rgba(20,30,50,0.25)"; for (let i = 1; i < 4; i++) c.fillRect((d < 0 ? -w / 2 : w / 2 - 118 * S) + i * 28 * S, -h * 0.59, 5, h * 1.18); c.restore(); }
  c.restore();
  // its label and its figure, until it blows
  const la = easeOut((t - 0.2) / 0.3) * (a < 0 ? 1 : 0);
  if (la > 0) { c.save(); c.globalAlpha = la; plate(c, cx - w / 2 - 22, cy + h * 0.78, w + 44, 104 * S, 26, 0.92); c.translate(0, h * 1.64 + 66 * S); c.textBaseline = "alphabetic"; c.textAlign = "left"; font(c, 46 * S, 900, 125, true); c.fillStyle = C.white; const L = cx - w / 2; c.fillText((m.text ?? "").toUpperCase(), L, cy - h * 0.86); const q = c.measureText((m.text ?? "").toUpperCase()).width; font(c, 32 * S, 800, 125); c.fillStyle = C.teal; c.fillText((m.sub ?? "").toUpperCase(), L + q + 18, cy - h * 0.86); font(c, 74 * S, 900, 125, true); c.textAlign = "right"; c.fillStyle = mix("#FFFFFF", "#FF6A52", hot); c.fillText(`${Math.round(clamp(e, 0, 1.6) * 100)} %`, cx + w / 2 + jx * 0.6, cy - h * 0.8); c.restore(); }
  if (a >= 0) {
    const fl = 1 - a / 0.16; if (fl > 0) { c.save(); c.globalAlpha = fl * 0.75; const g = c.createRadialGradient(cx, cy, 0, cx, cy, 900); g.addColorStop(0, "#FFF"); g.addColorStop(0.3, "rgba(255,220,160,0.8)"); g.addColorStop(1, "rgba(255,180,90,0)"); c.fillStyle = g; c.fillRect(0, 0, VW, VH * 0.76); c.restore(); }
    for (let i = 0; i < 9; i++) { const f = clamp((a - hash(i, 20) * 0.15) / 1.1); if (f <= 0) continue; c.save(); c.globalAlpha = 0.3 * (1 - f) * (1 - out); const r = 36 + 130 * f, x = cx + (hash(i, 21) - 0.5) * 220 + Math.sin(i + a * 2) * 30, y = cy - 40 - 210 * f * (0.6 + hash(i, 22)); const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(200,208,220,1)"); g.addColorStop(1, "rgba(200,208,220,0)"); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.restore(); }
    burst(c, cx, cy, a, 54, 11, { v: 1500, g: 1900, life: 1.05, size: 8, colors: ["#FFF3D0", C.orange2, C.orange, "#FFFFFF"], streak: true });
    slam(c, wt, we, cx, cy + 250 * S, 150 * S, t - snap - 0.1, out);
  }
}
/** a word slammed in, sliced by a glitch that settles */
function slam(c: Ctx, text: string, sub: string, cx: number, cy: number, px: number, t: number, out: number) {
  if (t <= 0) return;
  font(c, px, 900, 125, true); let w = c.measureText(text).width; if (w > VW * 0.88) { px *= VW * 0.88 / w; font(c, px, 900, 125, true); w = c.measureText(text).width; }
  const s = lerp(2.4, 1, easeOutExpo(t / 0.16)), g = Math.exp(-6 * t);
  c.save(); c.globalAlpha = clamp(t / 0.05) * (1 - out); c.translate(cx + noise(t, 5) * 16 * g, cy + noise(t, 6) * 16 * g); c.scale(s, s); c.textAlign = "center"; c.textBaseline = "alphabetic";
  const n = 7; for (let i = 0; i < n; i++) { const y0 = -px * 0.62 + (px * 1.32 * i) / n, dx = (hash(i, Math.floor(t * 24)) - 0.5) * 150 * g; c.save(); c.beginPath(); c.rect(-VW, y0, 2 * VW, (px * 1.32) / n + 1); c.clip(); c.translate(dx, 0); if (g > 0.05) { c.globalAlpha *= 0.85; c.fillStyle = C.teal; c.fillText(text, -14 * g, px * 0.36); c.fillStyle = C.red; c.fillText(text, 14 * g, px * 0.36); c.globalAlpha /= 0.85; } block(c, text, 0, px * 0.36, px, 18); c.restore(); }
  c.restore();
  cascade(c, sub, cx, cy + px * 0.36 + 82, 40, 9, C.white, t, 0.14, out);
}

// ------------------------------------------------------------------ nap: letters of sleep rise from him, the spot gets its stars
function star(c: Ctx, r: number) { c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.47 : r; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); }
function nap(c: Ctx, m: MotionLayer, t: number, len: number) {
  const [ax = 0.35, ay = 0.45] = m.at ?? [], zEnd = mark(m, 5, len), S = m.size, out = exitOf(t, len, 0.34);
  c.save(); c.textAlign = "center"; c.textBaseline = "middle";
  for (let i = 0; i < 7; i++) { const t0 = i * 0.42, a = (t - t0) / 1.9; if (a <= 0 || a >= 1 || t0 > zEnd - 0.4) continue; const x = ax * VW + Math.sin(a * 5 + i * 2) * 70 + a * 240, y = ay * VH - a * 400, px = lerp(50, 170, a); c.save(); c.globalAlpha = clamp(a * 8) * (1 - easeIn(a)) * (1 - clamp((t - zEnd) / 0.2)); c.translate(x, y); c.rotate(Math.sin(a * 4 + i) * 0.3); font(c, px, 900, 125, true); block(c, "Z", 0, px * 0.36, px, px * 0.12, C.white, "#CFE9F5", C.teal, "#1B5F74"); c.restore(); }
  c.restore();
  const cx = m.x * VW, cy = m.y * VH;
  c.save(); const k = spring(t - 0.15, 13, 0.55) * (1 - easeInBack(out)); c.translate(cx, cy); c.scale(Math.max(0, k), Math.max(0, k)); font(c, 84 * S, 900, 125, true); c.textAlign = "center"; c.textBaseline = "alphabetic"; let px = 92 * S; font(c, px, 900, 125, true); const tw = c.measureText((m.text ?? "").toUpperCase()).width; if (tw > 940) { px *= 940 / tw; font(c, px, 900, 125, true); } block(c, (m.text ?? "").toUpperCase(), 0, 0, px, 13 * S); c.restore();
  for (let i = 0; i < 5; i++) { const t0 = mark(m, i, 0.7 + i * 0.22), p = spring(t - t0, 15, 0.38) * (1 - easeInBack(clamp(out * 1.3 - i * 0.05))); if (p <= 0.01) continue; const x = cx + (i - 2) * 128 * S, y = cy + 98 * S; c.save(); c.translate(x, y); c.rotate((1 - clamp(p)) * -2.6 + Math.sin(t * 2 + i) * 0.05); c.scale(p, p); for (let d = 12; d >= 0; d -= 2) { c.save(); c.translate(d * 0.3, d); star(c, 56 * S); c.lineJoin = "round"; c.lineWidth = 12; c.strokeStyle = c.fillStyle = d ? "#B06A10" : C.yellow; if (d === 12) shadow(c, "rgba(0,0,0,0.45)", 18, 8); c.fill(); c.stroke(); c.restore(); } c.save(); star(c, 56 * S); c.clip(); c.fillStyle = "rgba(255,255,255,0.35)"; c.fillRect(-70, -70, 140, 62); c.restore(); c.restore(); burst(c, x, y, t - t0 - 0.04, 9, 30 + i, { v: 560, g: 500, life: 0.5, size: 6, colors: [C.yellow, "#FFF"], streak: true }); }
  if (m.sub) cascade(c, m.sub.toUpperCase(), cx, cy + 212 * S, 34 * S, 8, C.white, t, 0.5, out);
}

// ------------------------------------------------------------------ reboot: a black island at the top that tries to restart, falls back, fails
function reboot(c: Ctx, m: MotionLayer, t: number, len: number) {
  const falls = (m.marks ?? []).slice(0, -1), fail = m.marks?.[m.marks.length - 1] ?? len - 0.8, S = m.size, cx = m.x * VW, cy = m.y * VH;
  const k = spring(t - 0.12, 12, 0.6), out = easeInOut(exitOf(t, len, 0.3)), bad = t > fail, W = lerp(150, 900 * S, k) * (1 - out) + 150 * out, H = lerp(46, 150 * S, k) * (1 - out) + 46 * out;
  const sh = bad ? Math.sin((t - fail) * 60) * 22 * Math.exp(-7 * (t - fail)) : 0;
  // how far it got: up, and back down at each mark
  let p = 0, from = 0, start = 0.4; const peaks = [0.46, 0.64, 0.81, 0.93], lows = [0.2, 0.31, 0.12, 0.2];
  falls.forEach((f, i) => { if (t >= f) { from = lerp(peaks[i % 4], lows[i % 4], easeOut((t - f) / 0.16)); start = f + 0.12; } });
  const n = falls.filter((f) => t >= f).length, end = falls[n] ?? fail; p = t < start ? from : lerp(from, n < falls.length ? peaks[n % 4] : 0.99, easeOut((t - start) / Math.max(0.1, end - start)));
  c.save(); c.globalAlpha = clamp(t / 0.08) * (1 - clamp(out * 1.4 - 0.4)); c.translate(cx + sh, cy);
  shadow(c, "rgba(0,0,0,0.5)", 36, 14); rr(c, -W / 2, -H / 2, W, H, H / 2); c.fillStyle = "#05070C"; c.fill(); flat(c);
  if (bad) { c.strokeStyle = C.red; c.lineWidth = 6; c.globalAlpha *= 0.55 + 0.45 * Math.abs(Math.cos((t - fail) * 9)); c.stroke(); c.globalAlpha = 1 - clamp(out * 1.4 - 0.4); }
  const a = easeOut((t - 0.36) / 0.25) * (1 - clamp(out * 3));
  if (a > 0) {
    c.save(); rr(c, -W / 2, -H / 2, W, H, H / 2); c.clip(); c.globalAlpha *= a;
    const ix = -W / 2 + 78 * S; c.lineCap = "round";
    if (!bad) for (let i = 0; i < 12; i++) { const an = (i / 12) * 6.283, f = (((i / 12 - t * 1.3) % 1) + 1) % 1; c.strokeStyle = `rgba(255,255,255,${0.15 + 0.85 * f})`; c.lineWidth = 7 * S; c.beginPath(); c.moveTo(ix + Math.cos(an) * 18 * S, Math.sin(an) * 18 * S); c.lineTo(ix + Math.cos(an) * 34 * S, Math.sin(an) * 34 * S); c.stroke(); }
    else { c.fillStyle = C.red; c.beginPath(); c.arc(ix, 0, 36 * S, 0, 7); c.fill(); c.strokeStyle = "#FFF"; c.lineWidth = 9 * S; c.beginPath(); c.moveTo(ix - 13 * S, -13 * S); c.lineTo(ix + 13 * S, 13 * S); c.moveTo(ix + 13 * S, -13 * S); c.lineTo(ix - 13 * S, 13 * S); c.stroke(); }
    const [fa, fb] = parts(m.items?.[0] ?? "ÉCHEC|FAILED"), A = (bad ? fa : m.text ?? "").toUpperCase(), B = (bad ? fb : m.sub ?? "").toUpperCase(), tx = ix + 62 * S;
    c.textAlign = "left"; c.textBaseline = "alphabetic"; font(c, 38 * S, 900, 120); c.fillStyle = bad ? C.red : C.white; c.fillText(A, tx, -10 * S); const w = c.measureText(A).width; font(c, 25 * S, 800, 120); c.fillStyle = C.muted; c.fillText(B, tx + w + 14, -10 * S);
    const bw = W - 250 * S; c.fillStyle = "rgba(255,255,255,0.17)"; rr(c, tx, 18 * S, bw - 70 * S, 15 * S, 8); c.fill(); const back = falls.some((f) => t >= f && t < f + 0.28); c.fillStyle = bad || back ? C.red : C.orange; rr(c, tx, 18 * S, Math.max(15 * S, (bw - 70 * S) * p), 15 * S, 8); c.fill();
    font(c, 34 * S, 900, 115); c.textAlign = "right"; c.fillStyle = bad || back ? C.red : C.white; c.fillText(`${Math.round(p * 100)} %`, W / 2 - 40 * S, 38 * S);
    c.restore();
  }
  c.restore();
}

// ------------------------------------------------------------------ errors: windows pile up under his clicks, then drop when he says drop it
function errors(c: Ctx, m: MotionLayer, t: number, len: number) {
  const it = m.items ?? ["Cerveau introuvable|Brain not found"], drop = mark(m, 0, len - 1), n = Math.round(m.to ?? 9), S = m.size, w = 590 * S, h = 268 * S, every = mark(m, 1, 0.24);
  const pos = (i: number): V2 => (i < 5 ? [60 + i * 58, 96 + i * 56] : [430 - (i - 5) * 62, 120 + (i - 5) * 60]);
  const okAt = (i: number): V2 => { const [x, y] = pos(i); return [x * 1 + w - 108 * S, m.y * VH + y + h - 52 * S]; };
  for (let i = 0; i < n; i++) {
    const t0 = i * every; if (t < t0) break;
    const [x, y0] = pos(i), y = m.y * VH + y0, k = spring(t - t0, 22, 0.5), f = t - drop - hash(i, 2) * 0.12 - (n - i) * 0.01; let dy = 0, rot = 0, dx = 0;
    if (f > 0) { dy = -260 * f * hash(i, 5) + 0.5 * 8200 * f * f; rot = (hash(i, 3) - 0.5) * 3.4 * f; dx = (hash(i, 4) - 0.5) * 520 * f; }
    if (y + dy > VH + 200) continue;
    const [a, b] = parts(it[i % it.length]);
    c.save(); c.translate(x + w / 2 + dx, y + h / 2 + dy); c.rotate(rot); c.scale(lerp(0.75, 1, k), lerp(0.75, 1, k)); c.globalAlpha = clamp((t - t0) / 0.05); c.translate(-w / 2, -h / 2);
    c.save(); shadow(c, "rgba(0,0,0,0.42)", 30, 14); rr(c, 0, 0, w, h, 14); c.fillStyle = "#EEF2F9"; c.fill(); c.restore();
    c.save(); rr(c, 0, 0, w, h, 14); c.clip(); const live = i === Math.min(n - 1, Math.floor(t / every)); const g = c.createLinearGradient(0, 0, w, 0); g.addColorStop(0, live ? C.orange : "#4A5B7C"); g.addColorStop(1, live ? C.orange2 : "#7A8AA8"); c.fillStyle = g; c.fillRect(0, 0, w, 60 * S); c.restore();
    c.textAlign = "left"; c.textBaseline = "middle"; font(c, 27 * S, 850, 118); c.fillStyle = "#FFF"; c.fillText((m.text ?? "ERREUR").toUpperCase(), 22, 31 * S);
    c.strokeStyle = "#FFF"; c.lineWidth = 5; c.lineCap = "round"; const X = w - 34 * S, Y = 30 * S; c.beginPath(); c.moveTo(X - 9, Y - 9); c.lineTo(X + 9, Y + 9); c.moveTo(X + 9, Y - 9); c.lineTo(X - 9, Y + 9); c.stroke();
    c.fillStyle = C.red; c.beginPath(); c.arc(68 * S, 122 * S, 38 * S, 0, 7); c.fill(); c.lineWidth = 9; c.beginPath(); const e = 14 * S; c.moveTo(68 * S - e, 122 * S - e); c.lineTo(68 * S + e, 122 * S + e); c.moveTo(68 * S + e, 122 * S - e); c.lineTo(68 * S - e, 122 * S + e); c.stroke();
    const fit = (s: string, px: number, wg: number) => { font(c, px, wg, 106); const q = c.measureText(s).width, mx = w - 150 * S; if (q > mx) font(c, px * mx / q, wg, 106); };
    c.fillStyle = C.ink; fit(a, 37 * S, 850); c.fillText(a, 126 * S, 106 * S); c.fillStyle = "#55637D"; fit(b, 29 * S, 650); c.fillText(b, 126 * S, 148 * S);
    const pr = live && t - t0 > every * 0.72 ? 1 : 0; rr(c, w - 178 * S, h - 80 * S, 146 * S, 54 * S, 12); c.fillStyle = pr ? C.rust : C.orange; c.fill(); c.fillStyle = "#FFF"; c.textAlign = "center"; font(c, 28 * S, 900, 115); c.fillText("OK", w - 105 * S, h - 52 * S);
    c.restore();
  }
  // the cursor, from one OK to the next
  const q = Math.min(n - 1, t / every), i = Math.floor(q), f = easeInOut((q - i) * 1.5), A = okAt(Math.max(0, i - 1)), B = okAt(i), gone = clamp((t - drop) / 0.15);
  if (gone < 1) { const x = lerp(A[0], B[0], i ? f : 1), y = lerp(A[1], B[1], i ? f : 1), s = 1.9 * (q - i > 0.72 && q < n - 1 ? 0.85 : 1); c.save(); c.globalAlpha = 1 - gone; c.translate(x, y); c.scale(s, s); shadow(c, "rgba(0,0,0,0.5)", 12, 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 34); c.lineTo(8, 27); c.lineTo(14, 40); c.lineTo(20, 37); c.lineTo(14, 25); c.lineTo(25, 25); c.closePath(); c.fillStyle = "#FFF"; c.fill(); flat(c); c.strokeStyle = C.ink; c.lineWidth = 2.4; c.lineJoin = "round"; c.stroke(); c.restore(); }
}

// ------------------------------------------------------------------ beats: the day's figures, one a bar, pumping with the music
function beats(c: Ctx, m: MotionLayer, t: number, len: number) {
  const it = m.items ?? [], cx = m.x * VW, cy = m.y * VH, per = m.from ?? 0.35, S = m.size;
  it.forEach((raw, i) => {
    const t0 = mark(m, i, i * 1), t1 = i + 1 < it.length ? mark(m, i + 1, t0 + 1) : len; if (t < t0 || t > t1 + 0.16) return;
    const [v = "", un = "", la = "", lb = ""] = raw.split("|"), a = t - t0, q = clamp((t - t1) / 0.16), last = i === it.length - 1, x = last ? easeIn(exitOf(t, len, 0.22)) : 0;
    const pump = 0.06 * Math.exp(-9 * (a % per)), s = lerp(2.1, 1, easeOutExpo(a / 0.18)) * (1 + pump);
    let px = 330 * S; font(c, px, 900, 118, true); font(c, px * 0.3, 900, 125, true); const uw = c.measureText(un).width; font(c, px, 900, 118, true); const w = c.measureText(v).width + uw + 26; if (w > 880) px *= 880 / w; font(c, px * 0.3, 900, 125, true); const u2 = c.measureText(un).width; font(c, px, 900, 118, true); const v2 = c.measureText(v).width, W = v2 + u2 + 26;
    c.save(); c.globalAlpha = clamp(a / 0.05) * (1 - q) * (1 - x); c.translate(cx, cy - q * 260 - x * 200); c.scale(s, s * (1 - q * 0.6)); c.rotate((i % 2 ? 1 : -1) * 0.035 * (1 + pump * 6));
    c.textAlign = "left"; c.textBaseline = "alphabetic"; block(c, v, -W / 2, px * 0.36, px, 30 * S, C.white, "#D3DEF2", i % 2 ? C.teal : C.orange, i % 2 ? "#134B5C" : C.rust2); font(c, px * 0.3, 900, 125, true); block(c, un, -W / 2 + v2 + 26, px * 0.36, px * 0.3, 12 * S, C.white, "#D3DEF2", i % 2 ? C.teal : C.orange, i % 2 ? "#134B5C" : C.rust2);
    c.restore();
    c.save(); c.globalAlpha = (1 - q) * (1 - x); cascade(c, `${la}${lb ? " · " + lb : ""}`, cx, cy - px * 0.52, 40 * S, 9, C.white, a, 0.06); c.restore();
    if (a < 0.35) { c.save(); c.strokeStyle = C.white; c.lineCap = "round"; for (let j = 0; j < 14; j++) { const an = (j / 14) * 6.283 + i, r0 = 300 + 900 * a, r1 = r0 + 130 * (1 - a / 0.35); c.globalAlpha = 0.8 * (1 - a / 0.35); c.lineWidth = j % 2 ? 5 : 9; c.beginPath(); c.moveTo(cx + Math.cos(an) * r0, cy + Math.sin(an) * r0 * 0.5); c.lineTo(cx + Math.cos(an) * r1, cy + Math.sin(an) * r1 * 0.5); c.stroke(); } c.restore(); }
  });
}

// ------------------------------------------------------------------ player: what's in his ears, the bars moving with the real music
function player(c: Ctx, m: MotionLayer, t: number, len: number) {
  const S = m.size, n = Math.max(1, Math.round(m.to ?? 18)), fps = m.from ?? 15, d = m.data ?? [], cx = m.x * VW, cy = m.y * VH, w = 900 * S, h = 210 * S, k = spring(t, 11, 0.6), out = easeInBack(exitOf(t, len, 0.36));
  const lv = (b: number, tt: number) => { const f = clamp(tt * fps, 0, d.length / n - 1.001), i = Math.floor(f), g = f - i; return lerp(d[i * n + b] ?? 0, d[(i + 1) * n + b] ?? 0, g) / 100; }, bass = lv(1, t);
  c.save(); c.translate(cx, cy + (1 - k) * 160 + out * 120); c.globalAlpha = clamp(t / 0.1) * (1 - clamp(out)); c.scale(1 + bass * 0.018, 1 + bass * 0.018);
  plate(c, -w / 2, -h / 2, w, h, 44 * S, 0.95);
  c.save(); c.translate(-w / 2 + 112 * S, 0); shadow(c, "rgba(0,0,0,0.5)", 20, 8); c.fillStyle = "#04070D"; c.beginPath(); c.arc(0, 0, 84 * S, 0, 7); c.fill(); flat(c); c.rotate(t * 3.4); c.strokeStyle = "rgba(255,255,255,0.13)"; c.lineWidth = 2; for (let r = 44; r < 82; r += 9) { c.beginPath(); c.arc(0, 0, r * S, 0, 7); c.stroke(); } c.fillStyle = "rgba(255,255,255,0.12)"; for (const a of [0.4, 3.54]) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 82 * S, a, a + 0.5); c.closePath(); c.fill(); } c.fillStyle = C.orange; c.beginPath(); c.arc(0, 0, 34 * S, 0, 7); c.fill(); c.fillStyle = C.white; tri(c, 34 * S, 4); c.fill(); c.restore();
  const x0 = -w / 2 + 226 * S; c.textAlign = "left"; c.textBaseline = "alphabetic"; font(c, 38 * S, 900, 110, true); c.fillStyle = C.white; c.fillText((m.text ?? "").toUpperCase(), x0, -44 * S); const tw = c.measureText((m.text ?? "").toUpperCase()).width; font(c, 25 * S, 800, 104); c.fillStyle = C.teal; c.fillText((m.sub ?? "").toUpperCase(), x0 + tw + 16, -44 * S);
  const bw = (w - 270 * S) / n; for (let b = 0; b < n; b++) { const v = Math.pow(lv(b, t), 0.8), bh = 8 + 92 * S * v; const g = c.createLinearGradient(0, 74 * S, 0, 74 * S - 100 * S); g.addColorStop(0, C.orange); g.addColorStop(1, "#FFD3A8"); c.fillStyle = g; rr(c, x0 + b * bw, 74 * S - bh, bw * 0.62, bh, bw * 0.3); c.fill(); }
  c.restore();
}

// ------------------------------------------------------------------ gauge: a trail filling up to where it really is, and a rubber stamp
function gauge(c: Ctx, m: MotionLayer, t: number, len: number) {
  const S = m.size, cx = m.x * VW, cy = m.y * VH, w = 960 * S, h = 250 * S, k = spring(t, 12, 0.58), out = easeIn(exitOf(t, len, 0.3)), t1 = mark(m, 0, 2), to = clamp((m.to ?? 100) / 100), p = to * easeInOut((t - 0.3) / Math.max(0.3, t1 - 0.45)), a = t - t1, jolt = ring(a, 40, 9) * 9;
  c.save(); c.globalAlpha = clamp(t / 0.1) * (1 - out); c.translate(cx, cy + (1 - k) * 90 + jolt + out * 60); c.rotate(jolt * 0.0008);
  plate(c, -w / 2, -h / 2, w, h, 30 * S, 0.94);
  c.textAlign = "left"; c.textBaseline = "alphabetic"; font(c, 44 * S, 900, 120, true); c.fillStyle = C.white; c.fillText((m.text ?? "").toUpperCase(), -w / 2 + 40, -h / 2 + 66 * S);
  font(c, 74 * S, 900, 118, true); c.textAlign = "right"; c.fillStyle = C.orange2; c.fillText(`${Math.round(p * 100)} %`, w / 2 - 38, -h / 2 + 84 * S);
  const X = (f: number) => -w / 2 + 60 + (w - 130) * f, Y = (f: number) => 34 * S + Math.sin(f * 11) * 20 * S + Math.sin(f * 23 + 1) * 8 * S, trail = (f: number) => { c.beginPath(); for (let i = 0; i <= 120; i++) { const q = (i / 120) * f; if (i) c.lineTo(X(q), Y(q)); else c.moveTo(X(q), Y(q)); } };
  c.lineCap = c.lineJoin = "round"; c.setLineDash([4, 20]); c.lineWidth = 10; c.strokeStyle = "rgba(255,255,255,0.42)"; trail(1); c.stroke(); c.setLineDash([]);
  if (p > 0) { shadow(c, "rgba(255,107,18,0.8)", 18); c.lineWidth = 13; c.strokeStyle = C.orange; trail(p); c.stroke(); flat(c); }
  const [na, nb] = parts(m.sub); font(c, 24 * S, 800, 118); c.fillStyle = C.muted; c.textAlign = "left"; c.fillText(na, -w / 2 + 40, h / 2 - 24 * S); c.textAlign = "right"; c.fillText(nb, w / 2 - 38, h / 2 - 24 * S);
  c.save(); c.translate(X(p), Y(p) - 20); c.rotate(Math.sin(t * 14) * 0.08 * (p < to ? 1 : 0)); tri(c, 74 * S, 9); shadow(c, "rgba(0,0,0,0.5)", 14, 6); c.fillStyle = C.orange; c.fill(); flat(c); c.strokeStyle = C.white; c.lineWidth = 5; c.stroke(); c.restore();
  if (a > -0.12) { const s = lerp(1.9, 1, easeIn((a + 0.12) / 0.12)), [sa, sb] = parts(m.items?.[0]); c.save(); c.globalAlpha *= clamp((a + 0.12) / 0.08); c.translate(-128, 16); c.rotate(-0.1); c.scale(s, s); font(c, 82 * S, 900, 116, true); const sw = Math.max(c.measureText(sa).width, 300) + 70, shh = 176 * S; c.fillStyle = "rgba(14,20,36,0.93)"; rr(c, -sw / 2, -shh / 2, sw, shh, 16); c.fill(); c.strokeStyle = c.fillStyle = "#FF5A3C"; c.lineWidth = 10; c.stroke(); c.lineWidth = 3; rr(c, -sw / 2 + 13, -shh / 2 + 13, sw - 26, shh - 26, 9); c.stroke(); c.textAlign = "center"; c.fillText(sa, 0, 22 * S); font(c, 38 * S, 900, 125); c.fillText(sb, 0, 64 * S); c.restore(); }
  c.restore();
  burst(c, cx - 128, cy + 16, a, 26, 71, { v: 900, g: 1300, life: 0.7, size: 8, colors: ["#FF5A3C", C.orange2, "#FFF"] });
}

// ------------------------------------------------------------------ flap: a departures board
const ABC = " ABCDEFGHIJKLMNOPQRSTUVWXYZ";
function flap(c: Ctx, m: MotionLayer, t: number, len: number) {
  const st = (m.items ?? ["NELSON|DEMAIN"]).map(parts), S = m.size, n = Math.max(...st.map(([a]) => a.length)), cw = Math.min(138 * S, 900 / n), chh = cw * 1.42, gap = 9 * S, w = n * (cw + gap) - gap + 70 * S, h = chh + 158 * S, cx = m.x * VW, cy = m.y * VH;
  const k = spring(t, 12, 0.6), out = easeInBack(exitOf(t, len, 0.34)), rate = 17;
  const cell = (i: number): { a: string; b: string; f: number } => { // which letter shows, which one comes, how far the flap has fallen
    let prev = " ".repeat(n); let res = { a: " ", b: " ", f: 0 };
    for (let s = 0; s < st.length; s++) { const word = st[s][0].padEnd(n), end = mark(m, s, 1 + s) + i * 0.055, steps = (s ? 9 : 15) + i, t0 = end - steps / rate, q = (t - t0) * rate; const seq = (j: number) => (j <= 0 ? prev[i] ?? " " : j >= steps ? word[i] : ABC[1 + Math.floor(hash(i * 31 + j, s) * 26)]); if (q <= 0) return s ? { a: prev[i], b: prev[i], f: 0 } : res; if (q < steps) { const j = Math.floor(q); return { a: seq(j), b: seq(j + 1), f: q - j }; } res = { a: word[i], b: word[i], f: 0 }; prev = word; }
    return res;
  };
  c.save(); c.globalAlpha = clamp(t / 0.1) * (1 - clamp(out)); c.translate(cx, cy + (1 - k) * 110 + out * 110);
  c.save(); shadow(c, "rgba(0,0,0,0.5)", 40, 20); const g = c.createLinearGradient(0, -h / 2, 0, h / 2); g.addColorStop(0, "#2A3346"); g.addColorStop(1, "#10151F"); rr(c, -w / 2, -h / 2, w, h, 22 * S); c.fillStyle = g; c.fill(); c.restore();
  c.strokeStyle = "rgba(255,255,255,0.14)"; c.lineWidth = 3; rr(c, -w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 20 * S); c.stroke();
  const s = Math.max(0, st.findLastIndex((_, i) => t > mark(m, i, 1 + i) - 0.55)), y0 = -h / 2 + 92 * S;
  c.textAlign = "left"; c.textBaseline = "alphabetic"; font(c, 38 * S, 900, 122, true); c.fillStyle = C.yellow; const lb = st[s][1].split("·").map((q) => q.trim()); c.fillText(lb[0] ?? "", -w / 2 + 36 * S, -h / 2 + 62 * S); const lw = c.measureText(lb[0] ?? "").width; font(c, 28 * S, 800, 122); c.fillStyle = "#C9D3E4"; c.fillText(lb[1] ?? "", -w / 2 + 36 * S + lw + 18, -h / 2 + 62 * S);
  for (let i = 0; i < n; i++) { const led = (t * 6 + i) % 3 < 1; c.fillStyle = led ? C.orange : "rgba(255,255,255,0.15)"; c.beginPath(); c.arc(-w / 2 + 48 * S + i * 26 * S, h / 2 - 30 * S, 6 * S, 0, 7); c.fill(); }
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 35 * S + i * (cw + gap), { a, b, f } = cell(i), mid = y0 + chh / 2;
    const half = (ch: string, up: boolean, sy: number, dark: number) => { c.save(); c.translate(x, mid); c.scale(1, sy); c.beginPath(); c.rect(0, up ? -chh / 2 : 0, cw, chh / 2); c.clip(); rr(c, 0, -chh / 2, cw, chh, 12 * S); const q = c.createLinearGradient(0, -chh / 2, 0, chh / 2); q.addColorStop(0, "#1C2536"); q.addColorStop(0.5, up ? "#111827" : "#1A2333"); q.addColorStop(1, "#0C111C"); c.fillStyle = q; c.fill(); font(c, chh * 0.8, 900, 105); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = C.white; c.fillText(ch, cw / 2, chh * 0.285); if (dark > 0) { c.fillStyle = `rgba(0,0,0,${dark})`; c.fillRect(0, -chh / 2, cw, chh); } c.restore(); };
    half(b, true, 1, 0.45 * (1 - f)); half(a, false, 1, 0.45 * f);
    if (f > 0) { if (f < 0.5) half(a, true, Math.cos(f * Math.PI), f * 0.7); else half(b, false, Math.max(0.02, -Math.cos(f * Math.PI)), (1 - f) * 0.7); } else { half(a, true, 1, 0); half(a, false, 1, 0); }
    c.fillStyle = "#04070C"; c.fillRect(x, mid - 2, cw, 4); c.fillStyle = "#5A6579"; c.fillRect(x - 2, mid - 9, 5, 18); c.fillRect(x + cw - 3, mid - 9, 5, 18);
  }
  c.restore();
}

// ------------------------------------------------------------------ range: the next mountains stand up in front of their own name, and the danger dial fills
function range(c: Ctx, m: MotionLayer, t: number, len: number) {
  const e = m.elev ?? []; if (e.length < 3) return;
  const S = m.size, base = m.y * VH, H = 400 * S, hi = Math.max(...e), t1 = mark(m, 0, len * 0.6), out = easeIn(exitOf(t, len, 0.4)), shake = t > t1 ? ring(t - t1, 44, 7) * 9 : 0;
  c.save(); c.globalAlpha = 1 - out; c.translate(shake, out * 160);
  // the name, behind the peaks
  const [a, b] = parts(m.text), p = spring(t - 0.15, 11, 0.6); let px = 168 * S; font(c, px, 900, 120, true); const tw = c.measureText(a).width; if (tw > 1000) { px *= 1000 / tw; font(c, px, 900, 120, true); }
  c.textAlign = "center"; c.textBaseline = "alphabetic"; c.save(); c.globalAlpha *= clamp(t / 0.2); c.translate(540, base - H * 0.66 + (1 - p) * 260); block(c, a, 0, 0, px, 20 * S); c.restore();
  const ridge = (off: number, amp: number, d: number, col: string, edge: string, t0: number, strata: boolean) => {
    const up = easeOutExpo((t - t0) / 0.8), pts: V2[] = []; for (let i = 0; i <= 180; i++) { const f = ((i / 180) * 0.86 + off) * (e.length - 1), j = Math.floor(f), v = lerp(e[j], e[Math.min(e.length - 1, j + 1)], f - j) / hi; const loc = easeOutExpo((t - t0 - (i / 180) * 0.28) / 0.7); pts.push([-30 + (i / 180) * 1140 + d * t, base - v * amp * loc * up]); }
    c.beginPath(); c.moveTo(-30, base + 60); pts.forEach(([x, y]) => c.lineTo(x, y)); c.lineTo(1110, base + 60); c.closePath(); const g = c.createLinearGradient(0, base - amp, 0, base + 40); g.addColorStop(0, col); g.addColorStop(0.72, col); g.addColorStop(1, "rgba(12,21,38,0)"); c.fillStyle = g; c.fill();
    if (strata) { c.save(); c.clip(); for (let k = 1; k < 9; k++) { c.beginPath(); pts.forEach(([x, y], i) => { const yy = y + k * 20 * S; if (i) c.lineTo(x, yy); else c.moveTo(x, yy); }); c.strokeStyle = `rgba(255,154,82,${0.34 * (1 - k / 9)})`; c.lineWidth = 2.4; c.stroke(); } c.restore(); }
    c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.strokeStyle = edge; c.lineWidth = strata ? 6 : 3; c.lineJoin = "round"; if (strata) shadow(c, "rgba(255,107,18,0.8)", 16); c.stroke(); flat(c);
  };
  ridge(0.12, H * 0.72, -5, "rgba(44,66,106,0.9)", "rgba(169,198,242,0.6)", 0.1, false);
  ridge(0, H * 0.56, 5, "rgba(12,21,38,0.97)", C.orange, 0.28, true);
  // the dial: five markers light up, the last one red and shaking
  const n = 5, y = base - 40; for (let i = 0; i < n; i++) { const ti = t1 - 0.75 + i * 0.17, on = t > ti, k = spring(t - 0.6 - i * 0.05, 14, 0.5), pop = on ? 1 + 0.45 * Math.exp(-9 * (t - ti)) : 1, last = i === n - 1 && on; c.save(); c.translate(540 + (i - 2) * 92 * S + (last ? noise(t, 8) * 4 : 0), y); c.scale(k * pop, k * pop); tri(c, 78 * S, 9); if (on) shadow(c, last ? "rgba(255,67,56,0.95)" : "rgba(255,107,18,0.7)", last ? 34 : 16); c.fillStyle = on ? (last ? C.red : i > 2 ? "#FF5420" : C.orange) : "rgba(255,255,255,0.2)"; c.fill(); flat(c); c.strokeStyle = "rgba(255,255,255,0.75)"; c.lineWidth = 3; c.stroke(); c.restore(); }
  c.restore();
  const [d, f] = parts(m.sub); if (b) cascade(c, b, 540, base - H * 0.66 - px * 0.94, 38 * S, 9, C.teal, t, 0.4, out);
  cascade(c, `${d} · ${f}`, 540, base + 76 * S, 42 * S, 6, C.white, t, t1 - 0.5, out);
}

// ------------------------------------------------------------------ drops: n pouches fall one by one and stay; then they weigh
function drops(c: Ctx, m: MotionLayer, t: number, len: number) {
  const n = Math.min(12, Math.round(m.to ?? 9)), S = m.size, base = m.y * VH, t0 = mark(m, 0, 0.3), every = mark(m, 1, 0.17), heavy = mark(m, 2, len - 1), out = exitOf(t, len, 0.5), w = Math.min(108 * S, 1000 / n), h = w * 1.36, fall = 0.42;
  const ho = t - heavy, hop = ho > 0 && ho < 0.5 ? Math.sin((ho / 0.34) * Math.PI) * 46 * (ho < 0.34 ? 1 : 0) : 0, thud = ho > 0.34 ? ring(ho - 0.34, 34, 7) : 0;
  const landed = Array.from({ length: n }, (_, i) => t0 + i * every).filter((q) => t >= q).length, lastHit = t - (t0 + (landed - 1) * every), shake = landed ? ring(lastHit, 40, 16) * 5 + thud * 15 : 0;
  c.save(); c.translate(0, shake);
  // the shelf sags under them
  const sag = 7 * landed / n + (ho > 0.34 ? 22 * spring(ho - 0.34, 16, 0.3) : 0), x0 = 540 - (n * w) / 2 - 14, x1 = 540 + (n * w) / 2 + 14, gone = easeIn(out);
  const Y = (x: number) => base + sag * (1 - ((x - 540) / ((x1 - x0) / 2)) ** 2), a0 = easeOutExpo((t - 0.02) / 0.4);
  c.save(); c.globalAlpha = 1 - gone; c.strokeStyle = C.white; c.lineWidth = 14; c.lineCap = "round"; shadow(c, "rgba(0,0,0,0.5)", 20, 10); c.beginPath(); for (let i = 0; i <= 30; i++) { const x = lerp(540 - (540 - x0) * a0, 540 + (x1 - 540) * a0, i / 30); if (i) c.lineTo(x, Y(x) + 9); else c.moveTo(x, Y(x) + 9); } c.stroke(); c.restore();
  const cols = [[C.orange, C.rust], [C.teal, "#1F7F92"], [C.yellow, "#B77C0C"]];
  for (let i = 0; i < n; i++) {
    const hit = t0 + i * every, a = t - (hit - fall); if (a <= 0) continue;
    const x = x0 + 14 + w * (i + 0.5), b = t - hit, q = clamp(a / fall); let y = Y(x) - (1 - q * q) * (base + 200), sq = 0, r = (1 - q) * (hash(i, 1) - 0.5) * 2.2;
    if (b > 0) { sq = 0.32 * Math.exp(-12 * b) * Math.cos(30 * b); y = Y(x) - hop * (0.7 + 0.6 * hash(i, 5)); r = (hash(i, 2) - 0.5) * 0.09 + ring(b, 24, 9) * 0.05; if (ho > 0.34) sq += 0.2 * ring(ho - 0.34, 30, 9); }
    if (out > 0) { const g = Math.max(0, out * 0.5 - i * 0.018); y += 0.5 * 5200 * g * g; r += g * (hash(i, 6) - 0.5) * 5; }
    if (y > VH * 0.9) continue;
    const [ca, cb] = cols[i % 3]; c.save(); c.translate(x, y); c.rotate(r); c.scale(1 + sq * 0.6, 1 - sq); c.globalAlpha = clamp((VH * 0.88 - y) / 120);
    shadow(c, "rgba(0,0,0,0.4)", 18, 8); c.beginPath(); c.moveTo(-w * 0.43, -h * 0.06); c.quadraticCurveTo(-w * 0.5, -h * 0.5, -w * 0.4, -h * 0.97); c.lineTo(w * 0.4, -h * 0.97); c.quadraticCurveTo(w * 0.5, -h * 0.5, w * 0.43, -h * 0.06); c.quadraticCurveTo(0, h * 0.045, -w * 0.43, -h * 0.06); c.closePath(); const g = c.createLinearGradient(-w / 2, 0, w / 2, 0); g.addColorStop(0, ca); g.addColorStop(0.35, mix(ca.startsWith("#") ? ca : C.orange, "#FFFFFF", 0.28)); g.addColorStop(1, cb); c.fillStyle = g; c.fill(); flat(c);
    c.fillStyle = "rgba(0,0,0,0.2)"; c.fillRect(-w * 0.4, -h * 0.9, w * 0.8, 5); c.fillStyle = "rgba(255,255,255,0.94)"; rr(c, -w * 0.31, -h * 0.68, w * 0.62, h * 0.46, 9); c.fill(); c.fillStyle = C.ink; c.textAlign = "center"; c.textBaseline = "middle"; font(c, w * 0.5, 900, 110, true); c.fillText(String(i + 1), -2, -h * 0.44); c.restore();
    if (b > 0 && b < 0.3) { c.save(); c.globalAlpha = 0.5 * (1 - b / 0.3); c.fillStyle = "#FFF"; for (const d of [-1, 1]) { c.beginPath(); c.ellipse(x + d * (w * 0.5 + 90 * b), Y(x) - 4, 16 + 40 * b, 8 + 14 * b, 0, 0, 7); c.fill(); } c.restore(); }
  }
  c.restore();
  // the count above, one more at each landing; then the weight
  if (landed) { const big = 210 * S, k = 1 + 0.3 * Math.exp(-14 * lastHit), y = base - h - 78 * S; c.save(); c.globalAlpha = 1 - gone; c.textBaseline = "alphabetic"; font(c, big, 900, 118, true); c.textAlign = "center"; const [a, b] = parts(m.text), L = 128; c.save(); c.translate(L + 24, y - big * 0.36); c.scale(k, k); block(c, String(landed), 0, big * 0.36, big, 22 * S); c.restore(); const h2 = easeOut(ho / 0.2), [ha, hb] = parts(m.sub), hv = ho > 0.3; c.textAlign = "left"; shadow(c, "rgba(0,0,0,0.65)", 16, 4); font(c, 78 * S, 900, 120, true); c.fillStyle = hv ? C.orange2 : C.white; c.save(); if (hv) { c.translate(noise(t, 4) * 6 * Math.exp(-3 * (ho - 0.3)), 0); } let px = 78 * S; const s1 = hv ? ha : a, mw = 1080 - L - 180; let q = c.measureText(s1).width; if (q > mw) { px *= mw / q; font(c, px, 900, 120, true); } c.fillText(s1, L + 124, y - 58 * S); font(c, 42 * S, 800, 120); c.fillStyle = C.teal; const s2 = hv ? hb : b; q = c.measureText(s2).width; if (q > mw) font(c, (42 * S * mw) / q, 800, 120); c.fillText(s2, L + 124, y); c.restore(); void h2; c.restore(); }
}

// ------------------------------------------------------------------ finder: a camera looks for the camp, locks, and takes it
function finder(c: Ctx, m: MotionLayer, t: number, len: number) {
  const lock = mark(m, 0, 1), shot = mark(m, 1, len - 0.6), a = easeOut(t / 0.35), out = easeIn(exitOf(t, len, 0.22)), [ax = 0.4, ay = 0.6] = m.at ?? [], x0 = 62, y0 = 108, x1 = VW - 62, y1 = VH * 0.742;
  c.save(); c.globalAlpha = a * (1 - out); c.lineCap = "round"; c.strokeStyle = C.white; shadow(c, "rgba(0,0,0,0.5)", 10, 2);
  const corner = (x: number, y: number, dx: number, dy: number, L: number) => { c.beginPath(); c.moveTo(x + dx * L, y); c.lineTo(x, y); c.lineTo(x, y + dy * L); c.stroke(); };
  c.lineWidth = 9; const o = (1 - a) * 60; corner(x0 - o, y0 - o, 1, 1, 92); corner(x1 + o, y0 - o, -1, 1, 92); corner(x0 - o, y1 + o, 1, -1, 92); corner(x1 + o, y1 + o, -1, -1, 92);
  c.globalAlpha *= 0.32; c.lineWidth = 2.5; for (const f of [1 / 3, 2 / 3]) { c.beginPath(); c.moveTo(lerp(x0, x1, f), y0); c.lineTo(lerp(x0, x1, f), y1); c.moveTo(x0, lerp(y0, y1, f)); c.lineTo(x1, lerp(y0, y1, f)); c.stroke(); } c.globalAlpha /= 0.32;
  const h = clamp(t / lock), on = t > lock, fx = lerp(lerp(0.74, ax, easeInOut(h * 1.6)), ax, h) * VW, fy = lerp(lerp(0.3, ay, easeInOut(h * 1.3)), ay, h) * VH, s = on ? 118 + 26 * Math.exp(-14 * (t - lock)) * Math.cos(40 * (t - lock)) : 158 + Math.sin(t * 17) * 18;
  c.lineWidth = 7; c.strokeStyle = on ? "#7DF58B" : C.yellow; for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) corner(fx + dx * s, fy + dy * s * 0.8, -dx, -dy, 44); if (on) { c.fillStyle = "#7DF58B"; c.beginPath(); c.arc(fx, fy, 7, 0, 7); c.fill(); }
  c.textBaseline = "alphabetic"; c.textAlign = "left"; const [ta, tb] = parts(m.text); font(c, 62, 900, 122, true); c.fillStyle = C.white; shadow(c, "rgba(0,0,0,0.75)", 22, 4); const k = easeOutExpo((t - 0.25) / 0.4); c.save(); c.beginPath(); c.rect(x0, y0, 960 * k, 230); c.clip(); const pw = c.measureText(ta).width + 60; flat(c); plate(c, x0 + 24, y0 + 26, pw, 142, 22, 0.86); c.fillStyle = C.white; c.fillText(ta, x0 + 52, y0 + 92); font(c, 36, 800, 122); c.fillStyle = "#CFF6FB"; c.fillText(tb, x0 + 52, y0 + 142); c.restore();
  if (m.sub) { font(c, 40, 900, 120); c.textAlign = "right"; c.fillStyle = C.white; c.globalAlpha *= easeOut((t - 0.5) / 0.3); c.fillText(m.sub.toUpperCase(), x1 - 38, y1 - 40); c.fillStyle = C.orange; if (Math.sin(t * 7) > -0.3) { c.beginPath(); c.arc(x1 - 38 - c.measureText(m.sub.toUpperCase()).width - 30, y1 - 54, 13, 0, 7); c.fill(); } }
  c.restore();
  // the shutter: six blades close and open, a white flash
  const q = t - shot; if (q > 0 && q < 0.34) { const v = q < 0.1 ? q / 0.1 : 1 - easeOut((q - 0.1) / 0.24), H = VH; c.save(); c.beginPath(); c.rect(0, 0, VW, H); c.clip(); c.fillStyle = "#04070D"; const r = lerp(1150, 0, v); for (let i = 0; i < 6; i++) { const an = (i / 6) * 6.283 + v * 0.9; c.save(); c.translate(540, H / 2); c.rotate(an); c.beginPath(); c.moveTo(r, -1700); c.lineTo(r, 1700); c.lineTo(2300, 1700); c.lineTo(2300, -1700); c.closePath(); c.fill(); c.strokeStyle = "rgba(255,255,255,0.12)"; c.lineWidth = 4; c.stroke(); c.restore(); } c.restore(); }
}

// ------------------------------------------------------------------ badge: an achievement rolls out from its medal
function badge(c: Ctx, m: MotionLayer, t: number, len: number) {
  const S = m.size, cx = m.x * VW, cy = m.y * VH, h = 168 * S, full = 980 * S, k = spring(t, 14, 0.5), op = easeInOut((t - 0.28) / 0.42), cl = easeInOut((t - (len - 0.5)) / 0.32), out = easeInBack(exitOf(t, len, 0.24)), w = lerp(h, full, op * (1 - cl)), x = cx - w / 2;
  c.save(); c.translate(cx, cy); c.scale(k * (1 - out), k * (1 - out)); c.translate(-cx, -cy);
  shadow(c, "rgba(0,0,0,0.5)", 38, 16); rr(c, x, cy - h / 2, w, h, h / 2); const g = c.createLinearGradient(0, cy - h / 2, 0, cy + h / 2); g.addColorStop(0, "#23365C"); g.addColorStop(1, "#0B1324"); c.fillStyle = g; c.fill(); flat(c); c.strokeStyle = "rgba(255,255,255,0.2)"; c.lineWidth = 3; c.stroke();
  c.save(); rr(c, x, cy - h / 2, w, h, h / 2); c.clip(); const a = easeOut((t - 0.55) / 0.3) * (1 - clamp((t - (len - 0.5)) / 0.15)), [ta, tb] = parts(m.text), [sa, sb] = parts(m.sub), tx = cx - full / 2 + h + 18;
  c.globalAlpha = a; c.textAlign = "left"; c.textBaseline = "alphabetic"; font(c, 27 * S, 800, 122); c.fillStyle = C.yellow; c.fillText(`${sa} · ${sb}`, tx, cy - 34 * S); let px = 62 * S; font(c, px, 900, 120, true); const q = c.measureText(ta).width, mw = full - h - 66; if (q > mw) { px *= mw / q; font(c, px, 900, 120, true); } c.fillStyle = C.white; c.fillText(ta, tx, cy + 24 * S); font(c, 32 * S, 800, 120); c.fillStyle = C.teal; c.fillText(tb, tx, cy + 62 * S);
  const sw = seg(t, 0.8, 0.8); if (sw > 0 && sw < 1) { const gx = lerp(x - 200, x + w + 200, sw), gg = c.createLinearGradient(gx - 90, 0, gx + 90, 60); gg.addColorStop(0, "rgba(255,255,255,0)"); gg.addColorStop(0.5, "rgba(255,255,255,0.28)"); gg.addColorStop(1, "rgba(255,255,255,0)"); c.globalAlpha = 1; c.fillStyle = gg; c.fillRect(x, cy - h / 2, w, h); } c.restore();
  // the medal
  const mx = x + h / 2; c.save(); c.translate(mx, cy); c.rotate((1 - easeOut(t / 0.7)) * -6); shadow(c, "rgba(0,0,0,0.4)", 14, 6); const gd = c.createLinearGradient(0, -60, 0, 60); gd.addColorStop(0, "#FFE083"); gd.addColorStop(1, "#E09A12"); c.fillStyle = gd; c.beginPath(); for (let i = 0; i < 32; i++) { const r = (i % 2 ? 61 : 69) * S, an = (i / 32) * 6.283; c.lineTo(Math.cos(an) * r, Math.sin(an) * r); } c.closePath(); c.fill(); flat(c); c.fillStyle = "#FFF3C4"; c.beginPath(); c.arc(0, 0, 48 * S, 0, 7); c.fill(); c.fillStyle = "#B26F05";
  // a hammock-lazy figure: a chair would be too much, a lying stick man under a sun says it
  c.strokeStyle = "#B26F05"; c.lineWidth = 9 * S; c.lineCap = c.lineJoin = "round"; c.beginPath(); c.arc(-24 * S, 2 * S, 9 * S, 0, 7); c.fill(); c.beginPath(); c.moveTo(-12 * S, 9 * S); c.lineTo(12 * S, 13 * S); c.lineTo(22 * S, -2 * S); c.lineTo(32 * S, 14 * S); c.stroke(); c.lineWidth = 5 * S; c.beginPath(); c.moveTo(-38 * S, 24 * S); c.lineTo(38 * S, 24 * S); c.stroke(); font(c, 22 * S, 900, 120, true); c.textAlign = "center"; c.fillText("z", 4 * S, -12 * S - Math.sin(t * 4) * 4); c.fillText("z", 18 * S, -24 * S - Math.sin(t * 4 + 1) * 4); c.restore();
  c.restore(); burst(c, cx, cy, t - 0.06, 26, 90, { v: 1000, g: 900, life: 0.8, size: 9, colors: [C.yellow, C.orange, C.teal, "#FFF"] });
}

// ------------------------------------------------------------------ flies: sandflies everywhere, and the score
function flies(c: Ctx, m: MotionLayer, t: number, len: number) {
  const n = Math.round(m.to ?? 13), out = exitOf(t, len, 0.45), t1 = mark(m, 0, 1), t2 = mark(m, 1, len - 0.8);
  for (let i = 0; i < n; i++) {
    const near = hash(i, 9) > 0.78, s = (near ? 3.4 : 1.25 + hash(i, 1) * 0.9) * m.size, a = t - i * 0.09; if (a <= 0) continue;
    const pos = (q: number): V2 => { const w = 0.8 + hash(i, 2) * 1.1, p = hash(i, 3) * 6.28; return [540 + Math.sin(q * w * 1.9 + p) * 380 + Math.sin(q * w * 4.7 + p * 2) * 130 + noise(q * 0.33, i) * 26, VH * 0.4 + Math.cos(q * w * 1.5 + p * 1.7) * 430 + Math.sin(q * w * 5.3 + p) * 120 + noise(q * 0.29, i + 9) * 26]; };
    const [x, y0] = pos(a), [px, py] = pos(a - 0.03), e = easeIn(out), xx = lerp(x + (hash(i, 4) > 0.5 ? 1 : -1) * 900 * (1 - easeOut(a / 0.7)), x + (x - 540) * 3, e), y = Math.min(y0, VH * 0.735) - e * 700, an = Math.atan2(y0 - py, x - px);
    c.save(); c.globalAlpha = near ? 0.55 : 1; c.translate(xx + 16 * s, y + 26 * s); c.fillStyle = "rgba(0,0,0,0.2)"; c.beginPath(); c.ellipse(0, 0, 9 * s, 5 * s, an, 0, 7); c.fill(); c.translate(-16 * s, -26 * s); c.rotate(an); c.scale(s, s);
    const f = Math.sin(t * 150 + i * 2); c.fillStyle = "rgba(225,240,255,0.62)"; for (const d of [-1, 1]) { c.save(); c.rotate(d * (0.9 + 0.35 * f)); c.beginPath(); c.ellipse(-3, d * 9, 5, 12, 0, 0, 7); c.fill(); c.restore(); }
    c.strokeStyle = "#0B0D12"; c.lineWidth = 1.3; for (const d of [-1, 1]) for (let l = -1; l < 2; l++) { c.beginPath(); c.moveTo(l * 4, 0); c.lineTo(l * 6 - 1, d * 8); c.stroke(); }
    c.fillStyle = "#12151D"; c.beginPath(); c.ellipse(-3, 0, 9.5, 5, 0, 0, 7); c.fill(); c.beginPath(); c.arc(8, 0, 4.6, 0, 7); c.fill(); c.fillStyle = C.red; c.beginPath(); c.arc(10, -2.3, 1.7, 0, 7); c.arc(10, 2.3, 1.7, 0, 7); c.fill(); c.restore();
  }
  // the board: him, zero; them, more and more
  const k = spring(t - t1, 12, 0.55); if (k <= 0) return;
  const cx = m.x * VW, cy = m.y * VH, w = 980 * m.size, h = 210 * m.size, sc = Math.floor(99 * easeIn((t - t1 - 0.2) / (t2 - t1 - 0.2))), over = t > t2, [a, ae] = parts(m.text), [b, be] = parts(m.sub), hit = over ? ring(t - t2, 38, 7) * 12 : 0;
  c.save(); c.globalAlpha = clamp((t - t1) / 0.1) * (1 - easeIn(out)); c.translate(cx, cy - (1 - k) * 330 + hit - easeIn(out) * 260); plate(c, -w / 2, -h / 2, w, h, 34, 0.95); c.save(); rr(c, 0, -h / 2, w / 2, h, 34); c.clip(); c.fillStyle = "rgba(255,67,56,0.9)"; c.fillRect(8, -h / 2, w / 2, h); c.restore(); c.fillStyle = C.white; c.fillRect(-4, -h / 2 + 24, 8, h - 48);
  const side = (x: number, nm: string, en: string, v: string, big: number, right: boolean) => { c.textAlign = right ? "right" : "left"; c.textBaseline = "alphabetic"; font(c, 44, 900, 104, true); c.fillStyle = C.white; const mw = w / 2 - 300; const q = c.measureText(nm).width; if (q > mw) font(c, (46 * mw) / q, 900, 116, true); c.fillText(nm, x, -2); font(c, 26, 800, 100); c.fillStyle = right ? "#FFE1DD" : C.teal; c.fillText(en, x, 38); c.textAlign = "center"; font(c, big, 900, 108, true); c.fillStyle = C.white; c.fillText(v, right ? 112 : -104, big * 0.36); };
  side(-w / 2 + 38, a, ae, "0", 150, false); side(w / 2 - 34, b, be, over ? "99+" : String(sc), over ? 78 + 34 * Math.exp(-6 * (t - t2)) : 112, true); c.restore();
}

// ------------------------------------------------------------------ cloche: dinner is served
function cloche(c: Ctx, m: MotionLayer, t: number, len: number) {
  const S = m.size, cx = m.x * VW, cy = m.y * VH, lift = mark(m, 0, 0.7), k = spring(t, 13, 0.55), l = spring(t - lift, 10, 0.55), out = easeIn(exitOf(t, len, 0.2)), [a, b] = parts(m.text), w = 760 * S, r = 270 * S;
  c.save(); c.globalAlpha = clamp(t / 0.08) * (1 - out); c.translate(cx, cy + (1 - k) * 130);
  if (l > 0) { const g = c.createRadialGradient(0, -60, 20, 0, -60, 420); g.addColorStop(0, `rgba(255,214,140,${0.55 * clamp(l)})`); g.addColorStop(1, "rgba(255,190,90,0)"); c.fillStyle = g; c.fillRect(-430, -480, 860, 700); c.save(); c.rotate(t * 0.5); for (let i = 0; i < 12; i++) { c.rotate(Math.PI / 6); c.fillStyle = `rgba(255,225,160,${0.16 * clamp(l)})`; c.beginPath(); c.moveTo(0, 0); c.lineTo(-34, -430); c.lineTo(34, -430); c.closePath(); c.fill(); } c.restore();
    for (let i = 0; i < 7; i++) { const f = (((t - lift) * 0.75 + i / 7) % 1), x = (i - 3) * 62 + Math.sin(f * 6 + i) * 24; c.save(); c.globalAlpha *= 0.34 * Math.sin(f * Math.PI) * clamp(l); const R = 40 + 70 * f, g2 = c.createRadialGradient(x, -80 - f * 260, 0, x, -80 - f * 260, R); g2.addColorStop(0, "#FFF"); g2.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = g2; c.fillRect(x - R, -80 - f * 260 - R, 2 * R, 2 * R); c.restore(); } }
  // the dish: its name
  c.save(); const s = clamp(l) * (1 + 0.04 * Math.sin((t - lift) * 8)); if (s > 0) { c.translate(0, -58); c.scale(s, s); c.textAlign = "center"; c.textBaseline = "alphabetic"; let px = 122 * S; font(c, px, 900, 118, true); const q = c.measureText(a).width; if (q > 940) { px *= 940 / q; font(c, px, 900, 118, true); } block(c, a, 0, -14, px, 16); } c.restore();
  const metal = c.createLinearGradient(0, -14, 0, 40); metal.addColorStop(0, "#FFFFFF"); metal.addColorStop(0.4, "#AEB9CB"); metal.addColorStop(1, "#66738B"); shadow(c, "rgba(0,0,0,0.5)", 30, 16); c.fillStyle = metal; c.beginPath(); c.ellipse(0, 14, w / 2, 40 * S, 0, 0, 7); c.fill(); flat(c); c.fillStyle = "#DDE5F1"; c.beginPath(); c.ellipse(0, 6, w / 2 - 22, 28 * S, 0, 0, 7); c.fill();
  c.save(); c.translate(l * 60, -l * 470); c.rotate(l * 0.24); c.globalAlpha *= 1 - clamp((l - 0.55) / 0.4); const dome = c.createLinearGradient(-r, 0, r, 0); dome.addColorStop(0, "#7C89A2"); dome.addColorStop(0.24, "#F7FAFF"); dome.addColorStop(0.45, "#AAB6CA"); dome.addColorStop(0.8, "#E4EAF4"); dome.addColorStop(1, "#65718A"); shadow(c, "rgba(0,0,0,0.4)", 26, 10); c.fillStyle = dome; c.beginPath(); c.moveTo(-r, 6); c.bezierCurveTo(-r, -r * 1.1, r, -r * 1.1, r, 6); c.quadraticCurveTo(0, 40, -r, 6); c.closePath(); c.fill(); flat(c); c.beginPath(); c.arc(0, -r * 0.83, 25 * S, 0, 7); c.fill(); c.fillStyle = "rgba(255,255,255,0.75)"; c.beginPath(); c.ellipse(-r * 0.45, -r * 0.42, 17, 66, 0.5, 0, 7); c.fill(); c.restore();
  c.restore(); if (b) cascade(c, b, cx, cy + 108 * S, 38 * S, 8, C.white, t, lift - 0.3, out);
}

export const KINDS3 = ["day", "pour", "night", "list", "tape", "wall", "relief", "loupe", "fuse", "nap", "reboot", "errors", "beats", "player", "gauge", "flap", "range", "drops", "finder", "badge", "flies", "cloche"] as const;
const DRAW: Record<(typeof KINDS3)[number], (c: Ctx, m: MotionLayer, t: number, len: number) => void> = { day, pour, night, list, tape, wall, relief, loupe, fuse, nap, reboot, errors, beats, player, gauge, flap, range, drops, finder, badge, flies, cloche };

/** Draws one third-generation scene; false if `m` isn't one. */
export function drawMotion3(c: Ctx, H: number, u: number, m: MotionLayer, local: number, len: number): boolean {
  const f = (DRAW as Record<string, (typeof DRAW)["day"] | undefined>)[m.kind];
  if (!f) return false;
  U = u; VH = H / u;
  c.save();
  c.scale(u, u);
  f(c, m, local, len);
  c.restore();
  return true;
}
export { fr as spaced };
/** the tools of these scenes, for the full-screen ones (motion4.ts) */
export { C, clamp, lerp, seg, easeOut, easeOutExpo, easeIn, easeInOut, spring, ring, hash, exitOf, mark, mix, parts, font, shadow, flat, rr, track, cascade, block, tri, burst, plate };
export function units(u: number, h: number) { U = u; VH = h; }
