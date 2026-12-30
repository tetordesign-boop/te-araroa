// The subtitles: Ewan's French comes up word by word as he says it, heavy and wide, an orange strip (the trail's tape)
// sliding from word to word; the English sits under it, small and plain. Some words are set louder (SubWord.k), some
// take the shape of what they say (SubWord.fx, mots.ts), some fly off with their strip and become a label (SubWord.pin).
// Units of a 1080-wide frame; a frame depends on the time alone.

import type { Sub, SubLang, SubWord } from "../types";
import { archivo, setFace as face } from "./faces";
import { drawWord, heroFont, ROOM } from "./mots";

type Ctx = CanvasRenderingContext2D;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
/** 0 → 1, a little past it and back */
const spring = (t: number, w = 22, z = 0.52) => { if (t <= 0) return 0; const d = w * Math.sqrt(1 - z * z); return 1 - Math.exp(-z * w * t) * (Math.cos(d * t) + ((z * w) / d) * Math.sin(d * t)); };
const backOut = (x: number) => { const t = clamp(x), c = 1.7; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };

const PX = 51, EN = 32, MAX = 740, SIZE = { "": 1, hot: 1, big: 1.26, boom: 1.42 } as const;

interface Placed { w: SubWord; i: number; x: number; y: number; width: number; px: number; row: number; hero?: boolean }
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
const setEn = (c: Ctx) => face(c, `600 ${EN}px ${archivo(100)}`);

const HERO = 122, HMAX = 660;
function layout(c: Ctx, s: Sub, words: SubWord[], en: string, y: number, VH: number): Layout {
  const key = `${s.id}|${s.look ?? ""}|${words.map((w) => w.s + (w.k ?? "") + (w.fx ?? "")).join(" ")}|${en}|${y}|${VH}`, hit = cache.get(key);
  if (hit) return hit;
  const pxs = words.map((w) => PX * SIZE[w.k ?? ""]), sp = PX * 0.33;
  const wd = words.map((w, i) => { setFr(c, pxs[i]); return c.measureText(w.s).width; });
  // the lines: runs of ordinary words, each word that acts alone on its own
  type Line = { ids: number[]; k: number; gap: number; up: number; down: number; hero?: boolean };
  const lines: Line[] = []; let run: number[] = [];
  const close = () => {
    if (!run.length) return;
    const ids = run, over = Math.max(...ids.map((i) => wd[i])), fit = over > MAX ? MAX / over : 1;
    if (s.look === "pile") {
      const sum = ids.reduce((a, i) => a + wd[i] + sp, -sp), want = Math.max(1, Math.min(4, Math.round(Math.sqrt(sum / 190))));
      let rows = rowsOf(ids.map((i) => wd[i]), sp, 1e9); for (let m = sum; rows.length < Math.min(want, ids.length) && m > 60; m *= 0.94) rows = rowsOf(ids.map((i) => wd[i]), sp, m);
      for (const r of rows) { const w = r.reduce((a, j) => a + wd[ids[j]], 0) + sp * (r.length - 1), k = Math.min(560 / w, 2.35); lines.push({ ids: r.map((j) => ids[j]), k, gap: sp * k, up: 0, down: 0 }); }
    } else for (const r of even(ids.map((i) => wd[i] * fit), sp, MAX)) lines.push({ ids: r.map((j) => ids[j]), k: fit, gap: sp, up: 0, down: 0 });
    run = [];
  };
  words.forEach((w, i) => { if (!w.fx) { run.push(i); return; } close(); heroFont(c, 100); const w1 = c.measureText(w.s).width / 100, px = Math.min(HERO, HMAX / w1), [u, d] = ROOM[w.fx] ?? [0, 0]; pxs[i] = px; wd[i] = w1 * px; lines.push({ ids: [i], k: 1, gap: 0, up: u * px * (w.fx === "monte" || w.fx === "descend" ? Math.min(1, wd[i] / 700) : 1), down: d * px, hero: true }); });
  close();
  setEn(c); const ew = en ? en.split(/\s+/).filter(Boolean) : [], es = c.measureText(" ").width;
  const er = en ? even(ew.map((x) => c.measureText(x).width), es, 640).map((r) => { const t = r.map((i) => ew[i]).join(" "); return { s: t, w: c.measureText(t).width }; }) : [];
  const tight = s.look === "pile" ? 0.98 : 1.17, rh = lines.map((l) => (l.hero ? pxs[l.ids[0]] * 1.02 + l.up + l.down + 14 : Math.max(...l.ids.map((i) => pxs[i] * l.k)) * tight)), h = rh.reduce((a, b) => a + b, 0) + (er.length ? 13 + er.length * EN * 1.2 : 0);
  // (the block grows upwards: never under what the apps put at the bottom of the frame)
  const top = Math.min(y * VH - h / 2, 0.83 * VH - h); const out: Placed[] = []; let yy = top;
  lines.forEach((l, k) => {
    const tw = l.ids.reduce((a, i) => a + wd[i] * l.k, 0) + l.gap * (l.ids.length - 1), base = l.hero ? yy + l.up + pxs[l.ids[0]] * 0.8 : yy + rh[k] * (s.look === "pile" ? 0.86 : 0.84); let x = 540 - tw / 2;
    for (const i of l.ids) { out.push({ w: words[i], i, x, y: base, width: wd[i] * l.k, px: pxs[i] * l.k, row: k, hero: l.hero }); x += wd[i] * l.k + l.gap; }
    yy += rh[k];
  });
  const l: Layout = { words: out, rows: lines.length, h, en: er, top };
  if (cache.size > 400) cache.clear();
  cache.set(key, l);
  return l;
}

/** the words of a line given only as text (the English alone): timed by their length */
function timed(text: string, a: number, b: number): SubWord[] {
  const ws = text.split(/\s+/).filter(Boolean), n = ws.reduce((s, w) => s + w.length + 1.5, 0), d = Math.max(0.2, (b - a) * 0.86); let k = 0;
  return ws.map((s) => { const t = a + (k / n) * d; k += s.length + 1.5; return { s, t }; });
}

/** the orange strip: the trail's tape, cut a little askew */
function strip(c: Ctx, w: number, px: number) {
  const pw = w + px * 0.27, ph = px * 1.02, g = c.createLinearGradient(0, -ph / 2, 0, ph / 2); g.addColorStop(0, "#FF6F18"); g.addColorStop(1, "#EC5203");
  c.save(); c.transform(1, 0, -0.09, 1, 0, 0); c.fillStyle = g; c.beginPath(); c.roundRect(-pw / 2, -ph / 2, pw, ph, px * 0.14); c.fill(); c.restore();
}
const shadowOf = (c: Ctx, U: number) => (col: string, blur: number, dy: number) => { c.shadowColor = col; c.shadowBlur = blur * U; c.shadowOffsetY = dy * U; };
const wordsOf = (s: Sub, lang: SubLang) => (lang === "en" && s.en ? timed(s.en, s.start, s.end) : s.words);
const layoutOf = (c: Ctx, s: Sub, lang: SubLang, VH: number) => layout(c, s, wordsOf(s, lang), lang === "both" ? s.en ?? "" : "", s.y ?? 0.6, VH);
/** when a word that becomes a label takes off */
const leaves = (w: SubWord) => w.t + 0.5;

function draw(c: Ctx, U: number, VH: number, s: Sub, t: number, lang: SubLang) {
  const words = wordsOf(s, lang);
  if (!words.length) return;
  const l = layoutOf(c, s, lang, VH), shadow = shadowOf(c, U), n = words.length;
  /** leaving: one word after the other, quickly */
  const gone = (i: number) => clamp((t - (s.end - 0.15) - (i / Math.max(1, n)) * 0.05) / 0.1);
  c.save(); c.textBaseline = "alphabetic"; c.textAlign = "left";
  // the word being said: the strip is on it, or on its way from the one before
  let now = -1; words.forEach((w, i) => { if (t >= w.t - 0.03) now = i; });
  const cur = l.words.find((p) => p.i === now), prev = l.words.find((p) => p.i === now - 1);
  if (cur && !cur.hero && !(cur.w.pin && t >= leaves(cur.w))) {
    const said = cur.w.e ?? words[now + 1]?.t ?? s.end, quiet = Math.max(clamp((t - said - 0.16) / 0.16), gone(now)), a = t - cur.w.t + 0.03, from = prev && prev.row === cur.row && !prev.hero ? prev : null;
    // (it leaves like a rubber band: its front edge first, its back edge catches up)
    const qa = spring(a, 27, 0.66), qb = spring(a - 0.035, 24, 0.62), px = from ? lerp(from.px, cur.px, clamp(qa)) : cur.px;
    const x0 = from ? lerp(from.x, cur.x, qb) : cur.x + (cur.width / 2) * (1 - qa), x1 = from ? lerp(from.x + from.width, cur.x + cur.width, qa) : cur.x + cur.width - (cur.width / 2) * (1 - qa), y = from ? lerp(from.y - from.px * 0.345, cur.y - cur.px * 0.345, clamp(qa)) : cur.y - px * 0.345;
    if (quiet < 1) { c.save(); c.globalAlpha *= 1 - quiet; shadow("rgba(5,10,22,0.4)", 18, 6); c.translate((x0 + x1) / 2, y); c.rotate((cur.i % 2 ? 1 : -1) * 0.016 * (from ? 1 : qa)); strip(c, Math.max(8, x1 - x0), px); c.restore(); }
  }
  for (const p of l.words) {
    const a = t - p.w.t + 0.03, o = gone(p.i);
    if (o >= 1) continue;
    if (p.hero && p.w.fx) {
      c.save();
      if (a < 0) { heroFont(c, p.px); c.globalAlpha *= 0.3 * easeOut((t - s.start) / 0.12); c.lineJoin = "round"; c.lineWidth = 3.5; c.strokeStyle = "#FFFFFF"; c.strokeText(p.w.s, p.x, p.y); }
      else { c.translate(p.x, p.y); if (o > 0 && p.w.fx !== "vite" && p.w.fx !== "tombe") { c.globalAlpha *= 1 - o; c.translate(p.width / 2, -p.px * 0.35); c.scale(1 - 0.25 * o, 1 - 0.25 * o); c.translate(-p.width / 2, p.px * 0.35); } drawWord(c, U, VH, p.w.fx, p.w.s, p.width, p.px, a, Math.max(0, s.end - t), t); }
      c.restore(); continue;
    }
    if (a < 0) { // not said yet: there, in the shade, so the eye can read ahead
      const k = easeOut((t - s.start - p.row * 0.04) / 0.14); c.save(); c.globalAlpha *= 0.62 * k; c.translate(0, (1 - k) * 10); setFr(c, p.px); c.lineJoin = "round"; c.lineWidth = p.px * 0.1; c.strokeStyle = "rgba(8,14,28,0.78)"; shadow("rgba(5,10,22,0.6)", 12, 3); c.strokeText(p.w.s, p.x, p.y); shadow("transparent", 0, 0); c.fillStyle = "#DCE3F0"; c.fillText(p.w.s, p.x, p.y); c.restore(); continue;
    }
    // said: it jumps up on a spring, turned a little one way or the other
    const boom = p.w.k === "boom", k = spring(a, 23, 0.5), z = p.w.k === "big" || boom ? lerp(boom ? 1.75 : 1.42, 1, backOut(a / 0.22)) : lerp(0.84, 1, k), on = (p.i === now || (p.i === now - 1 && t - words[now].t < 0.13)) && !(p.w.pin && t >= leaves(p.w));
    c.save(); c.globalAlpha *= lerp(0.42, 1, clamp(a / 0.05)) * (1 - o);
    c.translate(p.x + p.width / 2, p.y - p.px * 0.35 + (1 - k) * p.px * 0.26 - 0.3 * p.px * o); c.rotate((1 - k) * (p.i % 2 ? 0.1 : -0.1));
    if (boom) { const j = Math.exp(-6 * a) * 16; c.translate(Math.sin(a * 91) * j, Math.cos(a * 77) * j * 0.6); c.rotate(Math.sin(a * 63) * 0.05 * Math.exp(-6 * a)); }
    c.scale(z * (1 - 0.2 * o), z * (1 - 0.2 * o)); c.translate(-p.width / 2, p.px * 0.35); setFr(c, p.px);
    const loud = p.w.k && !on; c.fillStyle = loud ? (boom ? "#FF7A45" : "#FFB35C") : "#FFFFFF";
    c.lineJoin = "round"; c.lineWidth = p.px * 0.1; c.strokeStyle = on ? "rgba(120,38,0,0.35)" : "rgba(8,14,28,0.78)";
    if (!on) { shadow("rgba(5,10,22,0.55)", 16, 5); c.strokeText(p.w.s, 0, 0); shadow("transparent", 0, 0); }
    c.fillText(p.w.s, 0, 0); c.restore();
  }
  if (l.en.length) {
    const k = easeOut((t - s.start - 0.08) / 0.25); c.globalAlpha *= k * (1 - gone(n - 1)); setEn(c); c.textAlign = "center"; let y = l.top + l.h - (l.en.length - 1) * EN * 1.2 - EN * 0.28;
    for (const r of l.en) { c.lineJoin = "round"; c.lineWidth = 4.5; c.strokeStyle = "rgba(8,14,28,0.55)"; shadow("rgba(5,10,22,0.8)", 9, 2); c.strokeText(r.s, 540, y); shadow("transparent", 0, 0); c.fillStyle = "#FFFFFF"; c.fillText(r.s, 540, y); y += EN * 1.2; }
  }
  c.restore();
}

/** The words that became labels: the strip takes off with its word, flies on an arc, lands, and its English unfolds. */
function pins(c: Ctx, U: number, VH: number, s: Sub, t: number, lang: SubLang) {
  if (lang === "en" && s.en) return;
  for (const w of s.words) {
    const q = w.pin; if (!q || w.fx || t < leaves(w) || t >= q.until) continue;
    const p = layoutOf(c, s, lang, VH).words.find((x) => x.w === w); if (!p) continue;
    const a = t - leaves(w), k = spring(a, 9.5, 0.72), f = clamp(k), out = clamp((t - (q.until - 0.3)) / 0.3), e = out * out * (2.6 * out - 1.6), X = q.x * 1080, Y = q.y * VH, x0 = p.x + p.width / 2, y0 = p.y - p.px * 0.345, shadow = shadowOf(c, U);
    const px = lerp(p.px, 46, f), z = lerp(1, 46 / p.px, f), wd = p.width * z, land = clamp((a - 0.42) / 0.3), en = lang === "both" ? q.en ?? "" : "";
    c.save(); c.translate(lerp(x0, X, k), lerp(y0, Y, k) - Math.sin(f * Math.PI) * 70); c.rotate(-0.16 * Math.sin(f * Math.PI) - 0.02 * f + 0.02 * Math.sin(t * 1.9) * land); { const h = Math.max(0.001, 1 - e); c.scale(h, h); }
    if (en && land > 0) { // the English, a tab that slides out from under the strip
      face(c, `700 26px ${archivo(104)}`); const ew = c.measureText(en).width + 40, d = easeOut(land); c.save(); c.translate(-wd / 2 + ew / 2 + 6, lerp(6, 53, d)); shadow("rgba(5,10,22,0.45)", 16, 6); c.fillStyle = "#101B31"; c.beginPath(); c.roundRect(-ew / 2, -23, ew, 46, 11); c.fill(); shadow("transparent", 0, 0); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = "#5CD6E6"; c.globalAlpha *= d; c.fillText(en, 0, 11); c.restore();
    }
    // the pin under the label: the trail's marker, upside down, pointing at the place
    shadow("rgba(5,10,22,0.45)", 20, 8); c.fillStyle = "#EC5203"; if (!en && land > 0) { c.save(); c.translate(0, px * 0.45); c.scale(easeOut(land), easeOut(land)); c.beginPath(); c.moveTo(-20, 0); c.lineTo(20, 0); c.lineTo(0, 34); c.closePath(); c.fill(); c.restore(); }
    strip(c, wd, px); shadow("transparent", 0, 0); setFr(c, px); c.textAlign = "center"; c.textBaseline = "alphabetic"; c.fillStyle = "#FFFFFF"; c.fillText(w.s.replace(/[.,;:!?…]+$/, ""), 0, px * 0.345);
    c.restore();
  }
}

export function drawSubs(c: Ctx, W: number, H: number, subs: Sub[], t: number, lang: SubLang) {
  const u = Math.min(W, H) / 1080;
  for (const s of subs) {
    const on = t >= s.start && t < s.end, flown = s.words.some((w) => w.pin && t >= w.t && t < w.pin.until);
    if (!on && !flown) continue;
    c.save(); if (W > H) c.translate((W - 1080 * u) / 2, 0); c.scale(u, u); if (on) draw(c, u, H / u, s, t, lang); if (flown) pins(c, u, H / u, s, t, lang); c.restore();
  }
}
