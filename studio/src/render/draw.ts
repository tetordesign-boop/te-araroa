// One frame of the video, drawn the same way for the live preview and for the final export, so what Ewan sees is exactly
// what he gets.

import type { SubLang, Project, TextLayer } from "../types";
import { STYLE } from "../style";
import { visibleMotion, visibleSubs, visibleTexts } from "../brain/finish";
import { drawEcran } from "./ecran";
import { archivo } from "./faces";
import { drawMotion } from "./motion";
import { drawSubs } from "./subs";

type Ctx = CanvasRenderingContext2D;

export interface FrameSource {
  image: CanvasImageSource;
  /** natural size of the image */
  w: number;
  h: number;
}

/** The video's picture, filling the frame. */
export function drawPicture(ctx: Ctx, W: number, H: number, src: FrameSource | null) {
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, W, H);
  if (!src || src.w <= 0 || src.h <= 0) return;
  const k = Math.max(W / src.w, H / src.h), w = src.w * k, h = src.h * k;
  ctx.drawImage(src.image, (W - w) / 2, (H - h) / 2, w, h);
}

/** Everything Claude put over the picture at t. */
export function drawOver(ctx: Ctx, W: number, H: number, p: Project, t: number) {
  const motion = visibleMotion(p), lang: SubLang = p.edit.show?.lang ?? "both";
  // (a full-frame scene covers the picture; the subtitles stay over everything but Claude)
  drawMotion(ctx, W, H, motion.filter((m) => m.kind !== "bot"), t);
  drawTexts(ctx, W, H, visibleTexts(p), t);
  drawSubs(ctx, W, H, visibleSubs(p), t, lang);
  drawMotion(ctx, W, H, motion.filter((m) => m.kind === "bot"), t);
}

/** The titles and plain subtitles of the first videos. */
export function drawTexts(ctx: Ctx, W: number, H: number, texts: TextLayer[], t: number) {
  for (const x of texts) if (t >= x.start && t < x.end && x.text.trim()) drawEcran(ctx, W, H, x, t - x.start, x.end - x.start, STYLE);
}

/** Fonts must be ready before the first frame is drawn, or the canvas silently uses a fallback face. */
export async function fontsReady(): Promise<void> {
  const tries = [
    `italic 400 40px "Instrument Serif"`, `700 40px "Caveat"`, `400 30px "Michroma"`,
    ...[62, 100, 112, 125].flatMap((w) => [`900 64px ${archivo(w)}`, `italic 900 64px ${archivo(w)}`]),
  ];
  try { await Promise.all(tries.map((f) => document.fonts.load(f, "AÉ jour ā"))); } catch { /* the fallback face then */ }
}
