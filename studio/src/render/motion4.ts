// Full-screen explanations: Claude takes the whole frame when Ewan hands over to him ("vas-y Claude"). They open and
// close like an iris around him, share one night-blue room with slow contour lines, and leave the bottom of the frame to
// him and his bubble. The figures come from the site; nothing here invents one.
//  - brief: the day's trail: its name, the land in relief with the day drawn on it, the profile with a dot walking it and
//    the places on the way, then the figures
//  - tally: the whole South Island, what is walked in orange, the count and what is left
//  - fiche: one thing explained: a drawing, its name, three short lines
//  - freeze: the picture stops (black and white, a tape's PAUSE): he interrupts

import type { MotionLayer } from "../types";
import { drawMotion3, C, clamp, lerp, seg, easeOut, easeOutExpo, easeIn, easeInOut, spring, exitOf, mark, mix, parts, font, shadow, flat, rr, cascade, block, tri, plate, units, spaced, hash } from "./motion3";
import { island } from "./island";
import { archivo, setFace as face } from "./faces";

type Ctx = CanvasRenderingContext2D;
type V2 = [number, number];
const VW = 1080;

export const KINDS4 = ["bot", "brief", "tally", "fiche", "freeze"] as const;
const FULL = new Set(["brief", "tally", "fiche"]);
/** these cover the picture entirely once open */
export const covers4 = (m: MotionLayer) => FULL.has(m.kind);

const IRIS = 0.5;
/** the room, seen through the iris: `at` (0..1) is where it opens from (him) */
function room(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number, inside: () => void) {
  const [ax, ay] = m.at ?? [0.24, 0.8], x = ax * VW, y = ay * VH, max = Math.hypot(Math.max(x, VW - x), Math.max(y, VH - y)) + 40;
  const o = easeInOut(seg(t, 0, IRIS)), z = easeInOut(exitOf(t, len, IRIS * 0.84)), r = Math.max(0, max * o * (1 - z));
  if (r <= 0.5) return;
  // the ring: the trail's orange, then the night
  const ring = 70 * Math.sin(Math.PI * clamp(z > 0 ? 1 - z : o)) + 10;
  if (r < max - 1) { c.save(); c.beginPath(); c.arc(x, y, r + ring, 0, 7); c.fillStyle = C.orange; shadow(c, "rgba(0,0,0,0.5)", 50); c.fill(); c.restore(); }
  c.save(); c.beginPath(); c.arc(x, y, r, 0, 7); c.clip();
  const g = c.createLinearGradient(0, 0, 0, VH); g.addColorStop(0, "#0E1A31"); g.addColorStop(0.62, "#0B1424"); g.addColorStop(1, "#070D19"); c.fillStyle = g; c.fillRect(0, 0, VW, VH);
  // contour lines, turning slowly: the maps he reads all day
  c.save(); c.lineWidth = 2; c.strokeStyle = "rgba(120,160,215,0.09)";
  for (const [cx, cy, k, sd] of [[880, 260, 1, 1], [120, VH * 0.6, 1.2, 2]]) for (let i = 1; i < 11; i++) { c.beginPath(); for (let a = 0; a <= 48; a++) { const q = (a / 48) * Math.PI * 2, rr2 = i * 46 * k * (1 + 0.16 * Math.sin(q * 3 + sd + t * 0.12 + i * 0.25) + 0.08 * Math.sin(q * 5 - t * 0.09 + sd * 2)); c.lineTo(cx + Math.cos(q) * rr2, cy + Math.sin(q) * rr2 * 0.86); } c.closePath(); c.stroke(); }
  c.restore();
  const v = c.createRadialGradient(540, VH * 0.42, VH * 0.2, 540, VH * 0.5, VH * 0.75); v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(0,0,0,0.5)"); c.fillStyle = v; c.fillRect(0, 0, VW, VH);
  void U; inside();
  c.restore();
}

/** a title on two registers: the French in thick letters, the English spaced under it */
function head(c: Ctx, m: MotionLayer, y: number, t: number, t0: number, max = 940) {
  const [a, b] = parts(m.text); if (!a) return y;
  let px = 112; font(c, px, 900, 118, true); const w = c.measureText(a).width; if (w > max) { px *= max / w; font(c, px, 900, 118, true); }
  const k = spring(t - t0, 14, 0.55); if (t < t0) return y + px;
  c.save(); c.globalAlpha *= clamp((t - t0) / 0.08); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.translate(540, y + px * 0.74 + (1 - k) * 90); block(c, a, 0, 0, px, px * 0.12); c.restore();
  if (b) cascade(c, b.toUpperCase(), 540, y + px * 0.74 + 66, 34, 8, C.teal, t, t0 + 0.18);
  return y + px * 0.74 + (b ? 96 : 30);
}
/** the small line over the title: the marker and a few words */
function eyebrow(c: Ctx, s: string, y: number, t: number, t0: number) {
  if (!s) return;
  font(c, 34, 850, 118); const w = c.measureText(s).width, k = easeOutExpo((t - t0) / 0.45); if (k <= 0) return;
  c.save(); c.globalAlpha *= k; c.translate(540 - (w + 56) / 2 - (1 - k) * 60, y); c.fillStyle = C.orange; c.save(); c.translate(18, -11); tri(c, 34); c.fill(); c.restore(); c.fillStyle = C.white; c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillText(s, 56, 0); c.restore();
}

// ------------------------------------------------------------------ brief: the day's trail
function brief(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  room(c, VH, U, m, t, len, () => {
    const [d, e] = parts(m.sub), y0 = VH * 0.066;
    eyebrow(c, [d, e].filter(Boolean).join(" · "), y0, t, 0.28);
    const y1 = head(c, m, y0 + 24, t, 0.36);
    const g0 = mark(m, 0, 0.9), g1 = mark(m, 1, len * 0.55), figs = mark(m, 2, g1 + 0.2), end = len;
    // the land, turning
    if (m.data?.length) {
      const R = 385 * m.size, cy = y1 + 140 + R * 0.54;
      const sub: MotionLayer = { ...m, kind: "relief", text: undefined, sub: undefined, km: undefined, full: undefined, at: undefined, items: undefined, x: 0.5, y: cy / VH, size: 0.77 * m.size, marks: [g0 - 0.5, g1 - 0.5], start: 0, end };
      if (t > 0.5) { c.save(); drawMotion3(c, VH, 1, sub, t - 0.5, end - 0.3); c.restore(); units(U, VH); }
    }
    // the profile, the dot, the places on the way
    const el = m.elev ?? [], py = VH * 0.582, ph = 150, x0 = 92, x1 = 988;
    if (el.length > 2) {
      const hi = Math.max(...el), lo = Math.min(...el, hi - 1), p = easeInOut((t - g0) / Math.max(0.3, g1 - g0)), show = easeOutExpo((t - g0 + 0.5) / 0.6);
      const X = (f: number) => lerp(x0, x1, f), Y = (f: number) => { const q = clamp(f) * (el.length - 1), j = Math.floor(q); return py - ((lerp(el[j], el[Math.min(el.length - 1, j + 1)], q - j) - lo) / (hi - lo)) * ph * show; };
      c.save(); c.globalAlpha *= show;
      const area = (to: number) => { c.beginPath(); c.moveTo(x0, py + 34); for (let i = 0; i <= 160; i++) { const f = (i / 160) * to; c.lineTo(X(f), Y(f)); } c.lineTo(X(to), py + 34); c.closePath(); };
      area(1); c.fillStyle = "rgba(92,130,190,0.16)"; c.fill();
      if (p > 0.002) { area(p); const g = c.createLinearGradient(0, py - ph, 0, py + 34); g.addColorStop(0, "rgba(255,122,31,0.75)"); g.addColorStop(1, "rgba(255,107,18,0.06)"); c.fillStyle = g; c.fill(); }
      const ln = (a: number, b: number) => { c.beginPath(); for (let i = 0; i <= 160; i++) { const f = lerp(a, b, i / 160); if (i) c.lineTo(X(f), Y(f)); else c.moveTo(X(f), Y(f)); } };
      c.lineJoin = c.lineCap = "round"; ln(0, 1); c.strokeStyle = "rgba(169,198,242,0.55)"; c.lineWidth = 3; c.stroke();
      if (p > 0.002) { ln(0, p); c.strokeStyle = C.orange2; c.lineWidth = 7; shadow(c, "rgba(255,120,30,0.8)", 14); c.stroke(); flat(c); }
      // the places: "km|français|english", their flags standing up as the dot goes by
      const km = m.km ?? 1; let side = 0;
      (m.items ?? []).forEach((raw) => {
        const [k, fr, en] = raw.split("|"), f = clamp(Number(k) / km), q = spring(t - (g0 + (g1 - g0) * invEase(f)), 15, 0.5); side++;
        if (q <= 0.01) return;
        const x = X(f), y = Y(f), top = py - ph - 34 - (side % 2) * 74, al = x < 260 ? "left" : x > 820 ? "right" : "center";
        c.save(); c.globalAlpha *= clamp(q * 2); c.strokeStyle = "rgba(255,255,255,0.55)"; c.lineWidth = 2.5; c.setLineDash([5, 6]); c.beginPath(); c.moveTo(x, y); c.lineTo(x, lerp(y, top + 14, clamp(q))); c.stroke(); c.setLineDash([]);
        c.fillStyle = C.white; c.beginPath(); c.arc(x, y, 9 * clamp(q), 0, 7); c.fill(); c.fillStyle = C.orange; c.beginPath(); c.arc(x, y, 4.6 * clamp(q), 0, 7); c.fill();
        font(c, 29, 850, 104); const w1 = c.measureText(fr ?? "").width; font(c, 23, 700, 104); const w2 = en && en !== fr ? c.measureText(en).width : 0, w = Math.max(w1, w2) + 34, h = w2 ? 70 : 48, bx = al === "left" ? x - 24 : al === "right" ? x + 24 - w : x - w / 2;
        c.translate(0, (1 - q) * 26); plate(c, bx, top - h + 14, w, h, 14, 0.96); c.textAlign = "left"; c.textBaseline = "alphabetic"; font(c, 29, 850, 104); c.fillStyle = C.white; c.fillText(fr ?? "", bx + 17, top - h + 47); if (w2) { font(c, 23, 700, 104); c.fillStyle = C.teal; c.fillText(en, bx + 17, top - h + 73); }
        c.restore();
      });
      if (p > 0 && p < 1) { const hx = X(p), hy = Y(p), w = (t * 1.8) % 1; c.fillStyle = `rgba(255,255,255,${0.5 * (1 - w)})`; c.beginPath(); c.arc(hx, hy, 12 + 26 * w, 0, 7); c.fill(); c.fillStyle = C.white; c.beginPath(); c.arc(hx, hy, 11, 0, 7); c.fill(); }
      c.restore();
    }
    // the figures
    const cells: [number | undefined, string, string, number][] = [[m.km, "KM", C.orange2, 1], [m.gain, "M D+", C.white, 0], [m.to, "H", C.teal, 1]];
    const on = cells.filter((q) => q[0] !== undefined) as [number, string, string, number][], cw = 896 / Math.max(1, on.length);
    on.forEach(([v, un, col, dec], i) => {
      const a = t - figs - i * 0.14; if (a <= 0) return;
      const k = spring(a, 15, 0.55), n = v * easeOut(a / 0.8), s = dec && v % 1 ? n.toFixed(1).replace(".", ",") : spaced(n), x = 92 + cw * (i + 0.5);
      c.save(); c.globalAlpha *= clamp(a / 0.1); c.translate(x, VH * 0.65 + (1 - k) * 60); c.textBaseline = "alphabetic"; c.textAlign = "left";
      let px = 82; font(c, px, 900, 112, true); const wv = c.measureText((dec && v % 1 ? v.toFixed(1).replace(".", ",") : spaced(v))).width, uw = un.length * 21 + 12; if (wv + uw > cw - 20) px *= (cw - 20 - uw) / wv;
      font(c, px, 900, 112, true); const w = c.measureText(s).width; block(c, s, -(w + uw) / 2, 0, px, 9, col, mix(col === C.white ? "#FFFFFF" : (col as string), "#7D93BE", 0.35), C.deep, C.ink); font(c, 30, 850, 108); c.fillStyle = C.muted; c.fillText(un, -(w + uw) / 2 + w + 12, 0); c.restore();
    });
  });
}
/** the time (0..1) at which easeInOut reaches f */
function invEase(f: number) { let a = 0, b = 1; for (let i = 0; i < 18; i++) { const q = (a + b) / 2; if (easeInOut(q) < f) a = q; else b = q; } return (a + b) / 2; }

// ------------------------------------------------------------------ tally: the whole island
function tally(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  const G = island(); const total = m.km ?? 1334, to = clamp(m.to ?? 0, 0, total), from = clamp(m.from ?? 0, 0, total);
  room(c, VH, U, m, t, len, () => {
    const [d, e] = parts(m.sub); eyebrow(c, [d, e].filter(Boolean).join(" · "), VH * 0.066, t, 0.28); const y1 = head(c, m, VH * 0.066 + 24, t, 0.36);
    if (!G) return;
    const K = Math.cos((43.5 * Math.PI) / 180), box = { x: 120, y: y1 + 20, w: 840, h: VH * 0.575 - y1 - 20 };
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const s of G.coast) for (const [x, y] of s) { a0 = Math.min(a0, x * K); a1 = Math.max(a1, x * K); b0 = Math.min(b0, -y); b1 = Math.max(b1, -y); }
    const s = Math.min(box.w / (a1 - a0), box.h / (b1 - b0)), ox = box.x + box.w / 2 - ((a0 + a1) / 2) * s, oy = box.y + box.h / 2 - ((b0 + b1) / 2) * s, P = (x: number, y: number): V2 => [ox + x * K * s, oy - y * s];
    const show = easeOutExpo((t - 0.45) / 0.8);
    c.save(); c.globalAlpha *= show; c.translate(540, box.y + box.h / 2); c.scale(lerp(0.86, 1, show), lerp(0.86, 1, show)); c.translate(-540, -(box.y + box.h / 2));
    const coast = new Path2D(); for (const q of G.coast) { q.forEach(([x, y], i) => { const [px, py] = P(x, y); if (i) coast.lineTo(px, py); else coast.moveTo(px, py); }); coast.closePath(); }
    for (let i = 7; i >= 1; i--) { c.save(); c.translate(i * 0.8, i * 2.2); c.fillStyle = mix("#1B3357", "#070D19", i / 7); c.fill(coast); c.restore(); }
    const g = c.createLinearGradient(0, box.y, 0, box.y + box.h); g.addColorStop(0, "#2A5B66"); g.addColorStop(0.5, "#1F4A66"); g.addColorStop(1, "#1A3358"); c.fillStyle = g; c.fill(coast); c.strokeStyle = "rgba(190,220,255,0.6)"; c.lineWidth = 2.6; c.stroke(coast);
    // the trail, and what is walked of it
    const pts: { k: number; p: V2 }[] = []; for (const l of G.trail) for (const [x, y, k] of l) pts.push({ k: k ?? 0, p: P(x, y) });
    const kTop = Math.max(...pts.map((q) => q.k), 1), scale = kTop > 2 ? 1 : total;
    const g0 = mark(m, 0, 1), g1 = mark(m, 1, len * 0.6), now = lerp(from, to, easeInOut((t - g0) / Math.max(0.3, g1 - g0)));
    c.lineCap = c.lineJoin = "round"; c.setLineDash([2, 9]); c.strokeStyle = "rgba(255,255,255,0.7)"; c.lineWidth = 4; c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(...q.p) : c.moveTo(...q.p))); c.stroke(); c.setLineDash([]);
    let hd: V2 | null = null; c.beginPath(); for (const q of pts) { if (q.k * scale > now) break; if (hd) c.lineTo(...q.p); else c.moveTo(...q.p); hd = q.p; }
    if (hd && t > g0 - 0.2) { c.strokeStyle = C.orange; c.lineWidth = 11; shadow(c, "rgba(255,120,30,0.95)", 22); c.stroke(); flat(c); const w = (t * 1.5) % 1; c.fillStyle = `rgba(255,190,130,${0.6 * (1 - w)})`; c.beginPath(); c.arc(hd[0], hd[1], 14 + 40 * w, 0, 7); c.fill(); c.fillStyle = C.white; c.beginPath(); c.arc(hd[0], hd[1], 13, 0, 7); c.fill(); c.fillStyle = C.orange; c.beginPath(); c.arc(hd[0], hd[1], 7.5, 0, 7); c.fill(); }
    c.restore();
    // the count, and the bar
    const a = easeOut((t - g0 + 0.2) / 0.4), y = VH * 0.655; if (a <= 0) return;
    c.save(); c.globalAlpha *= a; c.textBaseline = "alphabetic"; c.textAlign = "left"; font(c, 124, 900, 116, true); const v = spaced(now), wv = c.measureText(v).width; font(c, 40, 850, 112); const un = `/ ${spaced(total)} KM`, wu = c.measureText(un).width, x = 540 - (wv + 22 + wu) / 2;
    font(c, 124, 900, 116, true); block(c, v, x, y - 40, 124, 14, C.orange2, C.orange, C.deep, C.ink); font(c, 40, 850, 112); c.fillStyle = C.white; shadow(c, "rgba(0,0,0,0.6)", 10, 2); c.fillText(un, x + wv + 22, y - 40); flat(c);
    rr(c, 120, y, 840, 26, 13); c.fillStyle = "rgba(150,180,230,0.2)"; c.fill(); rr(c, 120, y, Math.max(26, 840 * (now / total)), 26, 13); c.fillStyle = C.orange; c.fill(); c.restore();
  });
}

// ------------------------------------------------------------------ fiche: one thing, explained
type Draw = (c: Ctx, t: number) => void;
const poly = (c: Ctx, p: V2[], f: string) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = f; c.fill(); };
/** the drawings, in a 400-wide box centred on 0, 0 */
const PIC: Record<string, Draw> = {
  hut: (c, t) => {
    poly(c, [[-270, 120], [-165, -96], [-96, -10], [70, -170], [196, 20], [270, 120]], "#233B63"); poly(c, [[70, -170], [111, -108], [84, -122], [66, -98], [44, -118], [16, -118]], "#EAF2FF"); poly(c, [[-165, -96], [-129, -51], [-150, -62], [-164, -44], [-182, -61]], "#EAF2FF");
    c.fillStyle = "#1C6B4A"; c.beginPath(); c.ellipse(0, 128, 270, 36, 0, 0, 7); c.fill();
    c.fillStyle = "#D9491B"; c.fillRect(-104, 4, 208, 116); c.fillStyle = "#B8370F"; c.fillRect(20, 4, 84, 116); poly(c, [[-132, 12], [-84, -62], [104, -62], [136, 12]], "#E9EDF5"); c.strokeStyle = "#B7C1D3"; c.lineWidth = 4; for (let i = -100; i < 130; i += 22) { c.beginPath(); c.moveTo(i, 10); c.lineTo(i * 0.82 + 6, -60); c.stroke(); }
    c.fillStyle = "#3B2416"; c.fillRect(-26, 46, 42, 74); const gl = 0.7 + 0.3 * Math.sin(t * 7) * Math.sin(t * 3.1); c.save(); shadow(c, "rgba(255,196,90,0.9)", 26); c.fillStyle = `rgba(255,205,110,${gl})`; c.fillRect(-86, 36, 42, 34); c.fillRect(42, 36, 42, 34); c.restore(); c.fillStyle = "#7D889C"; c.fillRect(66, -98, 18, 44);
    for (let i = 0; i < 4; i++) { const q = ((t * 0.45 + i / 4) % 1); c.globalAlpha = 0.5 * (1 - q); c.fillStyle = "#DCE6F6"; c.beginPath(); c.arc(76 + Math.sin(q * 5 + i) * 12 + q * 26, -104 - q * 92, 9 + q * 20, 0, 7); c.fill(); } c.globalAlpha = 1;
  },
  river: (c, t) => {
    poly(c, [[-260, 130], [-260, 10], [-120, -40], [-60, 130]], "#1C6B4A"); poly(c, [[260, 130], [260, -20], [120, -50], [70, 130]], "#185C40"); poly(c, [[-60, 130], [-120, -40], [-30, -120], [40, -120], [120, -50], [70, 130]], "#2E9FBE");
    c.strokeStyle = "rgba(235,252,255,0.85)"; c.lineWidth = 6; c.lineCap = "round"; for (let i = 0; i < 9; i++) { const q = (t * 0.55 + i / 9) % 1, y = -110 + q * 230, w = 26 + q * 54, x = Math.sin(i * 2.4) * (20 + q * 40); c.globalAlpha = Math.sin(q * Math.PI); c.beginPath(); c.moveTo(x - w / 2, y); c.quadraticCurveTo(x - w / 4, y - 9, x, y); c.quadraticCurveTo(x + w / 4, y + 9, x + w / 2, y); c.stroke(); } c.globalAlpha = 1;
    for (const [x, y, r] of [[-54, 40, 24], [34, 8, 18], [6, 84, 30]]) { c.fillStyle = "#59657D"; c.beginPath(); c.ellipse(x, y, r * 1.3, r * 0.8, 0, 0, 7); c.fill(); c.fillStyle = "#8793AA"; c.beginPath(); c.ellipse(x - 4, y - 6, r, r * 0.45, 0, 0, 7); c.fill(); }
  },
  bridge: (c, t) => {
    poly(c, [[-260, 130], [-260, -30], [-170, -40], [-140, 130]], "#1C6B4A"); poly(c, [[260, 130], [260, -30], [170, -40], [140, 130]], "#1C6B4A"); c.fillStyle = "#1E6E88"; c.fillRect(-150, 100, 300, 30);
    const s = 9 * Math.sin(t * 2.2), Y = (x: number, d: number) => -30 + d * (1 - (x / 170) ** 2) + s * Math.cos(x / 60) * 0.5; c.strokeStyle = "#C9D4E8"; c.lineWidth = 5; for (const [d, w] of [[30, 5], [88, 9]]) { c.lineWidth = w; c.beginPath(); for (let x = -176; x <= 176; x += 8) c.lineTo(x, Y(x, d) - (d < 50 ? 60 : 0)); c.stroke(); } c.lineWidth = 2.6; for (let x = -160; x <= 160; x += 20) { c.beginPath(); c.moveTo(x, Y(x, 30) - 60); c.lineTo(x, Y(x, 88)); c.stroke(); }
    c.fillStyle = "#7A4B26"; for (const x of [-180, 168]) c.fillRect(x, -104, 13, 130);
  },
  kea: (c, t) => {
    const n = 0.12 * Math.sin(t * 3); c.save(); c.translate(0, 10); c.fillStyle = "#59657D"; c.beginPath(); c.ellipse(0, 118, 150, 20, 0, 0, 7); c.fill();
    poly(c, [[60, 70], [196, 118], [150, 40], [70, 10]], "#2F5D2E"); c.fillStyle = "#4B8A3F"; c.beginPath(); c.ellipse(0, 40, 84, 78, 0.35, 0, 7); c.fill(); c.strokeStyle = "rgba(24,52,22,0.6)"; c.lineWidth = 4; for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(-30 + (i % 3) * 34, 12 + Math.floor(i / 3) * 26, 17, 0.3, 2.8); c.stroke(); }
    c.save(); c.translate(20, 24); c.rotate(0.35); c.fillStyle = "#35692F"; c.beginPath(); c.ellipse(20, 20, 74, 38, 0.4, 0, 7); c.fill(); c.fillStyle = "#F0702A"; c.beginPath(); c.ellipse(46, 40, 32, 10, 0.5, 0, 7); c.fill(); c.restore();
    c.translate(-44, -50); c.rotate(n); c.fillStyle = "#5C9A4B"; c.beginPath(); c.arc(0, 0, 54, 0, 7); c.fill(); c.fillStyle = "#3A3F4C"; c.beginPath(); c.moveTo(-40, -22); c.quadraticCurveTo(-112, -14, -98, 52); c.quadraticCurveTo(-84, 16, -44, 18); c.closePath(); c.fill(); c.fillStyle = "#F4C361"; c.beginPath(); c.arc(-14, -12, 15, 0, 7); c.fill(); c.fillStyle = "#0B1020"; c.beginPath(); c.arc(-17, -12, 9, 0, 7); c.fill(); c.fillStyle = "#FFF"; c.beginPath(); c.arc(-20, -16, 3, 0, 7); c.fill();
    c.restore(); c.strokeStyle = "#8A93A6"; c.lineWidth = 8; c.lineCap = "round"; for (const x of [-22, 22]) { c.beginPath(); c.moveTo(x, 118); c.lineTo(x - 2, 132); c.stroke(); }
  },
  foot: (c, t) => {
    c.fillStyle = "#F0B58C"; c.beginPath(); c.moveTo(-70, -130); c.quadraticCurveTo(-80, 30, -110, 70); c.quadraticCurveTo(-130, 122, -60, 124); c.lineTo(120, 124); c.quadraticCurveTo(176, 118, 160, 78); c.quadraticCurveTo(70, 50, 40, -10); c.lineTo(36, -130); c.closePath(); c.fill();
    for (let i = 0; i < 5; i++) { c.fillStyle = i ? "#F0B58C" : "#F4C09C"; c.beginPath(); c.ellipse(158 - i * 3 - (i ? 8 : 0), 84 + i * 9, 25 - i * 3, 14 - i, 0, 0, 7); c.fill(); }
    for (const [x, y, r] of [[-86, 84, 25], [60, 104, 17], [118, 88, 14]]) { const p = 1 + 0.09 * Math.sin(t * 6 + x); c.save(); shadow(c, "rgba(255,60,40,0.8)", 20); c.fillStyle = "#E8503C"; c.beginPath(); c.arc(x, y, r * p, 0, 7); c.fill(); c.restore(); c.fillStyle = "#FFD9CC"; c.beginPath(); c.arc(x - r * 0.25, y - r * 0.3, r * 0.4, 0, 7); c.fill(); }
    c.strokeStyle = "#9BE08A"; c.lineWidth = 6; c.lineCap = "round"; for (let i = 0; i < 3; i++) { c.globalAlpha = 0.75; c.beginPath(); for (let k = 0; k < 14; k++) c.lineTo(-10 + i * 58 + Math.sin(k * 0.7 + t * 4 + i) * 11, -20 - k * 8 - 10 * Math.sin(t * 2)); c.stroke(); } c.globalAlpha = 1;
  },
  pack: (c, t) => { const s = 1 + 0.02 * Math.sin(t * 3); c.save(); c.scale(s, 1 / s); c.fillStyle = "#0B353D"; c.beginPath(); c.roundRect(-104, -96, 208, 226, 50); c.fill(); c.fillStyle = "#2A93A0"; c.beginPath(); c.roundRect(-96, -90, 192, 212, 44); c.fill(); c.fillStyle = "#1D6C78"; c.beginPath(); c.roundRect(-76, 20, 152, 86, 22); c.fill(); c.fillStyle = "#F4C361"; c.beginPath(); c.roundRect(-124, -136, 248, 54, 27); c.fill(); c.fillStyle = "#1B2438"; for (const x of [-70, 56]) c.fillRect(x, -140, 15, 62); c.fillRect(-96, -26, 192, 12); c.fillStyle = "#FF6B12"; c.beginPath(); c.roundRect(-20, -36, 40, 32, 8); c.fill(); c.restore(); },
};
export const PICS = Object.keys(PIC);

function fiche(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  room(c, VH, U, m, t, len, () => {
    const [d, e] = parts(m.sub); eyebrow(c, [d, e].filter(Boolean).join(" · "), VH * 0.066, t, 0.28); const y1 = head(c, m, VH * 0.066 + 24, t, 0.36);
    const pic = PIC[m.icon ?? ""] as Draw | undefined, cy = y1 + 205, k = spring(t - 0.5, 12, 0.5);
    if (pic && t > 0.5) { c.save(); c.translate(540, cy + (1 - k) * 80); c.scale(1.16 * lerp(0.6, 1, k), 1.16 * lerp(0.6, 1, k)); c.globalAlpha *= clamp((t - 0.5) / 0.12); const g = c.createRadialGradient(0, 0, 20, 0, 0, 260); g.addColorStop(0, "rgba(92,150,220,0.3)"); g.addColorStop(1, "rgba(92,150,220,0)"); c.fillStyle = g; c.fillRect(-300, -260, 600, 520); pic(c, t); c.restore(); }
    let y = (pic ? cy + 205 : y1 + 60);
    (m.items ?? []).forEach((raw, i) => {
      const a = t - mark(m, i, 1.1 + i * 0.8); const [fr, en] = parts(raw), q = spring(a, 14, 0.6), wrap = 760;
      face(c, `850 41px ${archivo(108)}`); const rows = lines(c, fr, wrap); face(c, `600 29px ${archivo(104)}`); const er = en ? lines(c, en, wrap) : [], h = rows.length * 47 + er.length * 35 + 40;
      if (a > 0) {
        c.save(); c.globalAlpha *= clamp(a / 0.12); c.translate((1 - q) * -120, 0); plate(c, 84, y, 912, h, 26, 0.92); c.fillStyle = C.orange; c.save(); c.translate(134, y + 50); c.rotate((1 - q) * -1.5); tri(c, 46); c.fill(); c.restore(); font(c, 25, 900, 100); c.fillStyle = C.white; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(String(i + 1), 134, y + 53);
        c.textAlign = "left"; c.textBaseline = "alphabetic"; let yy = y + 56; face(c, `850 41px ${archivo(108)}`); c.fillStyle = C.white; for (const r of rows) { c.fillText(r, 188, yy); yy += 47; } yy -= 8; face(c, `600 29px ${archivo(104)}`); c.fillStyle = C.teal; for (const r of er) { c.fillText(r, 188, yy); yy += 35; }
        c.restore();
      }
      y += h + 20;
    });
  });
}
function lines(c: Ctx, s: string, max: number): string[] { const out: string[] = []; let cur = ""; for (const w of s.split(/\s+/).filter(Boolean)) { const n = cur ? `${cur} ${w}` : w; if (cur && c.measureText(n).width > max) { out.push(cur); cur = w; } else cur = n; } if (cur) out.push(cur); return out; }

// ------------------------------------------------------------------ freeze: he stops the tape
function freeze(c: Ctx, VH: number, U: number, m: MotionLayer, t: number, len: number) {
  void U; const a = clamp(t / 0.07) * (1 - exitOf(t, len, 0.12));
  c.save(); c.globalCompositeOperation = "saturation"; c.globalAlpha = 0.92 * a; c.fillStyle = "#808080"; c.fillRect(0, 0, VW, VH); c.restore();
  c.save(); c.globalAlpha = a; c.fillStyle = "rgba(9,16,32,0.42)"; c.fillRect(0, 0, VW, VH);
  // the tape's noise: two torn bands and a few lines, never still
  const f = Math.floor(t * 24); for (let b = 0; b < 2; b++) { const y = ((b ? 0.86 : 0.13) + 0.012 * Math.sin(t * 3 + b * 2)) * VH; for (let i = 0; i < 26; i++) { c.globalAlpha = a * (0.16 + 0.4 * hash(i, f + b * 9)); c.fillStyle = "#EAF2FF"; const w = 40 + 260 * hash(i, f + 3 + b); c.fillRect(hash(i, f + 5 + b) * 1160 - 80, y + (hash(i, f + 7 + b) - 0.5) * 54, w, 2 + 4 * hash(i, 2)); } }
  c.globalAlpha = a * 0.1; c.fillStyle = "#000"; for (let y = 0; y < VH; y += 6) c.fillRect(0, y, VW, 2);
  c.globalAlpha = a * (t % 1 < 0.72 ? 1 : 0.15); const [w, e] = parts(m.text ?? "PAUSE"); c.fillStyle = C.white; shadow(c, "rgba(0,0,0,0.6)", 12, 3); c.fillRect(78, VH * 0.072 - 46, 15, 50); c.fillRect(104, VH * 0.072 - 46, 15, 50); font(c, 54, 900, 118); c.textAlign = "left"; c.textBaseline = "alphabetic"; c.fillText(w, 142, VH * 0.072); if (e) { font(c, 30, 800, 108); c.fillStyle = C.teal; c.fillText(e, 142, VH * 0.072 + 42); }
  c.restore(); void easeIn;
}

export function drawMotion4(c: Ctx, H: number, u: number, m: MotionLayer, t: number, len: number): boolean {
  const f = m.kind === "brief" ? brief : m.kind === "tally" ? tally : m.kind === "fiche" ? fiche : m.kind === "freeze" ? freeze : null;
  if (!f) return false;
  units(u, H / u); c.save(); c.scale(u, u); f(c, H / u, u, m, t, len); c.restore();
  return true;
}
