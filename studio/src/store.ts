// The app's state: the videos and what the screen shows. Every change is saved on the phone a moment later.

import { computed, signal } from "@preact/signals";
import { uid } from "./brain/edit";
import { deleteFile, deleteProject, errText, loadFile, loadProjects, saveFile, saveProject } from "./db";
import { probeRush } from "./media/probe";
import { trekDay } from "./style";
import type { Edit, Project } from "./types";
import { freshEdit, isFinish } from "./brain/finish";

export const projects = signal<Project[]>([]);
/** the automatic montages of the first versions: this one can't open them, only free their space */
export const oldOnes = signal<Project[]>([]);

export type Screen = { name: "home" } | { name: "project"; id: string } | { name: "publish" } | { name: "reel"; id: string } | { name: "accounts" };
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
    const all = (await loadProjects()).sort((a, b) => b.updatedAt - a.updatedAt);
    projects.value = all.filter(isFinish);
    oldOnes.value = all.filter((p) => !isFinish(p));
  } catch (e) {
    say(`Impossible d'ouvrir la base du téléphone : ${errText(e)}`, 6000);
  }
  // ask the browser to keep the videos even when the phone runs low on space
  navigator.storage?.persist?.().catch(() => {});
  fromHash();
}

function fromHash() {
  const h = location.hash;
  const id = h.startsWith("#p/") ? h.slice(3) : "";
  screen.value = projects.value.some((p) => p.id === id) ? { name: "project", id }
    : h === "#publier" ? { name: "publish" } : h === "#comptes" ? { name: "accounts" } : h.startsWith("#r/") ? { name: "reel", id: h.slice(3) } : { name: "home" };
}
export function go(s: Screen) {
  screen.value = s;
  const h = s.name === "project" ? `#p/${s.id}` : s.name === "reel" ? `#r/${s.id}` : s.name === "publish" ? "#publier" : s.name === "accounts" ? "#comptes" : "";
  if (location.hash !== h) history.pushState(null, "", h || location.pathname);
  window.scrollTo(0, 0);
}
window.addEventListener("popstate", fromHash);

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
export function setEdit(id: string, change: (e: Edit) => void) {
  update(id, (p) => { change(p.edit); });
}

/** A new video: a project of its own, the file copied and measured. */
export async function newVideo(file: File) {
  const now = new Date();
  const p: Project = {
    id: uid(),
    name: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim().slice(0, 60) || `Vlog du ${now.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}`,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    rushes: [],
    edit: { segments: [], texts: [], subs: [], motion: [], sfx: [] },
    day: trekDay(now),
    mode: "finish",
  };
  projects.value = [p, ...projects.value];
  void saveProject(p);
  go({ name: "project", id: p.id });
  await setVideo(p.id, file);
}

/** The project's video, from Photos: copied on the phone, measured. A new cut of the same video replaces the old one. */
export async function setVideo(id: string, f: File) {
  const key = `rush-${uid()}`;
  try {
    busy.value = { label: "Copie sur le téléphone", progress: 0.02 };
    const where = await saveFile(key, f);
    const info = await probeRush(await loadFile(key), f.name, f.lastModified || Date.now(), (x) => { busy.value = { label: "Je regarde ta vidéo", progress: x }; });
    const old = projects.value.find((p) => p.id === id);
    update(id, (p) => {
      p.rushes = [{ ...info, fileKey: key }];
      p.edit = freshEdit(p.rushes[0]);
    });
    for (const r of old?.rushes ?? []) await deleteFile(r.fileKey);
    if (old?.edit.music?.key) await deleteFile(old.edit.music.key);
    if (old?.edit.music?.song?.key) await deleteFile(old.edit.music.song.key);
    for (const m of old?.edit.mattes ?? []) if (m.key) await deleteFile(m.key);
    say(where === "mem" ? "Le téléphone n'a pas voulu garder la vidéo : finis avant de fermer l'app" : "Vidéo prête : envoie-la à Claude", where === "mem" ? 8000 : 3000);
  } catch (e) {
    await deleteFile(key).catch(() => {});
    say(`${f.name} : ${errText(e, "illisible")}`, 9000);
  } finally {
    // (whatever happens, the screen is given back)
    busy.value = null;
  }
}

async function forget(p: Project) {
  await deleteProject(p.id);
  for (const r of p.rushes ?? []) await deleteFile(r.fileKey);
  const music = (p as unknown as { music?: { fileKey?: string } }).music?.fileKey ?? p.edit?.music?.key;
  if (music) await deleteFile(music);
  if (p.edit?.music?.song?.key) await deleteFile(p.edit.music.song.key);
  for (const m of p.edit?.mattes ?? []) if (m.key) await deleteFile(m.key);
}
export async function removeProject(id: string) {
  const p = projects.value.find((x) => x.id === id);
  if (!p) return;
  projects.value = projects.value.filter((x) => x.id !== id);
  clearTimeout(saveTimers.get(id));
  await forget(p);
}
export async function removeOldOnes() {
  const list = oldOnes.value;
  oldOnes.value = [];
  for (const p of list) await forget(p);
}
