// Claude, the little round robot who walks in Ewan's backpack and answers him: a body that is a real sphere (its face,
// its badge and its screws are points on it, so it can turn its head), small gloved hands, small walking boots, a
// screen for a face, an antenna with the trail's orange marker, a pack with a rolled mat.
// Every pose is a function of time alone, so a frame can be drawn on its own (preview, scrub and export are the same).
// Drawn in units: the body's radius is 100, (0, 0) is its centre, the boots stand at y = FLOOR.

import { setFace as face, archivo } from "./faces";

type Ctx = CanvasRenderingContext2D;
type V2 = [number, number];

export const FLOOR = 158;
const R = 100;

export type Eye = "open" | "happy" | "closed" | "x" | "heart" | "star" | "load" | "dizzy" | "money" | "wide" | "tear";
export type Hand = "rest" | "open" | "fist" | "point" | "thumb" | "hold";
/** What he holds: drawn in his right hand (screen right) */
export type Prop = "none" | "sign" | "map" | "phone" | "peg" | "flag" | "spoon" | "mic" | "torch" | "roll" | "medal" | "book" | "stick" | "beer";

export interface Pose {
  x: number; y: number; rot: number; sx: number; sy: number;
  /** where the head is turned, rad: yaw > 0 to the right of the screen, pitch > 0 up */
  yaw: number; pitch: number;
  /** where the eyes look inside the face, -1..1 */
  lx: number; ly: number;
  /** lids: 0 open, 1 shut; tilt > 0 angry, < 0 sad; cheek: the lower lid comes up */
  lid: number; tilt: number; cheek: number;
  eye: Eye;
  /** brows: 0 none .. 1; height and tilt */
  brow: number; browY: number; browTilt: number; browSkew: number;
  /** mouth: width, curve (> 0 smile), open 0..1, off-centre */
  mw: number; mc: number; mo: number; mx: number;
  blush: number;
  /** hands: x, y, angle (0 = fingers up), for his left of the screen and right of the screen */
  l: [number, number, number]; r: [number, number, number];
  lh: Hand; rh: Hand;
  /** hands in front of the body (true) or behind it */
  lf: boolean; rf: boolean;
  /** boots: x, y (0 = on the floor, > 0 lifted), angle */
  fl: [number, number, number]; fr: [number, number, number];
  prop: Prop;
  /** the antenna's lean, rad */
  ant: number;
  /** the whole of him tipped over, boots included, rad (flat on his back at 1.5) */
  lie: number;
  /** sweat drops, 0..1 ; anger mark 0..1 */
  sweat: number; vein: number;
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const hash = (i: number, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s); };
function spring(t: number, w = 15, z = 0.45): number {
  if (t <= 0) return 0;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
}

export const REST: Pose = {
  x: 0, y: 0, rot: 0, sx: 1, sy: 1, yaw: 0, pitch: 0, lx: 0, ly: 0, lid: 0, tilt: 0, cheek: 0, eye: "open",
  brow: 0, browY: 0, browTilt: 0, browSkew: 0, mw: 0.2, mc: 0.5, mo: 0, mx: 0, blush: 0,
  l: [-118, 62, 3.0], r: [118, 62, -3.0], lh: "rest", rh: "rest", lf: true, rf: true,
  fl: [-38, 0, 0], fr: [38, 0, 0], prop: "none", ant: 0, lie: 0, sweat: 0, vein: 0,
};

// ------------------------------------------------------------------ what he can do
export const ACTS = [
  "idle", "wave", "talk", "point", "up", "down", "shrug", "palm", "laugh", "think", "judge", "shock", "proud", "dead", "sleep", "dance",
  "love", "cry", "angry", "nose", "salute", "thumb", "load", "scared", "run", "sit", "read", "drink", "eat", "cheer", "whisper", "dizzy", "bow", "sing", "flex", "sign", "flag",
] as const;
export type Act = (typeof ACTS)[number];

/** The pose of one act, `t` s after it started (dir: which side is the thing he shows, -1 left, 1 right). */
function pose(act: Act, t: number, dir = 1): Partial<Pose> {
  const s = Math.sin, k = spring(t, 16, 0.5);
  switch (act) {
    case "wave": { const w = s(t * 13) * 0.42 * clamp(1.5 - t * 0.25); return { l: [-112, 66, 2.9], r: [128 + w * 22, -92 + s(t * 6.5) * 4, 0.25 + w], rh: "open", rot: 0.06 * k, eye: t > 0.2 && t < 1.3 ? "happy" : "open", mc: 0.9, mw: 0.24, mo: t < 1.2 ? 0.45 : 0, yaw: 0.12 }; }
    case "talk": { const g = s(t * 3.1), h = s(t * 2.3 + 1); return { l: [-128 - h * 8, 34 - Math.max(0, h) * 44, -0.75 + h * 0.3], r: [128 + g * 8, 28 - Math.max(0, g) * 50, 0.75 - g * 0.3], lh: "open", rh: "open", yaw: s(t * 1.3) * 0.18, pitch: s(t * 1.9) * 0.05, rot: s(t * 1.55) * 0.03, mc: 0.45 }; }
    case "point": { const j = k * (1 + 0.03 * s(t * 9)); const a: [number, number, number] = [dir * (96 + 66 * j), -4 - 10 * j, dir * 1.45]; return dir > 0 ? { r: a, rh: "point", l: [-104, 70, 2.8], yaw: 0.42, lx: 0.5, rot: 0.07, mc: 0.6 } : { l: a, lh: "point", r: [104, 70, -2.8], yaw: -0.42, lx: -0.5, rot: -0.07, mc: 0.6 }; }
    case "up": return { r: [96, -118 - 8 * k + 4 * s(t * 8), 0.12], rh: "point", l: [-112, 60, 2.8], pitch: 0.3, ly: -0.6, mc: 0.5, rot: -0.03 };
    case "down": return { r: [84, 118 + 6 * s(t * 8), 3.0], rh: "point", l: [-98, 96, 2.7], pitch: -0.34, ly: 0.7, mc: 0.4, rot: 0.04 };
    case "shrug": return { l: [-142, -6 - 12 * k, -0.95], r: [142, -6 - 12 * k, 0.95], lh: "open", rh: "open", rot: 0.05 * s(t * 2), yaw: 0.1, mc: -0.35, mw: 0.16, mx: 0.05, brow: 1, browY: 0.12, browTilt: -0.35, lid: 0.18, y: -5 * k };
    case "palm": { const p = smooth(t / 0.22); return { r: [lerp(120, 14, p), lerp(40, -4, p), lerp(-0.6, -0.5, p)], rh: "open", l: [-112, 66, 2.9], pitch: -0.2 * p, rot: -0.07 * p + 0.035 * s(t * 5) * clamp(t - 0.5), lid: p, eye: p > 0.7 ? "closed" : "open", mc: -0.55, mw: 0.16 }; }
    case "laugh": { const h = Math.abs(s(t * 15)); return { y: -9 * h, sy: 1 - 0.035 * h, sx: 1 + 0.03 * h, l: [-60, 58 + 3 * h, 1.2], r: [66, 66 + 3 * h, -1.2], rh: "rest", lh: "rest", eye: "happy", mc: 0.9, mw: 0.27, mo: 0.75 + 0.25 * h, rot: -0.09 + 0.05 * s(t * 3), pitch: 0.16, blush: 0.6, ant: 0.2 * s(t * 30) }; }
    case "think": return { r: [40, 72, -0.35], rh: "point", l: [-28, 92, 1.3], lh: "rest", yaw: -0.22, pitch: 0.14, lx: -0.5 + 0.1 * s(t * 1.2), ly: -0.6, mw: 0.11, mc: -0.15, mx: -0.05, brow: 1, browSkew: 0.14, browY: 0.05, rot: -0.05 };
    case "judge": return { l: [30, 70, 1.5], r: [-30, 58, -1.5], lh: "rest", rh: "rest", lid: 0.5, tilt: 0.0, mw: 0.17, mc: -0.12, brow: 1, browY: 0.0, browSkew: 0.2 * k, yaw: 0.16, lx: 0.3, rot: 0.02, fr: [40, 0, t % 0.62 < 0.18 ? -0.22 : 0] };
    case "shock": { const j = Math.max(0, s(clamp(t / 0.34) * Math.PI)); return { y: -46 * j, sy: 1 + 0.1 * j, sx: 1 - 0.07 * j, l: [-128, -58, -0.35], r: [128, -58, 0.35], lh: "open", rh: "open", eye: "wide", mo: 0.95, mw: 0.12, mc: 0.0, brow: 1, browY: 0.22, browTilt: -0.15, ant: 0.5 * Math.exp(-3 * t) * s(t * 34), fl: [-42, 30 * j, -0.2], fr: [42, 30 * j, 0.2] }; }
    case "proud": return { l: [-94, 50, 1.9], r: [94, 50, -1.9], lh: "fist", rh: "fist", pitch: 0.2, sy: 1 + 0.025 * s(t * 2.4), eye: "closed", mc: 0.75, mw: 0.2, brow: 1, browY: 0.12, blush: 0.4, rot: -0.03 };
    case "dead": { const p = clamp(t / 0.38), q = p * p, j = t > 0.38 ? Math.exp(-7 * (t - 0.38)) * Math.abs(s((t - 0.38) * 16)) : 0; return { lie: -1.5 * dir * q + 0.09 * dir * j, eye: "x", mw: 0.16, mc: -0.3, mo: 0.2, l: [-126, -26, -0.8], r: [126, -26, 0.8], lh: "open", rh: "open", fl: [-44, 0, -0.25], fr: [44, 0, 0.25], ant: 0.5 * q }; }
    case "sign": return { r: [104, 20, 0.16], rh: "hold", prop: "sign", l: [-110, 64, 2.9], mc: 0.5, yaw: 0.14, rot: -0.03 };
    case "flag": return { r: [106, -10 + 5 * s(t * 5), 0.1 + 0.2 * s(t * 5)], rh: "hold", prop: "flag", l: [-94, 50, 1.9], lh: "fist", mc: 0.8, mw: 0.22, mo: 0.3 };
    case "sleep": return { rot: 0.1 + 0.02 * s(t * 1.7), pitch: -0.22, eye: "closed", mw: 0.09, mo: 0.35 + 0.3 * s(t * 1.7), mc: 0, sy: 1 + 0.02 * s(t * 1.7), l: [-92, 92, 2.6], r: [92, 92, -2.6], ant: 0.25 };
    case "dance": { const b = t * Math.PI * 2 * (2 / 1.1), u = s(b / 2); return { rot: 0.14 * u, x: 14 * u, y: -10 * Math.abs(s(b / 2)), l: [-120, u > 0 ? -70 : 20, -0.2], r: [120, u > 0 ? 20 : -70, 0.2], lh: "fist", rh: "fist", fl: [-40, u > 0 ? 18 : 0, 0], fr: [40, u > 0 ? 0 : 18, 0], eye: "happy", mc: 0.9, mo: 0.35, mw: 0.22, yaw: 0.25 * u }; }
    case "love": return { l: [-34, 54, 0.55], r: [34, 54, -0.55], lh: "rest", rh: "rest", eye: "heart", mc: 0.9, mw: 0.2, blush: 1, rot: 0.06 * s(t * 3), y: -4 * Math.abs(s(t * 3)) };
    case "cry": return { eye: "tear", tilt: -0.35, lid: 0.12, mc: -0.8, mw: 0.2, mo: 0.35 + 0.15 * s(t * 17), brow: 1, browTilt: -0.5, browY: 0.04, pitch: 0.06, l: [-84, 56, 1.0], r: [84, 56, -1.0], lh: "fist", rh: "fist", y: 2 * s(t * 17), rot: 0.02 * s(t * 8) };
    case "angry": return { tilt: 0.5, lid: 0.22, mc: -0.7, mw: 0.2, mo: 0.2, brow: 1, browTilt: 0.5, browY: -0.05, l: [-118, 24, -0.2], r: [118, 24, 0.2], lh: "fist", rh: "fist", x: 2.6 * s(t * 61), vein: 1, ant: 0.12 * s(t * 47), pitch: -0.08 };
    case "nose": return { l: [-124, 10, -0.6], lh: "open", r: [16, 6, -0.55], rh: "hold", prop: "peg", lid: 0.35, tilt: -0.2, mc: -0.5, mw: 0.16, yaw: -0.16, rot: -0.08, brow: 1, browTilt: -0.25, browY: 0.1, sweat: 0.6 };
    case "salute": return { r: [70, -62, -1.05], rh: "rest", l: [-104, 74, 2.9], mc: 0.35, mw: 0.16, rot: 0.02, sy: 1.02, brow: 1, browY: 0.04 };
    case "thumb": return { r: [112 + 14 * k, -12, 0.1], rh: "thumb", l: [-110, 64, 2.9], eye: t > 0.25 && t < 1.1 ? "happy" : "open", mc: 0.9, mw: 0.24, rot: 0.06 * k, yaw: 0.1 };
    case "load": return { eye: "load", mw: 0.12, mc: 0, l: [-112, 62, 2.9], r: [112, 62, -2.9], rot: 0.01 * s(t * 2), ant: 0.1 * s(t * 6) };
    case "scared": return { x: 2 * s(t * 71), l: [-46, 14, 0.4], r: [46, 14, -0.4], lh: "fist", rh: "fist", eye: "wide", lid: 0, mw: 0.18, mc: -0.35, mo: 0.18, brow: 1, browTilt: -0.45, browY: 0.16, sweat: 1, sy: 0.96, sx: 1.03, ant: 0.18 * s(t * 53) };
    case "run": { const p = t * 15; return { y: -10 * Math.abs(s(p)), rot: 0.12 * dir, yaw: 0.5 * dir, fl: [-26 + 46 * s(p), Math.max(0, 40 * Math.cos(p)), 0.5 * s(p)], fr: [26 - 46 * s(p), Math.max(0, -40 * Math.cos(p)), -0.5 * s(p)], l: [-100 + 26 * s(p + 1.6), 34 + 14 * Math.cos(p), 1.4], r: [100 + 26 * s(p + 1.6), 34 - 14 * Math.cos(p), -1.4], lh: "fist", rh: "fist", mc: 0.6, mo: 0.25 }; }
    case "sit": return { l: [-92, 88, 2.7], r: [92, 88, -2.7], fl: [-40, -8, -0.12 + 0.24 * s(t * 3.4)], fr: [40, -8, 0.12 + 0.24 * s(t * 3.4 + 1.7)], mc: 0.6 };
    case "read": return { r: [58, 66, -0.25], l: [-58, 66, 0.25], lh: "hold", rh: "hold", prop: "map", pitch: -0.24, ly: 0.55, lx: 0.45 * s(t * 1.8), mw: 0.11, mc: 0.1, brow: 1, browY: 0.02 };
    case "drink": { const p = smooth(t / 0.3) * (1 - smooth((t - 1.5) / 0.3)); return { r: [lerp(112, 58, p), lerp(20, -2, p), lerp(-0.2, -1.0, p)], rh: "hold", prop: "beer", l: [-110, 64, 2.9], pitch: 0.26 * p, eye: p > 0.6 ? "closed" : "happy", mw: 0.12, mo: 0.4 * p, mc: 0.6 }; }
    case "eat": { const p = 0.5 + 0.5 * s(t * 6.5); return { r: [lerp(96, 42, p), lerp(56, 30, p), lerp(-0.4, -0.95, p)], rh: "hold", prop: "spoon", l: [-70, 76, 1.2], mo: 0.5 * p, mw: 0.15, mc: 0.6, blush: 0.5, eye: p < 0.5 ? "happy" : "open", yaw: 0.08 }; }
    case "cheer": { const b = Math.abs(s(t * 7)); return { y: -34 * b, l: [-104, -112 - 6 * b, -0.35], r: [104, -112 - 6 * b, 0.35], lh: "fist", rh: "fist", eye: "happy", mc: 0.95, mw: 0.27, mo: 0.8, fl: [-42, 24 * b, -0.3], fr: [42, 24 * b, 0.3], sy: 1 + 0.04 * b, blush: 0.5 }; }
    case "whisper": return { r: [66, 14, -0.75], rh: "open", l: [-110, 66, 2.9], yaw: 0.3, rot: 0.1, lid: 0.32, mw: 0.1, mx: 0.07, mc: 0.4, brow: 1, browSkew: 0.12, lx: 0.5 };
    case "dizzy": return { eye: "dizzy", rot: 0.12 * s(t * 4), x: 8 * s(t * 4), mw: 0.18, mc: -0.2, mo: 0.2, l: [-126, 20, -0.8], r: [126, 20, 0.8], lh: "open", rh: "open", ant: 0.3 * s(t * 5) };
    case "bow": { const p = smooth(t / 0.3) * (1 - 0.6 * smooth((t - 1) / 0.3)); return { rot: 0.32 * p * dir, pitch: -0.4 * p, l: [-60, 60, 1.2], r: [128, 30, 0.9], rh: "open", eye: "closed", mc: 0.7 }; }
    case "sing": return { r: [44, 46, -0.5], rh: "hold", prop: "mic", l: [-120, -40 + 10 * s(t * 5), -0.6], lh: "open", eye: "closed", brow: 1, browY: 0.16, browTilt: -0.2, mo: 0.55 + 0.4 * s(t * 9), mw: 0.18, mc: 0.3, rot: 0.1 * s(t * 2.8), pitch: 0.14 };
    case "flex": return { l: [-116, -52, 0.9], r: [116, -52, -0.9], lh: "fist", rh: "fist", mc: 0.7, mw: 0.2, lid: 0.25, tilt: 0.12, brow: 1, browTilt: 0.2, sx: 1 + 0.03 * Math.abs(s(t * 4)), rot: 0.05 * s(t * 2) };
    default: return {};
  }
}

const NUM: (keyof Pose)[] = ["x", "y", "rot", "sx", "sy", "yaw", "pitch", "lx", "ly", "lid", "tilt", "cheek", "brow", "browY", "browTilt", "browSkew", "mw", "mc", "mo", "mx", "blush", "ant", "lie", "sweat", "vein"];
const TRI: (keyof Pose)[] = ["l", "r", "fl", "fr"];

function blend(a: Pose, b: Pose, k: number): Pose {
  const o = { ...(k < 0.45 ? a : b) } as Pose & Record<string, unknown>;
  for (const n of NUM) (o as Record<string, unknown>)[n] = lerp(a[n] as number, b[n] as number, k);
  for (const n of TRI) { const p = a[n] as number[], q = b[n] as number[]; (o as Record<string, unknown>)[n] = [lerp(p[0], q[0], k), lerp(p[1], q[1], k), lerp(p[2], q[2], k)]; }
  return o;
}

export interface Beat { t: number; act: Act; dir?: number }
/** His pose at `t`, from what he does and when; `voice` 0..1 opens his mouth. */
export function poseAt(beats: Beat[], t: number, voice = 0): Pose {
  let i = 0;
  while (i + 1 < beats.length && beats[i + 1].t <= t) i++;
  const full = (b: Beat): Pose => ({ ...REST, ...pose(b.act, Math.max(0, t - b.t), b.dir ?? 1) });
  let p = beats.length ? full(beats[i]) : { ...REST };
  if (i > 0) { const k = clamp((t - beats[i].t) / 0.2); if (k < 1) p = blend(full(beats[i - 1]), p, smooth(k)); }
  // he breathes, shifts his weight, blinks (never the same rhythm twice)
  const br = Math.sin(t * 2.6);
  p.sy *= 1 + 0.012 * br; p.sx *= 1 - 0.008 * br; p.y -= 1.6 * br; p.ant += 0.07 * Math.sin(t * 3.7) + 0.6 * p.rot;
  p.l = [p.l[0], p.l[1] - 2 * br, p.l[2]]; p.r = [p.r[0], p.r[1] - 2 * br, p.r[2]];
  const slot = Math.floor(t / 2.3), bt = t - slot * 2.3 - 0.5 - hash(slot, 3) * 1.4;
  if (p.eye === "open" || p.eye === "wide") p.lid = Math.max(p.lid, bt > 0 && bt < 0.15 ? Math.sin((bt / 0.15) * Math.PI) : 0);
  if (voice > 0) { p.mo = Math.max(p.mo * 0.4, voice); p.mw = Math.max(0.13, p.mw - 0.05 * voice); }
  return p;
}

// ------------------------------------------------------------------ drawing
/** device pixels per unit: a canvas' shadows don't follow its scale */
let PX = 1;
const LED = "#FFF4DC", GLOW = "#FFD79A";

/** a point of the sphere (u: longitude, v: latitude, from the middle of the face), as drawn; z > 0 = facing us */
type Ball = (u: number, v: number) => [number, number, number];
const ball = (yaw: number, pitch: number, r = R): Ball => (u, v) => {
  const cv = Math.cos(v), x = Math.sin(u + yaw) * cv, y0 = Math.sin(v), z0 = Math.cos(u + yaw) * cv;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  return [x * r, -(y0 * cp + z0 * sp) * r, z0 * cp - y0 * sp];
};
function patch(c: Ctx, b: Ball, pts: V2[]) {
  c.beginPath();
  pts.forEach(([u, v], i) => { const [x, y] = b(u, v); if (i) c.lineTo(x, y); else c.moveTo(x, y); });
  c.closePath();
}
/** a rounded box on the sphere, in angles */
function rbox(u: number, v: number, w: number, h: number, n = 3.4, steps = 48): V2[] {
  return [...Array(steps)].map((_, i) => { const a = (i / steps) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a); return [u + (w / 2) * Math.sign(ca) * Math.abs(ca) ** (2 / n), v + (h / 2) * Math.sign(sa) * Math.abs(sa) ** (2 / n)] as V2; });
}
function line(c: Ctx, b: Ball, pts: V2[]) { c.beginPath(); pts.forEach(([u, v], i) => { const [x, y] = b(u, v); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); }

/** an arm: a rubber tube from the shoulder to the wrist, the elbow falling where an elbow falls */
function arm(c: Ctx, sx: number, sy: number, hx: number, hy: number, side: number) {
  const dx = hx - sx, dy = hy - sy, d = Math.hypot(dx, dy), slack = Math.max(0, 92 - d) * 0.75 + 12;
  const nx = -dy / (d || 1), ny = dx / (d || 1), sgn = nx * side > 0 || (Math.abs(nx) < 0.15 && ny > 0) ? 1 : -1;
  const ex = (sx + hx) / 2 + nx * sgn * slack, ey = (sy + hy) / 2 + ny * sgn * slack + 6;
  c.lineCap = "round";
  const path = () => { c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(ex, ey, hx, hy); };
  path(); c.strokeStyle = "#141B2B"; c.lineWidth = 19; c.stroke();
  path(); c.strokeStyle = "#36415A"; c.lineWidth = 14.5; c.stroke();
  c.save(); c.setLineDash([1.6, 6.4]); c.lineCap = "butt"; path(); c.strokeStyle = "rgba(10,14,26,0.55)"; c.lineWidth = 14.5; c.stroke(); c.restore();
  c.save(); c.translate(-2.2, -2.6); path(); c.strokeStyle = "rgba(190,206,235,0.32)"; c.lineWidth = 3.4; c.stroke(); c.restore();
}

/** a glove, fingers up at angle 0; side: -1 the left of the screen (thumb inwards) */
function glove(c: Ctx, x: number, y: number, a: number, shape: Hand, side: number) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(side < 0 ? 1.06 : -1.06, 1.06);
  // the cuff
  c.fillStyle = "#1B2438"; c.beginPath(); c.roundRect(-13.5, 9, 27, 14, 5); c.fill(); c.fillStyle = "#FF6B12"; c.beginPath(); c.roundRect(-13.5, 13, 27, 4.4, 2); c.fill();
  // [from, to, width] of each finger: outlined together with the palm, then filled, so the hand is one shape
  const F: number[][] = shape === "open" ? [[-8, -4, -18, -26, 13], [0, -6, -2, -33, 13.5], [8, -5, 14, -27, 13], [10, 4, 26, -7, 12.5]]
    : shape === "point" ? [[-5, -6, -6, -38, 13.5], [9, 3, 17, -9, 12]]
      : shape === "thumb" ? [[6, -6, 3, -30, 16]]
        : shape === "rest" ? [[-7, -4, -10, -17, 13.5], [1, -5, 0, -20, 14], [8, -3, 10, -15, 13], [10, 5, 20, -3, 12]] : [];
  const palm = () => { c.beginPath(); c.ellipse(0, 1, 18, 17, 0, 0, 7); };
  c.lineCap = "round"; c.strokeStyle = "#7D684F"; c.fillStyle = "#7D684F";
  for (const [x0, y0, x1, y1, w] of F) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineWidth = w + 3.4; c.stroke(); }
  palm(); c.lineWidth = 3.4; c.stroke(); c.fill();
  const g = c.createLinearGradient(-18, -34, 18, 20); g.addColorStop(0, "#FFFFFF"); g.addColorStop(0.55, "#FFF8EB"); g.addColorStop(1, "#D2BD9D"); c.strokeStyle = g; c.fillStyle = g;
  for (const [x0, y0, x1, y1, w] of F) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineWidth = w; c.stroke(); }
  palm(); c.fill();
  if (F.length === 4) { // the folds between the fingers
    c.strokeStyle = "rgba(125,104,79,0.65)"; c.lineWidth = 1.8; for (const x1 of [-4.6, 4.6]) { c.beginPath(); c.moveTo(x1, -13); c.lineTo(x1 * 0.8, -6); c.stroke(); }
  } else if (shape === "thumb") { // a fist seen from the side: four folded fingers, one above the other, the thumb up
    c.strokeStyle = "#A08A6E"; c.lineWidth = 1.8;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.roundRect(-17, -11 + i * 8.4, 25, 9.4, 4.7); c.fillStyle = "#FFF9EE"; c.fill(); c.stroke(); }
  } else {
    c.strokeStyle = "#A08A6E"; c.lineWidth = 1.8;
    for (let i = shape === "point" ? 1 : 0; i < 3; i++) { c.beginPath(); c.roundRect(-15.4 + i * 9.6, -14, 11, 18, 5.4); c.fillStyle = "#FFF9EE"; c.fill(); c.stroke(); }
    c.beginPath(); c.roundRect(-3, 1, 21, 11, 5.4); c.fillStyle = "#FFF9EE"; c.fill(); c.stroke();
  }
  c.restore();
}

function boot(c: Ctx, x: number, y: number, a: number, side: number) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(side, 1);
  // sole
  c.fillStyle = "#1A1F2D"; c.beginPath(); c.roundRect(-24, -9, 60, 11, 5); c.fill();
  c.fillStyle = "#0B0F1A"; for (let i = 0; i < 6; i++) c.fillRect(-19 + i * 9, -1, 4.5, 4);
  // upper
  const g = c.createLinearGradient(0, -44, 0, -6); g.addColorStop(0, "#A9683A"); g.addColorStop(0.55, "#8A4F28"); g.addColorStop(1, "#5F3417");
  c.beginPath(); c.moveTo(-22, -8); c.lineTo(-21, -36); c.quadraticCurveTo(-20, -44, -10, -44); c.lineTo(8, -44); c.quadraticCurveTo(14, -34, 19, -30); c.quadraticCurveTo(36, -27, 36, -8); c.closePath(); c.fillStyle = g; c.fill(); c.strokeStyle = "#3E210D"; c.lineWidth = 2; c.stroke();
  // toe cap, mud, collar, laces
  c.beginPath(); c.moveTo(21, -8); c.quadraticCurveTo(20, -24, 30, -24); c.quadraticCurveTo(36, -20, 36, -8); c.closePath(); c.fillStyle = "#2B3247"; c.fill();
  c.fillStyle = "rgba(196,170,128,0.75)"; for (const [mx, my, r] of [[-14, -11, 4], [-4, -10, 2.6], [8, -12, 3.4], [15, -10, 2.2], [-19, -17, 1.8]]) { c.beginPath(); c.arc(mx, my, r, 0, 7); c.fill(); }
  c.fillStyle = "#EFE3CC"; c.beginPath(); c.roundRect(-23, -49, 34, 11, 5.5); c.fill(); c.strokeStyle = "#8E7A63"; c.lineWidth = 1.4; c.stroke();
  c.strokeStyle = "#FF5A36"; c.lineWidth = 3; c.lineCap = "round"; for (const [a0, b0] of [[-2, -36], [3, -30], [9, -25]]) { c.beginPath(); c.moveTo(a0, b0); c.lineTo(a0 + 11, b0 - 4); c.stroke(); }
  c.restore();
}

/** the trail's marker, New Zealand's orange triangle, at the end of the antenna */
function marker(c: Ctx, s: number) {
  c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.92, s * 0.62); c.lineTo(-s * 0.92, s * 0.62); c.closePath();
  c.lineJoin = "round"; c.strokeStyle = "#A63C04"; c.lineWidth = s * 0.62; c.stroke(); c.strokeStyle = "#FF7A1F"; c.lineWidth = s * 0.44; c.stroke(); c.fillStyle = "#FF7A1F"; c.fill();
  c.fillStyle = "rgba(255,236,214,0.95)"; c.beginPath(); c.arc(0, -s * 0.42, s * 0.12, 0, 7); c.arc(0, s * 0.42, s * 0.12, 0, 7); c.fill();
}

function prop(c: Ctx, p: Pose, t: number, text = "") {
  const [x, y, a] = p.r;
  c.save(); c.translate(x, y);
  switch (p.prop) {
    case "peg": c.rotate(-0.3); c.fillStyle = "#E7B36A"; c.strokeStyle = "#8A5A1E"; c.lineWidth = 1.6; for (const s of [-1, 1]) { c.beginPath(); c.roundRect(-22, s * 5 - 3.5, 40, 7, 3); c.fill(); c.stroke(); } c.fillStyle = "#8C98AE"; c.fillRect(-4, -9, 6, 18); break;
    case "map": {
      c.translate(-x, 0); const w = 128, h = 74; c.rotate(0.02 * Math.sin(t * 2)); c.translate(0, -8);
      c.shadowColor = "rgba(0,0,0,0.35)"; c.shadowBlur = 14 * PX;
      for (let i = 0; i < 4; i++) { const x0 = -w / 2 + (i * w) / 4, d = i % 2 ? 5 : -5; c.beginPath(); c.moveTo(x0, -h / 2 + (i % 2 ? -5 : 5)); c.lineTo(x0 + w / 4, -h / 2 + (i % 2 ? 5 : -5)); c.lineTo(x0 + w / 4, h / 2 + (i % 2 ? 5 : -5)); c.lineTo(x0, h / 2 + (i % 2 ? -5 : 5)); c.closePath(); c.fillStyle = d > 0 ? "#DDEBD2" : "#C9DCC0"; c.fill(); }
      c.shadowColor = "transparent"; c.strokeStyle = "#FF6B12"; c.lineWidth = 4; c.setLineDash([7, 6]); c.beginPath(); c.moveTo(-50, 22); c.bezierCurveTo(-30, -26, 6, 26, 46, -20); c.stroke(); c.setLineDash([]); c.fillStyle = "#5BB8D8"; c.beginPath(); c.ellipse(-22, -18, 13, 7, 0.3, 0, 7); c.fill(); break;
    }
    case "beer": c.rotate(a); c.translate(-2, -16); c.fillStyle = "#F0A623"; c.beginPath(); c.roundRect(-16, -24, 32, 42, 5); c.fill(); c.strokeStyle = "rgba(255,255,255,0.75)"; c.lineWidth = 3; c.stroke(); c.strokeStyle = "rgba(255,255,255,0.8)"; c.lineWidth = 5; c.beginPath(); c.arc(18, -2, 10, -1.3, 1.3); c.stroke(); c.fillStyle = "#FFFDF5"; for (const [fx, fy, r] of [[-10, -26, 8], [0, -29, 10], [10, -26, 8]]) { c.beginPath(); c.arc(fx, fy, r, 0, 7); c.fill(); } break;
    case "spoon": c.rotate(a); c.strokeStyle = "#B9C3D6"; c.lineWidth = 5; c.lineCap = "round"; c.beginPath(); c.moveTo(0, 6); c.lineTo(0, -36); c.stroke(); c.fillStyle = "#DDE4F0"; c.beginPath(); c.ellipse(0, -46, 10, 14, 0, 0, 7); c.fill(); c.fillStyle = "#F0C35A"; for (let i = 0; i < 16; i++) { c.beginPath(); c.arc((hash(i) - 0.5) * 16, -48 - hash(i, 1) * 9, 2.6, 0, 7); c.fill(); } break;
    case "mic": c.rotate(a); c.fillStyle = "#1B2438"; c.beginPath(); c.roundRect(-6, -14, 12, 34, 5); c.fill(); { const g = c.createRadialGradient(-5, -29, 2, 0, -25, 15); g.addColorStop(0, "#E8EEFA"); g.addColorStop(1, "#6E7B95"); c.fillStyle = g; c.beginPath(); c.arc(0, -24, 14, 0, 7); c.fill(); } break;
    case "flag": c.rotate(a * 0.3); c.strokeStyle = "#D7DEEC"; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 20); c.lineTo(0, -84); c.stroke(); c.fillStyle = "#FF6B12"; c.beginPath(); c.moveTo(0, -84); for (let i = 0; i <= 12; i++) c.lineTo(i * 5, -84 + 4 * Math.sin(i * 0.7 - t * 9)); for (let i = 12; i >= 0; i--) c.lineTo(i * 5, -50 + 4 * Math.sin(i * 0.7 - t * 9)); c.fill(); break;
    case "sign": {
      c.rotate(a * 0.4 + 0.03 * Math.sin(t * 3)); c.strokeStyle = "#9A6A3A"; c.lineWidth = 8; c.lineCap = "round"; c.beginPath(); c.moveTo(0, 26); c.lineTo(0, -52); c.stroke();
      const [f, e] = text.split("|"); face(c, `900 27px ${archivo(112)}`); const w = Math.max(96, c.measureText(f ?? "").width + 34);
      c.shadowColor = "rgba(0,0,0,0.35)"; c.shadowBlur = 12 * PX; c.fillStyle = "#FFF8EA"; c.beginPath(); c.roundRect(-w / 2, -124, w, 76, 10); c.fill(); c.shadowColor = "transparent"; c.strokeStyle = "#FF6B12"; c.lineWidth = 5; c.stroke();
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#14213A"; c.fillText(f ?? "", 0, e ? -95 : -85); if (e) { face(c, `800 16px ${archivo(112)}`); c.fillStyle = "#C2480A"; c.fillText(e, 0, -68); } break;
    }
    default: break;
  }
  c.restore();
}

const at = (b: Ball, u: number, v: number): V2 => { const [x, y] = b(u, v); return [x, y]; };

function eyes(c: Ctx, b: Ball, p: Pose, t: number) {
  const du = 0.27, ev = 0.07;
  c.shadowColor = GLOW; c.fillStyle = LED; c.strokeStyle = LED; c.lineCap = "round"; c.lineJoin = "round";
  for (const s of [-1, 1]) {
    const u = s * du + p.lx * 0.1, v = ev - p.ly * 0.075;
    const wide = p.eye === "wide" ? 1.22 : 1;
    if (p.eye === "open" || p.eye === "wide" || p.eye === "tear") {
      const w = 0.185 * wide, h = 0.30 * wide, top = v + h / 2, bot = v - h / 2;
      const up = (uu: number) => top - p.lid * h * 0.96 - Math.max(0, p.tilt) * h * clamp(0.55 - ((uu - u) * s) / w) - Math.max(0, -p.tilt) * h * clamp(0.55 + ((uu - u) * s) / w);
      const pts = rbox(u, v, w, h, 2.7, 40).map(([uu, vv]) => [uu, Math.max(Math.min(vv, Math.max(up(uu), bot + 0.022)), bot + p.cheek * h * 0.5)] as V2);
      patch(c, b, pts); c.fill();
      if (p.eye === "wide") { const [x, y] = b(u + 0.0, v); c.save(); c.shadowColor = "transparent"; c.fillStyle = "#0E1626"; c.beginPath(); c.arc(x, y, 4.6, 0, 7); c.fill(); c.restore(); }
      if (p.eye === "tear") { const f = (t * 1.5 + (s > 0 ? 0.4 : 0)) % 1; const [x, y] = b(u, bot - 0.02 - f * 0.3); c.save(); c.shadowColor = "#5CD6E6"; c.fillStyle = "#8BE6F5"; c.globalAlpha *= 1 - f * f; c.beginPath(); c.moveTo(x, y - 10); c.quadraticCurveTo(x + 8, y + 2, x, y + 6); c.quadraticCurveTo(x - 8, y + 2, x, y - 10); c.fill(); c.restore(); }
      continue;
    }
    c.lineWidth = 7.4;
    const [x, y] = b(u, v), [x2] = b(u + 0.1, v), k = Math.max(0.35, Math.abs(x2 - x) / 10);
    c.save(); c.translate(x, y); c.scale(k, 1);
    switch (p.eye) {
      case "happy": c.beginPath(); c.moveTo(-12, 6); c.quadraticCurveTo(0, -15, 12, 6); c.stroke(); break;
      case "closed": c.beginPath(); c.moveTo(-12, -1); c.quadraticCurveTo(0, 9, 12, -1); c.stroke(); break;
      case "x": c.beginPath(); c.moveTo(-9, -9); c.lineTo(9, 9); c.moveTo(9, -9); c.lineTo(-9, 9); c.stroke(); break;
      case "heart": { const z = 1 + 0.12 * Math.sin(t * 9); c.scale(z, z); c.fillStyle = "#FF6F61"; c.shadowColor = "#FF6F61"; c.beginPath(); c.moveTo(0, 14); c.bezierCurveTo(-22, -1, -13, -17, 0, -6); c.bezierCurveTo(13, -17, 22, -1, 0, 14); c.fill(); break; }
      case "star": c.rotate(t * 1.5); c.fillStyle = "#FFC52E"; c.shadowColor = "#FFC52E"; c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 6.5 : 16, q = (i * Math.PI) / 5 - Math.PI / 2; c.lineTo(Math.cos(q) * r, Math.sin(q) * r); } c.fill(); break;
      case "load": for (let i = 0; i < 8; i++) { const q = (i * Math.PI) / 4; c.globalAlpha = 0.18 + 0.82 * (((i / 8 - t * 1.2) % 1) + 1) % 1; c.beginPath(); c.arc(Math.cos(q) * 11, Math.sin(q) * 11, 3, 0, 7); c.fill(); } break;
      case "dizzy": c.lineWidth = 4; c.rotate(t * 7 * s); c.beginPath(); for (let i = 0; i < 34; i++) { const q = i * 0.42, r = i * 0.45; c.lineTo(Math.cos(q) * r, Math.sin(q) * r); } c.stroke(); break;
      case "money": face(c, `900 34px ${archivo(100)}`); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#7BE08A"; c.shadowColor = "#7BE08A"; c.fillText("$", 0, 1); break;
    }
    c.restore();
  }
  if (p.brow > 0.02) {
    c.globalAlpha *= p.brow; c.lineWidth = 6.2;
    for (const s of [-1, 1]) {
      const u = s * du + p.lx * 0.07, v = Math.min(0.355, ev + 0.215 + p.browY * 0.3 + (s > 0 ? p.browSkew : -p.browSkew * 0.5) * 0.5 - p.lid * 0.09);
      line(c, b, [[u - s * 0.1, v - p.browTilt * 0.13], [u, v + 0.018], [u + s * 0.1, v + p.browTilt * 0.13]]); c.stroke();
    }
    c.globalAlpha /= p.brow;
  }
}

function mouth(c: Ctx, b: Ball, p: Pose) {
  const u = p.mx + p.lx * 0.06, v = -0.215 - p.ly * 0.03, w = p.mw, cv = p.mc * w * 0.42, o = p.mo * 0.21;
  const up: V2[] = [], lo: V2[] = [];
  for (let i = 0; i <= 14; i++) { const k = (i / 14) * 2 - 1, q = 1 - k * k; up.push([u + k * w, v - cv * q + 0.012 + cv * 0.5 + (p.mc < 0.2 ? o * 0.45 * q : 0)]); lo.push([u + k * w, v - cv * q - o * q + cv * 0.5 + (p.mc < 0.2 ? o * 0.45 * q : 0)]); }
  c.shadowColor = GLOW; c.strokeStyle = LED; c.lineWidth = 6.4; c.lineJoin = c.lineCap = "round";
  if (p.mo < 0.07) { line(c, b, up); c.stroke(); return; }
  patch(c, b, [...up, ...lo.reverse()]); c.fillStyle = LED; c.fill(); c.lineWidth = 5; c.stroke();
  // his tongue
  if (p.mo > 0.4) { c.save(); c.shadowColor = "transparent"; patch(c, b, [...up, ...lo]); c.clip(); const [x, y] = at(b, u + 0.01, v - cv * 0.5 - o * 0.95); c.fillStyle = "#FF8A5B"; c.beginPath(); c.ellipse(x, y, w * 58, 10 + 8 * p.mo, 0, 0, 7); c.fill(); c.restore(); }
}

export interface BotLook { /** lit from the left (-1) or the right (1) */ light?: number; /** a sign's words, "français|english" */ sign?: string; /** no boots: he's behind an edge */ bust?: boolean; shadow?: number }

/** Draws him, his centre at (0, 0) of the current transform (scale it: his body is 200 wide). */
export function drawBot(c: Ctx, p: Pose, t: number, look: BotLook = {}) {
  const b = ball(p.yaw, p.pitch), turn = Math.sin(p.yaw), M = c.getTransform();
  PX = Math.hypot(M.a, M.b);
  c.save();
  if (Math.abs(p.lie) > 0.001) { // tipped over, he lies on the floor: turned around his heels, then lifted by his own thickness
    const k = clamp(Math.abs(p.lie) / 1.5); c.translate(Math.sign(p.lie) * -70 * k, FLOOR - 86 * k); c.rotate(p.lie); c.translate(0, -FLOOR);
  }
  // his shadow on the floor
  if (look.shadow !== 0 && !look.bust && Math.abs(p.lie) < 0.4) { c.save(); const h = clamp(1 + p.y / 120, 0.4, 1); c.globalAlpha *= 0.34 * (look.shadow ?? 1) * h; const g = c.createRadialGradient(0, 0, 4, 0, 0, 100); g.addColorStop(0, "#000"); g.addColorStop(1, "rgba(0,0,0,0)"); c.translate(p.x, FLOOR + 1); c.scale(1.02 * h, 0.17); c.fillStyle = g; c.fillRect(-100, -100, 200, 200); c.restore(); }
  c.translate(p.x, 0);
  // legs and boots stay on the floor while the body moves
  if (!look.bust) for (const s of [-1, 1]) {
    const f = s < 0 ? p.fl : p.fr, hip: V2 = [s * 34 + p.rot * -60, R * 0.8 + p.y], a: V2 = [f[0], FLOOR - f[1] - 40];
    c.lineCap = "round"; c.beginPath(); c.moveTo(hip[0], hip[1]); c.quadraticCurveTo(s * 40, (hip[1] + a[1]) / 2, a[0], a[1]); c.strokeStyle = "#141B2B"; c.lineWidth = 23; c.stroke(); c.strokeStyle = "#36415A"; c.lineWidth = 18; c.stroke();
    boot(c, f[0], FLOOR - f[1], f[2], s);
  }
  c.translate(0, p.y); c.translate(0, R); c.rotate(p.rot); c.scale(p.sx, p.sy); c.translate(0, -R);
  const shoulder = (s: number): V2 => [s * R * 0.9, R * 0.24];
  // the pack, behind: it swings to the other side when he turns
  c.save(); c.translate(-turn * 34, 4);
  { const g = c.createLinearGradient(-90, 0, 90, 0); g.addColorStop(0, "#1D6C78"); g.addColorStop(0.5, "#2A93A0"); g.addColorStop(1, "#14515B"); c.fillStyle = g; c.strokeStyle = "#0B353D"; c.lineWidth = 2.4; c.beginPath(); c.roundRect(-84, -104, 168, 176, 44); c.fill(); c.stroke();
    // the mat, rolled on top
    c.save(); c.translate(0, -104); c.beginPath(); c.roundRect(-74, -19, 148, 34, 17); const m = c.createLinearGradient(0, -19, 0, 15); m.addColorStop(0, "#FFE08A"); m.addColorStop(0.5, "#F4C361"); m.addColorStop(1, "#B9822A"); c.fillStyle = m; c.fill(); c.strokeStyle = "#7A5212"; c.lineWidth = 2; c.stroke();
    for (const s of [-1, 1]) { c.fillStyle = "#1B2438"; c.fillRect(s * 42 - 5, -20, 10, 36); c.beginPath(); c.ellipse(s * 66, -2, 8, 16, 0, 0, 7); c.fillStyle = "#E3AE48"; c.fill(); c.stroke(); c.beginPath(); c.ellipse(s * 66, -2, 3.4, 7.5, 0, 0, 7); c.stroke(); }
    c.restore(); }
  c.restore();
  // the antenna: a spring, then the marker
  { const [ax, ay] = b(0, 1.36), L = 40, a = p.ant - turn * 0.1; const tx = ax + Math.sin(a) * L, ty = ay - Math.cos(a) * L;
    c.lineCap = "round"; c.beginPath(); c.moveTo(ax, ay + 4); c.quadraticCurveTo(ax, ay - L * 0.5, tx, ty); c.strokeStyle = "#141B2B"; c.lineWidth = 7.5; c.stroke(); c.strokeStyle = "#8C98AE"; c.lineWidth = 4; c.stroke();
    c.save(); c.translate(tx, ty - 9); c.rotate(a * 1.3); marker(c, 15); c.restore();
    c.fillStyle = "#1B2438"; c.beginPath(); c.ellipse(ax, ay + 5, 15, 7, 0, 0, 7); c.fill(); }
  const drawHand = (s: number) => { const h = s < 0 ? p.l : p.r, sh = shoulder(s); const wx = h[0] - Math.sin(h[2]) * 16, wy = h[1] + Math.cos(h[2]) * 16; arm(c, sh[0], sh[1], wx, wy, s); if (s > 0 && p.prop !== "none" && p.prop !== "map") prop(c, p, t, look.sign); glove(c, h[0], h[1], h[2], s < 0 ? p.lh : p.rh, s); };
  if (!p.lf) drawHand(-1);
  if (!p.rf) drawHand(1);
  // the body: orange enamel
  const lx = -(look.light ?? -1) * -1;
  c.save();
  c.shadowColor = "rgba(4,8,18,0.45)"; c.shadowBlur = 26 * PX; c.shadowOffsetY = 8 * PX;
  { const g = c.createRadialGradient(lx * 38, -46, 6, 0, 6, 122); g.addColorStop(0, "#FFC48F"); g.addColorStop(0.2, "#FF9A4A"); g.addColorStop(0.52, "#FF7416"); g.addColorStop(0.8, "#D64F06"); g.addColorStop(1, "#7E2A03"); c.fillStyle = g; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill(); }
  c.restore();
  c.save(); c.beginPath(); c.arc(0, 0, R, 0, 7); c.clip();
  // a cream belly, the seam around him, its screws
  { const vis = (pts: V2[]) => pts.map(([u, v]) => b(u, v)); const ring = vis([...Array(41)].map((_, i) => [-1.62 + (i / 40) * 3.24 - p.yaw, -0.62] as V2));
    c.beginPath(); ring.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.lineTo(140, 150); c.lineTo(-140, 150); c.closePath();
    const g = c.createRadialGradient(lx * 24, 40, 8, 0, 20, 120); g.addColorStop(0, "#FFF7E6"); g.addColorStop(0.55, "#F1DFC2"); g.addColorStop(1, "#A5835B"); c.fillStyle = g; c.fill();
    c.beginPath(); ring.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.strokeStyle = "rgba(94,34,4,0.8)"; c.lineWidth = 3.4; c.stroke(); c.save(); c.translate(0, 3); c.strokeStyle = "rgba(255,255,255,0.4)"; c.lineWidth = 1.6; c.stroke(); c.restore();
    for (const u of [-1.15, -0.62, 0.62, 1.15]) { const [x, y, z] = b(u, -0.76); if (z < 0.05) continue; c.fillStyle = "#8A6A45"; c.beginPath(); c.ellipse(x, y, 3.6 * z + 1, 3.6, 0, 0, 7); c.fill(); c.strokeStyle = "#5C4326"; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - 2.2, y - 1.4); c.lineTo(x + 2.2, y + 1.4); c.stroke(); }
    // a repair, in grey tape (nobody walks 1300 km in one piece)
    { const [, , z] = b(0.98, -0.3); if (z > 0.1) { patch(c, b, [[0.8, -0.13], [1.13, -0.24], [1.18, -0.42], [0.86, -0.33]]); c.fillStyle = "#B4BCC9"; c.fill(); c.strokeStyle = "#7F8898"; c.lineWidth = 1.6; c.stroke(); line(c, b, [[0.86, -0.2], [1.12, -0.31]]); c.strokeStyle = "rgba(255,255,255,0.55)"; c.lineWidth = 2; c.stroke(); } }
  }
  // the pack's straps
  for (const s of [-1, 1]) { line(c, b, [...Array(16)].map((_, i) => [s * (0.86 + 0.1 * Math.sin((i / 15) * Math.PI)), 1.32 - (i / 15) * 2.12] as V2)); const z = b(s * 0.9, 0)[2]; if (z > 0.15) { c.strokeStyle = "#0F2C36"; c.lineWidth = 15 * clamp(z + 0.25, 0.4, 1); c.lineCap = "butt"; c.stroke(); c.strokeStyle = "#247E8B"; c.lineWidth = 10.5 * clamp(z + 0.25, 0.4, 1); c.stroke(); } }
  // shade under him, light from above, a bounce of cold light on the far side
  { const g = c.createRadialGradient(0, -22, 74, 0, 0, 104); g.addColorStop(0, "rgba(60,14,0,0)"); g.addColorStop(1, "rgba(60,14,0,0.42)"); c.fillStyle = g; c.fillRect(-110, -110, 220, 220);
    const h = c.createRadialGradient(lx * 11, -9, 92, lx * 11, -9, 116); h.addColorStop(0, "rgba(255,190,120,0)"); h.addColorStop(1, "rgba(255,196,130,0.85)"); c.fillStyle = h; c.fillRect(-110, -110, 220, 220); }
  // the face: a cream frame, then the glass
  const frame = rbox(0, 0.015, 1.42, 1.02, 3.1, 72), glass = rbox(0, 0.015, 1.26, 0.88, 3.1, 72);
  patch(c, b, frame); { const g = c.createLinearGradient(0, -70, 0, 60); g.addColorStop(0, "#FFFDF6"); g.addColorStop(0.6, "#F2E2C8"); g.addColorStop(1, "#C6A67C"); c.fillStyle = g; c.shadowColor = "rgba(70,20,0,0.55)"; c.shadowBlur = 9 * PX; c.shadowOffsetY = 3 * PX; c.fill(); c.shadowColor = "transparent"; c.shadowOffsetY = 0; c.strokeStyle = "rgba(120,72,30,0.55)"; c.lineWidth = 1.4; c.stroke(); }
  patch(c, b, glass); { const g = c.createLinearGradient(0, -60, 0, 50); g.addColorStop(0, "#22304E"); g.addColorStop(0.5, "#101A30"); g.addColorStop(1, "#0A1122"); c.fillStyle = g; c.fill(); }
  c.save(); patch(c, b, glass); c.clip();
  { const [gx, gy] = b(0, 0); const g = c.createRadialGradient(gx, gy, 4, gx, gy, 70); g.addColorStop(0, "rgba(255,205,140,0.13)"); g.addColorStop(1, "rgba(255,205,140,0)"); c.fillStyle = g; c.fillRect(-110, -110, 220, 220); }
  c.save(); c.shadowBlur = 13 * PX; eyes(c, b, p, t); c.restore();
  c.save(); c.shadowBlur = 10 * PX; mouth(c, b, p); c.restore();
  if (p.blush > 0.02) for (const s of [-1, 1]) { const [x, y] = b(s * 0.46, -0.13); const g = c.createRadialGradient(x, y, 1, x, y, 15); g.addColorStop(0, `rgba(255,111,90,${0.75 * p.blush})`); g.addColorStop(1, "rgba(255,111,90,0)"); c.fillStyle = g; c.fillRect(x - 16, y - 12, 32, 24); }
  if (p.sweat > 0.02) { const [x, y] = b(0.5, 0.3 - ((t * 0.7) % 1) * 0.25); c.globalAlpha *= p.sweat; c.fillStyle = "#8BE6F5"; c.beginPath(); c.moveTo(x, y - 9); c.quadraticCurveTo(x + 7, y + 2, x, y + 6); c.quadraticCurveTo(x - 7, y + 2, x, y - 9); c.fill(); }
  c.restore();
  // the glass' reflection
  c.save(); patch(c, b, glass); c.clip(); c.globalAlpha *= 0.16; c.fillStyle = "#FFFFFF"; { const [x0, y0] = b(-0.6, 0.42), [x1, y1] = b(-0.1, 0.42), [x2, y2] = b(-0.42, -0.4), [x3, y3] = b(-0.62, -0.4); c.beginPath(); c.moveTo(x0 - 6, y0); c.lineTo(x1, y1 - 2); c.lineTo(x2, y2); c.lineTo(x3 - 8, y3); c.fill(); } c.restore();
  c.restore();
  // a highlight on the enamel
  c.save(); c.globalAlpha *= 0.8; c.beginPath(); c.ellipse(lx * 46, -73, 19, 7.5, lx * -0.62 * -1, 0, 7); const hl = c.createRadialGradient(lx * 46, -73, 1, lx * 46, -73, 20); hl.addColorStop(0, "rgba(255,255,255,0.95)"); hl.addColorStop(1, "rgba(255,255,255,0)"); c.fillStyle = hl; c.fill(); c.restore();
  if (p.vein > 0.02) { c.save(); c.globalAlpha *= p.vein; c.translate(74, -78); c.scale(1 + 0.1 * Math.sin(t * 20), 1 + 0.1 * Math.sin(t * 20)); c.strokeStyle = "#FF4338"; c.lineWidth = 5.5; c.lineCap = "round"; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(5, 16); c.quadraticCurveTo(5, 5, 16, 5); c.stroke(); } c.restore(); }
  if (p.lf) drawHand(-1);
  if (p.prop === "map") { prop(c, p, t); }
  if (p.rf) drawHand(1);
  if (p.prop === "map") { glove(c, p.l[0], p.l[1], p.l[2], p.lh, -1); }
  c.restore();
}
