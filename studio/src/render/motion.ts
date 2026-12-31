// Motion design over a finished video (finish mode), in the site's look: the old phosphor screen, the island drawn
// in lines like the logo, Ewan's trail in orange, glass chips with a beating dot, the Michroma face for small words
// and the logo's titles for numbers. The same pieces as the departure film (te-araroa-depart), made into layers that
// Claude places (types.ts, MotionLayer) and that draw the same in the preview and in the export.
// Everything is sized on the frame's short side (u = 1 for 1080), so a vertical or a horizontal video both work.

import type { MotionLayer, TextLayer } from "../types";
import { drawEcran } from "./ecran";
import { STYLE } from "../style";
import { island, type Geo } from "./island";
import { drawMotion2 } from "./motion2";
import { drawMotion3 } from "./motion3";
import { drawClaude } from "./claude";
import { covers4, drawMotion4 } from "./motion4";
import { covers5, drawMotion5 } from "./motion5";
import { covers6, drawMotion6 } from "./motion6";
import { drawMotion7, first7 } from "./motion7";
import { drawMotion8, first8 } from "./motion8";
import { drawMotion9, first9 } from "./motion9";

type Ctx = CanvasRenderingContext2D;

const C = { night: "#030607", glacier: "#22EFC8", marker: "#FF5A0A", green: "#5BFF8A", blue: "#2AA8FF", ice: "#9FF3FF", text: "#F4FBF9" };
const TOTAL_KM = 1334.2;
const SHIP_COVE: [number, number] = [174.23525, -41.09474];
const BLUFF: [number, number] = [168.35725, -46.61346];

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const easeIn = (x: number) => Math.pow(clamp(x), 3);
const easeInOut = (x: number) => { const t = clamp(x); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
const backOut = (x: number) => { const t = clamp(x); const c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** 30000 → "30 000" (a thin space, as the site writes numbers) */
export const nb = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "\u202f");

// ------------------------------------------------------------------ helpers
const K = Math.cos((43.5 * Math.PI) / 180);
type Proj = (lng: number, lat: number) => [number, number];
function islandProj(g: Geo, box: { x: number; y: number; w: number; h: number }): Proj {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const seg of g.coast) for (const [a, b] of seg) { x0 = Math.min(x0, a * K); x1 = Math.max(x1, a * K); y0 = Math.min(y0, -b); y1 = Math.max(y1, -b); }
  const s = Math.min(box.w / (x1 - x0), box.h / (y1 - y0));
  const ox = box.x + box.w / 2 - ((x0 + x1) / 2) * s;
  const oy = box.y + box.h / 2 - ((y0 + y1) / 2) * s;
  return (lng, lat) => [ox + lng * K * s, oy - lat * s];
}
function kColor(k: number) {
  // green in the north, phosphor in the middle, blue in the south (the logo's island)
  const mix = (a: string, b: string, t: number) => {
    const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const A = p(a), B = p(b);
    return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], clamp(t)))).join(",")})`;
  };
  return k < 0.45 ? mix(C.green, C.glacier, k / 0.45) : mix(C.glacier, C.blue, (k - 0.45) / 0.55);
}
function drawIsland(ctx: Ctx, g: Geo, P: Proj, scan: number, alpha: number, width: number) {
  ctx.save();
  ctx.lineCap = "round";
  // small, the island keeps its lines apart (one in two, one in three): never a solid blot
  const span = Math.abs(P(170, -40.5)[1] - P(170, -46.7)[1]);
  const stride = Math.max(1, Math.round((g.lines.length * width * 2.6) / Math.max(1, span)));
  for (let li = 0; li < g.lines.length; li += stride) {
    const l = g.lines[li];
    if (l.k > scan) continue;
    const fresh = clamp(1 - (scan - l.k) / 0.08);
    ctx.globalAlpha = alpha * (0.85 + 0.15 * fresh);
    ctx.strokeStyle = fresh > 0.05 ? `rgba(235,255,250,${0.5 + 0.5 * fresh})` : kColor(l.k);
    ctx.lineWidth = width;
    ctx.shadowColor = kColor(l.k);
    ctx.shadowBlur = width * 2.5;
    ctx.beginPath();
    for (const seg of l.c) { const [x, y] = P(seg[0][0], seg[0][1]); ctx.moveTo(x, y); for (const [a, b] of seg.slice(1)) { const q = P(a, b); ctx.lineTo(q[0], q[1]); } }
    ctx.stroke();
  }
  ctx.restore();
}
function drawCoast(ctx: Ctx, g: Geo, P: Proj, alpha: number, u: number) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = "#3CF5D2";
  ctx.lineWidth = 2 * u;
  ctx.shadowColor = C.glacier;
  ctx.shadowBlur = 8 * u;
  ctx.beginPath();
  for (const seg of g.coast) { const [x, y] = P(seg[0][0], seg[0][1]); ctx.moveTo(x, y); for (const [a, b] of seg.slice(1)) { const q = P(a, b); ctx.lineTo(q[0], q[1]); } }
  ctx.stroke();
  ctx.restore();
}
/** The trail up to `km` in Ewan's orange; returns where its head is. */
function drawTrail(ctx: Ctx, g: Geo, P: Proj, km: number, width: number): [number, number] | null {
  let head: [number, number] | null = null;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = C.marker;
  ctx.lineWidth = width;
  ctx.shadowColor = C.marker;
  ctx.shadowBlur = width * 2.5;
  ctx.beginPath();
  for (const part of g.trail) {
    let started = false;
    for (let i = 0; i < part.length; i++) {
      const [a, b, k] = part[i];
      if (k > km) {
        if (started && i > 0) {
          const [pa, pb, pk] = part[i - 1];
          const f = (km - pk) / Math.max(1e-6, k - pk);
          const q = P(lerp(pa, a, f), lerp(pb, b, f));
          ctx.lineTo(q[0], q[1]);
          head = q;
        }
        break;
      }
      const q = P(a, b);
      if (!started) { ctx.moveTo(q[0], q[1]); started = true; } else ctx.lineTo(q[0], q[1]);
      head = q;
    }
  }
  ctx.stroke();
  ctx.restore();
  return head;
}
function glowDot(ctx: Ctx, x: number, y: number, r: number, color: string, a = 1) {
  ctx.save();
  ctx.globalAlpha = clamp(a);
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4);
  g.addColorStop(0, color); g.addColorStop(0.25, color + "AA"); g.addColorStop(1, color + "00");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, y, r * 4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#FFF6EE";
  ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
/** Small words in the screen face (Michroma), tracked out, a soft phosphor glow. */
function screenText(ctx: Ctx, text: string, x: number, y: number, px: number, color = C.text, align: "left" | "center" | "right" = "center", track = 0.22, alpha = 1, glow = true) {
  ctx.save();
  ctx.globalAlpha = clamp(alpha);
  ctx.font = `400 ${px}px "Michroma"`;
  ctx.textBaseline = "middle";
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width);
  const tw = widths.reduce((s, w) => s + w, 0) + px * track * (chars.length - 1);
  let cx = align === "center" ? x - tw / 2 : align === "right" ? x - tw : x;
  ctx.fillStyle = color;
  if (glow) { ctx.shadowColor = "rgba(34,239,200,0.55)"; ctx.shadowBlur = px * 0.7; }
  chars.forEach((c, i) => { ctx.fillText(c, cx, y); cx += widths[i] + px * track; });
  ctx.restore();
  return tw;
}
function textWidth(ctx: Ctx, text: string, px: number, track: number) {
  ctx.save();
  ctx.font = `400 ${px}px "Michroma"`;
  const chars = [...text];
  const w = chars.reduce((s, c) => s + ctx.measureText(c).width, 0) + px * track * Math.max(0, chars.length - 1);
  ctx.restore();
  return w;
}
function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
/** A bright horizontal line, the old screen's (its glow on top). */
function brightLine(ctx: Ctx, W: number, y: number, w: number, u: number, a = 1) {
  ctx.save();
  ctx.globalAlpha = clamp(a);
  ctx.shadowColor = "rgba(120,255,230,0.95)";
  ctx.shadowBlur = 30 * u;
  ctx.fillStyle = "rgba(230,255,250,0.98)";
  ctx.fillRect(W / 2 - w / 2, y - 2.5 * u, w, 5 * u);
  ctx.restore();
}
function nightBg(ctx: Ctx, W: number, H: number) {
  ctx.fillStyle = C.night;
  ctx.fillRect(0, 0, W, H);
  const g = ctx.createRadialGradient(W / 2, H * 0.42, Math.min(W, H) * 0.1, W / 2, H * 0.45, Math.max(W, H) * 0.75);
  g.addColorStop(0, "rgba(10,40,38,0.55)"); g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
function scanlines(ctx: Ctx, W: number, H: number, a = 0.07) {
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = "#000";
  for (let y = 0; y < H; y += 4) ctx.fillRect(0, y, W, 2);
  ctx.restore();
}
/** A full-frame scene opening out of a bright line (k 0 → 1) and closing back into it. */
function tube(ctx: Ctx, W: number, H: number, u: number, k: number, scene: () => void) {
  if (k >= 1) { scene(); return; }
  if (k <= 0) return;
  const LINE = 0.3, cy = H / 2;
  if (k < LINE) { brightLine(ctx, W, cy, W * easeOut(k / LINE), u); return; }
  const h = H * easeOut((k - LINE) / (1 - LINE));
  ctx.save();
  ctx.beginPath(); ctx.rect(0, cy - h / 2, W, h); ctx.clip();
  scene();
  ctx.restore();
  const e = 0.8 * (1 - (k - LINE) / (1 - LINE)) + 0.2;
  brightLine(ctx, W, cy - h / 2, W, u, e);
  brightLine(ctx, W, cy + h / 2, W, u, e);
}
/** in 0.3 s, out 0.24 s: 0..1 */
function windowOf(local: number, len: number, inLen = 0.3, outLen = 0.24) {
  if (local < 0 || local >= len) return 0;
  return Math.min(1, local / inLen, (len - local) / outLen);
}
/** A title in the logo's look (drawEcran), its size given in px of a 1080-wide frame. */
function title(ctx: Ctx, W: number, H: number, id: string, kind: TextLayer["kind"], text: string, x: number, y: number, px: number, local: number, len: number, anim: TextLayer["anim"]) {
  if (local < 0 || local >= len) return;
  drawEcran(ctx, W, H, { id, kind, text, start: 0, end: len, x, y, size: px / W, anim }, local, len, STYLE);
}

// ------------------------------------------------------------------ the layers
function chip(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const text = (m.text ?? "").toUpperCase();
  if (!text) return;
  const sub = m.sub?.toUpperCase();
  const s = u * m.size;
  const k = backOut(local / 0.35) * clamp((len - local) / 0.2);
  const flick = local < 0.3 ? [1, 0.5, 1, 0.75, 1][Math.floor(local / 0.06)] ?? 1 : 1;
  const px = 30 * s, subPx = 20 * s;
  const tw = textWidth(ctx, text, px, 0.2);
  const sw = sub ? textWidth(ctx, sub, subPx, 0.22) : 0;
  const w = Math.max(tw, sw) + 120 * s, h = (sub ? 112 : 84) * s;
  const x = m.x * W, y = m.y * H;
  const dot = m.tone === "glacier" ? C.glacier : C.marker;
  const a = clamp(k) * flick;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(x, y);
  const z = lerp(0.85, 1, clamp(k));
  ctx.scale(z, z);
  ctx.fillStyle = "rgba(3,8,9,0.82)";
  ctx.strokeStyle = dot === C.marker ? "rgba(255,90,10,0.85)" : "rgba(34,239,200,0.6)";
  ctx.lineWidth = 3 * s;
  ctx.shadowColor = "rgba(0,0,0,0.5)"; ctx.shadowBlur = 30 * s;
  rr(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fill();
  ctx.shadowBlur = 0; ctx.stroke();
  ctx.restore();
  const beat = 0.75 + 0.25 * Math.sin(local * 6);
  const lx = x - (w / 2) * z + 50 * s * z;
  const ty = y - (sub ? 14 * s : 0);
  glowDot(ctx, lx, ty, (9 * beat + 2) * s, dot, a);
  screenText(ctx, text, lx + 30 * s, ty, px * z, C.text, "left", 0.2, a, false);
  if (sub) screenText(ctx, sub, lx + 30 * s, y + 28 * s, subPx * z, C.ice, "left", 0.22, a * 0.9, false);
}

/** a number counting up as it's said: ~20 steps (each a title drawn once) */
function count(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const a = m.from ?? 0, b = m.to ?? 0;
  const span = Math.abs(b - a);
  const step = span > 0 ? Math.max(1, Math.pow(10, Math.floor(Math.log10(span / 20)))) : 1;
  const run = Math.min(1.3, len * 0.6);
  const n = a + (b - a) * easeOut(local / run);
  const shown = local >= run ? b : Math.round(n / step) * step;
  const text = `${nb(shown)}${m.text ? ` ${m.text}` : ""}`;
  title(ctx, W, H, `${m.id}-${shown}`, "hook", text, m.x, m.y, 108 * u * m.size, local, len, "none");
}

function map(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const g = island();
  if (!g) return;
  const from = clamp(m.from ?? 0, 0, TOTAL_KM), to = clamp(m.to ?? TOTAL_KM, 0, TOTAL_KM);
  const draw = () => {
    let box: { x: number; y: number; w: number; h: number };
    if (m.full) {
      nightBg(ctx, W, H);
      // a little higher than the middle: the title above, the two subtitle lines below, nothing over the island
      const bw = Math.min(W * 0.74, H * 0.62 * 0.76), bh = bw / 0.76;
      const cy = m.y === 0.5 ? 0.47 : m.y;
      box = { x: m.x * W - bw / 2, y: cy * H - bh / 2, w: bw, h: bh };
    } else {
      const bw = 360 * u * m.size, bh = bw / 0.76;
      box = { x: m.x * W - bw / 2, y: m.y * H - bh / 2, w: bw, h: bh };
      // an inset: a dark glass card behind the island
      const a = windowOf(local, len, 0.3, 0.25);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = "rgba(3,8,9,0.78)";
      ctx.strokeStyle = "rgba(34,239,200,0.45)";
      ctx.lineWidth = 2 * u;
      rr(ctx, box.x - 26 * u * m.size, box.y - 26 * u * m.size, box.w + 52 * u * m.size, box.h + 52 * u * m.size, 34 * u * m.size);
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
    const P = islandProj(g, box);
    const fade = m.full ? 1 : windowOf(local, len, 0.3, 0.25);
    const scan = easeOut((local - 0.1) / 0.8) * 1.02;
    const lw = Math.max(1.4, box.w / 230);
    drawCoast(ctx, g, P, 0.5 * clamp((local - 0.4) / 0.5) * fade, u);
    drawIsland(ctx, g, P, scan, fade, lw);
    const km = lerp(from, to, easeInOut((local - 0.5) / Math.max(0.6, Math.min(2.2, len - 1))));
    if (local > 0.45) {
      ctx.save(); ctx.globalAlpha = fade;
      const head = drawTrail(ctx, g, P, km, lw * 1.9);
      ctx.restore();
      if (head) glowDot(ctx, head[0], head[1], lw * 2.4 + Math.sin(local * 6) * lw * 0.4, C.marker, fade);
    }
    if (m.full && local > 0.6) {
      const ship = P(...SHIP_COVE), bluff = P(...BLUFF);
      screenText(ctx, "SHIP COVE", ship[0] - 24 * u, ship[1] - 34 * u, 24 * u, C.text, "right", 0.2, clamp((local - 0.65) / 0.3));
      if (to > 1300) screenText(ctx, "BLUFF", bluff[0] + 30 * u, bluff[1] + 8 * u, 24 * u, C.text, "left", 0.2, clamp((km - 1300) / 30));
    }
    if (m.text) {
      // full screen, the title goes above the island: the bottom is the subtitles' (French and English)
      const ty = m.full ? Math.max(H * 0.1, box.y - 100 * u) : box.y + box.h + 70 * u * m.size;
      if (m.full) title(ctx, W, H, `${m.id}-t`, "hook", m.text, m.x, ty / H, 84 * u, local - 0.5, len - 0.5, "tube");
      else screenText(ctx, m.text.toUpperCase(), m.x * W, ty, 22 * u * m.size, C.text, "center", 0.2, fade, false);
    }
    if (m.full) scanlines(ctx, W, H);
  };
  if (m.full) tube(ctx, W, H, u, windowOf(local, len), draw);
  else draw();
}

function profile(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const g = island();
  if (!g) return;
  const to = clamp(m.to ?? TOTAL_KM, 0, TOTAL_KM);
  const draw = () => {
    if (m.full) nightBg(ctx, W, H);
    const pw = Math.min(W * 0.88, 940 * u * m.size), ph = 520 * u * m.size;
    const x0 = m.x * W - pw / 2, x1 = x0 + pw, base = m.y * H + ph / 2;
    const n = g.profile.length;
    const reach = easeInOut((local - 0.15) / Math.min(1.6, len * 0.6)) * (to / TOTAL_KM);
    const fade = m.full ? 1 : windowOf(local, len);
    const m2 = Math.max(2, Math.floor(n * clamp(reach)));
    const pathTo = () => {
      ctx.beginPath();
      for (let i = 0; i < m2; i++) {
        const x = lerp(x0, x1, i / (n - 1)), y = base - (g.profile[i] / g.pmax) * ph;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      return { x: lerp(x0, x1, (m2 - 1) / (n - 1)), y: base - (g.profile[m2 - 1] / g.pmax) * ph };
    };
    ctx.save();
    ctx.globalAlpha = fade;
    const end = pathTo();
    ctx.lineTo(end.x, base); ctx.lineTo(x0, base); ctx.closePath();
    const grad = ctx.createLinearGradient(0, base - ph, 0, base);
    grad.addColorStop(0, "rgba(34,239,200,0.38)"); grad.addColorStop(1, "rgba(34,239,200,0.02)");
    ctx.fillStyle = grad; ctx.fill();
    pathTo();
    ctx.strokeStyle = C.glacier; ctx.lineWidth = 4 * u * m.size; ctx.shadowColor = C.glacier; ctx.shadowBlur = 16 * u; ctx.lineJoin = "round";
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = fade * 0.6;
    ctx.fillStyle = C.glacier;
    ctx.fillRect(x0, base + 2 * u, pw, 2 * u);
    ctx.restore();
    glowDot(ctx, end.x, end.y, 8 * u * m.size, C.marker, fade);
    screenText(ctx, "SHIP COVE", x0, base + 40 * u * m.size, 20 * u * m.size, C.ice, "left", 0.2, fade);
    screenText(ctx, "BLUFF", x1, base + 40 * u * m.size, 20 * u * m.size, C.ice, "right", 0.2, fade);
    if (m.text) title(ctx, W, H, `${m.id}-t`, "hook", m.text, m.x, (base - ph - 90 * u) / H, 92 * u * m.size, local - 0.2, len - 0.2, "tube");
    if (m.full) scanlines(ctx, W, H);
  };
  if (m.full) tube(ctx, W, H, u, windowOf(local, len), draw);
  else draw();
}

function link(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  chip(ctx, W, H, u, { ...m, text: m.text || "Lien en description", sub: undefined, tone: m.tone ?? "glacier" }, local, len);
  const s = u * m.size;
  const a = clamp(local / 0.3) * clamp((len - local) / 0.2);
  const bob = Math.sin(local * 7) * 8 * s;
  const x = m.x * W, y = m.y * H + 78 * s + bob;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.strokeStyle = C.marker; ctx.lineWidth = 6 * s; ctx.lineCap = "round"; ctx.lineJoin = "round";
  ctx.shadowColor = C.marker; ctx.shadowBlur = 16 * s;
  ctx.beginPath(); ctx.moveTo(x, y - 24 * s); ctx.lineTo(x, y + 24 * s); ctx.moveTo(x - 16 * s, y + 9 * s); ctx.lineTo(x, y + 25 * s); ctx.lineTo(x + 16 * s, y + 9 * s);
  ctx.stroke();
  ctx.restore();
}

function pulse(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const x = m.x * W, y = m.y * H, s = u * m.size;
  const color = m.tone === "glacier" ? "34,239,200" : "255,90,10";
  const out = clamp((len - local) / 0.25);
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const t = ((local - i * 0.28) % 0.9 + 0.9) % 0.9;
    if (local < i * 0.28) continue;
    const k = t / 0.9;
    ctx.globalAlpha = (1 - k) * 0.9 * out;
    ctx.strokeStyle = `rgba(${color},1)`;
    ctx.lineWidth = 5 * s * (1 - k * 0.6);
    ctx.shadowColor = `rgba(${color},0.9)`; ctx.shadowBlur = 18 * s;
    ctx.beginPath(); ctx.arc(x, y, (24 + 130 * easeOut(k)) * s, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.restore();
  glowDot(ctx, x, y, 9 * s, m.tone === "glacier" ? C.glacier : C.marker, clamp(local / 0.15) * out);
}

const OFF = 0.62;
function card(ctx: Ctx, W: number, H: number, u: number, m: MotionLayer, local: number, len: number) {
  const g = island();
  const scene = () => {
    nightBg(ctx, W, H);
    ctx.save();
    // a slow push in, so the card keeps breathing while it is read
    const s = 1 + 0.035 * easeInOut(local / len);
    ctx.translate(W / 2, H * 0.48); ctx.scale(s, s); ctx.translate(-W / 2, -H * 0.48);
    const portrait = H >= W;
    const bw = portrait ? W * 0.65 : H * 0.5, bh = bw / 0.78;
    const box = portrait ? { x: (W - bw) / 2, y: H * 0.13, w: bw, h: bh } : { x: W * 0.14, y: (H - bh) / 2, w: bw, h: bh };
    if (g) {
      const P = islandProj(g, box);
      const lw = Math.max(1.6, bw / 230);
      drawCoast(ctx, g, P, 0.4 * clamp((local - 0.4) / 0.5), u);
      drawIsland(ctx, g, P, easeOut((local - 0.2) / 0.9) * 1.02, 1, lw);
      const km = (m.to ?? TOTAL_KM) * easeInOut((local - 0.6) / 1.4);
      if (local > 0.6) {
        const h = drawTrail(ctx, g, P, km, lw * 1.7);
        if (h) glowDot(ctx, h[0], h[1], lw * 2.3 + (km >= (m.to ?? TOTAL_KM) - 0.5 ? Math.sin((local - 2) * 5) * lw * 0.8 : 0), C.marker);
      }
    }
    const tx = portrait ? 0.5 : 0.66, ty = portrait ? 0.66 : 0.46;
    title(ctx, W, H, `${m.id}-end`, "end", m.text || "Te Araroa / avec moi", tx, ty, (portrait ? 113 : 96) * u, local - 0.35, len + 1, "tube");
    if (m.sub) screenText(ctx, m.sub.toUpperCase(), tx * W, portrait ? H * 0.8 : H * 0.66, 21 * u, C.ice, "center", 0.12, clamp((local - 1.2) / 0.4));
    ctx.restore();
    scanlines(ctx, W, H);
  };
  const u0 = len - local;
  if (u0 > OFF) { tube(ctx, W, H, u, Math.min(1, local / 0.3), scene); return; }
  // the old set switching off: the picture squeezed to a bright line, the line to the orange dot, the dot out
  const k0 = OFF - u0, cy = H / 2;
  if (k0 < 0.22) {
    const k = easeIn(k0 / 0.22), s = Math.max(0.004, 1 - k);
    ctx.save();
    ctx.translate(0, cy); ctx.scale(1 + 0.04 * k, s); ctx.translate(0, -cy);
    scene();
    ctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.55 * k;
    ctx.fillStyle = "#bff"; ctx.fillRect(0, cy - (H * s) / 2, W, H * s);
    ctx.restore();
    brightLine(ctx, W, cy - (H * s) / 2, W, u, 0.3 + 0.7 * k); brightLine(ctx, W, cy + (H * s) / 2, W, u, 0.3 + 0.7 * k);
    return;
  }
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  if (k0 < 0.38) { brightLine(ctx, W, cy, W * (1 - easeIn((k0 - 0.22) / 0.16)) + 14 * u, u); return; }
  const k = clamp((k0 - 0.38) / 0.17);
  glowDot(ctx, W / 2, cy, 9 * u * (1 - 0.5 * k) + 2 * u, C.marker, 1 - easeIn(k));
}

/** the old screen flicking between two parts: a white line opening the frame, a little flash */
function flash(ctx: Ctx, W: number, H: number, u: number, local: number, len: number) {
  const k = clamp(local / len), cy = H / 2;
  if (k < 0.45) {
    const w = W * easeOut(k / 0.45);
    brightLine(ctx, W, cy, w, u);
  } else {
    const o = (k - 0.45) / 0.55;
    const h = H * easeOut(o);
    ctx.save();
    ctx.globalAlpha = 0.35 * (1 - o);
    ctx.fillStyle = "#dffff8";
    ctx.fillRect(0, cy - h / 2, W, h);
    ctx.restore();
    brightLine(ctx, W, cy - h / 2, W, u, 1 - o);
    brightLine(ctx, W, cy + h / 2, W, u, 1 - o);
  }
}

/** All the motion layers visible at time t (the full-frame ones first, the small ones over them). */
export function drawMotion(ctx: Ctx, W: number, H: number, layers: MotionLayer[], t: number) {
  const u = Math.min(W, H) / 1080;
  const on = layers.filter((m) => t >= m.start && t < m.end);
  const under = (m: MotionLayer) => Number(!!m.full || m.kind === "card" || m.kind === "freeze" || covers4(m) || covers5(m) || covers6(m) || first7(m) || first8(m) || first9(m));
  on.sort((a, b) => under(b) - under(a));
  for (const m of on) {
    const local = t - m.start, len = m.end - m.start;
    ctx.save();
    switch (m.kind) {
      case "chip": chip(ctx, W, H, u, m, local, len); break;
      case "count": count(ctx, W, H, u, m, local, len); break;
      case "map": map(ctx, W, H, u, m, local, len); break;
      case "profile": profile(ctx, W, H, u, m, local, len); break;
      case "link": link(ctx, W, H, u, m, local, len); break;
      case "pulse": pulse(ctx, W, H, u, m, local, len); break;
      case "card": card(ctx, W, H, u, m, local, len); break;
      case "tube": flash(ctx, W, H, u, local, len); break;
      case "bot": drawClaude(ctx, H, u, m, local, len); break;
      default: if (!drawMotion2(ctx, W, H, u, m, local, len) && !drawMotion3(ctx, H, u, m, local, len) && !drawMotion4(ctx, H, u, m, local, len) && !drawMotion5(ctx, H, u, m, local, len) && !drawMotion6(ctx, H, u, m, local, len) && !drawMotion7(ctx, H, u, m, local, len) && !drawMotion8(ctx, H, u, m, local, len)) drawMotion9(ctx, H, u, m, local, len);
    }
    ctx.restore();
  }
}

/** whether a full-frame layer covers the picture at t (the video under it needn't be drawn) */
export function coversAt(layers: MotionLayer[], t: number): boolean {
  return layers.some((m) => t >= m.start + 0.3 && t < m.end - 0.25 && (m.kind === "card" || (m.full && (m.kind === "map" || m.kind === "profile")) || covers4(m) || (covers5(m) && t >= m.start + 0.7) || (covers6(m) && t >= m.start + 0.5)));
}
