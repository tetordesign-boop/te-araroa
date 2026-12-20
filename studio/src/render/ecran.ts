// "Écran": the look of the site's new art direction, put on the shorts (Ma patte v3, December 2026).
//
//   Titles (hook, end card): set like the site's logo, "TE ARAROA". Archivo italic, as heavy and as wide as it goes,
//   in capitals, the foot of each line broken into thinner and thinner slices, a red and a blue ghost split on either
//   side (an old screen's colours). What comes after a "/" is the small line under it, in Michroma, spaced out, ice
//   white with a phosphor glow (the logo's "AVEC MOI"). *word*: in the phosphor colour. The end card carries the
//   logo's orange dot. They come in like a tube switching on (a bright line that opens), flicker once, and switch
//   off the same way; a title on the first frame is there whole (it is the cover), and a light runs down it.
//
//   Subtitles: one kind only, simple and cinematic. Archivo, medium weight, as typed, white with a soft shadow,
//   a fade in and out; no colours, no effects. ("/" still breaks the line, the other marks are ignored.)
//
//   Day label: Michroma, spaced out, the orange dot before it.

import type { Style, TextLayer } from "../types";
import type { Box } from "./draw";

const ARCHIVO = '"Archivo Variable", "Archivo", system-ui, sans-serif';
const SCREEN = '"Michroma", "Archivo Variable", system-ui, sans-serif';
const PINK = "rgba(255, 46, 96, 0.55)";
const BLUE = "rgba(42, 168, 255, 0.6)";

/** A colour of the style, with some transparency, for a glow. */
function glow(hex: string, a: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
type Canvas = HTMLCanvasElement | OffscreenCanvas;

function makeCanvas(w: number, h: number): Canvas {
  const cw = Math.max(1, Math.ceil(w)), ch = Math.max(1, Math.ceil(h));
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(cw, ch);
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  return c;
}

function setLetterSpacing(ctx: Ctx, em: number, px: number) {
  const c = ctx as Ctx & { letterSpacing?: string };
  if (typeof c.letterSpacing === "string") c.letterSpacing = `${(em * px).toFixed(2)}px`;
}

function titleFont(ctx: Ctx, px: number) {
  ctx.font = `italic expanded 900 ${Math.round(px)}px ${ARCHIVO}`;
  const c = ctx as Ctx & { fontStretch?: string };
  if ("fontStretch" in c) c.fontStretch = "expanded";
  setLetterSpacing(ctx, -0.02, px);
}

function plainFont(ctx: Ctx, px: number, weight = 500) {
  ctx.font = `${weight} ${Math.round(px)}px ${ARCHIVO}`;
  const c = ctx as Ctx & { fontStretch?: string };
  if ("fontStretch" in c) c.fontStretch = "normal";
  setLetterSpacing(ctx, 0.008, px);
}

function screenFont(ctx: Ctx, px: number) {
  ctx.font = `400 ${Math.round(px)}px ${SCREEN}`;
  const c = ctx as Ctx & { fontStretch?: string };
  if ("fontStretch" in c) c.fontStretch = "normal";
  setLetterSpacing(ctx, 0, px);
}

/** Text with wide spacing, drawn letter by letter (the canvas's own letter spacing isn't everywhere yet). */
function trackedWidth(ctx: Ctx, text: string, track: number) {
  let w = 0;
  for (const ch of text) w += ctx.measureText(ch).width + track;
  return Math.max(0, w - track);
}
function drawTracked(ctx: Ctx, text: string, x: number, y: number, track: number) {
  for (const ch of text) { ctx.fillText(ch, x, y); x += ctx.measureText(ch).width + track; }
}

interface Run { text: string; accent: boolean }

/** The marks of the other looks, taken out ("**", "~", "_"); "*word*" kept as the accent. */
export function cleanMarks(s: string): string {
  return s.replace(/\*\*/g, "").replace(/~/g, "").replace(/(^|\s)_+|_+(?=\s|$|[.,!?;:…])/g, "$1");
}

function runsOf(text: string): Run[] {
  const out: Run[] = [];
  let accent = false;
  for (const raw of cleanMarks(text).split(/\s+/).filter(Boolean)) {
    let w = raw;
    if (w.startsWith("*")) { accent = true; w = w.slice(1); }
    const closes = /\*[.,!?;:…»"]*$/.test(w);
    if (closes) w = w.replace(/\*(?=[.,!?;:…»"]*$)/, "");
    if (w) out.push({ text: w, accent });
    if (closes) accent = false;
  }
  return out;
}

function wrapRuns(ctx: Ctx, words: Run[], maxW: number): Run[][] {
  const space = ctx.measureText(" ").width;
  const lines: Run[][] = [];
  let line: Run[] = [];
  let w = 0;
  for (const word of words) {
    const ww = ctx.measureText(word.text).width;
    if (line.length && w + space + ww > maxW) { lines.push(line); line = []; w = 0; }
    w += (line.length ? space : 0) + ww;
    line.push(word);
  }
  if (line.length) lines.push(line);
  return lines;
}

/** Wrapped, then evened out: the narrowest width that keeps the same number of lines (no word left alone). */
function wrapBalanced(ctx: Ctx, words: Run[], maxW: number): Run[][] {
  const first = wrapRuns(ctx, words, maxW);
  if (first.length < 2) return first;
  let lo = maxW * 0.4, hi = maxW;
  for (let i = 0; i < 12; i++) {
    const mid = (lo + hi) / 2;
    if (wrapRuns(ctx, words, mid).length > first.length) lo = mid; else hi = mid;
  }
  return wrapRuns(ctx, words, hi);
}

function lineWidth(ctx: Ctx, line: Run[]) {
  const space = ctx.measureText(" ").width;
  return line.reduce((s, r, i) => s + ctx.measureText(r.text).width + (i ? space : 0), 0);
}

// ------------------------------------------------------------------------------------------------ titles

interface TitleArt {
  canvas: Canvas;
  /** the block (text only, without the room left for shadows), inside the canvas */
  bx: number; by: number; bw: number; bh: number;
}

const arts = new Map<string, TitleArt>();

/** The slices of the logo's broken foot, in cap heights from the top of the capitals (CSS --venetian, by eye). */
const SLICES: [number, number][] = [[-0.6, 0.65], [0.69, 0.75], [0.79, 0.84], [0.885, 0.925], [0.965, 1.0], [1.05, 1.075], [1.13, 1.145]];

function titleArt(text: string, px: number, W: number, style: Style, dot: boolean): TitleArt {
  const key = `${text}|${Math.round(px * 10)}|${W}|${style.colors.text}|${style.colors.accent}|${style.colors.highlight}|${style.font.uppercaseTitles}|${dot}`;
  const hit = arts.get(key);
  if (hit) { arts.delete(key); arts.set(key, hit); return hit; }

  const [head, ...rest] = text.split("/");
  const tag = cleanMarks(rest.join(" ")).replace(/\*/g, "").replace(/\s+/g, " ").trim().toUpperCase();
  let words = runsOf(head);
  if (style.font.uppercaseTitles) words = words.map((r) => ({ ...r, text: r.text.toUpperCase() }));

  const probe = makeCanvas(4, 4).getContext("2d") as Ctx;
  const maxW = W * 0.84;
  // the title shrinks until its longest word fits the width (the italic as wide as it goes takes room)
  titleFont(probe, px);
  const longest = Math.max(1, ...words.map((r) => probe.measureText(r.text).width));
  if (longest > maxW) { px *= maxW / longest; titleFont(probe, px); }
  const lines = words.length ? wrapBalanced(probe, words, maxW) : [];
  const capH = probe.measureText("H").actualBoundingBoxAscent || px * 0.7;
  const lh = px * 0.98;
  const widths = lines.map((l) => lineWidth(probe, l));
  const dotR = px * 0.1;
  const dotGap = px * 0.16;

  // the small line under it
  const tagPx = Math.max(W * 0.027, px * 0.23);
  screenFont(probe, tagPx);
  const track = tagPx * 0.32;
  const tagLines: string[] = [];
  if (tag) {
    const tagMax = W * 0.84;
    let cur = "";
    for (const w of tag.split(" ")) {
      const next = cur ? `${cur} ${w}` : w;
      if (cur && trackedWidth(probe, next, track) > tagMax) { tagLines.push(cur); cur = w; } else cur = next;
    }
    if (cur) tagLines.push(cur);
  }
  const tagWs = tagLines.map((l) => trackedWidth(probe, l, track));
  const tagLh = tagPx * 1.55;
  const tagTop = lines.length ? px * 0.42 : 0;

  const lastW = widths.length ? widths[widths.length - 1] + (dot ? dotGap + dotR * 2 : 0) : 0;
  const bw = Math.max(1, ...widths, lastW, ...tagWs);
  const headH = lines.length ? (lines.length - 1) * lh + capH : 0;
  const bh = headH + (tagLines.length ? tagTop + (tagLines.length - 1) * tagLh + tagPx * 0.8 : 0);
  const pad = px * 0.45;
  const cw = bw + pad * 2 + px * 0.2; // (and the italic's lean)
  const ch = bh + pad * 2;
  const canvas = makeCanvas(cw, ch);
  const ctx = canvas.getContext("2d") as Ctx;
  const bx = pad, by = pad;
  const cx = bx + bw / 2;

  if (lines.length) {
    // the capitals with their split colours, then cut into the logo's slices
    const L = makeCanvas(cw, ch);
    const l = L.getContext("2d") as Ctx;
    titleFont(l, px);
    l.textBaseline = "alphabetic";
    const space = l.measureText(" ").width;
    const split = px * 0.035;
    const baselines = lines.map((_, i) => by + capH + i * lh);
    for (const [dx, color] of [[-split, PINK], [split, BLUE], [0, ""]] as [number, string][]) {
      lines.forEach((line, i) => {
        let x = (style.text.align === "left" ? bx : cx - widths[i] / 2) + dx;
        for (const r of line) {
          l.fillStyle = color || (r.accent ? style.colors.accent : style.colors.text);
          l.fillText(r.text, x, baselines[i]);
          x += l.measureText(r.text).width + space;
        }
      });
    }
    l.globalCompositeOperation = "destination-in";
    l.beginPath();
    for (const b of baselines) {
      const top = b - capH;
      for (const [a, z] of SLICES) l.rect(0, top + a * capH, cw, (z - a) * capH);
    }
    l.fillStyle = "#000";
    l.fill();
    l.globalCompositeOperation = "source-over";
    // a soft shadow under it all, for light skies and snow
    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = px * 0.22;
    ctx.shadowOffsetY = px * 0.04;
    ctx.drawImage(L, 0, 0);
    ctx.restore();
    if (dot) {
      const i = lines.length - 1;
      const x0 = (style.text.align === "left" ? bx : cx - (widths[i] + dotGap + dotR * 2) / 2) + widths[i] + dotGap + dotR;
      ctx.save();
      ctx.shadowColor = style.colors.highlight;
      ctx.shadowBlur = px * 0.18;
      ctx.fillStyle = style.colors.highlight;
      ctx.beginPath();
      ctx.arc(x0, baselines[i] - capH * 0.17, dotR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  if (tagLines.length) {
    screenFont(ctx, tagPx);
    ctx.textBaseline = "alphabetic";
    const top = by + headH + tagTop + tagPx * 0.8;
    tagLines.forEach((t, i) => {
      const x = style.text.align === "left" ? bx : cx - tagWs[i] / 2;
      const y = top + i * tagLh;
      ctx.save();
      // (on video the small line sits on skies and snow, not on the site's night: the text colour, a firm shadow,
      // and the phosphor glow over it)
      ctx.fillStyle = style.colors.text;
      ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
      ctx.shadowBlur = tagPx * 0.5;
      ctx.shadowOffsetY = tagPx * 0.06;
      drawTracked(ctx, t, x, y, track);
      ctx.shadowOffsetY = 0;
      ctx.shadowColor = glow(style.colors.accent, 0.6);
      ctx.shadowBlur = tagPx * 0.6;
      drawTracked(ctx, t, x, y, track);
      ctx.restore();
    });
  }
  const art = { canvas, bx, by, bw, bh };
  arts.set(key, art);
  if (arts.size > 24) arts.delete(arts.keys().next().value as string);
  return art;
}

/** Flicker: a few dips in brightness, as an old screen settles. */
function flicker(t: number): number {
  const steps = [1, 0.62, 1, 0.82, 0.95, 0.74, 1];
  const i = Math.floor(t / 0.05);
  return i >= 0 && i < steps.length ? steps[i] : 1;
}

function drawTitle(ctx: CanvasRenderingContext2D, W: number, H: number, layer: TextLayer, local: number, len: number, style: Style): Box {
  const art = titleArt(layer.text, Math.max(10, layer.size * W), W, style, layer.kind === "end");
  const cx = layer.x * W;
  const cy = layer.y * H;
  const ox = cx - (art.bx + art.bw / 2);
  const oy = cy - (art.by + art.bh / 2);
  const box: Box = { id: layer.id, x: cx - art.bw / 2, y: cy - art.bh / 2, w: art.bw, h: art.bh };
  const anim = layer.anim === "none" || layer.anim === "fade" ? layer.anim : "tube";
  const cover = layer.start < 0.05;

  ctx.save();
  if (anim === "fade") {
    ctx.globalAlpha = smooth(Math.min(local / 0.3, (len - local) / 0.25, 1));
    ctx.drawImage(art.canvas, ox, oy);
    ctx.restore();
    return box;
  }
  if (anim === "none") {
    ctx.globalAlpha = clamp((len - local) / 0.12);
    ctx.drawImage(art.canvas, ox, oy);
    ctx.restore();
    return box;
  }

  // the tube: switching off at the end (the picture squeezed to a line, the line shrinking to a point)
  const OFF = 0.26;
  const off = len - local;
  if (off < OFF) {
    const k = 1 - off / OFF;
    const squeeze = 1 - easeOut(k / 0.6);
    const shrink = 1 - easeOut((k - 0.6) / 0.4);
    if (k < 0.6) {
      ctx.translate(0, cy);
      ctx.scale(1, Math.max(0.02, squeeze));
      ctx.translate(0, -cy);
      ctx.drawImage(art.canvas, ox, oy);
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.6 * k / 0.6;
      ctx.drawImage(art.canvas, ox, oy);
    } else {
      line(ctx, cx, cy, art.bw * shrink, W);
    }
    ctx.restore();
    return box;
  }

  if (cover) {
    // on the first frame, whole (it is the cover); it flickers once and a light runs down it
    ctx.globalAlpha = local > 0.1 ? flicker(local - 0.1) : 1;
    ctx.drawImage(art.canvas, ox, oy);
    const p = (local - 0.25) / 0.9;
    if (p > 0 && p < 1) {
      const bandH = art.bh * 0.28 + 20;
      const y = oy + art.by - bandH + p * (art.bh + bandH * 2);
      ctx.save();
      ctx.beginPath();
      ctx.rect(ox, y, art.canvas.width, bandH);
      ctx.clip();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.45 * Math.sin(Math.PI * p);
      ctx.drawImage(art.canvas, ox, oy);
      ctx.restore();
    }
    ctx.restore();
    return box;
  }

  // switching on: a bright line, then the picture opening out of it, then a flicker
  const LINE = 0.12, OPEN = 0.3;
  if (local < LINE) {
    line(ctx, cx, cy, art.bw * easeOut(local / LINE), W);
  } else if (local < LINE + OPEN) {
    const k = (local - LINE) / OPEN;
    const sy = 0.03 + 0.97 * easeOut(k);
    ctx.translate(0, cy);
    ctx.scale(1, sy);
    ctx.translate(0, -cy);
    ctx.drawImage(art.canvas, ox, oy);
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.7 * (1 - k);
    ctx.drawImage(art.canvas, ox, oy);
  } else {
    ctx.globalAlpha = flicker(local - LINE - OPEN);
    ctx.drawImage(art.canvas, ox, oy);
  }
  ctx.restore();
  return box;
}

/** The tube's bright line, with its glow. */
function line(ctx: CanvasRenderingContext2D, cx: number, cy: number, w: number, W: number) {
  if (w < 1) return;
  const h = Math.max(2, W * 0.003);
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.shadowColor = "rgba(120, 255, 230, 0.9)";
  ctx.shadowBlur = W * 0.02;
  ctx.fillStyle = "rgba(225, 255, 249, 0.98)";
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  ctx.restore();
}

// ------------------------------------------------------------------------------------------------ subtitles

function drawSubtitle(ctx: CanvasRenderingContext2D, W: number, H: number, layer: TextLayer, local: number, len: number, style: Style): Box {
  const px = Math.max(10, layer.size * W);
  ctx.save();
  plainFont(ctx, px, 500);
  ctx.textBaseline = "alphabetic";
  const maxW = W * 0.8;
  const lines: Run[][] = [];
  for (const part of layer.text.split("/")) {
    const words = runsOf(part).map((r) => ({ text: r.text, accent: false }));
    if (words.length) lines.push(...wrapBalanced(ctx, words, maxW));
  }
  const lh = px * 1.3;
  const widths = lines.map((l) => lineWidth(ctx, l));
  const bw = Math.max(1, ...widths);
  const bh = lines.length * lh;
  const cx = layer.x * W;
  const top = layer.y * H - bh / 2;
  ctx.globalAlpha = smooth(Math.min(local / 0.18, (len - local) / 0.18, 1));
  ctx.fillStyle = style.colors.text;
  const pass = (color: string, blur: number, dy: number) => {
    ctx.shadowColor = color;
    ctx.shadowBlur = blur;
    ctx.shadowOffsetY = dy;
    lines.forEach((l, i) => {
      const text = l.map((r) => r.text).join(" ");
      const x = style.text.align === "left" ? cx - bw / 2 : cx - widths[i] / 2;
      ctx.fillText(text, x, top + i * lh + px * 0.98);
    });
  };
  // a wide soft shadow and a close one: readable on snow and sky, invisible on dark ground
  pass("rgba(0, 0, 0, 0.55)", px * 0.55, px * 0.04);
  pass("rgba(0, 0, 0, 0.55)", px * 0.12, px * 0.03);
  let h = bh;
  if (layer.en?.trim()) {
    // the English under the French: a little smaller, in the screen's pale phosphor, the same soft shadows
    const ep = px * 0.82;
    plainFont(ctx, ep, 600);
    const elines: Run[][] = [];
    for (const part of layer.en.split("/")) {
      const words = runsOf(part).map((r) => ({ text: r.text, accent: false }));
      if (words.length) elines.push(...wrapBalanced(ctx, words, maxW));
    }
    const elh = ep * 1.28;
    const ew = elines.map((l) => lineWidth(ctx, l));
    const etop = top + bh + px * 0.14;
    ctx.fillStyle = "#BDF4E9";
    const epass = (color: string, blur: number, dy: number) => {
      ctx.shadowColor = color;
      ctx.shadowBlur = blur;
      ctx.shadowOffsetY = dy;
      elines.forEach((l, i) => {
        const text = l.map((r) => r.text).join(" ");
        const x = style.text.align === "left" ? cx - bw / 2 : cx - ew[i] / 2;
        ctx.fillText(text, x, etop + i * elh + ep * 0.98);
      });
    };
    epass("rgba(0, 0, 0, 0.6)", ep * 0.55, ep * 0.04);
    epass("rgba(0, 0, 0, 0.6)", ep * 0.12, ep * 0.03);
    h = etop + elines.length * elh - top;
  }
  ctx.restore();
  return { id: layer.id, x: cx - bw / 2, y: top, w: bw, h };
}

// ------------------------------------------------------------------------------------------------ day label

function drawLabel(ctx: CanvasRenderingContext2D, W: number, H: number, layer: TextLayer, _local: number, len: number, style: Style): Box {
  const px = Math.max(9, layer.size * W * 0.72);
  ctx.save();
  screenFont(ctx, px);
  ctx.textBaseline = "alphabetic";
  const text = cleanMarks(layer.text).replace(/\*/g, "").toUpperCase();
  const track = px * 0.22;
  const tw = trackedWidth(ctx, text, track);
  const r = px * 0.26;
  const gap = px * 0.75;
  const w = r * 2 + gap + tw;
  const cx = layer.x * W;
  const cy = layer.y * H;
  const x0 = cx - w / 2;
  const base = cy + px * 0.36;
  ctx.globalAlpha = clamp((len - _local) / 0.15);
  ctx.save();
  ctx.fillStyle = style.colors.highlight;
  ctx.shadowColor = style.colors.highlight;
  ctx.shadowBlur = px * 0.6;
  ctx.beginPath();
  ctx.arc(x0 + r, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = style.colors.text;
  ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
  ctx.shadowBlur = px * 0.5;
  ctx.shadowOffsetY = px * 0.06;
  drawTracked(ctx, text, x0 + r * 2 + gap, base, track);
  ctx.shadowOffsetY = 0;
  ctx.shadowColor = glow(style.colors.accent, 0.45);
  ctx.shadowBlur = px * 0.8;
  drawTracked(ctx, text, x0 + r * 2 + gap, base, track);
  ctx.restore();
  return { id: layer.id, x: x0, y: cy - px * 0.7, w, h: px * 1.4 };
}

export function drawEcran(ctx: CanvasRenderingContext2D, W: number, H: number, layer: TextLayer, local: number, len: number, style: Style): Box {
  if (layer.kind === "caption") return drawSubtitle(ctx, W, H, layer, local, len, style);
  if (layer.kind === "label") return drawLabel(ctx, W, H, layer, local, len, style);
  return drawTitle(ctx, W, H, layer, local, len, style);
}
