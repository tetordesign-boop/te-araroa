// The whole app works on plain JSON-able objects: a project is saved as is in the phone's database,
// exported as is for Claude ("Envoyer à Claude") and read back the same way ("Importer").

/** What the app measured in a rush, sampled every `step` seconds. All values are 0..1. */
export interface Analysis {
  step: number;
  /** how much the picture changes from one sample to the next */
  motion: number[];
  /** how sharp the picture is (edges) */
  sharp: number[];
  /** mean brightness */
  bright: number[];
  /** loudness of the sound (RMS), one value per step */
  loud: number[];
  /** how much it sounds like someone speaking, one value per vstep (0.1 s); missing on rushs measured before */
  vstep?: number;
  voice?: number[];
}

export interface Rush {
  id: string;
  name: string;
  /** key of the file in the phone's database */
  fileKey: string;
  size: number;
  /** last-modified time of the file (iPhone: when it was shot), ms */
  shotAt: number;
  duration: number;
  /** display size, rotation already applied */
  width: number;
  height: number;
  hasAudio: boolean;
  /** small JPEG data URLs, evenly spread over the rush */
  thumbs: string[];
  analysis?: Analysis;
  /** Ewan's own say on what the rush is for (else the brain decides from the speech it finds) */
  roleSet?: RushRole;
}

/** parole: someone speaks, the sound carries the story; broll: pictures to put over it */
export type RushRole = "parole" | "broll";

/** A piece of what is said, on the montage's sound track (Edit.voice), one after the other. */
export interface VoiceClip {
  id: string;
  rushId: string;
  /** in / out points in the rush, s */
  in: number;
  out: number;
}

export interface Music {
  id: string;
  name: string;
  fileKey: string;
  duration: number;
  /** beats per minute found in the file (or tapped) */
  bpm: number;
  /** time of the first beat, s */
  phase: number;
  /** where in the song the video starts, s */
  start: number;
  /** loudness of the song every 0.5 s (to find the strongest part) */
  energy: number[];
}

export type Transition = "cut" | "flash" | "punch" | "whip";

export interface Segment {
  id: string;
  rushId: string;
  /** in / out points in the rush, s */
  in: number;
  out: number;
  /** slow start → end zoom, 1 = none (1.08 = 8 % closer) */
  zoomFrom: number;
  zoomTo: number;
  /** horizontal centre of the 9:16 crop in the rush picture, 0..1 */
  focusX: number;
  /** how this segment arrives */
  enter: Transition;
  /** the brain's reason, shown to Ewan ("hook: le moment le plus fort") */
  why?: string;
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
  | "day" | "pour" | "night" | "list" | "tape" | "wall" | "relief" | "loupe" | "fuse" | "nap" | "reboot" | "errors" | "beats" | "player" | "gauge" | "flap" | "range" | "drops" | "finder" | "badge" | "flies" | "cloche";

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
  /** relief: the coast, rings of [lng, lat] */
  land?: number[][][];
  /** relief: its pins and the names on the water */
  pins?: MotionPin[];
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
}

export interface Edit {
  segments: Segment[];
  /**
   * The words (derushed speech), back to back: when there are any, they are the sound of the montage and the
   * segments are only its picture (the speaker, or B-roll over the words). Their lengths add up to the segments'.
   */
  voice?: VoiceClip[];
  texts: TextLayer[];
  /** 0..1 */
  clipVolume: number;
  musicVolume: number;
  /** finish mode: the motion design and the sound effects Claude sent back, and which of the three are shown */
  motion?: MotionLayer[];
  sfx?: SfxCue[];
  show?: { captions: boolean; motion: boolean; sfx: boolean; lang?: SubLang };
  /** finish mode: the sound effects' volume, 1 = as Claude mixed them (0..1.5) */
  sfxGain?: number;
}

export type Pace = "calme" | "normal" | "nerveux";

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** wished length of the short, s */
  target: number;
  pace: Pace;
  rushes: Rush[];
  music?: Music;
  edit: Edit;
  /** style version the montage was last built with */
  styleVersion: number;
  /** day of the trek shown in the corner label, if any */
  day?: number;
  /** phrases Ewan took out of the derush, as "rushId@in" (see brain/derush.ts) */
  dropped?: string[];
  /**
   * finish: a video Ewan already edited (in CapCut): it stays exactly as it is, whole, with its own sound, its own
   * colours and its own shape; only subtitles, motion design and sound effects go on it.
   */
  mode?: "finish";
}

/** "Ma patte": the look shared by every video, improved over time. */
export interface Style {
  version: number;
  /**
   * How texts are set. mix: several faces in one phrase, like the shorts Ewan likes — small Poppins for the little
   * words, big heavy Poppins for words in CAPITALS, *a serif italic* in the accent colour with a glow, **a narrow
   * highlight**, ~handwriting~, _underlined_ words, "/" for a new line. classic: one face (Archivo), as in v1.
   */
  text: {
    /** ecran: the site's look (v3), titles like its logo and one plain cinematic subtitle; see render/ecran.ts */
    mode: "ecran" | "mix" | "classic";
    align: "left" | "center";
    /** strength of the glow around coloured words, 0..1 */
    glow: number;
    /** big words fade from the text colour to a warm copper */
    gradient: boolean;
  };
  /** what changed in this version (shown in the history) */
  note: string;
  updatedAt: number;
  font: {
    /** Archivo width axis for big titles (62 = very narrow, 125 = wide) */
    titleWidth: number;
    titleWeight: number;
    textWidth: number;
    textWeight: number;
    uppercaseTitles: boolean;
  };
  colors: {
    text: string;
    /** highlighted word, accents */
    accent: string;
    /** caption background */
    box: string;
    /** **narrow highlight** words */
    highlight: string;
    stroke: string;
  };
  caption: {
    /** none: text with an outline; pill: rounded background; block: tight background per line */
    box: "none" | "pill" | "block";
    y: number;
    size: number;
    anim: TextAnim;
    maxChars: number;
  };
  hook: {
    y: number;
    size: number;
    anim: TextAnim;
    /** how long the hook stays on screen, s */
    hold: number;
  };
  label: {
    /** "Jour {jour} · Te Araroa" ({jour} replaced by the project's day) */
    template: string;
    show: boolean;
  };
  pacing: {
    hookLen: number;
    minCut: number;
    maxCut: number;
    /** cut every n beats when there is music */
    beatsPerCut: number;
  };
  motion: {
    /** max slow zoom per segment (0.08 = 8 %) */
    zoom: number;
    transition: Transition;
    /** a short white flash on the first beat after the hook */
    flashOnDrop: boolean;
  };
  grade: {
    contrast: number;
    saturation: number;
    /** -1 cold .. +1 warm */
    warmth: number;
  };
}
