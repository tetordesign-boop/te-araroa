// Dev only (not built): draws frames of a sample short in the current default style, for screenshots.
import "@fontsource-variable/archivo/wdth.css";
import "@fontsource-variable/archivo/wdth-italic.css";
import "@fontsource/michroma/latin-400.css";
import "@fontsource/michroma/latin-ext-400.css";
import { drawPicture, drawTexts, fontsReady } from "../src/render/draw";
import { DEFAULT_STYLE } from "../src/style";
import type { TextLayer, Transition } from "../src/types";

const c = document.getElementById("c") as HTMLCanvasElement;
const ctx = c.getContext("2d")!;
const q = new URLSearchParams(location.search);
const style = structuredClone(DEFAULT_STYLE);
const texts: TextLayer[] = [
  { id: "h", kind: "hook", text: q.get("hook") ?? "Jour 3 / sur le Te Araroa", start: 0, end: 2.9, x: 0.5, y: style.hook.y, size: style.hook.size, anim: "tube" },
  { id: "l", kind: "label", text: q.get("label") ?? "Jour 3 · Te Araroa", start: 0, end: 12, x: 0.5, y: 0.075, size: 0.04, anim: "none" },
  { id: "c", kind: "caption", text: q.get("cap") ?? "Le col est encore loin, mais la vue en vaut la peine.", start: 3.4, end: 6.2, x: 0.5, y: style.caption.y, size: style.caption.size, anim: "fade" },
  { id: "e", kind: "end", text: "À demain / sur le Te Araroa", start: 6.7, end: 9.6, x: 0.5, y: 0.45, size: style.hook.size * 0.85, anim: "tube" },
];
let imgs: HTMLImageElement[] = [];
// several backgrounds: one shot each, cut every 3.2 s, the slow zoom alternating as the brain does it
const SHOT = Number(q.get("shot") ?? 3.2);
function paint(t: number) {
  const i = Math.min(imgs.length - 1, Math.floor(t / SHOT));
  const img = imgs[i];
  const seg = { id: "s", rushId: "r", in: 0, out: SHOT, zoomFrom: i % 2 ? 1.05 : 1, zoomTo: i % 2 ? 1 : 1.05, focusX: Number(q.get("fx") ?? 0.5), enter: "cut" as Transition };
  if (img) drawPicture(ctx, 1080, 1920, { image: img, w: img.naturalWidth, h: img.naturalHeight }, seg, t - i * SHOT, SHOT, style);
  else {
    const g = ctx.createLinearGradient(0, 0, 0, 1920);
    g.addColorStop(0, "#8fb3cc"); g.addColorStop(0.5, "#e6ecef"); g.addColorStop(0.56, "#3d5a40"); g.addColorStop(1, "#1d2e22");
    ctx.fillStyle = g; ctx.fillRect(0, 0, 1080, 1920);
  }
  drawTexts(ctx, 1080, 1920, texts, t, style);
}
(window as unknown as { paint: (t: number) => void }).paint = paint;
const bg = q.get("bg");
const ready = fontsReady(style).then(() => document.fonts.ready);
const loaded = bg ? Promise.all(bg.split(",").map((src) => new Promise<HTMLImageElement>((r) => { const i = new Image(); i.onload = () => r(i); i.src = src; }))).then((l) => { imgs = l; }) : Promise.resolve();
Promise.all([ready, loaded]).then(() => { paint(0); (window as unknown as { ready: boolean }).ready = true; });
