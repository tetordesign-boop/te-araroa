// Claude, the little one who travels in Ewan's backpack and answers him: a doodle, drawn with a marker over the picture.
// A big round head, two big eyes under heavy lids, a docker's beanie, an oversized hoodie, big shoes. Only just a robot: a small
// antenna, two round ears. The trail's orange marker is on his chest and on the label of his beanie.
// Every pose is a function of time alone, so a frame can be drawn on its own (preview, scrub and export are the same).
// Drawn in units: (0, 0) is his middle, the boots stand at y = FLOOR, the head is about 220 wide.

import { archivo, setFace as face } from "./faces";
import { drawFigurine } from "./figurine";

type Ctx = CanvasRenderingContext2D;
type V2 = [number, number];

export const FLOOR = 158;
/** the head: its middle and its half sizes */
const HY = -9, RX = 96, RY = 80;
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
  /** the whole of him turned towards where he goes, rad (the figurine only) */
  turn?: number;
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
  fl: [-25, 0, 0], fr: [25, 0, 0], prop: "none", ant: 0, tail: 0, hx: 0, hy: 0, hs: 1, lie: 0, turn: 0, sweat: 0, vein: 0,
};

// ------------------------------------------------------------------ what he can do
export const ACTS = [
  "idle", "wave", "talk", "point", "up", "down", "shrug", "palm", "laugh", "think", "judge", "shock", "proud", "dead", "sleep", "dance",
  "love", "cry", "angry", "nose", "salute", "thumb", "load", "scared", "run", "sit", "read", "drink", "eat", "cheer", "whisper", "dizzy", "bow", "sing", "flex", "sign", "flag", "serve", "sly", "hoard", "hang",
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
    case "nose": return { l: [-92, 76, -0.8], lh: "open", r: [15, 42, -0.5], rh: "hold", prop: "peg", lid: 0.35, tilt: -0.2, mc: -0.5, mw: 0.15, yaw: -0.12, nod: -0.1, brow: 1, browTilt: -0.25, browY: 0.1, sweat: 0.6 };
    case "salute": return { r: [92, -16, -0.85], rh: "open", mc: 0.5, mw: 0.16, nod: 0.03, sy: 1.02, brow: 1, browY: 0.04 };
    case "thumb": return { r: [70 + 26 * k, 90 - 24 * k, 0.1], rh: "thumb", eye: t > 0.3 && t < 1.7 ? "happy" : "open", mc: 1, mw: 0.23, nod: 0.09 * k, yaw: 0.08 };
    case "load": return { eye: "load", mw: 0.1, mc: 0, nod: 0.05 * s(t * 1.8) };
    case "scared": return { x: 1.4 * s(t * 26), l: [-34, 66, 0.5], r: [34, 66, -0.5], lh: "fist", rh: "fist", eye: "wide", mw: 0.17, mc: -0.35, mo: 0.2, brow: 1, browTilt: -0.45, browY: 0.16, sweat: 1, sy: 0.96, sx: 1.03, blush: 0.2 };
    case "run": { const p = t * 12.5, st = Math.sin(p), ct = Math.cos(p); return { y: -7 - 7 * Math.cos(2 * p + 0.6), rot: 0.09 * dir, turn: 0.85 * dir, nod: 0.03 * Math.sin(2 * p), yaw: 0.42 * dir, fl: [-10 + 30 * st * dir, Math.max(0, 24 * ct), 0.45 * st * dir], fr: [10 - 30 * st * dir, Math.max(0, -24 * ct), -0.45 * st * dir], l: [-58 - 16 * st, 96 + 10 * ct, -1.5], r: [58 - 16 * st, 96 - 10 * ct, 1.5], lh: "fist", rh: "fist", mc: 0.9, mo: 0.35 }; }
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
    // both mittens on a bar over his head, his boots in the air
    case "hang": { const w = s(t * 3.1); return { l: [-88, -96, 0.1], r: [88, -96, -0.1], lh: "fist", rh: "fist", fl: [-24, 6 + 5 * w, 0.22 * w], fr: [24, 8 - 5 * w, 0.22 * w + 0.1], nod: 0.05 * s(t * 1.9), mc: 0.9, mw: 0.22, brow: 1, browY: 0.08, blush: 0.8 }; }
    default: return { nod: 0.035 * s(t * 1.3), rot: 0.012 * s(t * 1.3 + 0.8), yaw: 0.08 * s(t * 0.7) };
  }
}

const NUM: (keyof Pose)[] = ["x", "y", "rot", "sx", "sy", "yaw", "pitch", "nod", "lx", "ly", "lid", "tilt", "cheek", "brow", "browY", "browTilt", "browSkew", "mw", "mc", "mo", "mx", "blush", "lie", "turn", "sweat", "vein"];
const TRI = ["l", "r", "fl", "fr"] as const;

/** from one act to the next: the body goes first, the head follows, the hands last and a touch too far, then settle */
const LINK = 0.5;
function blend(a: Pose, b: Pose, t: number): Pose {
  const kb = spring(t, 13, 0.8), kh = spring(t - 0.03, 12, 0.72), ka = spring(t - 0.02, 13, 0.64), kf = smooth(t / 0.22);
  const o = { ...(t < 0.11 ? a : b) } as Pose, w = o as unknown as Record<string, number>;
  for (const n of NUM) { const k = n === "nod" || n === "yaw" || n === "pitch" ? kh : n === "x" || n === "y" || n === "rot" || n === "sx" || n === "sy" || n === "lie" || n === "turn" ? kb : kf; w[n] = lerp(a[n] as number, b[n] as number, k); }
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
// By hand, with a marker: no gradient, no gloss, no perfect curve. Each line is a ribbon whose width breathes like a
// pen's pressure, that trembles a little, overshoots where it closes, and is redrawn seven times a second (it "boils",
// like a drawn cartoon) while the movement itself stays smooth. The colours are flat and laid slightly beside the line.
const INK = "#1F1712", PAPER = "#FFF9EC", ORANGE = "#FF7A29";
/** his colours (Ewan's choice, 29 Dec): electric violet, a black beanie, a black hoodie; `seam`: the lines that show on black */
const K = { skin: "#7B5BE0", cheek: "#FFB3C9", hat: "#25272D", rib: "#626975", hood: "#2D3037", seam: "#7C8493", trousers: "#565D6B" };
/** the drawing being shown (three of them take turns) and the line's own number */
let BOIL = 0, NTH = 0;
/** the first pass: every line wider and the colour of paper, so he reads on a night sky as on a white one */
let EDGE = false;
type Pts = V2[];

const ell = (x: number, y: number, rx: number, ry: number, a0 = 0, a1 = Math.PI * 2, rot = 0, n = 40): Pts => [...Array(n + 1)].map((_, i) => { const a = a0 + ((a1 - a0) * i) / n, px = Math.cos(a) * rx, py = Math.sin(a) * ry; return [x + px * Math.cos(rot) - py * Math.sin(rot), y + px * Math.sin(rot) + py * Math.cos(rot)]; });
const bez = (a: V2, b: V2, d: V2, e: V2, n = 18): Pts => [...Array(n + 1)].map((_, i) => { const t = i / n, u = 1 - t; return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * d[0] + t * t * t * e[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * d[1] + t * t * t * e[1]]; });
/** points every ~5 units, with the length run so far */
function even(p: Pts): [number, number, number][] {
  const out: [number, number, number][] = [[p[0][0], p[0][1], 0]]; let s = 0, left = 5;
  for (let i = 1; i < p.length; i++) {
    let [x, y] = p[i - 1]; const [x1, y1] = p[i]; let d = Math.hypot(x1 - x, y1 - y);
    while (d >= left) { const k = left / d; x += (x1 - x) * k; y += (y1 - y) * k; d -= left; s += left; out.push([x, y, s]); left = 5; }
    left -= d; s += d; if (i === p.length - 1 && d > 0.8) out.push([x1, y1, s]);
  }
  return out;
}
/** one stroke of the marker */
function ink(c: Ctx, pts: Pts, w = 6.5, o: { close?: boolean; col?: string; shake?: number; taper?: number } = {}) {
  if (EDGE) { w += 7; o = { ...o, col: PAPER, taper: 0 }; }
  const id = ++NTH * 13.7 + BOIL * 41.3, A = EDGE ? 0.5 : (o.shake ?? 1) * 1.15; let p = even(pts); if (p.length < 2) return;
  if (o.close) { // (a hand never closes a loop quite where it started)
    const k = 3 + Math.floor(hash(NTH) * 3), j = Math.floor(hash(NTH, 2) * p.length); p = [...p.slice(j), ...p.slice(1, j + 1)]; let s = 0; p = p.map((q, i) => { if (i) s += Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]); return [q[0], q[1], s]; }); const L = p[p.length - 1][2]; for (let i = 1; i <= k && i < p.length; i++) p.push([p[i][0] + i * 0.35, p[i][1] - i * 0.3, L + i * 5]);
  }
  const L = p[p.length - 1][2], a: V2[] = [], b: V2[] = [], tp = Math.min(o.taper ?? 14, L * 0.45);
  for (let i = 0; i < p.length; i++) {
    const q = p[Math.max(0, i - 1)], r = p[Math.min(p.length - 1, i + 1)], dx = r[0] - q[0], dy = r[1] - q[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, s = p[i][2];
    const n = (Math.sin(s * 0.047 + id) * 0.62 + Math.sin(s * 0.113 + id * 1.7) * 0.38) * A, e = Math.min(1, 0.45 + 0.55 * Math.min(s, L - s) / Math.max(1, tp) + (EDGE ? 1 : 0)), h = (w / 2) * e * (0.86 + 0.2 * Math.sin(s * 0.036 + id * 0.6) + 0.06 * Math.sin(s * 0.21 + id));
    a.push([p[i][0] + nx * (n + h), p[i][1] + ny * (n + h)]); b.push([p[i][0] + nx * (n - h), p[i][1] + ny * (n - h)]);
  }
  c.fillStyle = o.col ?? INK; c.beginPath(); a.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); for (let i = b.length - 1; i >= 0; i--) c.lineTo(b[i][0], b[i][1]); c.closePath(); c.fill();
  const z0 = p[0], z1 = p[p.length - 1], r = (w / 2) * 0.45; c.beginPath(); c.arc(z0[0], z0[1], r, 0, 7); c.fill(); c.beginPath(); c.arc(z1[0], z1[1], r, 0, 7); c.fill();
}
/** flat colour, laid a little beside the line */
function flat(c: Ctx, pts: Pts, col: string, dx = 0, dy = 0) { if (EDGE) return; c.fillStyle = col; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x + dx, y + dy) : c.moveTo(x + dx, y + dy))); c.closePath(); c.fill(); }
/** a drawn thing: its colour, then its line */
function thing(c: Ctx, pts: Pts, col: string, w = 6) { flat(c, pts, col); ink(c, pts, w, { close: true }); }

function headPts(): Pts { const n = 2.18; return [...Array(65)].map((_, i) => { const a = (i / 64) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), y = Math.sign(sa) * Math.abs(sa) ** (2 / n), x = Math.sign(ca) * Math.abs(ca) ** (2 / n) * (1 + 0.05 * y); return [x * RX, y * RY] as V2; }); }
const HEAD = headPts();

/** a finger: skin inside its line */
function finger(c: Ctx, p: Pts) { ink(c, p, 15, { taper: 1 }); if (!EDGE) ink(c, p, 6.5, { col: K.skin, taper: 1 }); }

/** an arm: one line, bent where it falls, and a small mitten */
function limb(c: Ctx, h: [number, number, number], shape: Hand, side: number, held?: () => void) {
  const sx = side * 29, sy = 86, a = h[2], wx = h[0] - Math.sin(a) * 9, wy = h[1] + Math.cos(a) * 9, dx = wx - sx, dy = wy - sy, d = Math.hypot(dx, dy) || 1, slack = Math.max(0, 46 - d) * 0.5 + 7;
  const ex = (sx + wx) / 2 + (-dy / d) * slack * side * (dx * side > 0 ? 1 : -1), ey = (sy + wy) / 2 + 5 + Math.abs(dx / d) * slack;
  const sleeve = bez([sx, sy], [lerp(sx, ex, 0.66), lerp(sy, ey, 0.66)], [lerp(wx, ex, 0.66), lerp(wy, ey, 0.66)], [wx, wy]);
  ink(c, sleeve, 25, { taper: 1 }); if (!EDGE) { ink(c, sleeve, 17, { col: K.seam, taper: 1 }); ink(c, sleeve, 13.5, { col: K.hood, taper: 1 }); }
  held?.();
  c.save(); c.translate(h[0], h[1]); c.rotate(a); c.scale(-side, 1);
  if (shape === "point") { finger(c, [[-2, -6], [-3, -27]]); thing(c, ell(0, 0, 11.5, 11), K.skin, 5.5); }
  else if (shape === "thumb") { finger(c, [[1, -8], [2, -24]]); thing(c, ell(0, 1, 12, 11.5), K.skin, 5.5); }
  else if (shape === "open") { thing(c, [...bez([-10, 9], [-15, -6], [-11, -22], [-1, -22]), ...bez([-1, -22], [8, -22], [10, -10], [8, -3]), ...bez([8, -3], [16, -12], [22, -4], [15, 3]), ...bez([15, 3], [10, 9], [6, 11], [-10, 9])], K.skin, 5.5); }
  else thing(c, ell(0, 0, 12, 12.5), K.skin, 5.5);
  c.restore();
}

function prop(c: Ctx, p: Pose, t: number, text = "") {
  const [x, y, a] = p.r;
  c.save(); c.translate(x, y);
  const box = (x0: number, y0: number, w: number, h: number, col: string, lw = 5.5) => thing(c, [[x0, y0], [x0 + w / 2, y0 - 0.8], [x0 + w, y0], [x0 + w + 0.8, y0 + h / 2], [x0 + w, y0 + h], [x0 + w / 2, y0 + h + 0.8], [x0, y0 + h], [x0 - 0.8, y0 + h / 2], [x0, y0]], col, lw);
  switch (p.prop) {
    case "peg": c.translate(-9, -13); c.rotate(-0.25); box(-18, -9, 34, 7, "#F2C27C", 4); box(-18, 2, 34, 7, "#F2C27C", 4); break;
    case "map": case "bag": {
      if (p.prop === "bag") { c.translate(-x, 105 - y); thing(c, [...bez([-13, -30], [-46, -22], [-46, 30], [-30, 33]), ...bez([-30, 33], [-10, 35], [10, 35], [30, 33]), ...bez([30, 33], [46, 30], [46, -22], [13, -30]), [18, -42], [0, -39], [-18, -42], [-13, -30]], "#EBD2A2"); ink(c, [[-14, -30], [14, -30]], 5, { col: ORANGE }); face(c, `700 27px "Caveat", cursive`); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = INK; c.fillText("semoule", 0, 6); break; }
      c.translate(-x, 0); c.rotate(0.015 * Math.sin(t * 2)); c.translate(0, -10); const w = 96, h = 58; thing(c, [[-w / 2, -h / 2], [-w / 4, -h / 2 + 7], [0, -h / 2], [w / 4, -h / 2 + 7], [w / 2, -h / 2], [w / 2, h / 2], [w / 4, h / 2 + 7], [0, h / 2], [-w / 4, h / 2 + 7], [-w / 2, h / 2], [-w / 2, -h / 2]], PAPER);
      for (const k of [-1, 0, 1]) ink(c, [[(k * w) / 4, -h / 2 + (k ? 7 : 0)], [(k * w) / 4, h / 2 + (k ? 7 : 0)]], 2.6); ink(c, bez([-36, 16], [-20, -22], [8, 22], [35, -12]), 5, { col: ORANGE }); break;
    }
    case "beer": c.rotate(a); c.translate(-2, -18); ink(c, ell(16, 2, 9, 10, -1.4, 1.4), 5.5); box(-13, -15, 26, 34, "#FFC043"); thing(c, [...ell(-7, -17, 8, 7, 2.4, 5), ...ell(1, -21, 9, 8, 3.6, 5.6), ...ell(9, -16, 7, 7, 4.4, 7.4), [-13, -13]], "#FFFFFF", 5); break;
    case "spoon": c.rotate(a); ink(c, [[0, 6], [0.5, -30]], 6, { taper: 2 }); thing(c, ell(0, -40, 9, 12), "#F0C35A", 5); break;
    case "mic": c.rotate(a); box(-5, -11, 10, 28, "#5A6480", 5); thing(c, ell(0, -20, 12, 12), "#DDE4F0", 5); break;
    case "flag": { c.rotate(a * 0.3); ink(c, [[0, 18], [0, -70]], 6.5, { taper: 2 }); const top: Pts = [...Array(9)].map((_, i) => [2 + i * 6.4, -70 + 4 * Math.sin(i * 0.8 - t * 6)]), low: Pts = [...Array(9)].map((_, i) => [2 + (8 - i) * 6.4, -40 + 4 * Math.sin((8 - i) * 0.8 - t * 6)]); thing(c, [...top, ...low, top[0]], ORANGE); break; }
    case "sign": { c.rotate(a * 0.4 + 0.02 * Math.sin(t * 2.4)); ink(c, [[0, 22], [0, -46]], 8, { taper: 2 }); const [f, e] = text.split("|"); face(c, `900 32px ${archivo(100)}`); const w = Math.max(90, c.measureText(f ?? "").width + 30); c.translate(w * 0.18, 0); box(-w / 2, -112, w, 70, PAPER, 6.5); face(c, `900 32px ${archivo(100)}`); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = INK; c.fillText(f ?? "", 0, e ? -87 : -77); if (e) { face(c, `800 18px ${archivo(100)}`); c.fillStyle = "#C2480A"; c.fillText(e, 0, -58); } break; }
    default: break;
  }
  c.restore();
}

/** how far his eyes are from the middle of his face */
const EU = 22;
function eyes(c: Ctx, X: (u: number) => number, y0: number, p: Pose, t: number) {
  for (const s of [-1, 1]) {
    const x = X(s * EU) + p.lx * 3, y = y0 + p.ly * 2, k = clamp(1 - Math.max(0, s * p.yaw) * 0.55, 0.45, 1);
    c.save(); c.translate(x, y); c.scale(k, 1);
    if (p.eye === "open" || p.eye === "tear" || p.eye === "wide") {
      // two big eyes side by side under heavy lids: he's seen it all. Raised brows open them, a shock opens them wide
      const wide = p.eye === "wide", shut = wide ? clamp(p.lid) : clamp(Math.max(0, 0.3 - p.brow * Math.max(0, p.browY) * 1.7) + clamp(p.lid) * 0.72);
      if (shut > 0.9) { ink(c, bez([-17, 1], [-8, 8], [8, 8], [17, 1]), 6); c.restore(); continue; }
      const o = ell(0, 0, 18.5, wide ? 23 : 21), cut = lerp(-22, 20, shut), sl = p.tilt * 13 * -s, tear = p.eye === "tear";
      flat(c, o, "#FFFFFF"); c.save(); c.beginPath(); o.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath(); c.clip();
      flat(c, wide ? ell(p.lx * 5, p.ly * 5, 5, 5.6, 0, 7, 0, 18) : ell(-s * 3 + p.lx * 6, 4 + p.ly * 9, 7.4, 9, 0, 7, 0, 20), INK);
      if (tear) { flat(c, ell(0, 21 + 1.5 * Math.sin(t * 9 + s), 24, 11, 0, 7, 0, 20), "#9BE2F7"); ink(c, bez([-19, 11], [-8, 8], [8, 8], [19, 11]), 3); }
      if (shut > 0.02 || Math.abs(p.tilt) > 0.05) { flat(c, [[-30, -40], [30, -40], [30, cut + sl], [-30, cut - sl]], K.skin); ink(c, [[-30, cut - sl], [30, cut + sl]], 5.5); }
      c.restore(); ink(c, o, 5.5, { close: true });
      if (tear) { const f = (t * 0.95 + (s > 0 ? 0.45 : 0)) % 1; c.save(); c.translate(s * 10, 24 + f * 30); c.globalAlpha *= clamp((1 - f) * 3); thing(c, [...bez([0, -10], [8, 2], [6, 8], [0, 8]), ...bez([0, 8], [-6, 8], [-8, 2], [0, -10])], "#8FDDF5", 3.4); c.restore(); }
      c.restore(); continue;
    }
    c.scale(1.22, 1.22);
    switch (p.eye) {
      case "happy": ink(c, bez([-12, 5], [-6, -11], [6, -11], [12, 5]), 6); break;
      case "closed": ink(c, bez([-12, -2], [-6, 7], [6, 7], [12, -2]), 6); break;
      case "x": ink(c, [[-9, -9], [9, 9]], 6); ink(c, [[9, -9], [-9, 9]], 6); break;
      case "heart": { const q = 1 + 0.1 * Math.sin(t * 6); c.scale(q, q); thing(c, [...bez([0, 14], [-22, -1], [-13, -17], [0, -6]), ...bez([0, -6], [13, -17], [22, -1], [0, 14])], "#FF5E4D", 4.6); break; }
      case "star": thing(c, [...Array(11)].map((_, i) => { const r = i % 2 ? 7 : 16, q = (i * Math.PI) / 5 - Math.PI / 2; return [Math.cos(q) * r, Math.sin(q) * r] as V2; }), "#FFC23D", 4.4); break;
      case "load": for (let i = 0; i < 3; i++) { c.globalAlpha = 0.3 + 0.7 * Math.max(0, Math.sin(t * 5 - i * 0.9)); flat(c, ell(-9 + i * 9, 0, 3, 3, 0, 7, 0, 10), INK); } break;
      case "dizzy": { c.rotate(t * 4 * s); ink(c, [...Array(30)].map((_, i) => { const q = i * 0.45, r = 1 + i * 0.45; return [Math.cos(q) * r, Math.sin(q) * r] as V2; }), 4); break; }
      case "money": face(c, `700 46px "Caveat", cursive`); c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = INK; c.fillText("$", 0, 1); break;
    }
    c.restore();
  }
  if (p.brow > 0.05) for (const s of [-1, 1]) {
    const x = X(s * (EU + 1)) + p.lx * 3, y = y0 - 28 - p.browY * 40 - (s > 0 ? p.browSkew : -p.browSkew * 0.4) * 46, a = -p.browTilt * 0.8 * s;
    c.save(); c.globalAlpha *= clamp(p.brow); c.translate(x, y); c.rotate(a); ink(c, bez([-10, 2], [-4, -2], [4, -2], [10, 2]), 5); c.restore();
  }
}
function mouth(c: Ctx, X: (u: number) => number, y0: number, p: Pose) {
  const w = p.mw * 74, cv = p.mc * w * 0.5, o = p.mo * 25; c.save(); c.translate(X(p.mx * 60) + p.lx * 2, y0);
  if (o < 3) ink(c, bez([-w * 0.6, -cv * 0.4], [-w * 0.2, cv * 0.95], [w * 0.2, cv * 0.95], [w * 0.6, -cv * 0.4]), 5.2);
  else if (p.mc > 0.45) { const q = w * (0.5 + 0.18 * p.mc); thing(c, [...bez([-q, -4], [-q * 0.4, -1], [q * 0.4, -1], [q, -4], 8), ...bez([q, -4], [q * 0.9, o * 0.9], [-q * 0.9, o * 0.9], [-q, -4], 16)], "#A63A2C", 5); }
  else thing(c, ell(0, 1, w * 0.4, Math.max(3.4, o * 0.46), 0, Math.PI * 2, 0, 20), "#A63A2C", 4.6);
  c.restore();
}

export interface Look { sign?: string; bust?: boolean; shadow?: number }
/** Him, standing at (0, FLOOR): the figurine (Ewan's choice, 29 Dec), or this drawing where there is no 3D. */
export function drawBot(c: Ctx, p: Pose, t: number, look: Look = {}) {
  if (!drawFigurine(c, p, t, look)) drawMarker(c, p, t, look);
}
export function drawMarker(c: Ctx, p: Pose, t: number, look: Look = {}) {
  BOIL = Math.floor(t * 7) % 3;
  for (const edge of [true, false]) { EDGE = edge; NTH = 0; figure(c, p, t, look); }
}
function figure(c: Ctx, p: Pose, t: number, look: Look) {
  c.save(); c.lineCap = c.lineJoin = "round";
  if (p.lie) { const k = clamp(Math.abs(p.lie) / 1.5); c.translate(Math.sign(p.lie) * -40 * k, FLOOR - 92 * k); c.rotate(p.lie); c.translate(0, -FLOOR); }
  c.translate(p.x, 0);
  if (!look.bust) for (const s of [-1, 1]) {
    const f = s < 0 ? p.fl : p.fr, hx = s * 17 - p.rot * 40, hy = 130 + p.y, ax = f[0] * 0.92 - Math.sin(f[2]) * -8, ay = FLOOR - f[1] - 15;
    // baggy trousers, big shoes
    ink(c, [[hx, hy], [ax, ay]], 30, { taper: 1 }); if (!EDGE) ink(c, [[hx, hy], [ax, ay]], 19, { col: K.trousers, taper: 1 });
    c.save(); c.translate(f[0] * 0.92, FLOOR - f[1]); c.rotate(f[2]); c.scale(s, 1);
    thing(c, [...bez([-16, -5], [-19, -20], [-6, -24], [4, -20]), ...bez([4, -20], [14, -17], [26, -15], [26, -5]), [-16, -5]], PAPER, 5.2); thing(c, [...bez([-17, -6], [-19, 1], [-17, 2], [-12, 2]), ...bez([-12, 2], [0, 2.5], [14, 2.5], [22, 2]), ...bez([22, 2], [29, 1], [28, -4], [26, -6]), [-17, -6]], ORANGE, 4.6); c.restore();
  }
  c.translate(0, p.y + 140); c.rotate(p.rot); c.scale(p.sx, p.sy); c.translate(0, -140);
  // an oversized hoodie: its hood folded behind the neck, a pocket, two strings, the trail's marker on the chest
  thing(c, [...bez([-27, 62], [-41, 84], [-50, 112], [-42, 133]), ...bez([-42, 133], [-26, 141], [26, 141], [42, 133]), ...bez([42, 133], [50, 112], [41, 84], [27, 62])], K.hood, 6.5);
  { const u = p.yaw * 10; if (!EDGE) { ink(c, bez([-37, 125], [-20, 131], [20, 131], [37, 125]), 3.2, { col: K.seam }); ink(c, [...bez([u - 25, 129], [u - 22, 116], [u - 17, 110], [u - 13, 108], 8), ...bez([u - 13, 108], [u - 4, 107], [u + 4, 107], [u + 13, 108], 6), ...bez([u + 13, 108], [u + 17, 110], [u + 22, 116], [u + 25, 129], 8)], 3.6, { col: K.seam }); } flat(c, [[u, 87], [u + 8, 101], [u - 8, 101]], ORANGE, 1, 1); }
  const right = () => limb(c, p.r, p.rh, 1, p.prop !== "none" && p.prop !== "map" && p.prop !== "bag" ? () => prop(c, p, t, look.sign) : undefined), front = (h: [number, number, number]) => h[1] < 92 || Math.abs(h[0]) < 34;
  if (!front(p.l)) limb(c, p.l, p.lh, -1);
  if (!front(p.r) && p.prop === "none") right();
  thing(c, [...bez([-46, 66], [-40, 88], [40, 88], [46, 66]), ...bez([46, 66], [30, 56], [-30, 56], [-46, 66])], K.hood, 6);
  if (!EDGE) for (const s of [-1, 1]) { const x = s * 13 + p.yaw * 8, w = p.tail * 5; ink(c, bez([x, 80], [x + w * 0.3, 88], [x + w * 0.7, 94], [x + w + s, 101]), 3.8, { col: PAPER }); }
  // ---- the head
  c.save(); c.translate(p.hx, NECK + p.hy); c.rotate(p.nod); c.scale(2 - p.hs, p.hs); c.translate(0, HY - NECK);
  { const ax = 5 + p.yaw * -14, ay = -RY - 21, L = 23, a = p.ant, tx = ax + Math.sin(a) * L, ty = ay - Math.cos(a) * L; ink(c, bez([ax, ay], [ax, ay - L * 0.45], [tx - Math.sin(a) * 8, ty + 8], [tx, ty]), 6, { taper: 2 }); thing(c, ell(tx, ty - 6, 8.5, 8.5), "#FFC23D", 5); }
  for (const s of [-1, 1]) { const x = s * (RX - 1) - p.yaw * 10; thing(c, ell(x, 14, 10 - s * p.yaw * 5, 15), K.skin, 5.5); }
  flat(c, HEAD, K.skin); ink(c, HEAD, 7, { close: true });
  // a docker's beanie: short, worn high, a thick cuff with a woven label, the crown a little slouched
  { const lift = -p.pitch * 34, mid = p.yaw * 0.4, low = (x: number) => -20 - 26 * Math.cos(clamp((x / RX - mid) * 1.25, -1.8, 1.8)) + lift, W = 91, H = 27, xs = [...Array(23)].map((_, i) => -W + (2 * W * i) / 22);
    const L: V2 = [-W + 9, low(-W + 9) - H + 4], R: V2 = [W - 9, low(W - 9) - H + 4], sl = 7 - p.yaw * 12 + p.ant * -8;
    thing(c, [...bez(L, [-W + 8, -96 + lift * 0.4], [-52 + sl, -110 + lift * 0.3], [2 + sl, -109 + lift * 0.3]), ...bez([2 + sl, -109 + lift * 0.3], [50 + sl, -109 + lift * 0.3], [W - 4, -92 + lift * 0.4], R), ...xs.slice().reverse().map((x) => [x * 0.92, low(x) - H + 5] as V2)], K.hat, 6.5);
    if (!EDGE) { ink(c, bez([-34 + sl, -101 + lift * 0.3], [-20 + sl, -94 + lift * 0.3], [2 + sl, -94 + lift * 0.3], [18 + sl, -99 + lift * 0.3]), 3.6, { col: K.rib }); ink(c, bez([44 + sl, -96 + lift * 0.3], [52 + sl, -86 + lift * 0.3], [56 + sl, -80 + lift * 0.3], [56 + sl, -72 + lift * 0.4]), 3.4, { col: K.rib }); }
    thing(c, [...xs.map((x) => [x, low(x)] as V2), ...bez([W, low(W)], [W + 6, low(W) - 6], [W + 5, low(W) - H + 4], [W - 3, low(W) - H], 8), ...xs.slice().reverse().map((x) => [x * 0.97, low(x) - H] as V2), ...bez([-W + 3, low(-W) - H], [-W - 5, low(-W) - H + 4], [-W - 6, low(-W) - 6], [-W, low(-W)], 8)], K.hat, 6.5);
    if (!EDGE) { for (let i = -6; i <= 6; i++) { const x = i * 14 + p.yaw * 16; if (Math.abs(x) > W - 8) continue; ink(c, [[x * 0.985, low(x) - H + 6], [x, low(x) - 6]], 3, { col: K.rib }); }
      const lx = 37 + p.yaw * 22; c.save(); c.translate(lx, low(lx) - H / 2); c.rotate(0.13); thing(c, [[-14, -9], [0, -9.4], [14, -9], [14.4, 0], [14, 9], [0, 9.4], [-14, 9], [-14.4, 0], [-14, -9]], ORANGE, 4); flat(c, [[0, -5], [5.5, 4], [-5.5, 4]], PAPER); c.restore(); }
  }
  if (!EDGE) {
  const X = (u: number) => u * (1 - 0.12 * Math.abs(p.yaw)) + p.yaw * 48, fy = 6 - p.pitch * 34;
  for (const s of [-1, 1]) { const x = X(s * 63), o = clamp(0.35 + 0.65 * p.blush); if (Math.abs(x) > RX * 0.92) continue; c.save(); c.globalAlpha *= o; for (const q of [-5, 2, 9]) ink(c, [[x + q + 3, fy + 15], [x + q - 3, fy + 25]], 3.8, { col: K.cheek }); c.restore(); }
  eyes(c, X, fy, p, t); mouth(c, X, fy + 37, p);
  if (p.sweat > 0.02) { const f = (t * 0.55) % 1; c.save(); c.globalAlpha *= p.sweat * clamp((1 - f) * 4); c.translate(76, -8 + f * 26); thing(c, [...bez([0, -11], [9, 2], [7, 9], [0, 9]), ...bez([0, 9], [-7, 9], [-9, 2], [0, -11])], "#9BE2F7", 3.6); c.restore(); }
  if (p.vein > 0.02) { c.save(); c.globalAlpha *= p.vein; c.translate(94, -84); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); ink(c, bez([4, 15], [4, 6], [6, 4], [15, 4]), 5.4, { col: "#E8402F" }); } c.restore(); }
  }
  c.restore();
  if (p.prop === "map" || p.prop === "bag") prop(c, p, t);
  if (front(p.l)) limb(c, p.l, p.lh, -1);
  if (front(p.r) || p.prop !== "none") right();
  c.restore();
}
