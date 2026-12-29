// Claude, the little one who travels in Ewan's backpack and answers him. A chibi: a head as soft as a mochi, twice the
// size of his body, big shiny eyes, pink cheeks, mittens, tiny boots. Only just a robot: an antenna with a little light,
// two round ears. On his belly, a patch: the trail's orange marker.
// Every pose is a function of time alone, so a frame can be drawn on its own (preview, scrub and export are the same).
// Drawn in units: (0, 0) is his middle, the boots stand at y = FLOOR, the head is about 220 wide.

import { setFace as face, archivo } from "./faces";

type Ctx = CanvasRenderingContext2D;
type V2 = [number, number];

export const FLOOR = 158;
/** the head: its middle and its half sizes */
const HY = -20, RX = 108, RY = 88;
const NECK = 66;

export type Eye = "open" | "happy" | "closed" | "x" | "heart" | "star" | "load" | "dizzy" | "money" | "wide" | "tear";
export type Hand = "rest" | "open" | "fist" | "point" | "thumb" | "hold";
/** What he holds: drawn in his right hand (screen right) */
export type Prop = "none" | "sign" | "map" | "phone" | "peg" | "flag" | "spoon" | "mic" | "torch" | "roll" | "medal" | "book" | "stick" | "beer" | "bag";

export interface Pose {
  x: number; y: number; rot: number; sx: number; sy: number;
  /** where the head is turned, rad: yaw > 0 to the right of the screen, pitch > 0 up */
  yaw: number; pitch: number;
  /** the head tipped to a side, on top of the body's lean, rad */
  nod: number;
  /** where the eyes look, -1..1 */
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
  /** boots: x, y (0 = on the floor, > 0 lifted), angle */
  fl: [number, number, number]; fr: [number, number, number];
  prop: Prop;
  /** the antenna's lean, rad, and the scarf's */
  ant: number; tail: number;
  /** the head behind the body: it arrives a little later (x, y), and squashes softly */
  hx: number; hy: number; hs: number;
  /** the whole of him tipped over, boots included, rad (flat on his back at 1.5) */
  lie: number;
  /** sweat drops, 0..1 ; anger mark 0..1 */
  sweat: number; vein: number;
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const hash = (i: number, k = 0) => { const s = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s); };
/** 0 → 1, a little past it, and back: soft, no rattle */
function spring(t: number, w = 11, z = 0.62): number {
  if (t <= 0) return 0;
  const wd = w * Math.sqrt(1 - z * z);
  return 1 - Math.exp(-z * w * t) * (Math.cos(wd * t) + ((z * w) / wd) * Math.sin(wd * t));
}
/** little hops: h 0..1 in the air (a real arc), q 0..1 squashed on the floor between two */
function hop(t: number, per: number, air = 0.66): { h: number; q: number } {
  const f = (((t / per) % 1) + 1) % 1;
  return f < air ? { h: 4 * (f / air) * (1 - f / air), q: 0 } : { h: 0, q: Math.sin(((f - air) / (1 - air)) * Math.PI) };
}

export const REST: Pose = {
  x: 0, y: 0, rot: 0, sx: 1, sy: 1, yaw: 0, pitch: 0, nod: 0, lx: 0, ly: 0, lid: 0, tilt: 0, cheek: 0, eye: "open",
  brow: 0, browY: 0, browTilt: 0, browSkew: 0, mw: 0.2, mc: 0.6, mo: 0, mx: 0, blush: 0.5,
  l: [-58, 114, -2.6], r: [58, 114, 2.6], lh: "rest", rh: "rest",
  fl: [-25, 0, 0], fr: [25, 0, 0], prop: "none", ant: 0, tail: 0, hx: 0, hy: 0, hs: 1, lie: 0, sweat: 0, vein: 0,
};

// ------------------------------------------------------------------ what he can do
export const ACTS = [
  "idle", "wave", "talk", "point", "up", "down", "shrug", "palm", "laugh", "think", "judge", "shock", "proud", "dead", "sleep", "dance",
  "love", "cry", "angry", "nose", "salute", "thumb", "load", "scared", "run", "sit", "read", "drink", "eat", "cheer", "whisper", "dizzy", "bow", "sing", "flex", "sign", "flag", "serve", "sly", "hoard",
] as const;
export type Act = (typeof ACTS)[number];

/** The pose of one act, `t` s after it started (dir: which side is the thing he shows, -1 left, 1 right). */
function pose(act: Act, t: number, dir = 1): Partial<Pose> {
  const s = Math.sin, k = spring(t);
  switch (act) {
    case "wave": { const w = s(t * 9.5) * clamp(2.2 - t * 0.4, 0.25, 1); return { r: [112 + w * 12, 30 - 3 * Math.abs(w), 0.3 + w * 0.38], rh: "open", rot: 0.03 * k, nod: 0.09 * k + 0.02 * w, eye: t > 0.25 && t < 1.9 ? "happy" : "open", mc: 1, mw: 0.24, mo: t < 1.7 ? 0.5 : 0, yaw: 0.08 }; }
    case "talk": { const g = s(t * 2.5), h = s(t * 1.9 + 1); return { l: [-76 - h * 7, 96 - Math.max(0, h) * 20, -0.9 + h * 0.25], r: [76 + g * 7, 94 - Math.max(0, g) * 22, 0.9 - g * 0.25], lh: "open", rh: "open", yaw: s(t * 1.1) * 0.15, pitch: s(t * 1.6) * 0.05, nod: s(t * 1.35) * 0.05, rot: s(t * 1.35 + 0.5) * 0.02, mc: 0.6 }; }
    case "point": { const j = k + 0.035 * s(t * 5.5); const a: [number, number, number] = [dir * (62 + 46 * j), 100 - 22 * j, dir * 1.42]; return dir > 0 ? { r: a, rh: "point", yaw: 0.36, lx: 0.5, rot: 0.05, nod: 0.05, mc: 0.7 } : { l: a, lh: "point", yaw: -0.36, lx: -0.5, rot: -0.05, nod: -0.05, mc: 0.7 }; }
    case "up": return { r: [110, 22 - 12 * k + 3 * s(t * 5), 0.14], rh: "point", pitch: 0.24, ly: -0.5, mc: 0.6, nod: -0.05 };
    case "down": return { r: [78, 122 + 4 * s(t * 5), 2.75], rh: "point", pitch: -0.26, ly: 0.6, mc: 0.5, nod: 0.06 };
    case "shrug": return { l: [-94, 86 - 10 * k, -1.0], r: [94, 86 - 10 * k, 1.0], lh: "open", rh: "open", nod: 0.09 * s(t * 1.7), mc: -0.35, mw: 0.15, mx: 0.05, brow: 1, browY: 0.12, browTilt: -0.35, lid: 0.16, y: -4 * k };
    case "palm": { const p = smooth(t / 0.34); return { r: [lerp(58, 20, p), lerp(110, 4, p), lerp(2.2, -0.45, p)], rh: "open", pitch: -0.18 * p, nod: -0.07 * p + 0.045 * s(t * 3.4) * clamp(t - 0.6), lid: p, eye: p > 0.6 ? "closed" : "open", mc: -0.5, mw: 0.15 }; }
    case "laugh": { const { h, q } = hop(t, 0.3, 0.6); return { y: -8 * h, sy: 1 - 0.05 * q, sx: 1 + 0.04 * q, l: [-24, 112, 1.2], r: [26, 114, -1.2], eye: "happy", mc: 1, mw: 0.27, mo: 0.78 + 0.18 * h, nod: -0.07 + 0.05 * s(t * 2.4), pitch: 0.14, blush: 1 }; }
    case "think": return { r: [40, 72, -0.4], rh: "point", l: [-6, 112, 1.4], yaw: -0.18, pitch: 0.1, lx: -0.5 + 0.12 * s(t * 1.1), ly: -0.6, mw: 0.11, mc: -0.15, mx: -0.05, brow: 1, browSkew: 0.14, browY: 0.05, nod: -0.1 + 0.02 * s(t * 1.4) };
    case "judge": return { l: [20, 104, 1.5], r: [-20, 97, -1.5], lid: 0.5, mw: 0.16, mc: -0.15, brow: 1, browSkew: 0.2 * k, yaw: 0.13, lx: 0.3, nod: 0.05 * k, blush: 0.3, fr: [27, 0, -0.2 * Math.max(0, s(t * 9)) ** 2] };
    case "shock": { const u = clamp(t / 0.46), j = 4 * u * (1 - u), c = smooth((t - 0.1) / 0.3); return { y: -40 * j, sy: 1 + 0.07 * j, sx: 1 - 0.05 * j, l: [lerp(-104, -80, c), lerp(40, 48, c), 0.35 * c], r: [lerp(104, 80, c), lerp(40, 48, c), -0.35 * c], lh: "open", rh: "open", eye: "wide", mo: 0.9, mw: 0.11, mc: 0, brow: 1, browY: 0.2, browTilt: -0.15, fl: [-27, 26 * j, -0.25 * j], fr: [27, 26 * j, 0.25 * j] }; }
    case "proud": return { l: [-54, 104, 1.9], r: [54, 104, -1.9], lh: "fist", rh: "fist", pitch: 0.2, sy: 1 + 0.02 * s(t * 2.2), eye: "closed", mc: 0.9, mw: 0.2, brow: 1, browY: 0.12, blush: 0.9, nod: -0.05 };
    case "dead": { const p = clamp(t / 0.5), q = p * p * (3 - 2 * p) * p, j = t > 0.5 ? Math.exp(-6 * (t - 0.5)) * Math.sin((t - 0.5) * 12) : 0; return { lie: -1.45 * dir * q + 0.07 * dir * j, eye: "x", mw: 0.15, mc: -0.3, mo: 0.25, l: [-88, 74, -0.9], r: [88, 74, 0.9], lh: "open", rh: "open", fl: [-30, 0, -0.25], fr: [30, 0, 0.25], blush: 0.2 }; }
    case "sign": return { r: [80, 88, 0.12], rh: "hold", prop: "sign", mc: 0.7, yaw: 0.12, nod: -0.04 };
    case "flag": { const w = s(t * 3.6); return { r: [100, 50 + 5 * w, 0.1 + 0.18 * w], rh: "hold", prop: "flag", l: [-54, 104, 1.9], lh: "fist", mc: 0.9, mw: 0.22, mo: 0.35, nod: 0.05 * w }; }
    case "sleep": { const b = s(t * 1.5); return { nod: 0.16 + 0.03 * b, pitch: -0.2, eye: "closed", mw: 0.08, mo: 0.35 + 0.25 * b, mc: 0, sy: 1 + 0.025 * b, sx: 1 - 0.015 * b, l: [-44, 122, -2.8], r: [44, 122, 2.8] }; }
    case "dance": { const { h, q } = hop(t, 0.5, 0.7), u = Math.sin((t / 1) * Math.PI * 2); return { rot: 0.1 * u, x: 12 * u, y: -13 * h, sy: 1 - 0.05 * q, sx: 1 + 0.04 * q, nod: 0.09 * u, l: [-98, 62 - 34 * u, -0.5], r: [98, 62 + 34 * u, 0.5], lh: "fist", rh: "fist", fl: [-26, Math.max(0, 15 * u), 0], fr: [26, Math.max(0, -15 * u), 0], eye: "happy", mc: 1, mo: 0.4, mw: 0.22, yaw: 0.2 * u, blush: 0.9 }; }
    case "love": return { l: [-20, 92, 0.6], r: [20, 92, -0.6], eye: "heart", mc: 1, mw: 0.2, blush: 1, nod: 0.09 * s(t * 2.4), y: -3 * Math.abs(s(t * 2.4)) };
    case "cry": return { eye: "tear", tilt: -0.35, mc: -0.8, mw: 0.19, mo: 0.4 + 0.12 * s(t * 9), brow: 1, browTilt: -0.5, browY: 0.04, pitch: 0.06, l: [-72, 62, 0.8], r: [72, 62, -0.8], lh: "fist", rh: "fist", y: 1.5 * s(t * 9), nod: 0.04 * s(t * 3), blush: 0.9 };
    case "angry": return { tilt: 0.5, lid: 0.15, mc: -0.7, mw: 0.18, mo: 0.18, brow: 1, browTilt: 0.5, browY: -0.05, l: [-74, 92, -0.3], r: [74, 92, 0.3], lh: "fist", rh: "fist", x: 1.8 * s(t * 22), vein: 1, pitch: -0.08, blush: 1, sy: 1 + 0.02 * s(t * 7) };
    case "nose": return { l: [-92, 76, -0.8], lh: "open", r: [12, 30, -0.5], rh: "hold", prop: "peg", lid: 0.35, tilt: -0.2, mc: -0.5, mw: 0.15, yaw: -0.12, nod: -0.1, brow: 1, browTilt: -0.25, browY: 0.1, sweat: 0.6 };
    case "salute": return { r: [92, -16, -0.85], rh: "open", mc: 0.5, mw: 0.16, nod: 0.03, sy: 1.02, brow: 1, browY: 0.04 };
    case "thumb": return { r: [70 + 26 * k, 90 - 24 * k, 0.1], rh: "thumb", eye: t > 0.3 && t < 1.7 ? "happy" : "open", mc: 1, mw: 0.23, nod: 0.09 * k, yaw: 0.08 };
    case "load": return { eye: "load", mw: 0.1, mc: 0, nod: 0.05 * s(t * 1.8) };
    case "scared": return { x: 1.4 * s(t * 26), l: [-34, 66, 0.5], r: [34, 66, -0.5], lh: "fist", rh: "fist", eye: "wide", mw: 0.17, mc: -0.35, mo: 0.2, brow: 1, browTilt: -0.45, browY: 0.16, sweat: 1, sy: 0.96, sx: 1.03, blush: 0.2 };
    case "run": { const p = t * 12.5, st = Math.sin(p), ct = Math.cos(p); return { y: -7 - 7 * Math.cos(2 * p + 0.6), rot: 0.09 * dir, nod: 0.03 * Math.sin(2 * p), yaw: 0.42 * dir, fl: [-10 + 30 * st * dir, Math.max(0, 24 * ct), 0.45 * st * dir], fr: [10 - 30 * st * dir, Math.max(0, -24 * ct), -0.45 * st * dir], l: [-58 - 16 * st, 96 + 10 * ct, -1.5], r: [58 - 16 * st, 96 - 10 * ct, 1.5], lh: "fist", rh: "fist", mc: 0.9, mo: 0.35 }; }
    case "sit": return { l: [-46, 122, -2.8], r: [46, 122, 2.8], fl: [-28, -6, 0.16 * s(t * 2.8)], fr: [28, -6, 0.16 * s(t * 2.8 + 1.7)], mc: 0.8, nod: 0.05 * s(t * 1.4) };
    case "read": return { r: [50, 104, -0.25], l: [-50, 104, 0.25], lh: "hold", rh: "hold", prop: "map", pitch: -0.24, ly: 0.55, lx: 0.45 * s(t * 1.5), mw: 0.1, mc: 0.2, brow: 1, browY: 0.02, nod: 0.03 * s(t * 1.5) };
    case "drink": { const p = smooth(t / 0.4) * (1 - smooth((t - 1.6) / 0.4)); return { r: [lerp(76, 40, p), lerp(92, 42, p), lerp(0.1, -0.9, p)], rh: "hold", prop: "beer", pitch: 0.22 * p, nod: -0.05 * p, eye: p > 0.6 ? "closed" : "happy", mw: 0.1, mo: 0.4 * p, mc: 0.8, blush: 0.9 }; }
    case "eat": { const p = 0.5 - 0.5 * Math.cos(t * 5); return { r: [lerp(74, 36, p), lerp(88, 50, p), lerp(0.1, -0.8, p)], rh: "hold", prop: "spoon", l: [-40, 114, 1.2], mo: 0.5 * p, mw: 0.14, mc: 0.8, blush: 0.9, eye: p < 0.45 ? "happy" : "open", yaw: 0.05, nod: 0.03 * s(t * 5) }; }
    case "cheer": { const { h, q } = hop(t, 0.52, 0.68); return { y: -34 * h, sy: 1 - 0.09 * q + 0.03 * h, sx: 1 + 0.07 * q - 0.02 * h, l: [-112, 18 - 10 * h, -0.4], r: [112, 18 - 10 * h, 0.4], lh: "open", rh: "open", eye: "happy", mc: 1, mw: 0.26, mo: 0.8, fl: [-27, 10 * h, -0.35 * h], fr: [27, 10 * h, 0.35 * h], blush: 0.9 }; }
    case "whisper": return { r: [52, 44, -0.7], rh: "open", yaw: 0.24, nod: 0.11, lid: 0.3, mw: 0.1, mx: 0.07, mc: 0.6, brow: 1, browSkew: 0.12, lx: 0.5 };
    case "dizzy": return { eye: "dizzy", rot: 0.06 * s(t * 3), nod: 0.12 * s(t * 3 - 0.6), x: 6 * s(t * 3), mw: 0.17, mc: -0.2, mo: 0.25, l: [-88, 82, -1], r: [88, 82, 1], lh: "open", rh: "open" };
    case "bow": { const p = smooth(t / 0.4) * (1 - 0.7 * smooth((t - 1.1) / 0.4)); return { rot: 0.2 * p * dir, pitch: -0.36 * p, nod: 0.12 * p * dir, l: [-20, 106, 1.3], r: [92, 90, 1.2], rh: "open", eye: "closed", mc: 0.9 }; }
    case "sing": { const w = s(t * 2.4); return { r: [34, 62, -0.5], rh: "hold", prop: "mic", l: [-98, 58 + 8 * w, -0.6], lh: "open", eye: "closed", brow: 1, browY: 0.16, browTilt: -0.2, mo: 0.6 + 0.35 * s(t * 6), mw: 0.17, mc: 0.4, nod: 0.1 * w, pitch: 0.12, blush: 0.9 }; }
    case "flex": { const w = s(t * 3.4); return { l: [-92, 58 - 4 * w, 0.8], r: [92, 58 + 4 * w, -0.8], lh: "fist", rh: "fist", mc: 0.9, mw: 0.2, lid: 0.2, tilt: 0.12, brow: 1, browTilt: 0.2, sx: 1 + 0.02 * Math.abs(w), nod: 0.07 * s(t * 1.7) }; }
    // "oui, maître": he bends, rubs his mittens and looks up at him; then what he really thinks; then what he won't share
    case "serve": { const w = s(t * 6.2); return { l: [-11 + 6 * w, 97 - 4 * w, 1.0], r: [12 - 6 * w, 101 + 4 * w, -1.0], y: 3, sy: 0.96, sx: 1.03, rot: 0.03 * dir, nod: 0.09 * dir + 0.035 * s(t * 1.9), pitch: -0.05, ly: -0.55, lx: 0.25 * dir, mc: 1, mw: 0.22, brow: 1, browTilt: -0.32, browY: 0.13, blush: 1 }; }
    case "sly": { const w = s(t * 5.2), g = Math.tanh(3 * s(t * 1.5)); return { l: [-11 + 7 * w, 98 - 4 * w, 1.0], r: [12 - 7 * w, 102 + 4 * w, -1.0], y: 4, sy: 0.95, sx: 1.04, nod: 0.06 * g, yaw: 0.16 * g, lx: 0.8 * g, lid: 0.36, tilt: 0.22, mc: 1, mw: 0.25, mx: 0.03 * g, brow: 1, browTilt: 0.3, browY: 0.02, blush: 0.6 }; }
    case "hoard": { const g = Math.tanh(3 * s(t * 1.3)); return { r: [49, 98, -1.25], l: [-49, 94, 1.25], lh: "hold", rh: "hold", prop: "bag", nod: 0.08 * g, yaw: 0.2 * g, lx: 0.8 * g, x: 2.5 * s(t * 2.6), tilt: 0.18, lid: 0.06, mc: 0.25, mw: 0.12, brow: 1, browTilt: 0.18, browY: 0.02, sy: 0.98 }; }
    default: return { nod: 0.035 * s(t * 1.3), rot: 0.012 * s(t * 1.3 + 0.8), yaw: 0.08 * s(t * 0.7) };
  }
}

const NUM: (keyof Pose)[] = ["x", "y", "rot", "sx", "sy", "yaw", "pitch", "nod", "lx", "ly", "lid", "tilt", "cheek", "brow", "browY", "browTilt", "browSkew", "mw", "mc", "mo", "mx", "blush", "lie", "sweat", "vein"];
const TRI = ["l", "r", "fl", "fr"] as const;

/** from one act to the next: the body goes first, the head follows, the hands last and a touch too far, then settle */
const LINK = 0.5;
function blend(a: Pose, b: Pose, t: number): Pose {
  const kb = spring(t, 13, 0.8), kh = spring(t - 0.03, 12, 0.72), ka = spring(t - 0.02, 13, 0.64), kf = smooth(t / 0.22);
  const o = { ...(t < 0.11 ? a : b) } as Pose, w = o as unknown as Record<string, number>;
  for (const n of NUM) { const k = n === "nod" || n === "yaw" || n === "pitch" ? kh : n === "x" || n === "y" || n === "rot" || n === "sx" || n === "sy" || n === "lie" ? kb : kf; w[n] = lerp(a[n] as number, b[n] as number, k); }
  // (a hand goes round on an arc, not straight through him)
  for (const n of TRI) { const p = a[n], q = b[n], k = n === "l" || n === "r" ? ka : kb, bow = n === "l" || n === "r" ? Math.sin(clamp(ka) * Math.PI) * 0.16 * Math.hypot(q[0] - p[0], q[1] - p[1]) * (n === "l" ? -1 : 1) : 0; o[n] = [lerp(p[0], q[0], k) + bow, lerp(p[1], q[1], k), lerp(p[2], q[2], k)]; }
  return o;
}

export interface Beat { t: number; act: Act; dir?: number }

function base(beats: Beat[], t: number): Pose {
  const full = (b: Beat): Pose => ({ ...REST, ...pose(b.act, Math.max(0, t - b.t), b.dir ?? 1) });
  if (!beats.length) return { ...REST };
  let i = 0;
  while (i + 1 < beats.length && beats[i + 1].t <= t) i++;
  // (as many acts back as are still blending)
  let j = i; while (j > 0 && t - beats[j].t < LINK) j--;
  let p = full(beats[j]);
  for (let n = j + 1; n <= i; n++) { const d = t - beats[n].t; p = d < LINK ? blend(p, full(beats[n]), d) : full(beats[n]); }
  return p;
}

/** His pose at `t`, from what he does and when; `voice` 0..1 opens his mouth; `carry`: where the scene takes him
 * (units), so that what hangs on him trails behind. */
export function poseAt(beats: Beat[], t: number, voice = 0, carry?: (t: number) => V2): Pose {
  const p = base(beats, t);
  // what follows him: the head, the antenna and the scarf are springs pulled by the way he has just moved
  { const N = 9, dt = 0.036, X: number[] = [], Y: number[] = [], Q: number[] = [];
    for (let k = 0; k <= N; k++) { const q = k ? base(beats, Math.max(0, t - k * dt)) : p, c = carry ? carry(Math.max(0, t - k * dt)) : [0, 0]; X.push(q.x + c[0] + (q.rot + q.nod) * 110 + q.yaw * 30); Y.push(q.y + c[1] - (1 - q.sy) * -90); Q.push(q.x + c[0] + q.rot * 60); }
    let a = 0, v = 0, w = 0, h = 0;
    for (let k = 0; k < N; k++) { const s = k * dt, dx = X[k] - X[k + 1], dy = Y[k] - Y[k + 1], db = Q[k] - Q[k + 1]; a += dx * Math.exp(-6.5 * s) * Math.cos(17 * s); v += dy * Math.exp(-9 * s) * Math.cos(20 * s); w += db * Math.exp(-5 * s) * Math.cos(9 * s); h += db * Math.exp(-13 * s); }
    p.ant = clamp(-a * 0.0105, -0.75, 0.75) + 0.05 * Math.sin(t * 2.7); p.tail = clamp(-w * 0.011, -1.1, 1.1) + 0.09 * Math.sin(t * 2.2); p.hx = clamp(-h * 0.1, -9, 9); p.hy = clamp(-v * 0.16, -9, 9); p.hs = 1 + clamp(-v * 0.0016, -0.07, 0.07); }
  // he breathes and blinks (never the same rhythm twice)
  const br = Math.sin(t * 2.3);
  p.sy *= 1 + 0.012 * br; p.sx *= 1 - 0.008 * br; p.hy -= 1.5 * Math.sin(t * 2.3 - 0.5);
  p.l = [p.l[0], p.l[1] - 1.6 * br, p.l[2]]; p.r = [p.r[0], p.r[1] - 1.6 * br, p.r[2]];
  const slot = Math.floor(t / 2.6), bt = t - slot * 2.6 - 0.6 - hash(slot, 3) * 1.5;
  if (p.eye === "open" || p.eye === "wide") p.lid = Math.max(p.lid, bt > 0 && bt < 0.2 ? Math.sin((bt / 0.2) * Math.PI) : 0);
  if (voice > 0) { p.mo = Math.max(p.mo * 0.4, voice * 0.8); p.mw = Math.max(0.12, p.mw - 0.05 * voice); }
  return p;
}

// ------------------------------------------------------------------ drawing
/** device pixels per unit: a canvas' shadows don't follow its scale */
let PX = 1;
const INK = "#4A2A1C", CREAM = "#FFF4E2", CREAM2 = "#F3DABA", ORANGE = "#FF8A3C", ORANGE2 = "#EE6A1B", TEAL = "#3FB6B0", TEAL2 = "#2A8C8C", EYE = "#33201A", LINE = 5;

/** a point of the head (u: longitude, v: latitude, from the middle of the face), as drawn; z > 0 = facing us */
type Ball = (u: number, v: number) => [number, number, number];
const ball = (yaw: number, pitch: number): Ball => (u, v) => {
  const cv = Math.cos(v), x = Math.sin(u + yaw) * cv, y0 = Math.sin(v), z0 = Math.cos(u + yaw) * cv;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  return [x * RX, -(y0 * cp + z0 * sp) * RY, z0 * cp - y0 * sp];
};

/** the head: a mochi, a little wider at the cheeks than on top */
function headPath(grow = 0): Path2D {
  const p = new Path2D(), n = 2.45;
  for (let i = 0; i <= 72; i++) { const a = (i / 72) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), y = Math.sign(sa) * Math.abs(sa) ** (2 / n), x = Math.sign(ca) * Math.abs(ca) ** (2 / n) * (1 + 0.055 * y); if (i) p.lineTo(x * (RX + grow), y * (RY + grow)); else p.moveTo(x * (RX + grow), y * (RY + grow)); }
  p.closePath(); return p;
}
const HEAD = typeof Path2D === "undefined" ? null : headPath();

/** the trail's marker, New Zealand's orange triangle, soft-cornered: the patch on his belly */
function marker(c: Ctx, s: number) {
  c.beginPath(); c.moveTo(0, -s); c.lineTo(s * 0.92, s * 0.62); c.lineTo(-s * 0.92, s * 0.62); c.closePath();
  c.lineJoin = "round"; c.strokeStyle = INK; c.lineWidth = s * 0.7 + 6; c.stroke(); c.strokeStyle = ORANGE; c.lineWidth = s * 0.7; c.stroke(); c.fillStyle = ORANGE; c.fill();
}

/** an arm and its mitten, one soft shape: a sleeve, a cuff, a paw */
function limb(c: Ctx, h: [number, number, number], shape: Hand, side: number, held?: () => void) {
  const sx = side * 37, sy = 89, a = h[2], r = 15.5;
  const wx = h[0] - Math.sin(a) * 13, wy = h[1] + Math.cos(a) * 13, dx = wx - sx, dy = wy - sy, d = Math.hypot(dx, dy) || 1, slack = Math.max(0, 46 - d) * 0.5 + 5;
  const ex = (sx + wx) / 2 + (-dy / d) * slack * side * (dx * side > 0 ? 1 : -1), ey = (sy + wy) / 2 + 5 + Math.abs(dx / d) * slack;
  const sleeve = () => { c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo(ex, ey, wx, wy); };
  c.lineCap = "round"; c.lineJoin = "round";
  sleeve(); c.strokeStyle = INK; c.lineWidth = 23 + LINE * 2; c.stroke();
  held?.();
  c.save(); c.translate(h[0], h[1]); c.rotate(a); c.scale(-side, 1);
  // [from, to, width]: the paw is these, outlined together then filled
  const F: number[][] = shape === "open" ? [[0, 2, -1, -10, 27], [9, 3, 19, -5, 12]] : shape === "point" ? [[0, 1, 0, -1, 28], [-3, -6, -4, -23, 12], [9, 4, 15, -1, 11]] : shape === "thumb" ? [[0, 0, 0, 2, 29], [2, -6, 2, -23, 13]] : shape === "rest" ? [[0, 1, 0, -5, 27], [8, 3, 15, -4, 11]] : [[0, 0, 0, 1, 29]];
  const paw = (extra: number, col: string) => { c.strokeStyle = col; for (const [x0, y0, x1, y1, w] of F) { c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineWidth = w + extra; c.stroke(); } };
  paw(LINE * 2, INK); c.restore();
  sleeve(); c.strokeStyle = ORANGE; c.lineWidth = 23; c.stroke();
  c.save(); c.translate(1.5, 5); sleeve(); c.strokeStyle = ORANGE2; c.globalAlpha *= 0.55; c.lineWidth = 11; c.stroke(); c.restore();
  c.save(); c.translate(h[0], h[1]); c.rotate(a); c.scale(-side, 1); paw(0, CREAM);
  // the cuff
  c.fillStyle = "#FFFFFF"; c.strokeStyle = INK; c.lineWidth = LINE * 0.7; c.beginPath(); c.roundRect(-r, 9, r * 2, 10, 5); c.fill(); c.stroke();
  if (shape === "fist" || shape === "hold" || shape === "thumb") { c.strokeStyle = "rgba(74,42,28,0.35)"; c.lineWidth = 2.6; for (const x of [-4, 4]) { c.beginPath(); c.moveTo(x, -8); c.lineTo(x, -1); c.stroke(); } }
  c.restore();
}

function boot(c: Ctx, x: number, y: number, a: number, side: number) {
  c.save(); c.translate(x, y - 2); c.rotate(a); c.scale(side, 1);
  c.beginPath(); c.moveTo(-17, 0); c.quadraticCurveTo(-21, -2, -20, -12); c.quadraticCurveTo(-19, -25, -2, -25); c.quadraticCurveTo(24, -25, 26, -9); c.quadraticCurveTo(27, 0, 20, 0); c.closePath();
  c.lineJoin = "round"; c.strokeStyle = INK; c.lineWidth = LINE * 2; c.stroke(); c.fillStyle = "#A4633A"; c.fill();
  c.save(); c.clip(); c.fillStyle = "#6E3E22"; c.fillRect(-30, -7, 64, 12); c.fillStyle = "rgba(255,255,255,0.28)"; c.beginPath(); c.ellipse(6, -19, 9, 3.4, 0.16, 0, 7); c.fill(); c.restore();
  c.restore();
}

function prop(c: Ctx, p: Pose, t: number, text = "") {
  const [x, y, a] = p.r;
  c.save(); c.translate(x, y); c.lineJoin = c.lineCap = "round"; c.strokeStyle = INK;
  const box = (x0: number, y0: number, w: number, h: number, r: number, fill: string, lw = LINE * 0.8) => { c.beginPath(); c.roundRect(x0, y0, w, h, r); c.fillStyle = fill; c.fill(); c.lineWidth = lw; c.stroke(); };
  switch (p.prop) {
    case "peg": c.translate(-10, -14); c.rotate(-0.25); for (const s of [-1, 1]) box(-20, s * 5 - 4, 36, 8, 4, "#FFD08A", 3); box(-5, -8, 7, 16, 3, "#B9C3D6", 2.6); break;
    case "map": {
      c.translate(-x, 0); const w = 104, h = 62; c.rotate(0.015 * Math.sin(t * 2)); c.translate(0, -10);
      c.beginPath(); for (let i = 0; i <= 4; i++) c.lineTo(-w / 2 + (i * w) / 4, -h / 2 + (i % 2 ? 5 : -4)); for (let i = 4; i >= 0; i--) c.lineTo(-w / 2 + (i * w) / 4, h / 2 + (i % 2 ? 5 : -4)); c.closePath(); c.fillStyle = "#DDEFCF"; c.fill(); c.lineWidth = LINE; c.stroke();
      c.lineWidth = 2; c.strokeStyle = "rgba(74,42,28,0.25)"; for (const i of [1, 2, 3]) { c.beginPath(); c.moveTo(-w / 2 + (i * w) / 4, -h / 2 + (i % 2 ? 5 : -4)); c.lineTo(-w / 2 + (i * w) / 4, h / 2 + (i % 2 ? 5 : -4)); c.stroke(); }
      c.strokeStyle = ORANGE2; c.lineWidth = 4.5; c.setLineDash([6, 8]); c.beginPath(); c.moveTo(-38, 16); c.bezierCurveTo(-22, -22, 6, 20, 36, -14); c.stroke(); c.setLineDash([]); c.fillStyle = "#7CCBE6"; c.beginPath(); c.ellipse(-20, -14, 11, 6, 0.3, 0, 7); c.fill(); break;
    }
    case "bag": { // a bag of semolina, held tight
      c.translate(-x, 105 - y); c.beginPath(); c.moveTo(-14, -34); c.bezierCurveTo(-52, -26, -50, 32, -34, 34); c.lineTo(34, 34); c.bezierCurveTo(50, 32, 52, -26, 14, -34); c.lineTo(20, -46); c.lineTo(-20, -46); c.closePath(); c.fillStyle = "#EBD2A2"; c.lineWidth = LINE * 2; c.stroke(); c.fill();
      c.lineWidth = 6; c.strokeStyle = TEAL2; c.beginPath(); c.moveTo(-15, -34); c.lineTo(15, -34); c.stroke(); face(c, `900 18px ${archivo(75)}`); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = INK; c.fillText("SEMOULE", 0, 8); break;
    }
    case "beer": c.rotate(a); c.translate(-2, -20); c.lineWidth = LINE; c.beginPath(); c.arc(17, 2, 9, -1.4, 1.4); c.stroke(); box(-15, -17, 30, 38, 7, "#FFC043", LINE); c.fillStyle = "#FFFDF5"; for (const q of [1, 0]) for (const [fx, fy, r] of [[-9, -19, 7], [0, -22, 9], [9, -19, 7]]) { c.beginPath(); c.arc(fx, fy, r + q * LINE * 0.8, 0, 7); c.fillStyle = q ? INK : "#FFFDF5"; c.fill(); } break;
    case "spoon": c.rotate(a); c.lineWidth = 10; c.beginPath(); c.moveTo(0, 6); c.lineTo(0, -30); c.stroke(); c.strokeStyle = "#DDE4F0"; c.lineWidth = 4.5; c.stroke(); c.strokeStyle = INK; c.fillStyle = "#DDE4F0"; c.beginPath(); c.ellipse(0, -40, 10, 13, 0, 0, 7); c.fill(); c.lineWidth = 3.6; c.stroke(); c.fillStyle = "#F0C35A"; for (let i = 0; i < 12; i++) { c.beginPath(); c.arc((hash(i) - 0.5) * 14, -43 - hash(i, 1) * 8, 3, 0, 7); c.fill(); } break;
    case "mic": c.rotate(a); box(-5.5, -12, 11, 30, 5, "#5A6480"); c.beginPath(); c.arc(0, -21, 13, 0, 7); c.fillStyle = "#DDE4F0"; c.fill(); c.lineWidth = LINE * 0.8; c.stroke(); break;
    case "flag": c.rotate(a * 0.3); c.lineWidth = 10; c.beginPath(); c.moveTo(0, 18); c.lineTo(0, -70); c.stroke(); c.strokeStyle = "#E8D3B4"; c.lineWidth = 4; c.stroke(); c.strokeStyle = INK; c.beginPath(); c.moveTo(3, -72); for (let i = 0; i <= 12; i++) c.lineTo(3 + i * 4.4, -72 + 4 * Math.sin(i * 0.6 - t * 6)); for (let i = 12; i >= 0; i--) c.lineTo(3 + i * 4.4, -40 + 4 * Math.sin(i * 0.6 - t * 6)); c.closePath(); c.fillStyle = ORANGE; c.lineWidth = LINE * 1.6; c.stroke(); c.fill(); break;
    case "sign": {
      c.rotate(a * 0.4 + 0.02 * Math.sin(t * 2.4)); c.lineWidth = 15; c.beginPath(); c.moveTo(0, 22); c.lineTo(0, -46); c.stroke(); c.strokeStyle = "#C08A54"; c.lineWidth = 7; c.stroke(); c.strokeStyle = INK;
      const [f, e] = text.split("|"); face(c, `900 27px ${archivo(112)}`); const w = Math.max(96, c.measureText(f ?? "").width + 34);
      c.translate(w * 0.18, 0); box(-w / 2, -116, w, 74, 16, "#FFFDF6", LINE * 1.2);
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = INK; c.fillText(f ?? "", 0, e ? -88 : -78); if (e) { face(c, `800 16px ${archivo(112)}`); c.fillStyle = "#D2560F"; c.fillText(e, 0, -61); } break;
    }
    default: break;
  }
  c.restore();
}

const U0 = 0.375, V0 = -0.17;   // his eyes: wide apart, and low
function eyes(c: Ctx, b: Ball, p: Pose, t: number) {
  c.lineCap = "round"; c.lineJoin = "round";
  for (const s of [-1, 1]) {
    const [x, y, z] = b(s * U0 + p.lx * 0.045, V0 - p.ly * 0.05), k = clamp(z * 1.08, 0.35, 1);
    c.save(); c.translate(x, y); c.scale(k, 1); c.fillStyle = EYE; c.strokeStyle = EYE;
    if (p.eye === "open" || p.eye === "tear" || p.eye === "wide") {
      const big = p.eye === "tear" ? 1.1 : 1, w = 16 * big, h = 22 * big, shut = clamp(p.lid);
      if (shut > 0.86) { c.lineWidth = 6; c.beginPath(); c.moveTo(-13, 0); c.quadraticCurveTo(0, 8, 13, 0); c.stroke(); c.restore(); continue; }
      if (p.eye === "wide") { c.fillStyle = "#FFFFFF"; c.beginPath(); c.ellipse(0, 0, 19, 23 * (1 - shut), 0, 0, 7); c.fill(); c.lineWidth = LINE; c.stroke(); c.fillStyle = EYE; c.beginPath(); c.arc(p.lx * 4, p.ly * 4, 7.5, 0, 7); c.fill(); c.fillStyle = "#FFF"; c.beginPath(); c.arc(p.lx * 4 - 2.4, p.ly * 4 - 2.6, 2.6, 0, 7); c.fill(); c.restore(); continue; }
      // the lid: flat when he judges, slanted when he's cross or sad (the eye is only drawn under it)
      const lids = shut > 0.02 || Math.abs(p.tilt) > 0.02, drop = -h - 2 + 2 * h * shut + Math.abs(p.tilt) * 7, sl = p.tilt * 20 * -s;
      c.save();
      if (lids) { c.beginPath(); c.moveTo(-32, drop - sl); c.lineTo(32, drop + sl); c.lineTo(32, 60); c.lineTo(-32, 60); c.closePath(); c.clip(); }
      c.beginPath(); c.ellipse(0, 0, w, h, 0, 0, 7); c.save(); c.clip(); c.fillRect(-30, -30, 60, 60);
      // a warm glow at the bottom, two lights: that's where the cute is
      { const g = c.createLinearGradient(0, -4, 0, h); g.addColorStop(0, "rgba(196,104,52,0)"); g.addColorStop(1, "rgba(214,120,62,0.85)"); c.fillStyle = g; c.fillRect(-30, -4, 60, 40); }
      const wob = p.eye === "tear" ? 1.3 * Math.sin(t * 11 + s) : 0, low = lids ? clamp(drop + h + 2, 0, 16) * 0.5 : 0; c.fillStyle = "#FFFFFF"; c.beginPath(); c.ellipse(-4 + wob, -8 + low, 5.6, 6.6, 0, 0, 7); c.fill(); c.beginPath(); c.arc(5.4 - wob, 7.5, 3, 0, 7); c.fill();
      if (p.eye === "tear") { c.fillStyle = "rgba(150,222,245,0.9)"; c.beginPath(); c.ellipse(0, h, w * 1.1, 8 + wob, 0, 0, 7); c.fill(); }
      c.restore(); c.restore();
      if (lids) { const e = w * Math.sqrt(Math.max(0, 1 - (clamp(drop / h, -1, 1)) ** 2)) + 3; c.lineWidth = 5.4; c.beginPath(); c.moveTo(-e, drop - (sl * e) / 32); c.lineTo(e, drop + (sl * e) / 32); c.stroke(); }
      if (p.eye === "tear") { const f = (t * 0.95 + (s > 0 ? 0.45 : 0)) % 1; c.save(); c.translate(s * 7, h + 2 + f * 34); c.globalAlpha *= clamp((1 - f) * 3) * clamp(f * 8); c.beginPath(); c.moveTo(0, -10); c.quadraticCurveTo(9, 3, 0, 7); c.quadraticCurveTo(-9, 3, 0, -10); c.fillStyle = "#8FDDF5"; c.fill(); c.strokeStyle = "#3C9CC4"; c.lineWidth = 2.4; c.stroke(); c.restore(); }
      c.restore(); continue;
    }
    c.lineWidth = 6.8;
    switch (p.eye) {
      case "happy": c.beginPath(); c.moveTo(-14, 6); c.quadraticCurveTo(0, -16, 14, 6); c.stroke(); break;
      case "closed": c.beginPath(); c.moveTo(-14, -2); c.quadraticCurveTo(0, 11, 14, -2); c.stroke(); break;
      case "x": c.beginPath(); c.moveTo(-10, -10); c.lineTo(10, 10); c.moveTo(10, -10); c.lineTo(-10, 10); c.stroke(); break;
      case "heart": { const q = 1.12 + 0.1 * Math.sin(t * 6); c.scale(q, q); c.beginPath(); c.moveTo(0, 16); c.bezierCurveTo(-25, -1, -15, -19, 0, -7); c.bezierCurveTo(15, -19, 25, -1, 0, 16); c.fillStyle = "#FF5E6C"; c.fill(); c.fillStyle = "rgba(255,255,255,0.75)"; c.beginPath(); c.ellipse(-7, -5, 3, 4.4, 0.5, 0, 7); c.fill(); break; }
      case "star": c.rotate(0.2 * Math.sin(t * 3)); c.fillStyle = "#FFB52E"; c.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 9 : 19, q = (i * Math.PI) / 5 - Math.PI / 2; c.lineTo(Math.cos(q) * r, Math.sin(q) * r); } c.closePath(); c.fill(); break;
      case "load": for (let i = 0; i < 3; i++) { c.globalAlpha = 0.3 + 0.7 * Math.max(0, Math.sin(t * 5 - i * 0.9)); c.beginPath(); c.arc(-11 + i * 11, 0, 4, 0, 7); c.fill(); } break;
      case "dizzy": c.lineWidth = 4.4; c.rotate(t * 4 * s); c.beginPath(); for (let i = 0; i < 34; i++) { const q = i * 0.42, r = i * 0.48; c.lineTo(Math.cos(q) * r, Math.sin(q) * r); } c.stroke(); break;
      case "money": face(c, `900 40px ${archivo(100)}`); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#2FA35A"; c.fillText("$", 0, 1); break;
    }
    c.restore();
  }
  if (p.brow > 0.02) {
    c.save(); c.globalAlpha *= p.brow; c.lineWidth = 5.6; c.strokeStyle = INK;
    for (const s of [-1, 1]) {
      const v = 0.155 + p.browY * 0.34 + (s > 0 ? p.browSkew : -p.browSkew * 0.4) * 0.55, [x, y] = b(s * (U0 - 0.01) + p.lx * 0.03, v), a = p.browTilt * 0.75 * s;
      c.save(); c.translate(x, y); c.rotate(-a); c.beginPath(); c.moveTo(-10, 1.5); c.quadraticCurveTo(0, -4, 10, 1.5); c.stroke(); c.restore();
    }
    c.restore();
  }
}

function mouth(c: Ctx, b: Ball, p: Pose) {
  const [x, y, z] = b(p.mx * 0.8 + p.lx * 0.02, -0.405 - p.ly * 0.02), w = p.mw * 92 * clamp(z * 1.05, 0.5, 1), cv = p.mc * w * 0.52, o = p.mo * 33;
  c.save(); c.translate(x, y); c.lineCap = c.lineJoin = "round"; c.strokeStyle = INK; c.lineWidth = 5.4;
  if (o < 3) { c.beginPath(); c.moveTo(-w * 0.62, -cv * 0.45); c.quadraticCurveTo(0, cv * 1.25, w * 0.62, -cv * 0.45); c.stroke(); c.restore(); return; }
  const sm = clamp(p.mc), q = w * (0.52 + 0.26 * sm);
  const lip = new Path2D();
  if (sm > 0.45) { lip.moveTo(-q, -5); lip.quadraticCurveTo(0, 0, q, -5); lip.bezierCurveTo(q * 1.02, o * 0.5, q * 0.5, o * 0.86, 0, o * 0.86); lip.bezierCurveTo(-q * 0.5, o * 0.86, -q * 1.02, o * 0.5, -q, -5); }   // a big happy mouth
  else lip.ellipse(0, 1 + (p.mc < -0.2 ? 2 : 0), q * 0.86, Math.max(3, o * 0.52), 0, 0, 7);
  lip.closePath(); c.fillStyle = "#7A2A2A"; c.fill(lip); c.save(); c.clip(lip); c.fillStyle = "#FF8C86"; c.beginPath(); c.ellipse(0, (sm > 0.45 ? o * 0.88 : o * 0.6), q * 0.66, o * 0.36, 0, 0, 7); c.fill(); c.restore(); c.stroke(lip);
  c.restore();
}

export interface Look { sign?: string; bust?: boolean; shadow?: number; light?: number }
/** Him, standing at (0, FLOOR). */
export function drawBot(c: Ctx, p: Pose, t: number, look: Look = {}) {
  c.save(); { const m = c.getTransform(); PX = Math.hypot(m.a, m.b); }
  if (p.lie) { const k = clamp(Math.abs(p.lie) / 1.5); c.translate(Math.sign(p.lie) * -40 * k, FLOOR - 96 * k); c.rotate(p.lie); c.translate(0, -FLOOR); }
  if (look.shadow !== 0 && !look.bust && Math.abs(p.lie) < 0.4) { const h = clamp(1 + p.y / 130, 0.45, 1); c.save(); c.globalAlpha *= 0.26 * (look.shadow ?? 1) * h; c.fillStyle = "#1A0F08"; c.beginPath(); c.ellipse(p.x, FLOOR + 1, 66 * h, 9 * h, 0, 0, 7); c.fill(); c.restore(); }
  c.translate(p.x, 0); c.lineCap = "round"; c.lineJoin = "round";
  if (!look.bust) for (const s of [-1, 1]) {
    const f = s < 0 ? p.fl : p.fr, hx = s * 20 - p.rot * 40, hy = 128 + p.y, ax = f[0] - Math.sin(f[2]) * -10, ay = FLOOR - f[1] - 22;
    c.beginPath(); c.moveTo(hx, hy); c.lineTo(ax, ay); c.strokeStyle = INK; c.lineWidth = 22 + LINE * 2; c.stroke(); c.strokeStyle = ORANGE2; c.lineWidth = 22; c.stroke();
    boot(c, f[0], FLOOR - f[1], f[2], s);
  }
  c.translate(0, p.y + 140); c.rotate(p.rot); c.scale(p.sx, p.sy); c.translate(0, -140);
  // ---- the body: a little bean in an orange onesie, a light on the belly
  const turn = p.yaw * 14;
  { const q = new Path2D(); q.moveTo(-32, 72); q.bezierCurveTo(-44, 92, -53, 120, -43, 134); q.bezierCurveTo(-34, 146, 34, 146, 43, 134); q.bezierCurveTo(53, 120, 44, 92, 32, 72); q.closePath();
    c.strokeStyle = INK; c.lineWidth = LINE * 2; c.stroke(q); c.fillStyle = ORANGE; c.fill(q);
    c.save(); c.clip(q); c.fillStyle = CREAM; c.beginPath(); c.ellipse(turn, 118, 29, 27, 0, 0, 7); c.fill(); c.fillStyle = "rgba(190,66,8,0.28)"; c.beginPath(); c.ellipse(0, 72, 62, 17, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(0, 152, 60, 17, 0, 0, 7); c.fill();
    c.save(); c.translate(turn, 119); marker(c, 9); c.restore(); c.restore(); }
  // ---- the head
  const inFront = (h: [number, number, number]) => h[1] < 92 || Math.abs(h[0]) < 34;
  if (!inFront(p.l)) limb(c, p.l, p.lh, -1);
  const right = () => { limb(c, p.r, p.rh, 1, p.prop !== "none" && p.prop !== "map" && p.prop !== "bag" ? () => prop(c, p, t, look.sign) : undefined); };
  if (!inFront(p.r) && p.prop === "none") right();
  c.save(); c.translate(p.hx, NECK + p.hy); c.rotate(p.nod); c.scale(2 - p.hs, p.hs); c.translate(0, HY - NECK);
  const b = ball(p.yaw, p.pitch), H = HEAD ?? headPath();
  // the antenna: it bends, it never snaps
  { const ax = p.yaw * -16, ay = -RY + 3, L = 33, a = p.ant; const tx = ax + Math.sin(a) * L, ty = ay - Math.cos(a) * L; c.beginPath(); c.moveTo(ax, ay + 6); c.quadraticCurveTo(ax + Math.sin(a * 0.2) * L * 0.5, ay - L * 0.55, tx, ty); c.strokeStyle = INK; c.lineWidth = 13; c.stroke(); c.strokeStyle = CREAM2; c.lineWidth = 4.4; c.stroke(); c.save(); c.translate(tx, ty - 7); c.rotate(a * 1.35); { const g = 0.5 + 0.5 * Math.sin(t * 2.3); c.fillStyle = `rgba(255,214,110,${0.16 + 0.22 * g})`; c.beginPath(); c.arc(0, 0, 24, 0, 7); c.fill(); c.fillStyle = "#FFC63D"; c.beginPath(); c.arc(0, 0, 11.5, 0, 7); c.strokeStyle = INK; c.lineWidth = LINE * 2; c.stroke(); c.fill(); c.fillStyle = "rgba(255,255,255,0.85)"; c.beginPath(); c.ellipse(-4, -4, 3.4, 2.6, -0.6, 0, 7); c.fill(); } c.restore(); }
  // the ears: two round caps, half behind the head
  for (const s of [-1, 1]) { const x = s * (RX + 1) - p.yaw * 12, w = 15 - s * p.yaw * 9; c.beginPath(); c.ellipse(x, 6 - p.pitch * 14, Math.max(5, w), 24, 0, 0, 7); c.strokeStyle = INK; c.lineWidth = LINE * 2; c.stroke(); c.fillStyle = TEAL; c.fill(); c.fillStyle = TEAL2; c.beginPath(); c.ellipse(x + s * 3, 6 - p.pitch * 14, Math.max(2, w * 0.5), 12, 0, 0, 7); c.fill(); }
  c.save(); c.shadowColor = "rgba(20,8,2,0.34)"; c.shadowBlur = 20 * PX; c.shadowOffsetY = 7 * PX; c.strokeStyle = INK; c.lineWidth = LINE * 2; c.stroke(H); c.restore();
  c.save(); c.clip(H);
  { const g = c.createLinearGradient(0, -RY, 0, RY); g.addColorStop(0, "#FFFFFF"); g.addColorStop(0.62, CREAM); g.addColorStop(1, CREAM2); c.fillStyle = g; c.fillRect(-140, -120, 280, 240); }
  // his hood: the orange top of the head, its edge a soft wave that turns with him
  { c.beginPath(); c.moveTo(-150, -150); for (let i = 0; i <= 32; i++) { const x = -130 + (260 * i) / 32; c.lineTo(x, -8 - 34 * Math.cos(clamp((x / RX - p.yaw * 0.6) * 1.4, -2, 2)) - p.pitch * 62); } c.lineTo(150, -150); c.closePath();
    const g = c.createLinearGradient(0, -RY, 0, 0); g.addColorStop(0, "#FFA35E"); g.addColorStop(1, ORANGE); c.fillStyle = g; c.fill(); c.strokeStyle = INK; c.lineWidth = LINE * 0.8; c.stroke(); }
  // cheeks
  for (const s of [-1, 1]) { const [x, y, z] = b(s * 0.66, -0.43); c.save(); c.globalAlpha *= clamp(0.35 + 0.65 * p.blush); c.fillStyle = "#FFA798"; c.beginPath(); c.ellipse(x, y, 16 * clamp(z * 1.2, 0.4, 1), 9.5, 0, 0, 7); c.fill(); c.restore(); }
  eyes(c, b, p, t); mouth(c, b, p);
  // a soft light on the hood
  c.fillStyle = "rgba(255,255,255,0.5)"; c.beginPath(); c.ellipse(-50 - p.yaw * 10, -63, 17, 7, -0.45, 0, 7); c.fill(); c.beginPath(); c.ellipse(-72 - p.yaw * 10, -47, 4.5, 4, -0.5, 0, 7); c.fill();
  if (p.sweat > 0.02) { const f = (t * 0.55) % 1, x = 78, y = -34 + f * 30; c.save(); c.globalAlpha *= p.sweat * clamp((1 - f) * 4); c.beginPath(); c.moveTo(x, y - 13); c.quadraticCurveTo(x + 11, y + 3, x, y + 9); c.quadraticCurveTo(x - 11, y + 3, x, y - 13); c.fillStyle = "#9BE2F7"; c.fill(); c.strokeStyle = "#3C9CC4"; c.lineWidth = 2.6; c.stroke(); c.restore(); }
  c.restore();
  if (p.vein > 0.02) { c.save(); c.globalAlpha *= p.vein; c.translate(74, -66); { const z = 1 + 0.08 * Math.sin(t * 9); c.scale(z, z); } for (const [w, col] of [[11, INK], [6, "#FF4338"]] as [number, string][]) { c.strokeStyle = col; c.lineWidth = w; for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(5, 17); c.quadraticCurveTo(5, 5, 17, 5); c.stroke(); } } c.restore(); }
  c.restore();
  // ---- the scarf, over the neck: its end trails behind him
  { const y = 73 + p.hy * 0.5; c.save(); c.translate(p.hx * 0.5, y); c.save(); c.translate(-26, 5); c.rotate(0.32 - p.tail * 0.9); c.beginPath(); c.moveTo(-9, 0); c.quadraticCurveTo(-13 + p.tail * -8, 18, -11 + p.tail * -14, 36); c.lineTo(9 + p.tail * -14, 38); c.quadraticCurveTo(9 + p.tail * -6, 18, 9, 0); c.closePath(); c.strokeStyle = INK; c.lineWidth = LINE * 2; c.stroke(); c.fillStyle = TEAL2; c.fill(); c.restore();
    c.beginPath(); c.moveTo(-40, -4); c.quadraticCurveTo(0, 13, 40, -4); c.strokeStyle = INK; c.lineWidth = 17 + LINE * 2; c.stroke(); c.strokeStyle = TEAL; c.lineWidth = 17; c.stroke(); c.restore(); }
  if (p.prop === "map" || p.prop === "bag") prop(c, p, t);
  if (inFront(p.l)) limb(c, p.l, p.lh, -1);
  if (inFront(p.r) || p.prop !== "none") right();
  c.restore();
}
