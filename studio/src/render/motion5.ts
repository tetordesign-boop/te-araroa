// Three more scenes in the same look (Archivo, heavy and wide, orange, thick letters):
//  - ticket: a till receipt that prints itself from the top of the frame, its total counting up, then a stamp
//  - coeurs: his hearts, as in a game: each pain he names breaks one; the last one beats
//  - outro: the end card of every video: the frame turns orange, LIEN EN BIO lands, Claude says goodbye on it

import type { MotionLayer } from "../types";
import { C, clamp, lerp, easeOut, easeOutExpo, easeInOut, spring, ring, exitOf, mark, parts, font, shadow, flat, cascade, block, units, spaced } from "./motion3";

type Ctx = CanvasRenderingContext2D;
const VW = 1080;

export const KINDS5 = ["ticket", "outro", "coeurs"] as const;
/** these cover the picture entirely once open */
export const covers5 = (m: MotionLayer) => m.kind === "outro";

// ------------------------------------------------------------------ ticket
function ticket(c: Ctx, VH: number, m: MotionLayer, t: number, len: number) {
  const S = m.size, W = 440 * S, items = m.items ?? [], n = items.length, row = 76 * S, y0 = 185 * S, head = 118 * S, foot = (m.sub ? 292 : 178) * S, H = y0 + head + n * row + foot;
  const ti = (i: number) => mark(m, i, 0.22 + i * 0.3), total = mark(m, n, ti(n - 1) + 0.45), out = exitOf(t, len, 0.3);
  // the printer: the paper comes down a line at a time
  let fed = 0.36 * easeOut(t / 0.22); for (let i = 0; i < n; i++) fed += (0.4 / Math.max(1, n)) * easeOut((t - ti(i)) / 0.13); fed += 0.24 * easeOut((t - total + 0.12) / 0.16);
  const x = m.x * VW, sway = 0.012 * Math.sin(t * 2.1) + 0.02 * ring(t - total, 16, 3.4);
  c.save(); c.translate(x, -30 * S - H * (1 - fed) - (H + 60) * easeInOut(out)); c.rotate(-0.028 + sway);
  const paper = new Path2D(), z = 17 * S, k = Math.round(W / (2 * z)), q = W / (2 * k); paper.moveTo(-W / 2, -200); paper.lineTo(W / 2, -200); paper.lineTo(W / 2, H); for (let i = 0; i < 2 * k; i++) paper.lineTo(W / 2 - (i + 1) * q, H + (i % 2 ? 0 : q)); paper.closePath();
  shadow(c, "rgba(5,10,22,0.55)", 46, 20); const g = c.createLinearGradient(-W / 2, 0, W / 2, 0); g.addColorStop(0, "#E6E1D3"); g.addColorStop(0.1, "#FBF8EF"); g.addColorStop(0.86, "#F7F3E8"); g.addColorStop(1, "#DDD7C6"); c.fillStyle = g; c.fill(paper); flat(c);
  c.textBaseline = "alphabetic"; const L = -W / 2 + 30 * S, R = W / 2 - 30 * S, [a, b] = parts(m.text), dash = (y: number) => { c.save(); c.strokeStyle = "rgba(20,28,48,0.5)"; c.lineWidth = 3 * S; c.setLineDash([9 * S, 8 * S]); c.beginPath(); c.moveTo(L, y); c.lineTo(R, y); c.stroke(); c.restore(); };
  let y = y0 + 34 * S; c.textAlign = "center"; c.fillStyle = C.ink; font(c, 46 * S, 900, 118, true); let w = c.measureText(a).width; if (w > W - 50 * S) font(c, (46 * S * (W - 50 * S)) / w, 900, 118, true); c.fillText(a, 0, y); font(c, 23 * S, 700, 106); c.fillStyle = "#5B647A"; c.fillText(b, 0, y + 34 * S); dash(y + 58 * S);
  y = y0 + head; c.textAlign = "left";
  items.forEach((s, i) => {
    const p = clamp((t - ti(i)) / 0.08), [fr, en] = parts(s); y += row; if (p <= 0) return;
    c.save(); c.globalAlpha *= p; c.fillStyle = C.ink; let px = 30 * S; font(c, px, 850, 98); w = c.measureText(fr).width; if (w > R - L) { px *= (R - L) / w; font(c, px, 850, 98); } c.fillText(fr, L, y - 36 * S); font(c, 21 * S, 650, 100); c.fillStyle = "#5B647A"; c.fillText(en, L, y - 10 * S); c.restore();
  });
  dash(y + 20 * S); y += 126 * S;
  const p = t - total; if (p > 0) {
    c.save(); c.globalAlpha *= clamp(p / 0.06); c.fillStyle = C.ink; font(c, 27 * S, 900, 112); c.fillText("TOTAL", L, y - 16 * S);
    const v = `${spaced((m.to ?? 0) * easeOutExpo(p / 0.75))} €`, full = `${spaced(m.to ?? 0)} €`; font(c, 76 * S, 900, 118, true); w = c.measureText(full).width; const h = 92 * S, sx = R - w / 2 - 6 * S, big = spring(p, 17, 0.45);
    c.translate(sx, y - 28 * S); c.scale(lerp(0.7, 1, big), lerp(0.7, 1, big)); c.save(); c.transform(1, 0, -0.09, 1, 0, 0); c.fillStyle = C.orange; c.beginPath(); c.roundRect(-w / 2 - 18 * S, -h / 2, w + 36 * S, h, 12 * S); c.fill(); c.restore();
    font(c, 76 * S, 900, 118, true); c.textAlign = "center"; c.fillStyle = C.white; c.fillText(v, 0, 27 * S); c.restore();
  }
  // the stamp
  const [sf, se] = parts(m.sub), st = t - mark(m, n + 1, total + 1); if (sf && st > 0) {
    const e = easeOut(st / 0.13), sc = lerp(2.3, 1, e); c.save(); c.translate(W * 0.17, H - 74 * S); c.rotate(-0.13); c.scale(sc, sc); c.globalAlpha *= 0.92 * e; font(c, 74 * S, 900, 118, true); c.textAlign = "center"; w = Math.max(c.measureText(sf).width, 150 * S); c.strokeStyle = c.fillStyle = "#D93A12"; c.lineWidth = 8 * S; c.beginPath(); c.roundRect(-w / 2 - 26 * S, -62 * S, w + 52 * S, (se ? 122 : 88) * S, 14 * S); c.stroke(); c.fillText(sf, 0, 8 * S); if (se) { font(c, 27 * S, 850, 118); c.fillText(se, 0, 43 * S); } c.restore();
  }
  c.restore(); void VH;
}

// ------------------------------------------------------------------ coeurs
const HEART = typeof Path2D === "undefined" ? null : new Path2D("M0 44C-30 20-50 0-50-22C-50-42-36-52-23-52C-12-52-4-46 0-36C4-46 12-52 23-52C36-52 50-42 50-22C50 0 30 20 0 44Z");
function coeurs(c: Ctx, VH: number, m: MotionLayer, t: number, len: number) {
  if (!HEART) return;
  const S = m.size, n = Math.min(8, Math.round(m.to ?? 5)), step = 98 * S, x0 = m.x * VW - ((n - 1) * step) / 2, y = m.y * VH, out = exitOf(t, len, 0.28), hits = m.marks ?? [], loss = m.data ?? [];
  // what is left at t, and when each heart was hit
  let left = m.from ?? n; const at: { t: number; a: number; b: number }[] = [];
  hits.forEach((h, i) => { const b = Math.max(0, left - (loss[i] ?? 1)); at.push({ t: h, a: left, b }); left = b; });
  const now = at.filter((q) => t >= q.t).reduce((v, q) => q.b, m.from ?? n), last = at.filter((q) => t >= q.t).pop(), shake = last ? ring(t - last.t, 46, 9) * 13 : 0;
  c.save(); c.globalAlpha *= 1 - out; c.translate(shake, -40 * easeInOut(out));
  const [a, b] = parts(m.text); if (a) { const k = spring(t - 0.02, 16, 0.6); c.save(); c.globalAlpha *= clamp(k * 1.5); c.translate(m.x * VW, y - 82 * S + (1 - k) * -40); c.textAlign = "center"; c.textBaseline = "alphabetic"; font(c, 38 * S, 900, 120, true); const w = c.measureText(a).width; font(c, 25 * S, 700, 104); const e = b ? c.measureText(b).width + 16 * S : 0; c.textAlign = "left"; shadow(c, "rgba(5,10,22,0.85)", 14, 3); font(c, 38 * S, 900, 120, true); c.fillStyle = C.white; c.fillText(a, -(w + e) / 2, 0); if (b) { font(c, 25 * S, 700, 104); c.fillText(b, -(w + e) / 2 + w + 16 * S, 0); } c.restore(); }
  const face = () => { const g = c.createLinearGradient(0, -52, 0, 44); g.addColorStop(0, "#FF8A3C"); g.addColorStop(1, "#F04E00"); return g; };
  const solid = (clip?: () => void) => { // a heart with thickness, lit from above
    c.save(); if (clip) { c.beginPath(); clip(); c.clip(); }
    for (let i = 7; i > 0; i--) { c.save(); c.translate(i * 0.55, i * 1.9); c.fillStyle = i > 4 ? "#5E1F02" : "#8A2E00"; c.fill(HEART!); c.restore(); }
    c.fillStyle = face(); c.fill(HEART!); c.strokeStyle = "rgba(255,255,255,0.9)"; c.lineWidth = 4.5; c.lineJoin = "round"; c.stroke(HEART!);
    c.fillStyle = "rgba(255,255,255,0.75)"; c.beginPath(); c.ellipse(-24, -29, 10, 6.5, -0.7, 0, 7); c.fill(); c.restore();
  };
  // (the crack runs down the middle)
  const zig = [[0, -60], [-9, -34], [8, -18], [-8, 4], [6, 20], [0, 60]], half = (s: number) => () => { c.moveTo(s * 80, -80); c.lineTo(0, -80); for (const [x, yy] of zig) c.lineTo(x, yy); c.lineTo(0, 80); c.lineTo(s * 80, 80); c.closePath(); };
  for (let i = 0; i < n; i++) {
    const k = spring(t - 0.05 - i * 0.055, 17, 0.48); if (k <= 0) continue;
    const q = clamp(now - i), hit = at.find((h) => h.a > i && h.b < i + 1 && h.b < h.a && Math.ceil(h.a) - 1 >= i && t >= h.t && (h.b <= i || h.b < i + 1)), e = hit ? t - hit.t : -1, alone = now > 0 && now <= 1 && i === 0, beat = alone ? 1 + 0.13 * Math.max(0, Math.sin(t * 7.2)) ** 6 + 0.08 * Math.max(0, Math.sin(t * 7.2 - 0.9)) ** 6 : 1;
    c.save(); c.translate(x0 + i * step, y); c.scale(S * k * 0.86, S * k * 0.86);
    // its place, empty
    c.save(); shadow(c, "rgba(5,10,22,0.5)", 14, 5); c.fillStyle = "rgba(9,16,32,0.62)"; c.fill(HEART); flat(c); c.strokeStyle = "rgba(255,255,255,0.75)"; c.lineWidth = 4.5; c.stroke(HEART); c.restore();
    c.save(); c.scale(beat, beat); if (q >= 1) solid(); else if (q > 0) solid(half(-1)); c.restore();
    // the pieces fall
    if (hit && e < 0.9) { const was = clamp(hit.a - i), w = clamp(1 - e / 0.2); for (const s of was - q >= 1 ? [-1, 1] : q > 0 ? [1] : was >= 1 ? [-1, 1] : [-1]) { c.save(); c.globalAlpha *= clamp((0.9 - e) / 0.3); c.translate(s * (10 + 95 * e), -70 * e + 620 * e * e); c.rotate(s * 2.1 * e); solid(half(s)); c.restore(); } if (w > 0) { c.save(); c.globalAlpha *= w; c.fillStyle = "#FFFFFF"; c.scale(1 + (1 - w) * 0.5, 1 + (1 - w) * 0.5); c.fill(HEART); c.restore(); } }
    c.restore();
  }
  c.restore();
}

// ------------------------------------------------------------------ outro
function outro(c: Ctx, VH: number, m: MotionLayer, t: number, len: number) {
  // a wall of the trail's orange crosses the frame, a white edge first
  const slant = 420, go = (d: number) => lerp(-slant - 60, VW + slant + 60, easeInOut((t - d) / 0.5));
  const wall = (x: number) => { c.beginPath(); c.moveTo(-10, -10); c.lineTo(x + slant / 2, -10); c.lineTo(x - slant / 2, VH + 10); c.lineTo(-10, VH + 10); c.closePath(); };
  c.save(); wall(go(0)); c.fillStyle = C.white; c.fill(); wall(go(0.07)); c.clip();
  const g = c.createLinearGradient(0, 0, VW * 0.5, VH); g.addColorStop(0, "#FF7A22"); g.addColorStop(0.55, "#F9610A"); g.addColorStop(1, "#DE4C02"); c.fillStyle = g; c.fillRect(0, 0, VW, VH);
  // the map's contour lines, turning slowly
  c.lineWidth = 2.5; c.strokeStyle = "rgba(122,42,5,0.3)";
  for (const [cx, cy, k, sd] of [[930, VH * 0.14, 1.1, 1], [90, VH * 0.86, 1.35, 2]]) for (let i = 1; i < 12; i++) { c.beginPath(); for (let a = 0; a <= 60; a++) { const q = (a / 60) * Math.PI * 2, r = i * 50 * k * (1 + 0.15 * Math.sin(q * 3 + sd + t * 0.25 + i * 0.2) + 0.08 * Math.sin(q * 5 - t * 0.18 + i)); c.lineTo(cx + Math.cos(q) * r, cy + Math.sin(q) * r); } c.closePath(); c.stroke(); }
  // the words: the last one is the biggest
  const [a, b] = parts(m.text || "LIEN EN BIO|LINK IN BIO"), ws = a.split(" "), last = ws.pop() ?? "", first = ws.join(" "), cy = m.y * VH, S = m.size;
  const slam = (s: string, y: number, px: number, max: number, t0: number, d: number) => {
    const p = t - t0; if (!s || p <= 0) return 0; font(c, px, 900, 122, true); const w = c.measureText(s).width; if (w > max) px *= max / w;
    const k = spring(p, 17, 0.5); c.save(); c.globalAlpha *= clamp(p / 0.06); c.translate(540, y); c.scale(lerp(1.7, 1, k), lerp(1.7, 1, k)); c.rotate(-0.035); font(c, px, 900, 122, true); c.textAlign = "center"; c.textBaseline = "alphabetic"; block(c, s, 0, px * 0.36, px, d, C.white, "#FFE9DA", "#8A2E00", "#3B1200"); c.restore(); return px;
  };
  slam(first, cy - 178 * S, 150 * S, 860, 0.34, 17 * S); slam(last, cy + 28 * S, 330 * S, 900, 0.5, 34 * S);
  if (b) cascade(c, b.toUpperCase(), 540, cy + 246 * S, 44 * S, 9, C.white, t, 0.78);
  c.restore(); void len;
}

export function drawMotion5(c: Ctx, H: number, u: number, m: MotionLayer, t: number, len: number): boolean {
  const f = m.kind === "ticket" ? ticket : m.kind === "outro" ? outro : m.kind === "coeurs" ? coeurs : null;
  if (!f) return false;
  units(u, H / u); c.save(); c.scale(u, u); f(c, H / u, m, t, len); c.restore();
  return true;
}
