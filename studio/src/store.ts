// The app's state: the projects, the current style ("Ma patte") and its history, and what the screen shows.
// Every change to a project is saved on the phone a moment later.

import { computed, signal } from "@preact/signals";
import { buildMontage, chooseMusicStart, uid } from "./brain/montage";
import { db, deleteFile, deleteProject, errText, loadFile, loadProjects, loadStyles, saveFile, saveProject, saveStyle } from "./db";
import { probeRush } from "./media/probe";
import { readMusic } from "./media/music";
import { CLASSIC_TEXT, DEFAULT_STYLE, normalizeStyle, trekDay, upgradeStyle } from "./style";
import type { Edit, Music, Project, Rush, RushRole, Style } from "./types";
import { needsVoice } from "./brain/derush";
import { finishEdit, isFinish } from "./brain/finish";

/** The montage of a project: built by the brain, or, for a finished video, the video whole (brain/finish.ts). */
function build(p: Project, opts: Parameters<typeof buildMontage>[2]): Edit {
  return isFinish(p) && p.rushes[0] ? finishEdit(p.rushes[0], p.edit) : buildMontage(p, style.value, opts);
}

export const projects = signal<Project[]>([]);
export const styles = signal<Style[]>([DEFAULT_STYLE]);
export const style = computed(() => styles.value.reduce((a, b) => (b.version > a.version ? b : a), styles.value[0] ?? DEFAULT_STYLE));
/** a style being tried in the style screen, not saved yet */
export const draftStyle = signal<Style | null>(null);
export const activeStyle = computed(() => draftStyle.value ?? style.value);

export type Screen = { name: "home" } | { name: "project"; id: string } | { name: "style" };
export const screen = signal<Screen>({ name: "home" });
export const toast = signal<string>("");
export const busy = signal<{ label: string; progress: number } | null>(null);

let toastTimer = 0;
export function say(msg: string, ms = 2600) {
  toast.value = msg;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { if (toast.value === msg) toast.value = ""; }, ms);
}

export async function boot() {
  try {
    const [ps, ss] = await Promise.all([loadProjects(), loadStyles()]);
    projects.value = ps.sort((a, b) => b.updatedAt - a.updatedAt);
    if (ss.length) {
      // styles saved before the mixed type kept their one-face look
      const list = ss.map((raw) => ("text" in (raw as object) ? normalizeStyle(raw) : { ...normalizeStyle(raw), text: CLASSIC_TEXT.text })).sort((a, b) => a.version - b.version);
      const next = upgradeStyle(list);
      if (next) { await saveStyle(next); list.push(next); }
      styles.value = list;
    } else await saveStyle({ ...DEFAULT_STYLE, updatedAt: Date.now() });
  } catch (e) {
    say(`Impossible d'ouvrir la base du téléphone : ${errText(e)}`, 6000);
  }
  // ask the browser to keep the rushs even when the phone runs low on space
  navigator.storage?.persist?.().catch(() => {});
  const hash = location.hash.slice(1);
  if (hash.startsWith("p/") && projects.value.some((p) => p.id === hash.slice(2))) screen.value = { name: "project", id: hash.slice(2) };
  else if (hash === "style") screen.value = { name: "style" };
}

export function go(s: Screen) {
  screen.value = s;
  const h = s.name === "project" ? `#p/${s.id}` : s.name === "style" ? "#style" : "";
  if (location.hash !== h) history.pushState(null, "", h || location.pathname);
}
window.addEventListener("popstate", () => {
  const hash = location.hash.slice(1);
  if (hash.startsWith("p/")) screen.value = { name: "project", id: hash.slice(2) };
  else if (hash === "style") screen.value = { name: "style" };
  else screen.value = { name: "home" };
});

export const current = computed(() => {
  const s = screen.value;
  return s.name === "project" ? projects.value.find((p) => p.id === s.id) ?? null : null;
});

const saveTimers = new Map<string, number>();
/** Change a project; saved on the phone half a second later (one write for a burst of changes). */
export function update(id: string, change: (p: Project) => Project | void) {
  const list = projects.value;
  const i = list.findIndex((p) => p.id === id);
  if (i < 0) return;
  const copy: Project = structuredClone(list[i]);
  const next = change(copy) ?? copy;
  next.updatedAt = Date.now();
  const out = [...list];
  out[i] = next;
  projects.value = out;
  clearTimeout(saveTimers.get(id));
  saveTimers.set(id, window.setTimeout(() => { saveProject(next).catch((e) => say(`Pas enregistré : ${errText(e)}`, 5000)); }, 500));
}

export function newProject(): Project {
  const now = new Date();
  const p: Project = {
    id: uid(),
    name: `Montage du ${now.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    target: 30,
    pace: "normal",
    rushes: [],
    edit: { segments: [], texts: [], clipVolume: 1, musicVolume: 0.9 },
    styleVersion: style.value.version,
    day: trekDay(now),
  };
  projects.value = [p, ...projects.value];
  void saveProject(p);
  return p;
}

/** A video already edited (in CapCut): a project of its own in finish mode, the video copied and measured. */
export async function newFinish(file: File) {
  const p = newProject();
  update(p.id, (q) => {
    q.mode = "finish";
    q.name = file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 60) || `Finition du ${new Date().toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`;
    q.edit = { segments: [], texts: [], motion: [], sfx: [], show: { captions: true, motion: true, sfx: true }, clipVolume: 1, musicVolume: 0 };
  });
  go({ name: "project", id: p.id });
  await addRushes(p.id, [file]);
}

/** A project of one video, made a finished video: kept whole, for subtitles, motion and sound effects only. */
export function toFinish(id: string) {
  update(id, (p) => {
    const r = p.rushes[0];
    if (!r) return;
    p.mode = "finish";
    p.rushes = [r];
    p.music = undefined;
    p.edit = finishEdit(r);
  });
  say("Vidéo gardée telle quelle : envoie-la à Claude pour les sous-titres, le motion et les sons");
}

export async function removeProject(id: string) {
  const p = projects.value.find((x) => x.id === id);
  if (!p) return;
  projects.value = projects.value.filter((x) => x.id !== id);
  await deleteProject(id);
  for (const r of p.rushes) await deleteFile(r.fileKey);
  if (p.music) await deleteFile(p.music.fileKey);
}

/** Rushs from Photos: copied on the phone, measured, then the montage is (re)built. */
export async function addRushes(id: string, files: File[]) {
  const added: Rush[] = [];
  const errors: string[] = [];
  let onlyHeld = false;
  try {
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const label = files.length > 1 ? `Rush ${i + 1}/${files.length}` : "Rush";
      try {
        busy.value = { label: `${label} : copie sur le téléphone`, progress: i / files.length };
        const key = `rush-${uid()}`;
        if ((await saveFile(key, f)) === "mem") onlyHeld = true;
        const blob = await loadFile(key);
        busy.value = { label: `${label} : analyse des images et du son`, progress: i / files.length };
        const info = await probeRush(blob, f.name, f.lastModified || Date.now(), (x) => {
          busy.value = { label: `${label} : analyse des images et du son`, progress: (i + x) / files.length };
        });
        added.push({ ...info, fileKey: key });
      } catch (e) {
        errors.push(`${f.name} : ${errText(e, "illisible")}`);
      }
    }
  } finally {
    // (whatever happens, the screen is given back)
    busy.value = null;
  }
  if (added.length) {
    update(id, (p) => {
      // a finished video is alone in its project (another one replaces it)
      p.rushes = isFinish(p) ? [added[added.length - 1]] : [...p.rushes, ...added];
      p.edit = build(p, { keepTexts: p.edit.texts });
      p.styleVersion = style.value.version;
    });
    const fin = isFinish(projects.value.find((x) => x.id === id));
    say(fin ? "Vidéo prête : envoie-la à Claude pour les sous-titres, le motion et les sons" : added.length > 1 ? `${added.length} rushs ajoutés, montage refait` : "Rush ajouté, montage refait");
  }
  if (onlyHeld) say("Le téléphone n'a pas voulu garder les rushs : monte et exporte avant de fermer l'app", 8000);
  if (errors.length) say(errors.join(" · "), 9000);
}

/** What a rush is for (parole / B-roll), as Ewan says; undefined gives the choice back to the brain. */
export function setRole(id: string, rushId: string, role: RushRole | undefined) {
  update(id, (p) => {
    const r = p.rushes.find((x) => x.id === rushId);
    if (!r) return;
    if (role) r.roleSet = role; else delete r.roleSet;
    p.edit = build(p, { keepTexts: p.edit.texts });
  });
}

/** A phrase of the derush taken out, or put back. */
export function togglePhrase(id: string, key: string) {
  update(id, (p) => {
    const d = new Set(p.dropped ?? []);
    if (d.has(key)) d.delete(key); else d.add(key);
    p.dropped = [...d];
    p.edit = build(p, { keepTexts: p.edit.texts });
  });
}

/** The rushs measured before the speech was looked for: measured again from their copy on the phone. */
export async function findSpeech(id: string) {
  const p0 = projects.value.find((x) => x.id === id);
  if (!p0) return;
  const todo = p0.rushes.filter(needsVoice);
  const found = new Map<string, Rush["analysis"]>();
  try {
    for (let i = 0; i < todo.length; i++) {
      const r = todo[i];
      busy.value = { label: `Rush ${i + 1}/${todo.length} : je cherche la parole`, progress: i / todo.length };
      try {
        const info = await probeRush(await loadFile(r.fileKey), r.name, r.shotAt, (x) => { busy.value = { label: `Rush ${i + 1}/${todo.length} : je cherche la parole`, progress: (i + x) / todo.length }; });
        found.set(r.id, info.analysis);
      } catch (e) {
        say(`${r.name} : ${errText(e, "illisible")}`, 6000);
      }
    }
  } finally {
    busy.value = null;
  }
  update(id, (p) => {
    for (const r of p.rushes) if (found.has(r.id)) r.analysis = found.get(r.id);
    p.edit = build(p, { keepTexts: p.edit.texts });
  });
  const talk = projects.value.find((x) => x.id === id)?.edit.voice?.length;
  say(talk ? "Parole trouvée : montage refait autour de tes mots" : "Pas de parole trouvée dans ces rushs");
}

export async function removeRush(id: string, rushId: string) {
  const p = projects.value.find((x) => x.id === id);
  const r = p?.rushes.find((x) => x.id === rushId);
  if (!p || !r) return;
  update(id, (q) => {
    q.rushes = q.rushes.filter((x) => x.id !== rushId);
    q.edit.segments = q.edit.segments.filter((s) => s.rushId !== rushId);
  });
  await deleteFile(r.fileKey);
}

export async function setMusic(id: string, file: File) {
  try {
    busy.value = { label: "Musique : lecture et recherche du tempo", progress: 0.3 };
    const key = `music-${uid()}`;
    await saveFile(key, file);
    const music = await readMusic(await loadFile(key), file.name.replace(/\.[^.]+$/, ""), key);
    const old = projects.value.find((p) => p.id === id)?.music;
    update(id, (p) => {
      music.start = chooseMusicStart(music, p.target);
      p.music = music;
      p.edit = build(p, { keepTexts: p.edit.texts });
    });
    if (old) await deleteFile(old.fileKey);
    say(`Tempo trouvé : ${Math.round(music.bpm)} BPM · coupes calées dessus`);
  } catch (e) {
    say(`Musique illisible : ${errText(e)}`, 6000);
  } finally {
    busy.value = null;
  }
}

export async function removeMusic(id: string) {
  const p = projects.value.find((x) => x.id === id);
  if (!p?.music) return;
  const key = p.music.fileKey;
  update(id, (q) => {
    q.music = undefined;
    q.edit = build(q, { keepTexts: q.edit.texts });
  });
  await deleteFile(key);
}

export function rebuild(id: string, variant = 0) {
  update(id, (p) => {
    p.edit = build(p, { keepTexts: p.edit.texts, variant, restyle: p.styleVersion !== style.value.version });
    p.styleVersion = style.value.version;
  });
}

export function setMusicFields(id: string, change: Partial<Music>, rebuildAfter = true) {
  update(id, (p) => {
    if (!p.music) return;
    p.music = { ...p.music, ...change };
    if (rebuildAfter) p.edit = build(p, { keepTexts: p.edit.texts });
  });
}

export function setEdit(id: string, change: (e: Edit) => void) {
  update(id, (p) => { change(p.edit); });
}

/** A new version of "Ma patte" (the old ones stay in the history). */
export async function saveNewStyle(s: Style, note: string) {
  const next: Style = { ...normalizeStyle(s), version: style.value.version + 1, note: note.trim() || "Retouches", updatedAt: Date.now() };
  await saveStyle(next);
  styles.value = [...styles.value, next];
  draftStyle.value = null;
  say(`Ma patte v${next.version} enregistrée`);
  return next;
}

export async function restoreStyle(version: number) {
  const s = styles.value.find((x) => x.version === version);
  if (s) await saveNewStyle(s, `Retour à la v${version}`);
}

export async function clearAll() {
  for (const p of projects.value) await removeProject(p.id);
  await db.keys("files").then((keys) => Promise.all(keys.map((k) => deleteFile(String(k)))));
}
