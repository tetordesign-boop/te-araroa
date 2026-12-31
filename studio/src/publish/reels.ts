// The reels and their journey: kept on the phone, sent to Buffer when he says so, followed until they're out.

import { signal } from "@preact/signals";
import { uid } from "../brain/edit";
import { db, deleteFile, errText, loadFile, saveFile } from "../db";
import { MediaError, mediabunny, openInput } from "../media/probe";
import { busy, say } from "../store";
import { trekDay } from "../style";
import type { Project } from "../types";
import { fit } from "./fit";
import { blocking, captionFor, titleFor, type Net, type Reel, type Sent } from "./model";
import { kept, passing, server, ServerError, type Post, type State } from "./server";
import { upload } from "./upload";

export const reels = signal<Reel[]>([]);
/** his Buffer account, as last seen (null: never asked) */
export const account = signal<State | null>(null);
/** how far the upload under way is, 0..1 */
export const going = signal<{ id: string; done: number; waiting: boolean; /** its sound is being seen to */ prep?: boolean } | null>(null);

const KEY = "reels", ACCOUNT = "rushs-buffer";
let writing: Promise<unknown> = Promise.resolve();
function save() {
  const all = JSON.parse(JSON.stringify(reels.value));
  writing = writing.then(() => db.put("meta", KEY, all)).catch((e) => say(`Pas enregistré : ${errText(e)}`, 5000));
  return writing;
}
export async function bootReels() {
  try { const all = await db.get<Reel[]>("meta", KEY); if (Array.isArray(all)) reels.value = all; } catch { /* the projects' own message says it */ }
  try { account.value = JSON.parse(localStorage.getItem(ACCOUNT) ?? "null"); } catch { /* asked again */ }
  settle(); document.addEventListener("visibilitychange", () => { if (!document.hidden) settle(); });
  if (reels.value.some((r) => r.job && !r.job.error)) void run();
  if (kept.value) void refresh();
  window.addEventListener("online", () => { if (kept.value) void refresh(); });
}
export function change(id: string, f: (r: Reel) => void) {
  reels.value = reels.value.map((r) => { if (r.id !== id) return r; const c = structuredClone(r); f(c); return c; });
  void save();
}
const find = (id: string) => reels.value.find((r) => r.id === id);

/** length, shape and a picture of a video */
async function look(file: Blob) {
  const mb = await mediabunny(), input = await openInput(file);
  try {
    const v = await input.getPrimaryVideoTrack();
    if (!v || !(await v.canDecode())) throw new MediaError("cette vidéo ne se lit pas ici");
    const duration = await input.computeDuration(), width = await v.getDisplayWidth(), height = await v.getDisplayHeight();
    const shot = await new mb.CanvasSink(v, { width: 240 }).getCanvas(Math.min(duration * 0.3, 4));
    let thumb = "";
    if (shot) { const c = document.createElement("canvas"); c.width = shot.canvas.width; c.height = shot.canvas.height; c.getContext("2d")!.drawImage(shot.canvas, 0, 0); thumb = c.toDataURL("image/jpeg", 0.74); }
    return { duration, width, height, thumb };
  } finally { input.dispose(); }
}

/** A video to post: copied on the phone, with the words Claude wrote for it if he did. Its id, or null. */
export async function addReel(file: File, opt: { at?: number | null; project?: Project } = {}): Promise<string | null> {
  const key = `reel-${uid()}`, last = reels.value[0], day = opt.project?.day ?? trekDay(), words = opt.project?.edit.post;
  try {
    busy.value = { label: "Je prépare ton réel", progress: 0.15 };
    const what = await look(file);
    busy.value = { label: "Je prépare ton réel", progress: 0.5 };
    const where = await saveFile(key, file);
    const open = account.value?.channels.filter((c) => c.ok).map((c) => c.net);
    const r: Reel = {
      id: uid(), createdAt: Date.now(), name: opt.project?.name || (day ? `Jour ${day}` : "Nouveau réel"),
      title: words?.title ?? "", text: words?.text ?? "", tags: words?.tags?.join(" ") || last?.tags || "#teararoa #nouvellezelande #rando #vlog",
      nets: open?.length ? [...new Set(open)] : last?.nets ?? ["instagram", "tiktok", "youtube"], at: opt.at ?? null,
      fileKey: key, size: file.size, ...what, projectId: opt.project?.id,
    };
    reels.value = [r, ...reels.value];
    await save();
    if (where === "mem") say("Le téléphone n'a pas voulu garder la vidéo : programme-la avant de fermer l'app", 8000);
    return r.id;
  } catch (e) {
    await deleteFile(key).catch(() => {});
    say(errText(e, "Vidéo illisible"), 7000);
    return null;
  } finally { busy.value = null; }
}

// ---------------------------------------------------------------- his Buffer account
export async function refresh() {
  try { setAccount(await server.state()); await follow(); }
  // (a key that has expired: it is asked for again)
  catch (e) { if (e instanceof ServerError && (e.code === "no_key" || e.code === "bad_key")) setAccount({ connected: false, channels: [] }); }
}
export function setAccount(s: State | null) {
  account.value = s;
  try { if (s) localStorage.setItem(ACCOUNT, JSON.stringify(s)); else localStorage.removeItem(ACCOUNT); } catch { /* asked again next time */ }
}
/** can this network be scheduled right now? */
export const linked = (n: Net) => !!kept.value && !!account.value?.connected && account.value.channels.some((c) => c.net === n && c.ok);

// ---------------------------------------------------------------- the journey
const sentOf = (p: Post): Sent => ({
  id: p.id, link: p.link ?? undefined, error: p.error ? clear(p.error) : undefined,
  status: p.status === "sent" || p.status === "error" || p.status === "sending" ? p.status : "scheduled",
});
/** Buffer's refusals, the usual ones in his words */
function clear(m: string): string {
  if (/business|professional|creator|personal profile/i.test(m)) return "Instagram demande un compte professionnel ou créateur (gratuit, dans ses réglages).";
  if (/limit/i.test(m)) return "Limite de ton compte Buffer atteinte (10 posts programmés par réseau en gratuit).";
  if (/reconnect|disconnect|reauth|token/i.test(m)) return "Ce compte s'est déconnecté : reconnecte-le dans Buffer.";
  return m;
}
/** where it still has to go: through Buffer, and by hand (a network that isn't linked there) */
const left = (r: Reel) => r.nets.filter((n) => { const p = r.posts?.[n]; return !p || (p.status === "error" && !p.hand); });
export const todo = (r: Reel) => left(r).filter(linked);
export const handOnly = (r: Reel) => r.nets.filter((n) => !linked(n) && !(r.posts?.[n] && !r.posts[n]!.hand && r.posts[n]!.status !== "error"));

/** "Programmer" or "Publier maintenant": from here it carries on by itself */
export function launch(id: string, now: boolean) {
  const r = find(id);
  if (!r || blocking(r).length || !todo(r).length) return;
  if (!now && !(r.at && r.at > Date.now() + 2 * 60_000)) { say("Choisis une heure à venir"); return; }
  change(id, (x) => { x.job = { now, sent: x.job?.sent ?? 0, url: x.job?.url }; });
  void run();
}
let running = false;
let stop: AbortController | null = null;
export function halt(id: string) {
  if (going.value?.id === id) stop?.abort();
  change(id, (r) => { delete r.job; });
}
const wait = (seconds: number, signal: AbortSignal) => new Promise<void>((ok) => {
  const done = () => { clearTimeout(t); window.removeEventListener("online", done); signal.removeEventListener("abort", done); ok(); };
  const t = window.setTimeout(done, seconds * 1000);
  window.addEventListener("online", done); signal.addEventListener("abort", done);
});
const FRESH = 6 * 86400000;

async function run() {
  if (running) return;
  running = true;
  let lock: { release(): Promise<void> } | null = null;
  try {
    lock = await (navigator as Navigator & { wakeLock?: { request(t: "screen"): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen").catch(() => null) ?? null;
    for (;;) {
      // (the soonest first)
      const r = reels.value.filter((x) => x.job && !x.job.error).sort((a, b) => (a.job!.now ? 0 : a.at ?? 0) - (b.job!.now ? 0 : b.at ?? 0))[0];
      if (!r) break;
      stop = new AbortController();
      going.value = { id: r.id, done: r.job!.sent / Math.max(1, r.size), waiting: false };
      try { await one(r.id, stop.signal); }
      catch (e) {
        if (e instanceof ServerError && e.code === "stopped") continue;
        change(r.id, (x) => { if (x.job) x.job.error = errText(e); });
      }
    }
  } finally { running = false; stop = null; going.value = null; void lock?.release().catch(() => {}); }
}
/** the video as Buffer passes it on untouched; if this phone can't make it, it goes as it is */
async function ready(id: string, old: string) {
  going.value = { id, done: 0, waiting: false, prep: true };
  // (written down first: should the phone close the app on so big a file, the next try sends it as it is)
  change(id, (x) => { x.fit = true; });
  await writing;
  const key = `reel-${uid()}`;
  try {
    const better = await fit(await loadFile(old));
    if (better) {
      // (kept in memory only, it would be lost with the app: the one already on the phone stays)
      if ((await saveFile(key, better)) === "mem" || !find(id)) await deleteFile(key);
      else {
        change(id, (x) => { x.fileKey = key; x.size = better.size; });
        await writing;
        await deleteFile(old).catch(() => {});
      }
    }
  } catch (e) { console.warn("fit", e); await deleteFile(key).catch(() => {}); }
  going.value = { id, done: 0, waiting: false };
}
async function one(id: string, signal: AbortSignal) {
  let r = find(id)!;
  // 1. the video, unless Buffer already has it (one sent before `fit` existed goes again, if nothing hangs on it)
  if (!r.asset || Date.now() - r.asset.at > FRESH || (!r.fit && r.fileKey && !Object.values(r.posts ?? {}).some((p) => p.id && !p.hand))) {
    if (!r.fit && !r.job!.url && r.fileKey) { await ready(id, r.fileKey); r = find(id)!; if (!r?.job || signal.aborted) throw new ServerError("stopped", "Envoi arrêté"); }
    if (!r.fileKey) throw new Error("La vidéo n'est plus sur le téléphone : ajoute-la à nouveau");
    const file = await loadFile(r.fileKey);
    const asset = await upload(server, file, `${r.id}.mp4`, { url: r.job!.url, sent: r.job!.sent }, {
      keep: (url, sent) => change(id, (x) => { if (x.job) { x.job.url = url; x.job.sent = sent; } }),
      progress: (sent, waiting) => { going.value = { id, done: sent / file.size, waiting }; },
      pause: wait,
    }, signal);
    change(id, (x) => { x.asset = { id: asset, at: Date.now() }; if (x.job) { delete x.job.url; x.job.sent = 0; } });
  }
  // 2. one post per network
  for (let tries = 1; ; tries++) {
    if (signal.aborted) throw new ServerError("stopped", "Envoi arrêté");
    r = find(id)!;
    if (!r?.job) throw new ServerError("stopped", "Envoi arrêté");
    if (!r.job.now && !(r.at && r.at > Date.now() + 45_000)) throw new Error("L'heure choisie est passée pendant l'envoi : choisis-en une autre, la vidéo est déjà partie");
    const nets = todo(r), again = !!r.job.asked;
    if (!nets.length) throw new Error("Ces réseaux ne sont plus connectés à Buffer");
    change(id, (x) => { if (x.job) x.job.asked = true; });
    await writing;
    try {
      const { posts } = await server.post({ asset: r.asset!.id, at: r.job.now ? null : new Date(r.at!).toISOString(), again, posts: nets.map((n) => ({ net: n, text: captionFor(r, n), title: titleFor(r) })) });
      change(id, (x) => {
        x.posts = { ...x.posts };
        for (const n of nets) x.posts[n] = posts[n] ? sentOf(posts[n]!) : { id: "", status: "error", error: "Ce réseau n'est pas connecté à Buffer" };
        if (x.job?.now) x.at = Date.now();
        delete x.job;
      });
      const bad = Object.values(posts).filter((p) => p!.status === "error").length;
      say(bad ? "Un réseau a refusé : regarde le détail" : r.job.now ? "C'est parti, ça sort dans un instant" : "Programmé. Tu peux couper le réseau", 4500);
      void after(id);
      return;
    } catch (e) {
      if (!passing(e)) throw e;
      going.value = { id, done: 1, waiting: true };
      await wait(Math.min(60, 2 ** Math.min(6, tries)), signal);
    }
  }
}
/** posted everywhere: the video's place on the phone is given back (its picture stays in the calendar) */
async function after(id: string) {
  const r = find(id);
  if (!r?.fileKey || !r.nets.every((n) => r.posts?.[n]?.status === "sent")) return;
  const key = r.fileKey;
  change(id, (x) => { delete x.fileKey; });
  await deleteFile(key);
}
/** what became of the scheduled posts */
export async function follow() {
  const open = reels.value.flatMap((r) => Object.values(r.posts ?? {}).filter((p) => p.id && !p.hand && (p.status === "scheduled" || p.status === "sending")).map((p) => p.id));
  if (!open.length) return;
  const { posts } = await server.follow(open.slice(0, 40));
  for (const r of reels.value) {
    const mine = Object.entries(r.posts ?? {}).filter(([, p]) => p.id && p.id in posts) as [Net, Sent][];
    if (!mine.length) continue;
    change(r.id, (x) => { for (const [n, p] of mine) x.posts![n] = posts[p.id] ? sentOf(posts[p.id]!) : { id: "", status: "error", error: "Ce post a été retiré de Buffer" }; });
    void after(r.id);
  }
}
/** taken off Buffer's calendar, to change it here; false if it couldn't be */
export async function unschedule(id: string): Promise<boolean> {
  const r = find(id);
  const open = Object.entries(r?.posts ?? {}).filter(([, p]) => p.id && !p.hand && p.status === "scheduled") as [Net, Sent][];
  if (!r) return false;
  if (open.length) {
    try {
      busy.value = { label: "Je le retire du calendrier de Buffer", progress: 0.5 };
      const { left: kept } = await server.cancel(open.map(([, p]) => p.id));
      change(id, (x) => { for (const [n, p] of open) if (!kept.includes(p.id)) delete x.posts![n]; });
      if (kept.length) { say("Buffer n'a pas tout retiré : regarde là-bas", 6000); return false; }
    } catch (e) { say(errText(e), 6000); return false; } finally { busy.value = null; }
  }
  change(id, (x) => { for (const n of x.nets) if (x.posts?.[n]?.status === "error") delete x.posts[n]; delete x.job; });
  return true;
}
export async function removeReel(id: string) {
  const r = find(id);
  if (!r) return;
  halt(id);
  reels.value = reels.value.filter((x) => x.id !== id);
  await save();
  if (r.fileKey) await deleteFile(r.fileKey);
}
/** handed to the network's own app, which posts it at the hour he gave it, or right away; null: not done after all */
export function byHand(id: string, n: Net, how: "scheduled" | "sent" | null) {
  change(id, (r) => { r.posts = { ...r.posts }; if (how) r.posts[n] = { id: "", status: how, hand: true }; else delete r.posts[n]; });
}
/** the ones an app was to post by itself: their hour has passed, they're out */
function settle() {
  for (const r of reels.value) if (r.at && r.at < Date.now() && Object.values(r.posts ?? {}).some((p) => p.hand && p.status === "scheduled")) { change(r.id, (x) => { for (const p of Object.values(x.posts!)) if (p.hand && p.status === "scheduled") p.status = "sent"; }); void after(r.id); }
}
