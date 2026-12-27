// The subtitles: Ewan's French comes up word by word as he says it, heavy and wide, an orange strip (the trail's tape)
// sliding from word to word; the English sits under it in a light italic. Some words are set louder (SubWord.k).
// Units of a 1080-wide frame; a frame depends on the time alone.

import type { Sub, SubLang, SubWord } from "../types";
import { archivo, setFace as face } from "./faces";

type Ctx = CanvasRenderingContext2D;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const backOut = (x: number) => { const t = clamp(x), c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

const PX = 63, EN = 53, MAX = 880, SIZE = { "": 1, hot: 1, big: 1.26, boom: 1.42 } as const;

interface Placed { w: SubWord; i: number; x: number; y: number; width: number; px: number; row: number }
interface Layout { words: Placed[]; rows: number; h: number; en: { s: string; w: number }[]; top: number }
const cache = new Map<string, Layout>();

function rowsOf(widths: number[], gaps: number, max: number): number[][] {
  const rows: number[][] = [[]]; let w = 0;
  widths.forEach((x, i) => { const r = rows[rows.length - 1]; if (r.length && w + gaps + x > max) { rows.push([i]); w = x; } else { w += (r.length ? gaps : 0) + x; r.push(i); } });
  return rows;
}
/** rows of even length: the narrowest measure that keeps the same number of them */
function even(widths: number[], gaps: number, max: number): number[][] {
  const n = rowsOf(widths, gaps, max).length; let lo = Math.max(...widths, 1), hi = max;
  for (let k = 0; k < 10; k++) { const m = (lo + hi) / 2; if (rowsOf(widths, gaps, m).length <= n) hi = m; else lo = m; }
  return rowsOf(widths, gaps, hi);
}

const setFr = (c: Ctx, px: number) => face(c, `900 ${px.toFixed(1)}px ${archivo(112)}`);
const setEn = (c: Ctx) => face(c, `italic 400 ${EN}px "Instrument Serif", Georgia, serif`);

function layout(c: Ctx, s: Sub, words: SubWord[], en: string, y: number, VH: number): Layout {
  const key = `${s.id}|${words.map((w) => w.s + (w.k ?? "")).join(" ")}|${en}|${y}|${VH}`, hit = cache.get(key);
  if (hit) return hit;
  const pxs = words.map((w) => PX * SIZE[w.k ?? ""]);
  const wd = words.map((w, i) => { setFr(c, pxs[i]); return c.measureText(w.s).width; });
  setFr(c, PX); const sp = PX * 0.33, over = Math.max(...wd), fit = over > MAX ? MAX / over : 1;
  const rows = even(wd.map((x) => x * fit), sp, MAX);
  setEn(c); const ew = en ? en.split(/\s+/).filter(Boolean) : [], es = c.measureText(" ").width;
  const er = en ? even(ew.map((x) => c.measureText(x).width), es, 800).map((r) => { const t = r.map((i) => ew[i]).join(" "); return { s: t, w: c.measureText(t).width }; }) : [];
  const rh = rows.map((r) => Math.max(...r.map((i) => pxs[i] * fit)) * 1.17), h = rh.reduce((a, b) => a + b, 0) + (er.length ? 12 + er.length * EN * 1.06 : 0);
  let top = y * VH - h / 2; const out: Placed[] = []; let yy = top;
  rows.forEach((r, k) => {
    const tw = r.reduce((a, i) => a + wd[i] * fit, 0) + sp * (r.length - 1), base = yy + rh[k] * 0.84; let x = 540 - tw / 2;
    for (const i of r) { out.push({ w: words[i], i, x, y: base, width: wd[i] * fit, px: pxs[i] * fit, row: k }); x += wd[i] * fit + sp; }
    yy += rh[k];
  });
  const l: Layout = { words: out, rows: rows.length, h, en: er, top };
  if (cache.size > 400) cache.clear();
  cache.set(key, l);
  return l;
}

/** the words of a line given only as text (the English alone): timed by their length */
function timed(text: string, a: number, b: number): SubWord[] {
  const ws = text.split(/\s+/).filter(Boolean), n = ws.reduce((s, w) => s + w.length + 1.5, 0), d = Math.max(0.2, (b - a) * 0.86); let k = 0;
  return ws.map((s) => { const t = a + (k / n) * d; k += s.length + 1.5; return { s, t }; });
}

function draw(c: Ctx, U: number, VH: number, s: Sub, t: number, lang: SubLang) {
  const words = lang === "en" && s.en ? timed(s.en, s.start, s.end) : s.words;
  if (!words.length) return;
  const l = layout(c, s, words, lang === "both" ? s.en ?? "" : "", s.y ?? 0.715, VH), out = clamp((t - (s.end - 0.1)) / 0.1);
  const shadow = (col: string, blur: number, dy: number) => { c.shadowColor = col; c.shadowBlur = blur * U; c.shadowOffsetY = dy * U; };
  c.save(); c.globalAlpha *= 1 - out; c.translate(0, -10 * out); c.textBaseline = "alphabetic"; c.textAlign = "left";
  // the word being said: the strip is on it, or on its way from the one before
  let now = -1; words.forEach((w, i) => { if (t >= w.t - 0.03) now = i; });
  const cur = l.words.find((p) => p.i === now), prev = l.words.find((p) => p.i === now - 1);
  if (cur) {
    const said = cur.w.e ?? words[now + 1]?.t ?? s.end, quiet = clamp((t - said - 0.16) / 0.16), q = easeOut((t - cur.w.t + 0.03) / 0.12), from = prev && prev.row === cur.row ? prev : null;
    const x0 = from ? lerp(from.x, cur.x, q) : cur.x, w0 = from ? lerp(from.width, cur.width, q) : cur.width * lerp(0.5, 1, q), px = from ? lerp(from.px, cur.px, q) : cur.px;
    if (quiet < 1) {
      c.save(); c.globalAlpha *= 1 - quiet; shadow("rgba(5,10,22,0.4)", 18, 6); c.translate(x0 + w0 / 2, cur.y - px * 0.345); c.transform(1, 0, -0.09, 1, 0, 0); c.rotate(-0.012);
      const pw = w0 + px * 0.27, ph = px * 1.02, g = c.createLinearGradient(0, -ph / 2, 0, ph / 2); g.addColorStop(0, "#FF6F18"); g.addColorStop(1, "#EC5203");
      c.fillStyle = g; c.beginPath(); c.roundRect(-pw / 2, -ph / 2, pw, ph, px * 0.14); c.fill(); c.restore();
    }
  }
  for (const p of l.words) {
    const a = t - p.w.t + 0.03;
    if (a < 0) { // not said yet: there, in the shade, so the eye can read ahead
      const k = easeOut((t - s.start) / 0.12); c.save(); c.globalAlpha *= 0.42 * k; setFr(c, p.px); c.lineJoin = "round"; c.lineWidth = p.px * 0.11; c.strokeStyle = "rgba(8,14,28,0.7)"; c.strokeText(p.w.s, p.x, p.y); c.fillStyle = "#DCE6F6"; c.fillText(p.w.s, p.x, p.y); c.restore(); continue;
    }
    const k = easeOut(a / 0.11), boom = p.w.k === "boom", z = p.w.k === "big" || boom ? lerp(boom ? 1.7 : 1.35, 1, backOut(a / 0.2)) : 1, on = p.i === now;
    c.save(); c.globalAlpha *= lerp(0.42, 1, clamp(a / 0.05));
    c.translate(p.x + p.width / 2, p.y - p.px * 0.35 + (1 - k) * p.px * 0.12); if (boom) { const j = Math.exp(-6 * a) * 16; c.translate(Math.sin(a * 91) * j, Math.cos(a * 77) * j * 0.6); c.rotate(Math.sin(a * 63) * 0.05 * Math.exp(-6 * a)); }
    c.scale(z, z); c.translate(-p.width / 2, p.px * 0.35); setFr(c, p.px);
    const loud = p.w.k && !on; c.fillStyle = loud ? (boom ? "#FF7A45" : "#FFB35C") : "#FFFFFF";
    c.lineJoin = "round"; c.lineWidth = p.px * 0.13; c.strokeStyle = on ? "rgba(120,38,0,0.35)" : "rgba(8,14,28,0.78)";
    if (!on) { shadow("rgba(5,10,22,0.55)", 16, 5); c.strokeText(p.w.s, 0, 0); shadow("transparent", 0, 0); }
    c.fillText(p.w.s, 0, 0); c.restore();
  }
  if (l.en.length) {
    const k = easeOut((t - s.start - 0.08) / 0.25); c.globalAlpha *= k; setEn(c); c.textAlign = "center"; let y = l.top + l.h - (l.en.length - 1) * EN * 1.06 - EN * 0.22;
    for (const r of l.en) { c.lineJoin = "round"; c.lineWidth = 7.5; c.strokeStyle = "rgba(8,14,28,0.82)"; shadow("rgba(5,10,22,0.7)", 14, 4); c.strokeText(r.s, 540, y); shadow("transparent", 0, 0); c.fillStyle = "#FFEBCB"; c.fillText(r.s, 540, y); y += EN * 1.06; }
  }
  c.restore();
}

export function drawSubs(c: Ctx, W: number, H: number, subs: Sub[], t: number, lang: SubLang) {
  const u = Math.min(W, H) / 1080;
  for (const s of subs) {
    if (t < s.start || t >= s.end) continue;
    c.save(); if (W > H) c.translate((W - 1080 * u) / 2, 0); c.scale(u, u); draw(c, u, H / u, s, t, lang); c.restore();
  }
}
