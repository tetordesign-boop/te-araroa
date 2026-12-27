// The timeline: the video Ewan cut, whole, with the pauses Claude asked for (the picture freezes while he explains).

import type { Edit, Segment } from "../types";

export const uid = () =>
  (globalThis.crypto && "randomUUID" in globalThis.crypto ? globalThis.crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).slice(0, 12);

/** how long a piece lasts: its stretch of the video, or its pause */
export const pieceLength = (s: Segment) => (s.hold ? s.hold : Math.max(0.04, s.out - s.in));

export interface Piece { seg: Segment; start: number; end: number }
export function timeline(edit: Edit): Piece[] {
  let t = 0;
  return edit.segments.map((seg) => { const start = t; t += pieceLength(seg); return { seg, start, end: t }; });
}
export const editLength = (edit: Edit) => edit.segments.reduce((s, x) => s + pieceLength(x), 0);

/** the piece on screen at t */
export function pieceAt(edit: Edit, t: number): Piece | null {
  const tl = timeline(edit);
  return tl.find((x) => t >= x.start && t < x.end) ?? tl.at(-1) ?? null;
}

export const videosOnly = (files: File[]) => files.filter((f) => f.type.startsWith("video/") || /\.(mov|mp4|m4v|webm|mkv|3gp)$/i.test(f.name));
