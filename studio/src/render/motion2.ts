// Motion design, second generation: the pieces a pro vlog uses, made for the trail and drawn frame-exact (the same in
// the preview and the export). One visual language for all of them:
// - the site's colours: night-blue glass, Ewan's orange, the turquoise of the land; Archivo very wide and very bold,
//   like a race bib, slanted a little as if moving;
// - springs that overshoot and settle, letters that come in one after the other, a fast blur on what moves fast;
// - frosted glass over the picture (the picture itself, blurred, under a night tint), soft shadows, thin light edges.
// Pieces: title (kinetic title), stat (rolling counter), place (dropped pin and its label), route (the day's line
// drawing itself over its elevation profile, with live counters), sticker (a die-cut sticker that pops), impact (a
// huge word that slams in), cta (a button that gets tapped). Sizes are on the frame's short side (u = 1 for 1080).

import type { MotionLayer } from "../types";
import { FONT, stretchKeyword } from "./draw";

type Ctx = CanvasRenderingContext2D;

const P = { navy: "#0C1526", ink: "#070E1B", orange: "#FF6B12", orange2: "#FF9A52", teal: "#5CD6E6", white: "#F3F6FB", muted: "#A9B6CC" };

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const easeOutExpo = (x: number) => { const t = clamp(x); return t >= 1 ? 1 : 1 - Math.pow(2, -10 * t); };
const easeIn = (x: number) => Math.pow(clamp(x), 3);
const easeInOut = (x: number) => { const t = clamp(x); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const easeInBack = (x: number) => { const t = clamp(x); const c = 1.9; return (c + 1) * t * t * t - c * t * t; };
/** a damped spring from 0 to 1 (overshoots, then settles): w how fast, z how much it rings (lower = more) */
function spring(t: number, w = 15, z = 0.45): number {
  if (t <= 0) return 0;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
}
/** how far into its exit a piece is (0 → 1 over the last `d` seconds) */
const exitOf = (local: number, len: number, d: number) => clamp((local - (len - d)) / d);
/** a smooth, repeatable wobble (for shakes): same t, same value */
const noise = (t: number, seed: number) => Math.sin(t * 61.7 + seed * 12.9) * 0.6 + Math.sin(t * 37.3 + seed * 4.1) * 0.4;

function font(ctx: Ctx, px: number, weight: number, width = 100) {
  const kw = stretchKeyword(width);
  ctx.font = `${kw === "normal" ? "" : kw + " "}${Math.round(weight)} ${Math.max(1, Math.round(px))}px ${FONT}`;
  if ("fontStretch" in ctx) ctx.fontStretch = kw as CanvasFontStretch;
}
/** text drawn letter by letter with extra spacing (canvas letter-spacing isn't everywhere); returns its width */
function tracked(ctx: Ctx, s: string, x: number, y: number, track: number, draw = true): number {
  let w = 0;
  const chars = [...s];
  chars.forEach((ch, i) => {
    if (draw) ctx.fillText(ch, x + w, y);
    w += ctx.measureText(ch).width + (i < chars.length - 1 ? track : 0);
  });
  return w;
}
function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k);
  ctx.arcTo(x + w, y + h, x, y + h, k);
  ctx.arcTo(x, y + h, x, y, k);
  ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
}

// ------------------------------------------------------------------ frosted glass
let scratch: HTMLCanvasElement | OffscreenCanvas | null = null;
const filterOK = typeof CanvasRenderingContext2D !== "undefined" && "filter" in CanvasRenderingContext2D.prototype;
/** The picture under (x, y, w, h), blurred (drawn small then big: a blur even where canvas filters don't exist). */
function frost(ctx: Ctx, x: number, y: number, w: number, h: number, u: number) {
  const sw = Math.max(2, Math.ceil(w / 10)), sh = Math.max(2, Math.ceil(h / 10));
  if (!scratch) scratch = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(sw, sh) : Object.assign(document.createElement("canvas"), { width: sw, height: sh });
  if (scratch.width < sw || scratch.height < sh) { scratch.width = Math.max(scratch.width, sw); scratch.height = Math.max(scratch.height, sh); }
  const s = scratch.getContext("2d") as CanvasRenderingContext2D | null;
  if (!s) return;
  s.clearRect(0, 0, scratch.width, scratch.height);
  s.imageSmoothingEnabled = true;
  s.imageSmoothingQuality = "high";
  const pad = 24 * u;
  try {
    s.drawImage(ctx.canvas as CanvasImageSource, x - pad, y - pad, w + 2 * pad, h + 2 * pad, 0, 0, sw, sh);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (filterOK) ctx.filter = `blur(${Math.round(4 * u)}px)`;
    ctx.drawImage(scratch as CanvasImageSource, 0, 0, sw, sh, x - pad, y - pad, w + 2 * pad, h + 2 * pad);
    ctx.restore();
  } catch (_) { /* (a canvas that can't be read back: the tint alone) */ }
}
/** A glass panel: soft shadow, the picture blurred, a night tint, a light top edge and a thin light border. */
function glass(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, u: number, tint = 0.6) {
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.38)";
  ctx.shadowBlur = 34 * u;
  ctx.shadowOffsetY = 12 * u;
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = `rgba(7,14,27,${(tint * 0.5).toFixed(3)})`;
  ctx.fill();
  ctx.restore();
  ctx.save();
  rr(ctx, x, y, w, h, r);
  ctx.clip();
  frost(ctx, x, y, w, h, u);
  ctx.fillStyle = `rgba(12,21,38,${tint})`;
  ctx.fillRect(x, y, w, h);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, "rgba(255,255,255,0.13)");
  g.addColorStop(0.35, "rgba(255,255,255,0.02)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  ctx.restore();
  ctx.save();
  rr(ctx, x + 0.75 * u, y + 0.75 * u, w - 1.5 * u, h - 1.5 * u, r);
  ctx.strokeStyle = "rgba(255,255,255,0.16)";
  ctx.lineWidth = 1.5 * u;
  ctx.stroke();
  ctx.restore();
}

// ------------------------------------------------------------------ icons (white line drawings, centred, s = their size)
export const ICONS = ["foot", "food", "alert", "mountain", "steps", "flag", "pin", "link", "rain", "moon", "sun", "heart", "camera", "drop"] as const;
function icon(ctx: Ctx, name: string, cx: number, cy: number, s: number, color: string) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = s * 0.09;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const k = s / 2;
  const dot = (x: number, y: number, r: number) => { ctx.beginPath(); ctx.ellipse(x * k, y * k, r * k, r * k * 1.15, 0, 0, Math.PI * 2); ctx.fill(); };
  switch (name) {
    case "foot": {   // a bare footprint
      ctx.beginPath(); ctx.ellipse(0.05 * k, 0.28 * k, 0.36 * k, 0.6 * k, -0.12, 0, Math.PI * 2); ctx.fill();
      dot(-0.42, -0.5, 0.13); dot(-0.15, -0.68, 0.12); dot(0.1, -0.72, 0.11); dot(0.33, -0.64, 0.1); dot(0.52, -0.5, 0.09);
      break;
    }
    case "steps": {  // two footprints walking
      ctx.save(); ctx.translate(-0.3 * k, 0.15 * k); ctx.scale(0.62, 0.62); ctx.rotate(-0.2);
      ctx.beginPath(); ctx.ellipse(0, 0.28 * k, 0.36 * k, 0.6 * k, 0, 0, Math.PI * 2); ctx.fill(); dot(-0.3, -0.55, 0.14); dot(0.05, -0.72, 0.13); dot(0.38, -0.6, 0.12);
      ctx.restore();
      ctx.save(); ctx.translate(0.32 * k, -0.25 * k); ctx.scale(0.62, 0.62); ctx.rotate(0.2);
      ctx.beginPath(); ctx.ellipse(0, 0.28 * k, 0.36 * k, 0.6 * k, 0, 0, Math.PI * 2); ctx.fill(); dot(-0.3, -0.55, 0.14); dot(0.05, -0.72, 0.13); dot(0.38, -0.6, 0.12);
      ctx.restore();
      break;
    }
    case "food": {   // fork and knife
      ctx.beginPath(); ctx.moveTo(-0.38 * k, -0.8 * k); ctx.lineTo(-0.38 * k, -0.25 * k); ctx.moveTo(-0.62 * k, -0.8 * k); ctx.lineTo(-0.62 * k, -0.38 * k);
      ctx.quadraticCurveTo(-0.62 * k, -0.15 * k, -0.5 * k, -0.15 * k); ctx.moveTo(-0.14 * k, -0.8 * k); ctx.lineTo(-0.14 * k, -0.38 * k);
      ctx.quadraticCurveTo(-0.14 * k, -0.15 * k, -0.26 * k, -0.15 * k); ctx.moveTo(-0.38 * k, -0.15 * k); ctx.lineTo(-0.38 * k, 0.82 * k); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0.4 * k, 0.82 * k); ctx.lineTo(0.4 * k, -0.82 * k); ctx.quadraticCurveTo(0.78 * k, -0.5 * k, 0.66 * k, 0.05 * k); ctx.lineTo(0.4 * k, 0.05 * k); ctx.stroke();
      break;
    }
    case "alert": {  // a warning triangle
      ctx.beginPath(); ctx.moveTo(0, -0.82 * k); ctx.lineTo(0.86 * k, 0.7 * k); ctx.lineTo(-0.86 * k, 0.7 * k); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -0.3 * k); ctx.lineTo(0, 0.2 * k); ctx.stroke(); dot(0, 0.46, 0.08);
      break;
    }
    case "mountain": {
      ctx.beginPath(); ctx.moveTo(-0.9 * k, 0.7 * k); ctx.lineTo(-0.28 * k, -0.45 * k); ctx.lineTo(0.05 * k, 0.12 * k); ctx.lineTo(0.38 * k, -0.7 * k); ctx.lineTo(0.92 * k, 0.7 * k); ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0.22 * k, -0.3 * k); ctx.lineTo(0.38 * k, -0.42 * k); ctx.lineTo(0.54 * k, -0.3 * k); ctx.stroke();
      break;
    }
    case "flag": {
      ctx.beginPath(); ctx.moveTo(-0.55 * k, 0.85 * k); ctx.lineTo(-0.55 * k, -0.85 * k); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-0.55 * k, -0.8 * k); ctx.quadraticCurveTo(0, -0.5 * k, 0.65 * k, -0.78 * k); ctx.lineTo(0.65 * k, -0.05 * k); ctx.quadraticCurveTo(0, 0.2 * k, -0.55 * k, -0.08 * k); ctx.closePath(); ctx.fill();
      break;
    }
    case "pin": {
      ctx.beginPath(); ctx.moveTo(0, 0.85 * k); ctx.bezierCurveTo(-0.3 * k, 0.4 * k, -0.62 * k, 0.05 * k, -0.62 * k, -0.25 * k);
      ctx.arc(0, -0.25 * k, 0.62 * k, Math.PI, 0); ctx.bezierCurveTo(0.62 * k, 0.05 * k, 0.3 * k, 0.4 * k, 0, 0.85 * k); ctx.stroke(); dot(0, -0.25, 0.2);
      break;
    }
    case "link": {
      ctx.save(); ctx.rotate(-Math.PI / 4);
      rr(ctx, -0.95 * k, -0.3 * k, 1.05 * k, 0.6 * k, 0.3 * k); ctx.stroke();
      rr(ctx, -0.1 * k, -0.3 * k, 1.05 * k, 0.6 * k, 0.3 * k); ctx.stroke();
      ctx.restore();
      break;
    }
    case "rain": {
      ctx.beginPath(); ctx.arc(-0.3 * k, -0.15 * k, 0.38 * k, Math.PI * 0.9, Math.PI * 1.75); ctx.arc(0.18 * k, -0.3 * k, 0.45 * k, Math.PI * 1.15, Math.PI * 1.95);
      ctx.arc(0.55 * k, 0.0, 0.3 * k, Math.PI * 1.5, Math.PI * 0.5); ctx.lineTo(-0.35 * k, 0.3 * k); ctx.arc(-0.35 * k, 0.0, 0.3 * k, Math.PI * 0.5, Math.PI * 1.1); ctx.stroke();
      for (const x of [-0.4, 0, 0.4]) { ctx.beginPath(); ctx.moveTo(x * k, 0.5 * k); ctx.lineTo((x - 0.1) * k, 0.82 * k); ctx.stroke(); }
      break;
    }
    case "moon": {
      ctx.beginPath(); ctx.arc(0, 0, 0.72 * k, Math.PI * 0.35, Math.PI * 1.65); ctx.quadraticCurveTo(-0.1 * k, 0, 0.42 * k, 0.6 * k); ctx.stroke();
      break;
    }
    case "sun": {
      ctx.beginPath(); ctx.arc(0, 0, 0.36 * k, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 0.6 * k, Math.sin(a) * 0.6 * k); ctx.lineTo(Math.cos(a) * 0.86 * k, Math.sin(a) * 0.86 * k); ctx.stroke(); }
      break;
    }
    case "heart": {
      ctx.beginPath(); ctx.moveTo(0, 0.75 * k); ctx.bezierCurveTo(-1.0 * k, 0.05 * k, -0.6 * k, -0.85 * k, 0, -0.35 * k); ctx.bezierCurveTo(0.6 * k, -0.85 * k, 1.0 * k, 0.05 * k, 0, 0.75 * k); ctx.fill();
      break;
    }
    case "camera": {
      rr(ctx, -0.85 * k, -0.45 * k, 1.7 * k, 1.15 * k, 0.18 * k); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-0.35 * k, -0.45 * k); ctx.lineTo(-0.22 * k, -0.68 * k); ctx.lineTo(0.22 * k, -0.68 * k); ctx.lineTo(0.35 * k, -0.45 * k); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0.12 * k, 0.32 * k, 0, Math.PI * 2); ctx.stroke();
      break;
    }
    case "drop": {
      ctx.beginPath(); ctx.moveTo(0, -0.85 * k); ctx.bezierCurveTo(0.2 * k, -0.4 * k, 0.62 * k, -0.05 * k, 0.62 * k, 0.3 * k); ctx.arc(0, 0.3 * k, 0.62 * k, 0, Math.PI); ctx.bezierCurveTo(-0.62 * k, -0.05 * k, -0.2 * k, -0.4 * k, 0, -0.85 * k); ctx.fill();
      break;
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ title: a kinetic title
function title(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const [main = "", second = ""] = (m.text ?? "").split("/").map((s) => s.trim());
  const chars = [...main.toUpperCase()];
  if (!chars.length) return;
  const S = m.size || 1;
  let px = 170 * u * S;
  font(ctx, px, 900, 125);
  const fitW = W * 0.84;
  const raw = chars.reduce((a, c) => a + ctx.measureText(c).width, 0);
  if (raw > fitW) { px *= fitW / raw; font(ctx, px, 900, 125); }
  const ws = chars.map((c) => ctx.measureText(c).width);
  const tw = ws.reduce((a, b) => a + b, 0);
  const cx = m.x * W, cy = m.y * H;
  const base = cy + px * 0.34;
  const skew = -0.16;
  const out = exitOf(local, len, 0.4);
  const push = 1 + 0.035 * clamp(local / Math.max(0.5, len));
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(push, push);
  ctx.translate(-cx, -cy);

  // the orange bib bar, slanted, sliding in under the letters (and out to the right)
  const barIn = easeOutExpo((local - 0.02) / 0.42);
  const barOut = easeIn(out * 1.3);
  const bx0 = cx - tw / 2 - px * 0.18, bx1 = cx + tw / 2 + px * 0.14;
  const by = base + px * 0.06, bh = px * 0.16;
  const left = lerp(bx0, bx1, barOut), right = lerp(bx0, bx1, barIn);
  if (right > left + 1) {
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(left + bh * 0.6, by); ctx.lineTo(right + bh * 0.6, by); ctx.lineTo(right, by + bh); ctx.lineTo(left, by + bh); ctx.closePath();
    const g = ctx.createLinearGradient(bx0, 0, bx1, 0);
    g.addColorStop(0, P.orange); g.addColorStop(1, P.orange2);
    ctx.fillStyle = g;
    ctx.shadowColor = "rgba(255,107,18,0.55)"; ctx.shadowBlur = 26 * u;
    ctx.fill();
    // a light sweep along the bar
    const sw = clamp((local - 0.55) / 0.7);
    if (sw > 0 && sw < 1) {
      ctx.clip();
      const sx = lerp(bx0 - px, bx1 + px, easeInOut(sw));
      const s = ctx.createLinearGradient(sx - px * 0.5, 0, sx + px * 0.5, 0);
      s.addColorStop(0, "rgba(255,255,255,0)"); s.addColorStop(0.5, "rgba(255,255,255,0.65)"); s.addColorStop(1, "rgba(255,255,255,0)");
      ctx.shadowBlur = 0; ctx.fillStyle = s; ctx.fillRect(bx0 - px, by, bx1 - bx0 + 2 * px, bh);
    }
    ctx.restore();
  }

  // the letters rise from behind the bar, one after the other, with a fast blur while they move
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, by + bh * 0.25);
  ctx.clip();
  font(ctx, px, 900, 125);
  ctx.textBaseline = "alphabetic";
  let x = cx - tw / 2;
  chars.forEach((ch, i) => {
    const ti = 0.08 + i * 0.045;
    const pos = (tt: number) => {
      const p = spring(tt - ti, 17, 0.5);
      const q = easeIn(clamp((tt - (len - 0.4) - i * 0.03) / 0.26));
      return { dy: (1 - p) * px * 1.05 - q * px * 1.15, a: clamp((tt - ti) / 0.06) * (1 - q) };
    };
    const now = pos(local), prev = pos(local - 1 / 45), prev2 = pos(local - 2 / 45);
    const speed = Math.abs(now.dy - prev.dy) / (px * 0.05);
    const ghosts = speed > 1 ? [[prev2, 0.16], [prev, 0.3]] as const : [];
    for (const [g, a] of ghosts) {
      ctx.save(); ctx.globalAlpha = a * g.a; ctx.fillStyle = P.white;
      ctx.translate(x, base + g.dy); ctx.transform(1, 0, skew, 1, 0, 0); ctx.fillText(ch, 0, 0); ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = now.a;
    ctx.translate(x, base + now.dy);
    ctx.transform(1, 0, skew, 1, 0, 0);
    ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 22 * u; ctx.shadowOffsetY = 8 * u;
    ctx.fillStyle = P.white;
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    x += ws[i];
  });
  ctx.restore();

  // the second line: wide, spaced, turquoise, wiped in from the left after a pulsing dot
  if (second) {
    let sp = 38 * u * S;
    font(ctx, sp, 760, 125);
    let w2 = tracked(ctx, second.toUpperCase(), 0, 0, sp * 0.22, false);
    if (w2 + sp * 1.4 > W * 0.88) { sp *= (W * 0.88) / (w2 + sp * 1.4); font(ctx, sp, 760, 125); w2 = tracked(ctx, second.toUpperCase(), 0, 0, sp * 0.22, false); }
    const track = sp * 0.22;
    const y2 = by + bh + sp * 1.55;
    const x2 = cx - w2 / 2 + sp * 0.5;
    const wipe = easeOutExpo((local - 0.42) / 0.55) * (1 - easeIn(out * 1.6));
    if (wipe > 0.001) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x2 - sp * 1.4, y2 - sp * 1.2, (w2 + sp * 1.6) * wipe + sp * 0.2, sp * 1.8);
      ctx.clip();
      const pulse = 0.5 + 0.5 * Math.sin(local * 5);
      ctx.fillStyle = P.orange;
      ctx.shadowColor = P.orange; ctx.shadowBlur = (8 + 10 * pulse) * u;
      ctx.beginPath(); ctx.arc(x2 - sp * 0.85, y2 - sp * 0.36, sp * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 12 * u; ctx.shadowOffsetY = 3 * u;
      ctx.fillStyle = P.teal;
      tracked(ctx, second.toUpperCase(), x2, y2, track);
      ctx.restore();
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ stat: a rolling counter on glass
function digitsOf(n: number): string {
  return String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}
function stat(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const S = m.size || 1;
  const to = m.to ?? 0;
  const unit = (m.text ?? "").toUpperCase();
  const label = (m.sub ?? "").toUpperCase();
  const ic = m.icon ?? (/D\+|M\b/.test(unit) ? "mountain" : "steps");
  const str = (to < 0 ? "-" : "") + digitsOf(to);
  const px = 118 * u * S;
  font(ctx, px, 900, 110);
  const dw = Math.max(...[..."0123456789"].map((d) => ctx.measureText(d).width));
  const gap = dw * 0.28;
  const cols = [...str];
  const numW = cols.reduce((a, c) => a + (c === " " ? gap : dw), 0);
  const upx = px * 0.36;
  font(ctx, upx, 860, 120);
  const unitW = unit ? tracked(ctx, unit, 0, 0, upx * 0.08, false) : 0;
  const lpx = 24 * u * S;
  const iconD = px * 0.82;
  const padX = px * 0.32, h = px * 1.28;
  const w = padX + iconD + px * 0.26 + numW + (unit ? px * 0.2 + unitW : 0) + padX;
  const cx = m.x * W, cy = m.y * H;
  const x = cx - w / 2, y = cy - h / 2;
  const enter = spring(local, 13, 0.55);
  const out = easeIn(exitOf(local, len, 0.32));
  ctx.save();
  ctx.globalAlpha = clamp(local / 0.14) * (1 - out);
  ctx.translate(cx, cy);
  ctx.scale(lerp(0.72, 1, enter) * (1 - out * 0.15), lerp(0.72, 1, enter) * (1 - out * 0.6));
  ctx.translate(-cx, -cy);
  glass(ctx, x, y, w, h, h / 2, u, 0.58);
  // the orange disc and its icon
  const icx = x + padX + iconD / 2, icy = cy;
  const ip = spring(local - 0.08, 16, 0.4);
  ctx.save();
  ctx.translate(icx, icy); ctx.scale(ip, ip); ctx.rotate((1 - ip) * -0.8);
  const og = ctx.createLinearGradient(0, -iconD / 2, 0, iconD / 2);
  og.addColorStop(0, P.orange2); og.addColorStop(1, P.orange);
  ctx.fillStyle = og; ctx.shadowColor = "rgba(255,107,18,0.6)"; ctx.shadowBlur = 20 * u;
  ctx.beginPath(); ctx.arc(0, 0, iconD / 2, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  icon(ctx, ic, 0, 0, iconD * 0.56, P.white);
  ctx.restore();
  // the digits roll in their columns, the left ones first, the right ones spinning longer
  font(ctx, px, 900, 110);
  ctx.textBaseline = "middle";
  ctx.textAlign = "center";
  let colX = x + padX + iconD + px * 0.26;
  const digitIdx = cols.map((c, i) => (c >= "0" && c <= "9" ? i : -1)).filter((i) => i >= 0);
  const lineH = px * 1.02;
  cols.forEach((c, i) => {
    if (c === " ") { colX += gap; return; }
    if (c === "-") { ctx.fillStyle = P.white; ctx.fillText("-", colX + dw / 2, cy); colX += dw; return; }
    const order = digitIdx.indexOf(i);
    const spins = 1 + (digitIdx.length - 1 - order);
    const target = Number(c) + 10 * spins;
    const t0 = 0.22 + order * 0.07, dur = 0.85 + spins * 0.12;
    const r = 1 - Math.pow(1 - clamp((local - t0) / dur), 4);
    const pos = r * target;
    const i0 = Math.floor(pos), f = pos - i0;
    ctx.save();
    ctx.beginPath(); ctx.rect(colX - 2 * u, cy - lineH * 0.56, dw + 4 * u, lineH * 1.12); ctx.clip();
    for (const [d, oy] of [[i0, -f], [i0 + 1, 1 - f]] as const) {
      const yy = cy + oy * lineH;
      const a = clamp(1 - Math.abs(oy) * 1.25);
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      ctx.fillStyle = P.white;
      ctx.fillText(String(((d % 10) + 10) % 10), colX + dw / 2, yy);
    }
    ctx.restore();
    colX += dw;
  });
  // the unit, sliding in once the numbers have nearly landed
  if (unit) {
    const ua = easeOut((local - 0.75) / 0.35);
    font(ctx, upx, 860, 120);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.save();
    ctx.globalAlpha *= ua;
    ctx.fillStyle = P.teal;
    tracked(ctx, unit, colX + px * 0.2 - (1 - ua) * 20 * u, cy + px * 0.33, upx * 0.08);
    ctx.restore();
  }
  ctx.restore();
  // the label above the pill, small and spaced
  if (label) {
    const la = easeOut((local - 0.3) / 0.35) * (1 - out);
    font(ctx, lpx, 760, 125);
    ctx.save();
    ctx.globalAlpha = la;
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = P.white;
    ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 10 * u;
    tracked(ctx, label, x + h * 0.42, y - 12 * u - (1 - la) * 8 * u, lpx * 0.28);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ place: a pin drops, a line runs to its name
function pinPath(ctx: Ctx, R: number) {
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-R * 0.55, -R * 0.75, -R, -R * 1.15, -R, -R * 1.62);
  ctx.arc(0, -R * 1.62, R, Math.PI, 0);
  ctx.bezierCurveTo(R, -R * 1.15, R * 0.55, -R * 0.75, 0, 0);
  ctx.closePath();
}
function place(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const S = m.size || 1;
  const R = 30 * u * S;
  const px0 = m.x * W, py0 = m.y * H;
  const right = m.x < 0.55;
  const dir = right ? 1 : -1;
  const out = exitOf(local, len, 0.38);
  const fall = 0.3;
  const land = local - fall;
  // the pin
  const drop = local < fall ? -260 * u * S * (1 - easeIn(local / fall)) : 0;
  const sq = land > 0 ? 0.32 * Math.exp(-11 * land) * Math.cos(26 * land) : 0;
  const pout = easeInBack(clamp((out - 0.45) / 0.55));
  ctx.save();
  // its shadow on the ground, and the rings of its landing
  const sh = clamp(local / fall);
  ctx.save();
  ctx.globalAlpha = 0.45 * sh * (1 - pout);
  ctx.fillStyle = "#000";
  ctx.beginPath(); ctx.ellipse(px0, py0, R * 0.8 * (0.5 + 0.5 * sh), R * 0.24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (land > 0) {
    for (const [d, c] of [[0, P.white], [0.16, P.orange]] as const) {
      const tt = land - d;
      if (tt <= 0 || tt > 0.8) continue;
      ctx.save();
      ctx.globalAlpha = (1 - tt / 0.8) * 0.8 * (1 - out);
      ctx.strokeStyle = c; ctx.lineWidth = 3 * u;
      ctx.beginPath(); ctx.ellipse(px0, py0, R * (0.4 + tt * 3.2), R * (0.12 + tt * 0.95), 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
    const beat = (land - 0.9) % 1.6;
    if (land > 0.9 && beat < 1) {
      ctx.save();
      ctx.globalAlpha = (1 - beat) * 0.35 * (1 - out);
      ctx.strokeStyle = P.orange; ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.ellipse(px0, py0, R * (0.4 + beat * 2), R * (0.12 + beat * 0.6), 0, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }
  }
  ctx.translate(px0, py0 + drop);
  ctx.scale((1 + sq * 0.8) * (1 - pout), (1 - sq) * (1 - pout));
  pinPath(ctx, R);
  const g = ctx.createLinearGradient(0, -R * 2.6, 0, 0);
  g.addColorStop(0, P.orange2); g.addColorStop(1, P.orange);
  ctx.fillStyle = g;
  ctx.shadowColor = "rgba(0,0,0,0.35)"; ctx.shadowBlur = 14 * u; ctx.shadowOffsetY = 6 * u;
  ctx.fill();
  ctx.shadowColor = "transparent";
  ctx.strokeStyle = P.white; ctx.lineWidth = 3 * u; ctx.stroke();
  ctx.fillStyle = P.white;
  ctx.beginPath(); ctx.arc(0, -R * 1.62, R * 0.38, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // the leader line and the label
  const name = (m.text ?? "").toUpperCase();
  const sub = (m.sub ?? "").toUpperCase();
  if (!name) return;
  const hx = px0, hy = py0 - R * 1.62;
  const lineIn = easeOut((local - 0.42) / 0.22), lineOut = easeIn(clamp((out - 0.2) / 0.5));
  const L = 70 * u * S;
  const npx = 46 * u * S, spx = 26 * u * S;
  font(ctx, npx, 880, 122);
  const nw = ctx.measureText(name).width;
  font(ctx, spx, 760, 120);
  const sw = sub ? tracked(ctx, sub, 0, 0, spx * 0.2, false) : 0;
  const padX = 26 * u * S;
  const cw = Math.max(nw, sw) + padX * 2, chh = (sub ? 112 : 78) * u * S;
  const lx0 = hx + dir * R * 1.15, lx1 = lx0 + dir * L;
  const cardX = right ? lx1 : lx1 - cw, cardY = hy - chh / 2;
  if (lineIn > 0) {
    const a = lerp(lx0, lx1, lineIn), b = lerp(lx0, lx1, lineOut);
    ctx.save();
    ctx.strokeStyle = P.white; ctx.lineWidth = 3 * u; ctx.lineCap = "round";
    ctx.shadowColor = "rgba(0,0,0,0.4)"; ctx.shadowBlur = 8 * u;
    ctx.beginPath(); ctx.moveTo(b, hy); ctx.lineTo(a, hy); ctx.stroke();
    ctx.restore();
  }
  const reveal = easeOutExpo((local - 0.58) / 0.45) * (1 - easeIn(clamp(out / 0.6)));
  if (reveal > 0.001) {
    ctx.save();
    ctx.beginPath();
    if (right) ctx.rect(cardX - 4 * u, cardY - 30 * u, (cw + 8 * u) * reveal, chh + 60 * u);
    else ctx.rect(cardX + cw + 4 * u - (cw + 8 * u) * reveal, cardY - 30 * u, (cw + 8 * u) * reveal, chh + 60 * u);
    ctx.clip();
    glass(ctx, cardX, cardY, cw, chh, 18 * u * S, u, 0.62);
    ctx.fillStyle = P.orange;
    ctx.fillRect(right ? cardX : cardX + cw - 5 * u, cardY + chh * 0.2, 5 * u, chh * 0.6);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    font(ctx, npx, 880, 122);
    ctx.fillStyle = P.white;
    ctx.fillText(name, cardX + padX, cardY + (sub ? chh * 0.5 : chh * 0.5 + npx * 0.36));
    if (sub) {
      const sa = easeOut((local - 0.85) / 0.3);
      font(ctx, spx, 760, 120);
      ctx.globalAlpha = sa;
      ctx.fillStyle = P.teal;
      tracked(ctx, sub, cardX + padX, cardY + chh * 0.82 + (1 - sa) * 10 * u, spx * 0.2);
    }
    ctx.restore();
  }
}

// ------------------------------------------------------------------ route: the day's line over its elevation profile
type Pt = [number, number];
function route(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const path = (m.path ?? []).filter((p) => Array.isArray(p) && p.length >= 2) as Pt[];
  if (path.length < 2) return;
  const elev = m.elev ?? [];
  const S = m.size || 1;
  const cw = Math.min(W * 0.9, 980 * u) * S;
  const hasStats = m.km !== undefined || m.gain !== undefined;
  const headH = 78 * u * S, mapH = cw * 0.52, statsH = hasStats ? 104 * u * S : 0, profH = elev.length > 1 ? cw * 0.17 : 0, pad = 26 * u * S;
  const ch = headH + mapH + statsH + profH + pad * (profH ? 1.2 : 0.8);
  const cx = m.x * W, cy = m.y * H;
  const x = cx - cw / 2, y = cy - ch / 2;
  const enter = spring(local, 11, 0.62);
  const out = easeIn(exitOf(local, len, 0.42));
  ctx.save();
  ctx.globalAlpha = clamp(local / 0.2) * (1 - out);
  ctx.translate(0, (1 - enter) * 90 * u + out * 70 * u);
  const sc = lerp(0.93, 1, enter);
  ctx.translate(cx, cy); ctx.scale(sc, sc); ctx.translate(-cx, -cy);
  glass(ctx, x, y, cw, ch, 34 * u * S, u, 0.66);

  // how far the line has drawn itself
  const drawT = Math.max(1.2, Math.min(3.4, len - 1.6));
  const p = easeInOut((local - 0.55) / drawT);

  // the header: a beating dot, the title; the live counters on the right
  const hy = y + headH * 0.62;
  ctx.save();
  const beat = 0.5 + 0.5 * Math.sin(local * 5.5);
  ctx.fillStyle = P.orange; ctx.shadowColor = P.orange; ctx.shadowBlur = (8 + 10 * beat) * u;
  ctx.beginPath(); ctx.arc(x + pad + 8 * u, hy - 9 * u, 8 * u * S, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  const tpx = 28 * u * S;
  font(ctx, tpx, 820, 125);
  ctx.fillStyle = P.white; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  tracked(ctx, (m.text ?? "").toUpperCase(), x + pad + 30 * u, hy, tpx * 0.18);
  // cumulative climb along the profile (the counter follows the line)
  const climb = (k: number) => {
    if (elev.length < 2) return 0;
    let up = 0, tot = 0;
    const last = (elev.length - 1) * clamp(k);
    for (let i = 1; i < elev.length; i++) {
      const d = Math.max(0, elev[i] - elev[i - 1]);
      tot += d;
      if (i <= last) up += d; else if (i - 1 < last) up += d * (last - (i - 1));
    }
    return tot > 0 ? up / tot : 0;
  };
  const kmNow = (m.km ?? 0) * p;
  const gainNow = (m.gain ?? 0) * climb(p);

  // the map: a faint grid, the whole line faint, the walked part drawing itself in orange with its glow
  const mx = x + pad, my = y + headH, mw = cw - pad * 2, mh = mapH;
  const lat0 = path.reduce((a, q) => a + q[1], 0) / path.length;
  const K = Math.cos((lat0 * Math.PI) / 180);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [lng, lat] of path) { x0 = Math.min(x0, lng * K); x1 = Math.max(x1, lng * K); y0 = Math.min(y0, -lat); y1 = Math.max(y1, -lat); }
  const s = Math.min((mw * 0.8) / Math.max(1e-9, x1 - x0), (mh * 0.78) / Math.max(1e-9, y1 - y0));
  const ox = mx + mw / 2 - ((x0 + x1) / 2) * s, oy = my + mh / 2 - ((y0 + y1) / 2) * s;
  // a slow camera drift: the map breathes a little while the line draws
  const zoom = 1 + 0.06 * easeInOut(local / Math.max(1, len));
  const pt = (q: Pt): Pt => {
    const X = ox + q[0] * K * s, Y = oy - q[1] * s;
    return [mx + mw / 2 + (X - mx - mw / 2) * zoom, my + mh / 2 + (Y - my - mh / 2) * zoom];
  };
  ctx.save();
  rr(ctx, mx, my, mw, mh, 20 * u * S);
  ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,0.07)";
  const step = 34 * u * S;
  for (let gx = mx + step / 2; gx < mx + mw; gx += step) for (let gy = my + step / 2; gy < my + mh; gy += step) {
    ctx.beginPath(); ctx.arc(gx, gy, 1.7 * u, 0, Math.PI * 2); ctx.fill();
  }
  const pts = path.map(pt);
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  ctx.lineJoin = "round"; ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(255,255,255,0.2)";
  ctx.lineWidth = 6 * u * S;
  ctx.beginPath(); pts.forEach(([a, b], i) => (i ? ctx.lineTo(a, b) : ctx.moveTo(a, b))); ctx.stroke();
  const goal = total * clamp(p);
  let head: Pt = pts[0];
  if (p > 0) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      if (cum[i] <= goal) { ctx.lineTo(pts[i][0], pts[i][1]); head = pts[i]; continue; }
      const f = (goal - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
      head = [lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)];
      ctx.lineTo(head[0], head[1]);
      break;
    }
    ctx.save();
    ctx.strokeStyle = P.orange; ctx.lineWidth = 9 * u * S;
    ctx.shadowColor = "rgba(255,107,18,0.9)"; ctx.shadowBlur = 22 * u;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#FFC79E"; ctx.lineWidth = 3 * u * S;
    ctx.stroke();
    ctx.restore();
  }
  // the start (turquoise) and, once reached, the end (an orange flag)
  const [na = "", nb = ""] = (m.sub ?? "").split("→").map((q) => q.trim().toUpperCase());
  const tag = (q: Pt, name: string, color: string, k: number, above: boolean) => {
    if (k <= 0) return;
    ctx.save();
    ctx.translate(q[0], q[1]);
    ctx.scale(k, k);
    ctx.fillStyle = color; ctx.strokeStyle = P.white; ctx.lineWidth = 3.5 * u;
    ctx.shadowColor = color; ctx.shadowBlur = 16 * u;
    ctx.beginPath(); ctx.arc(0, 0, 11 * u * S, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
    if (!name) return;
    const npx = 22 * u * S;
    font(ctx, npx, 840, 120);
    const w = tracked(ctx, name, 0, 0, npx * 0.14, false) + 24 * u;
    const th = npx * 1.75;
    let tx = q[0] - w / 2;
    tx = Math.min(Math.max(tx, mx + 8 * u), mx + mw - w - 8 * u);
    const ty = above ? q[1] - 26 * u - th : q[1] + 24 * u;
    ctx.save();
    ctx.globalAlpha *= clamp(k);
    rr(ctx, tx, ty, w, th, th / 2);
    ctx.fillStyle = "rgba(7,14,27,0.78)"; ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 2 * u; ctx.stroke();
    ctx.fillStyle = P.white; ctx.textAlign = "left"; ctx.textBaseline = "middle";
    tracked(ctx, name, tx + 12 * u, ty + th / 2 + 1 * u, npx * 0.14);
    ctx.restore();
  };
  const startAbove = pts[0][1] > my + mh * 0.5;
  const endAbove = pts[pts.length - 1][1] > my + mh * 0.5;
  tag(pts[0], na, P.teal, spring(local - 0.35, 15, 0.45), startAbove);
  if (p >= 0.995) tag(pts[pts.length - 1], nb, P.orange, spring(local - 0.55 - drawT, 15, 0.4), endAbove);
  // the head: a white dot in an orange ring, with a ping
  if (p > 0 && p < 0.995) {
    const ping = (local * 1.6) % 1;
    ctx.save();
    ctx.globalAlpha *= 1 - ping;
    ctx.strokeStyle = P.orange; ctx.lineWidth = 2.5 * u;
    ctx.beginPath(); ctx.arc(head[0], head[1], (12 + 26 * ping) * u * S, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
    ctx.fillStyle = P.white; ctx.strokeStyle = P.orange; ctx.lineWidth = 4 * u;
    ctx.beginPath(); ctx.arc(head[0], head[1], 9 * u * S, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
  // a small north arrow
  ctx.save();
  ctx.translate(mx + mw - 30 * u, my + 34 * u);
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  ctx.beginPath(); ctx.moveTo(0, -14 * u); ctx.lineTo(8 * u, 8 * u); ctx.lineTo(0, 3 * u); ctx.lineTo(-8 * u, 8 * u); ctx.closePath(); ctx.fill();
  font(ctx, 15 * u, 800, 110); ctx.textAlign = "center"; ctx.fillText("N", 0, 26 * u);
  ctx.restore();
  ctx.restore();

  // the live counters, big, on their own row: distance in orange (Ewan), climb in white, each with its small unit
  if (hasStats) {
    const vpx = 66 * u * S, upx = 22 * u * S;
    const base = my + mh + statsH * 0.74;
    const counter = (cx0: number, value: string, unit: string, label: string, color: string) => {
      font(ctx, 18 * u * S, 760, 125);
      ctx.fillStyle = P.muted; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
      tracked(ctx, label, cx0, base - vpx * 0.86, 18 * u * S * 0.26);
      font(ctx, vpx, 900, 112);
      ctx.fillStyle = color;
      ctx.fillText(value, cx0, base);
      const vw = ctx.measureText(value).width;
      font(ctx, upx, 820, 120);
      ctx.fillStyle = P.white;
      tracked(ctx, unit, cx0 + vw + 10 * u, base, upx * 0.12);
    };
    if (m.km !== undefined) counter(x + pad + 6 * u, kmNow >= 10 || p >= 1 ? String(Math.round(kmNow)) : kmNow.toFixed(1).replace(".", ","), "KM", "DISTANCE", P.orange2);
    if (m.gain !== undefined) counter(x + cw * 0.52, `+${Math.round(gainNow)}`, "M", "D+", P.white);
  }

  // the elevation profile, filling with the line
  if (profH > 0) {
    const px0 = x + pad, py0 = my + mh + statsH + pad * 0.3, pw = cw - pad * 2, ph = profH;
    let lo = Math.min(...elev), hi = Math.max(...elev);
    const span = Math.max(1, hi - lo);
    lo -= span * 0.12; hi += span * 0.18;
    const ex = (i: number) => px0 + (pw * i) / (elev.length - 1);
    const ey = (v: number) => py0 + ph - ((v - lo) / (hi - lo)) * ph;
    const area = (upTo: number) => {
      ctx.beginPath();
      ctx.moveTo(px0, py0 + ph);
      const last = (elev.length - 1) * clamp(upTo);
      for (let i = 0; i < elev.length; i++) {
        if (i > last) { const f = last - (i - 1); ctx.lineTo(lerp(ex(i - 1), ex(i), f), lerp(ey(elev[i - 1]), ey(elev[i]), f)); break; }
        ctx.lineTo(ex(i), ey(elev[i]));
      }
      const endX = upTo >= 1 ? ex(elev.length - 1) : lerp(px0, ex(elev.length - 1), clamp(upTo));
      ctx.lineTo(endX, py0 + ph);
      ctx.closePath();
    };
    ctx.save();
    const g = ctx.createLinearGradient(0, py0, 0, py0 + ph);
    g.addColorStop(0, "rgba(92,214,230,0.28)"); g.addColorStop(1, "rgba(92,214,230,0.02)");
    area(1); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = "rgba(92,214,230,0.55)"; ctx.lineWidth = 2 * u;
    ctx.beginPath(); elev.forEach((v, i) => (i ? ctx.lineTo(ex(i), ey(v)) : ctx.moveTo(ex(i), ey(v)))); ctx.stroke();
    if (p > 0) {
      const g2 = ctx.createLinearGradient(0, py0, 0, py0 + ph);
      g2.addColorStop(0, "rgba(255,107,18,0.55)"); g2.addColorStop(1, "rgba(255,107,18,0.05)");
      area(p); ctx.fillStyle = g2; ctx.fill();
      const last = (elev.length - 1) * clamp(p);
      const i1 = Math.min(elev.length - 1, Math.floor(last) + 1), f = last - Math.floor(last);
      const hx = lerp(ex(Math.floor(last)), ex(i1), f), hv = lerp(elev[Math.floor(last)], elev[i1], f);
      ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineWidth = 1.5 * u;
      ctx.beginPath(); ctx.moveTo(hx, py0); ctx.lineTo(hx, py0 + ph); ctx.stroke();
      ctx.fillStyle = P.white; ctx.strokeStyle = P.orange; ctx.lineWidth = 3 * u;
      ctx.beginPath(); ctx.arc(hx, ey(hv), 7 * u * S, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }
  ctx.restore();
}

// ------------------------------------------------------------------ sticker: a die-cut sticker that pops
function sticker(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const S = m.size || 1;
  const text = (m.text ?? "").toUpperCase();
  const sub = (m.sub ?? "").toUpperCase();
  const tone = m.tone === "glacier" ? "teal" : m.tone === "marker" ? "orange" : "night";
  const bg = tone === "orange" ? P.orange : tone === "teal" ? P.teal : P.navy;
  const fg = tone === "teal" ? P.ink : P.white;
  const tpx = 50 * u * S, spx = 24 * u * S;
  font(ctx, tpx, 900, 118);
  const tw = ctx.measureText(text).width;
  font(ctx, spx, 800, 120);
  const sw = sub ? tracked(ctx, sub, 0, 0, spx * 0.18, false) : 0;
  const iconS = m.icon ? 62 * u * S : 0;
  const pad = 26 * u * S;
  const w = pad + (iconS ? iconS + 20 * u * S : 0) + Math.max(tw, sw) + pad;
  const h = (sub ? 124 : 96) * u * S;
  const cx = m.x * W, cy = m.y * H;
  const tilt = (m.x < 0.5 ? -1 : 1) * 0.06;
  const k = spring(local, 17, 0.3);
  const out = exitOf(local, len, 0.28);
  const q = easeInBack(out);
  const scale = Math.max(0, k * (1 - q));
  const rot = tilt + (1 - clamp(k)) * -0.55 + out * 0.35 + Math.sin(local * 2.3) * 0.012;
  const bob = Math.sin(local * 3.4) * 3 * u;
  // a burst of short lines as it lands
  const bt = local - 0.12;
  if (bt > 0 && bt < 0.42) {
    ctx.save();
    ctx.translate(cx, cy + bob);
    const r0 = Math.hypot(w, h) / 2 + 10 * u;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + 0.3;
      const d0 = r0 + bt * 60 * u, d1 = d0 + 34 * u * (1 - bt / 0.42);
      ctx.strokeStyle = i % 2 ? P.white : P.orange;
      ctx.globalAlpha = 1 - bt / 0.42;
      ctx.lineWidth = 5 * u; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * d0 * 0.9, Math.sin(a) * d0 * 0.55); ctx.lineTo(Math.cos(a) * d1 * 0.9, Math.sin(a) * d1 * 0.55); ctx.stroke();
    }
    ctx.restore();
  }
  if (scale <= 0.001) return;
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.rotate(rot);
  ctx.scale(scale, scale);
  // the white die-cut edge with its shadow, then the sticker itself
  const e = 8 * u * S;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.42)"; ctx.shadowBlur = 26 * u; ctx.shadowOffsetY = 12 * u;
  rr(ctx, -w / 2 - e, -h / 2 - e, w + 2 * e, h + 2 * e, 26 * u * S + e);
  ctx.fillStyle = "#FFFFFF"; ctx.fill();
  ctx.restore();
  rr(ctx, -w / 2, -h / 2, w, h, 26 * u * S);
  const g = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  g.addColorStop(0, tone === "night" ? "#18294A" : tone === "teal" ? "#8CE6F0" : P.orange2);
  g.addColorStop(1, bg);
  ctx.fillStyle = g; ctx.fill();
  // a glossy streak
  ctx.save();
  rr(ctx, -w / 2, -h / 2, w, h, 26 * u * S); ctx.clip();
  const gl = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  gl.addColorStop(0.0, "rgba(255,255,255,0)"); gl.addColorStop(0.42, "rgba(255,255,255,0.16)"); gl.addColorStop(0.5, "rgba(255,255,255,0)");
  ctx.fillStyle = gl; ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.restore();
  let tx = -w / 2 + pad;
  if (iconS) {
    icon(ctx, m.icon ?? "", tx + iconS / 2, 0, iconS, tone === "night" ? P.orange : fg);
    tx += iconS + 20 * u * S;
  }
  ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
  font(ctx, tpx, 900, 118);
  ctx.fillStyle = fg;
  ctx.fillText(text, tx, sub ? -h * 0.02 : tpx * 0.36);
  if (sub) {
    font(ctx, spx, 800, 120);
    ctx.fillStyle = tone === "night" ? P.teal : fg;
    ctx.globalAlpha = 0.92;
    tracked(ctx, sub, tx, h * 0.3, spx * 0.18);
  }
  ctx.restore();
}

// ------------------------------------------------------------------ impact: a huge word slams in
function impact(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const text = (m.text ?? "").toUpperCase();
  if (!text) return;
  const S = m.size || 1;
  let px = 250 * u * S;
  font(ctx, px, 900, 125);
  let tw = ctx.measureText(text).width;
  if (tw > W * 0.86) { px *= (W * 0.86) / tw; font(ctx, px, 900, 125); tw = ctx.measureText(text).width; }
  const cx = m.x * W, cy = m.y * H;
  const hit = 0.16;
  const tau = local - hit;
  const out = exitOf(local, len, 0.22);
  // the shake after the hit
  const shake = tau > 0 ? 20 * u * Math.exp(-9 * tau) : 0;
  const sx = noise(local, 1) * shake, sy = noise(local, 2) * shake;
  // the flash and the speed lines at the hit
  if (tau > 0 && tau < 0.4) {
    ctx.save();
    const fl = 1 - tau / 0.22;
    if (fl > 0) {
      const r = tw * (0.6 + tau * 2.5);
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, `rgba(255,255,255,${0.55 * fl})`); g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    }
    const k = tau / 0.4;
    ctx.lineCap = "round";
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + (i % 2) * 0.08;
      const r0 = tw * 0.5 + k * 420 * u, r1 = r0 + 120 * u * (1 - k);
      ctx.strokeStyle = i % 3 === 0 ? P.orange : P.white;
      ctx.globalAlpha = 1 - k;
      ctx.lineWidth = (i % 2 ? 4 : 7) * u;
      ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.6); ctx.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.6); ctx.stroke();
    }
    ctx.restore();
  }
  const a = clamp(local / hit);
  const scale = local < hit ? lerp(2.8, 1, easeIn(a)) : 1 + 0.025 * Math.sin(tau * 3) + out * 0.18;
  ctx.save();
  ctx.globalAlpha = (local < hit ? a : 1) * (1 - out);
  ctx.translate(cx + sx, cy + sy);
  ctx.scale(scale, scale);
  ctx.transform(1, 0, -0.14, 1, 0, 0);
  font(ctx, px, 900, 125);
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  // the colour split that settles
  const split = (tau > 0 ? 12 * Math.exp(-7 * tau) : 12) * u + 2.5 * u;
  ctx.globalAlpha *= 0.9;
  ctx.fillStyle = P.orange; ctx.fillText(text, -split, 0);
  ctx.fillStyle = P.teal; ctx.fillText(text, split, 0);
  ctx.globalAlpha /= 0.9;
  ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 30 * u; ctx.shadowOffsetY = 10 * u;
  ctx.fillStyle = P.white;
  ctx.fillText(text, 0, 0);
  ctx.restore();
  const sub = (m.sub ?? "").toUpperCase();
  if (sub) {
    const sa = easeOut((tau - 0.12) / 0.3) * (1 - out);
    const spx = 34 * u * S;
    font(ctx, spx, 800, 125);
    const w = tracked(ctx, sub, 0, 0, spx * 0.24, false);
    ctx.save();
    ctx.globalAlpha = sa;
    ctx.fillStyle = P.white; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 12 * u;
    tracked(ctx, sub, cx - w / 2, cy + px * 0.72 + (1 - sa) * 12 * u, spx * 0.24);
    ctx.restore();
  }
}

// ------------------------------------------------------------------ cta: a glass button that gets tapped
function cta(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const S = m.size || 1;
  const text = (m.text ?? "LIEN EN BIO").toUpperCase();
  const tpx = 32 * u * S;
  font(ctx, tpx, 860, 120);
  const tw = tracked(ctx, text, 0, 0, tpx * 0.12, false);
  const h = 96 * u * S, ic = 62 * u * S;
  const w = 18 * u * S + ic + 22 * u * S + tw + 34 * u * S;
  const cx = m.x * W, cy = m.y * H;
  const x = cx - w / 2, y = cy - h / 2;
  const enter = spring(local, 14, 0.5);
  const out = easeIn(exitOf(local, len, 0.3));
  const tap = 0.95;
  const press = local > tap - 0.08 ? 1 - 0.06 * Math.exp(-14 * Math.max(0, local - tap)) * (local > tap ? Math.cos(28 * (local - tap)) : clamp((local - tap + 0.08) / 0.08)) : 1;
  ctx.save();
  ctx.globalAlpha = clamp(local / 0.15) * (1 - out);
  ctx.translate(cx, cy + (1 - enter) * 60 * u + out * 40 * u);
  ctx.scale(press * lerp(0.85, 1, enter), press * lerp(0.85, 1, enter));
  ctx.translate(-cx, -cy);
  glass(ctx, x, y, w, h, h / 2, u, 0.6);
  // the tap: an orange flash and a ripple from where the finger lands
  const fx = x + w - 60 * u * S, fy = cy;
  if (local > tap) {
    const tt = local - tap;
    ctx.save();
    rr(ctx, x, y, w, h, h / 2); ctx.clip();
    ctx.fillStyle = `rgba(255,107,18,${(0.75 * Math.exp(-4 * tt)).toFixed(3)})`;
    ctx.fillRect(x, y, w, h);
    if (tt < 0.6) {
      ctx.fillStyle = `rgba(255,255,255,${(0.35 * (1 - tt / 0.6)).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(fx, fy, w * 0.9 * easeOut(tt / 0.6), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
  const icx = x + 18 * u * S + ic / 2;
  ctx.fillStyle = P.orange; ctx.shadowColor = "rgba(255,107,18,0.6)"; ctx.shadowBlur = 16 * u;
  ctx.beginPath(); ctx.arc(icx, cy, ic / 2, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  icon(ctx, m.icon ?? "link", icx, cy, ic * 0.55, P.white);
  font(ctx, tpx, 860, 120);
  ctx.fillStyle = P.white; ctx.textAlign = "left"; ctx.textBaseline = "middle";
  tracked(ctx, text, icx + ic / 2 + 22 * u * S, cy + 2 * u, tpx * 0.12);
  ctx.restore();
  // the finger: a soft white touch that comes in, presses, and goes
  const fin = easeOut((local - 0.55) / 0.3) * (1 - easeIn((local - 1.25) / 0.25)) * (1 - out);
  if (fin > 0.01) {
    const pr = local > tap - 0.08 && local < tap + 0.15 ? 0.78 : 1;
    ctx.save();
    ctx.globalAlpha = fin;
    ctx.translate(fx + (1 - fin) * 90 * u, fy + (1 - fin) * 110 * u);
    ctx.fillStyle = "rgba(255,255,255,0.55)"; ctx.strokeStyle = "rgba(255,255,255,0.95)"; ctx.lineWidth = 3 * u;
    ctx.beginPath(); ctx.arc(0, 0, 30 * u * S * pr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  // then an arrow that keeps pointing down (the link is in the description)
  const aw = easeOut((local - 1.15) / 0.3) * (1 - out);
  if (aw > 0.01) {
    const by = y + h + 40 * u + Math.sin((local - 1.15) * 7) * 8 * u;
    ctx.save();
    ctx.globalAlpha = aw;
    ctx.strokeStyle = P.white; ctx.lineWidth = 6 * u; ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 10 * u;
    for (const [dy, a] of [[0, 1], [22 * u, 0.55]] as const) {
      ctx.globalAlpha = aw * a;
      ctx.beginPath(); ctx.moveTo(cx - 20 * u, by + dy); ctx.lineTo(cx, by + dy + 18 * u); ctx.lineTo(cx + 20 * u, by + dy); ctx.stroke();
    }
    ctx.restore();
  }
}

export const KINDS2 = ["title", "stat", "place", "route", "sticker", "impact", "cta"] as const;
/** Draws one second-generation piece; false if `m` isn't one. */
export function drawMotion2(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number): boolean {
  switch (m.kind) {
    case "title": title(ctx, W, H, u, m, local, len); return true;
    case "stat": stat(ctx, W, H, u, m, local, len); return true;
    case "place": place(ctx, W, H, u, m, local, len); return true;
    case "route": route(ctx, W, H, u, m, local, len); return true;
    case "sticker": sticker(ctx, W, H, u, m, local, len); return true;
    case "impact": impact(ctx, W, H, u, m, local, len); return true;
    case "cta": cta(ctx, W, H, u, m, local, len); return true;
  }
  return false;
}
