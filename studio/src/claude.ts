// "Envoyer à Claude" / "Importer de Claude": the project (without the videos: only their measurements and a few
// thumbnails) and the style travel as a small JSON file that Ewan shares in our conversation. What Claude sends
// back (a reworked montage, a new version of the style) is checked here before it touches anything.

import type { Edit, Project, Segment, Style, TextAnim, TextKind, TextLayer, Transition, VoiceClip } from "./types";
import { normalizeStyle } from "./style";
import { uid } from "./brain/montage";

export interface Pack {
  kind: "rushs-pack" | "rushs-edit" | "rushs-style";
  app: "Rushs";
  v: 1;
  style?: Style;
  project?: Project;
  edit?: Edit;
  note?: string;
}

export function makePack(project: Project, style: Style): Pack {
  return { kind: "rushs-pack", app: "Rushs", v: 1, style, project };
}

export function packFile(pack: Pack, name: string): File {
  const safe = name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "projet";
  return new File([JSON.stringify(pack)], `${safe}.rushs.json`, { type: "application/json" });
}

/** Share sheet on the phone (to send it in the Claude app), or a download elsewhere. */
export async function shareFile(file: File, title: string): Promise<"shared" | "downloaded" | "canceled"> {
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title });
      return "shared";
    } catch (e) {
      if ((e as Error).name === "AbortError") return "canceled";
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "downloaded";
}

const KINDS: TextKind[] = ["hook", "caption", "label", "end"];
const ANIMS: TextAnim[] = ["none", "pop", "rise", "type", "words", "punch", "build", "slide", "tube", "fade"];
const TRANS: Transition[] = ["cut", "flash", "punch", "whip"];
const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);

/** A montage read from a file, made safe for this project (unknown rushs dropped, times kept inside the rushs). */
export function sanitizeEdit(raw: unknown, project: Project): Edit {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rushes = new Map(project.rushes.map((x) => [x.id, x]));
  const segs: Segment[] = [];
  for (const s of Array.isArray(r.segments) ? r.segments : []) {
    if (!s || typeof s !== "object") continue;
    const o = s as Record<string, unknown>;
    const rush = rushes.get(String(o.rushId));
    if (!rush) continue;
    const a = num(o.in, 0, rush.duration - 0.1, 0);
    const b = num(o.out, a + 0.1, rush.duration, Math.min(rush.duration, a + 1.5));
    segs.push({
      id: typeof o.id === "string" && o.id ? o.id : uid(),
      rushId: rush.id,
      in: a,
      out: b,
      zoomFrom: num(o.zoomFrom, 1, 1.6, 1),
      zoomTo: num(o.zoomTo, 1, 1.6, 1),
      focusX: num(o.focusX, 0, 1, 0.5),
      enter: TRANS.includes(o.enter as Transition) ? (o.enter as Transition) : "cut",
      why: typeof o.why === "string" ? o.why.slice(0, 140) : undefined,
    });
  }
  if (!segs.length) throw new Error("Aucun plan de ce fichier ne correspond aux rushs de ce projet");
  const length = segs.reduce((s, x) => s + (x.out - x.in), 0);
  const texts: TextLayer[] = [];
  for (const t of Array.isArray(r.texts) ? r.texts : []) {
    if (!t || typeof t !== "object") continue;
    const o = t as Record<string, unknown>;
    if (typeof o.text !== "string") continue;
    const start = num(o.start, 0, length, 0);
    texts.push({
      id: typeof o.id === "string" && o.id ? o.id : uid(),
      kind: KINDS.includes(o.kind as TextKind) ? (o.kind as TextKind) : "caption",
      text: o.text.slice(0, 200),
      start,
      end: num(o.end, start + 0.2, length, Math.min(length, start + 2)),
      x: num(o.x, 0.05, 0.95, 0.5),
      y: num(o.y, 0.04, 0.96, 0.7),
      size: num(o.size, 0.02, 0.2, 0.055),
      anim: ANIMS.includes(o.anim as TextAnim) ? (o.anim as TextAnim) : "none",
    });
  }
  // the derushed words, if the file has them: kept only if they add up to the picture's length
  const voice: VoiceClip[] = [];
  for (const v of Array.isArray(r.voice) ? r.voice : []) {
    if (!v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    const rush = rushes.get(String(o.rushId));
    if (!rush) continue;
    const a = num(o.in, 0, rush.duration - 0.1, 0);
    voice.push({ id: typeof o.id === "string" && o.id ? o.id : uid(), rushId: rush.id, in: a, out: num(o.out, a + 0.1, rush.duration, Math.min(rush.duration, a + 1)) });
  }
  const said = voice.reduce((s, x) => s + (x.out - x.in), 0);
  const withVoice = voice.length && Math.abs(said - length) < 0.05 ? { voice } : {};
  return { segments: segs, ...withVoice, texts, clipVolume: num(r.clipVolume, 0, 1, project.edit.clipVolume), musicVolume: num(r.musicVolume, 0, 1, project.edit.musicVolume) };
}

export type Imported = { type: "style"; style: Style; note: string } | { type: "edit"; edit: Edit; note: string };

export function readImport(text: string, project: Project | null): Imported {
  let data: unknown;
  try {
    // a message pasted with text around the JSON: the JSON part only
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    data = JSON.parse(start >= 0 && end > start ? text.slice(start, end + 1) : text);
  } catch {
    throw new Error("Ce n'est pas un fichier de Rushs (JSON illisible)");
  }
  const d = data as Partial<Pack> & Record<string, unknown>;
  const note = typeof d.note === "string" ? d.note : "";
  if (d.kind === "rushs-style" || (!d.edit && !d.project && d.style)) {
    return { type: "style", style: normalizeStyle(d.style ?? d), note: note || "Version proposée par Claude" };
  }
  const edit = d.edit ?? (d.project as Project | undefined)?.edit;
  if (edit) {
    if (!project) throw new Error("Ouvre d'abord le projet auquel ce montage appartient");
    return { type: "edit", edit: sanitizeEdit(edit, project), note };
  }
  if (d.font || d.colors || d.caption) return { type: "style", style: normalizeStyle(d), note: note || "Version proposée par Claude" };
  throw new Error("Rien à importer dans ce fichier");
}
