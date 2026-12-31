// The whole app works on plain JSON-able objects: a project is saved as is in the phone's database, and what Claude
// sends back is read into the same shapes.

/** What the app measured in the video, sampled every `step` seconds. */
export interface Analysis {
  step: number;
  /** how much the picture changes from one sample to the next, 0..1 (the cuts stand out) */
  motion: number[];
}

/** The video Ewan cut in CapCut, copied on the phone. */
export interface Rush {
  id: string;
  name: string;
  /** key of the file in the phone's database */
  fileKey: string;
  size: number;
  /** last-modified time of the file, ms */
  shotAt: number;
  duration: number;
  /** display size, rotation already applied */
  width: number;
  height: number;
  hasAudio: boolean;
  /** small JPEG data URLs, evenly spread */
  thumbs: string[];
  analysis?: Analysis;
}

/** A piece of the timeline: a stretch of the video, or a pause on one of its pictures. */
export interface Segment {
  id: string;
  rushId: string;
  /** in / out points in the video, s */
  in: number;
  out: number;
  /** a pause: the picture at `in` stays this long, s (the video's own sound waits) */
  hold?: number;
}

export type TextKind = "hook" | "caption" | "label" | "end";
export type TextAnim = "none" | "pop" | "rise" | "type" | "words" | "punch" | "build" | "slide" | "tube" | "fade";

export interface TextLayer {
  id: string;
  kind: TextKind;
  text: string;
  /** on the final timeline, s */
  start: number;
  end: number;
  /** centre of the text block, 0..1 of the 9:16 frame */
  x: number;
  y: number;
  /** text size as a fraction of the frame width (0.06 = 6 %) */
  size: number;
  anim: TextAnim;
  /** a subtitle's English, under the French (finish mode, see Edit.show.lang) */
  en?: string;
}

/**
 * Motion design over a finished video (a project in "finish" mode), in the site's look (render/motion.ts). Sizes and
 * positions scale with the frame's short side, so the same layer suits a vertical or a horizontal video.
 *  - chip: a glass pill with a beating dot, a place ("PICTON") and maybe a line under it
 *  - count: a number counting up from `from` to `to`, with its unit in `text` ("km", "m D+"), titles' face
 *  - map: the South Island drawn like the logo, the trail lit up to km `to` (from km `from`), a dot at its head;
 *    full: over the whole frame on the night background (opens and closes like an old screen), else a small inset
 *  - profile: the trail's elevation, drawn up to km `to`
 *  - link: "LIEN EN DESCRIPTION" (or `text`) with an arrow going down
 *  - pulse: rings of light at a point, to show something in the picture
 *  - card: the end card (the island, the whole trail, `text` as title, `sub` the site's address), and the screen
 *    switching off in its last 0.6 s
 *  - tube: a flash of the old screen (a bright line opening the frame), between two parts
 */
export type MotionKind = "chip" | "count" | "map" | "profile" | "link" | "pulse" | "card" | "tube"
  // the second generation (render/motion2.ts)
  | "title" | "stat" | "place" | "route" | "sticker" | "impact" | "cta"
  // the third generation, scenes (render/motion3.ts)
  | "day" | "pour" | "night" | "list" | "tape" | "wall" | "relief" | "loupe" | "fuse" | "nap" | "reboot" | "errors" | "beats" | "player" | "gauge" | "flap" | "range" | "drops" | "finder" | "badge" | "flies" | "cloche"
  // Claude, the little chibi (render/claude.ts), and his full-screen explanations (render/motion4.ts)
  | "bot" | "brief" | "tally" | "fiche" | "freeze"
  // the documentary cut: the picture itself remade (render/doc.ts)
  | "doc"
  // a till receipt, the end card, hearts to lose (render/motion5.ts)
  | "ticket" | "outro" | "coeurs"
  // motions that hold on to the picture, and small 3D (render/motion6.ts, toy3d.ts)
  | "camper" | "feux" | "batons" | "plante" | "balise" | "pipette" | "bazar" | "replay" | "sandfly"
  // day 7: an x-ray, swing bridges, vertigo, Eiffel towers, a fight, tomorrow's plan (render/motion7.ts)
  | "scan" | "radio" | "passerelle" | "ponts" | "vertige" | "eiffel" | "combat" | "plan"
  | "palettes" | "compteur" | "biome" | "carnet" | "boussole" | "recharge" | "choix" | "equilibre" | "grandit" | "guirlande" | "etoiles"
  | "redresse" | "colis" | "ami" | "planche" | "emballe" | "barre" | "fleurs" | "regards" | "metre" | "griffes" | "museau"
  | "grains" | "sommeil" | "ferry" | "aura" | "paupieres" | "egaliseur" | "arrivee" | "sacs" | "avis";

/** A word behind him (or in front), as wide as `fit` of the frame, its foot at `y`. With `to`, a number counting up. */
export interface DocWord { s: string; t: number; y: number; x?: number; fit?: number; high?: number; tall?: number; until?: number; front?: boolean; tone?: "ink" | "light" | "tint"; from?: number; to?: number; len?: number }
/** A shot of the documentary cut. "poster": him cut out on a wall of colour; "duo": his picture in two tones; "object": a
 * thing in 3D on a studio floor. Times on the timeline, s. */
export interface DocShot {
  t: number; end: number; look: "poster" | "duo" | "object"; tint?: string; dark?: boolean; words?: DocWord[];
  object?: "island" | "peaks"; marks?: number[];
  /** him: in his own colours (duo), in two tones (poster), moved, bigger; cut false: not cut out */
  color?: boolean; mono?: boolean; x?: number; y?: number; scale?: number; lift?: number; cut?: boolean;
  /** the wall turns black from behind him at this moment */
  iris?: number; push?: number; drift?: number;
  out?: "whip" | "shatter"; outLen?: number; /** where the wall is hit, 0..1 */ at?: number[];
  en?: string; enY?: number;
}
/** Where he is in the picture: a small black and white film next to the pack, from `at` of the video (its own time). */
export interface Matte { file: string; at: number; key?: string }

/** A pin (or, tone "water", a name written on the water) on the relief model (motion3.ts). */
export interface MotionPin {
  /** [lng, lat] */
  at: number[];
  /** "français|english" */
  text: string;
  tone?: "marker" | "glacier" | "water";
  /** when it pops, s from the scene's start */
  t?: number;
  /** its stick's height */
  h?: number;
  /** its name's side: -1 left, 0 above, 1 right */
  side?: number;
  /** a water name's angle, rad */
  rot?: number;
}
/** What Claude, the little chibi, says (render/claude.ts). */
export interface BotLine {
  /** s from his layer's start; end: when the bubble goes (default: the next line, or just before he leaves) */
  t: number;
  end?: number;
  fr: string;
  en?: string;
  /** words set in his colour, separated by spaces */
  hot?: string;
  /** his name in big letters over the line: he introduces himself */
  name?: boolean;
  /** the words on his tag (his name otherwise) */
  tag?: string;
  /** written over his head, not beside him */
  over?: boolean;
  /** 1 = his usual pace */
  speed?: number;
  /** the bubble's widest line, units of 1080 */
  w?: number;
}
export type BotWay = "left" | "right" | "bottom" | "fall" | "pop" | "peek" | "zip" | "sac";
export interface MotionLayer {
  id: string;
  kind: MotionKind;
  /** on the timeline, s */
  start: number;
  end: number;
  /** centre, 0..1 of the frame */
  x: number;
  y: number;
  /** 1 = the usual size */
  size: number;
  text?: string;
  sub?: string;
  from?: number;
  to?: number;
  full?: boolean;
  /** the dot's colour: Ewan's orange (marker) or the map's phosphor (glacier) */
  tone?: "marker" | "glacier";
  /** a small drawing (motion2.ts ICONS) */
  icon?: string;
  /** route: the day's line, [lng, lat] from start to end */
  path?: number[][];
  /** route: the elevation along it, m, evenly spaced */
  elev?: number[];
  /** route: the day's distance (km) and climb (m), counted as the line draws */
  km?: number;
  gain?: number;
  /** scenes: their cues on the voice, s from the start */
  marks?: number[];
  /** scenes: their lines ("français|english", …) */
  items?: string[];
  /** scenes: a point of the picture they act on, 0..1 */
  at?: number[];
  /** scenes: numbers (relief: [lng, lat, radius km]; player: the music's bands, frame by frame, 0..100) */
  data?: number[];
  /** where the scenery goes while the camera moves: [x, y, scale, angle] a picture, 30 a second (units of a 1080-wide frame).
   *  Claude on a zip line (enter "zip"): his pulley on the cable, and how he swings. Out of the rucksack (enter "sac"): its top.
   *  Any other of his: the ground he stands on */
  track?: number[];
  /** the edge of who walks in front, picture by picture: [x, y, x, y, …] */
  mask?: number[][];
  /** relief: the coast, rings of [lng, lat] */
  land?: number[][][];
  /** relief: its pins and the names on the water */
  pins?: MotionPin[];
  /** bot: what he does and says, how he comes and goes; x, y are his boots */
  shots?: DocShot[];
  beats?: { t: number; act: string; dir?: number }[];
  lines?: BotLine[];
  enter?: BotWay;
  leave?: BotWay;
  /** bot: peeking, the edge he comes up from (0..1 of the height); no boots; his tilt; his bubble's size */
  edge?: number;
  bust?: boolean;
  tilt?: number;
  bubble?: number;
}

/** The subtitles' language: French, English, or both (the English under the French, smaller). */
export type SubLang = "fr" | "en" | "both";

/** A sound effect: one of the sounds Rushs carries (public/sfx, media/sfx-kit.ts), by name. */
export type SfxKind = string;
export interface SfxCue {
  id: string;
  kind: SfxKind;
  /** on the timeline, s: the moment the sound lands (its sync point; it starts a little before) */
  t: number;
  /** 0..1 */
  gain: number;
  /** playback speed, 1 = as recorded (Claude's little voice goes up and down) */
  rate?: number;
}

/** A word of a subtitle: what is written, when it is said (s on the timeline), and how it is set. */
export interface SubWord {
  s: string;
  t: number;
  /** when it ends (default: the next word) */
  e?: number;
  /** hot: in the trail's orange; big: larger; boom: larger, and it shakes (a swear word, a shout) */
  k?: "hot" | "big" | "boom";
  /** the word takes the shape of what it says (render/mots.ts): it stands alone on its line, big */
  fx?: WordFx;
  /** once said, its strip flies off and becomes a label of the motion design: where (0..1 of the frame), until when, and
   * its English */
  pin?: { x: number; y: number; until: number; en?: string };
}
export type WordFx = "eau" | "monte" | "descend" | "dort" | "casse" | "tombe" | "lourd" | "marche" | "brille" | "froid" | "compte" | "tampon" | "vite" | "cri" | "feu" | "glisse";
/** A subtitle: the French word by word, the English under it (render/subs.ts). */
export interface Sub {
  id: string;
  start: number;
  end: number;
  words: SubWord[];
  en?: string;
  /** centre of the block, 0..1 of the height */
  y?: number;
  /** "pile": its lines stacked, all of the same width, like a poster */
  look?: "pile";
}

/** The music Claude chose, already cut to the video and set under the voice: one file, played from 0. */
export interface Track {
  title: string;
  /** its file, next to the pack (packs/<file>) */
  file: string;
  /** its copy on the phone, once downloaded */
  key?: string;
  song?: Song;
}
/** a real song he bought, over the free music, for TikTok (media/song.ts). Its file is his: it stays on his phone. */
export interface Song {
  title: string;
  /** what to play: from `from` in the song, at `at` and until `end` in the video, with its fades (seconds); a minute at most in all */
  parts: { from: number; at: number; end: number; in?: number; out?: number; /** which of `files` (the first) */ file?: number }[];
  /** how loud, along the video: [time, dB] */
  levels: [number, number][];
  /** how long the whole song is, to tell when he picks another file */
  duration?: number;
  /** several songs in one video: each one's title and length, in the order the parts name them */
  files?: { title: string; duration?: number }[];
  /** the free music and the song together, once he has picked it */
  key?: string;
}

export interface Show { captions: boolean; motion: boolean; sfx: boolean; music?: boolean; /** his own song over the free music (yes unless he says no) */ song?: boolean; lang?: SubLang }

export interface Edit {
  segments: Segment[];
  /** titles and plain subtitles of the first videos (render/ecran.ts) */
  texts: TextLayer[];
  subs?: Sub[];
  motion?: MotionLayer[];
  sfx?: SfxCue[];
  music?: Track;
  /** how loud the video's own sound is, along it: [its own time, dB]. Quiet sentences come up, an engine goes down. */
  voice?: [number, number][];
  mattes?: Matte[];
  show?: Show;
  /** the volumes of the sound effects, of Claude's voice and of the music, 1 = as Claude mixed them (0..1.5) */
  sfxGain?: number;
  botGain?: number;
  musicGain?: number;
  /** what to write when posting it: YouTube's title, the caption, the hashtags (Claude's, he can change them) */
  post?: { title: string; text: string; tags: string[] };
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** the video (one; a list for the projects saved before) */
  rushes: Rush[];
  edit: Edit;
  /** day of the trek it tells */
  day?: number;
  /** "Envoyer à Claude" also takes a small copy of the picture (unless he says no: it weighs) */
  small?: boolean;
  /** a word for Claude: what he should know, joke about, or explain */
  note?: string;
  /** "finish" for every project since December 2026; the older ones (automatic montages) have none and can't be opened */
  mode?: "finish";
}

/** The look of the titles and plain subtitles (render/ecran.ts): the site's. */
export interface Style {
  text: { align: "left" | "center" };
  font: { titleWidth: number; titleWeight: number; textWidth: number; textWeight: number; uppercaseTitles: boolean };
  colors: { text: string; accent: string; highlight: string };
}
