// A reel to post: its video, its words, where and when. Everything here is plain computing (test/publish.test.ts).

export type Net = "instagram" | "tiktok" | "youtube" | "facebook";
export const NETS: { id: Net; name: string; /** letters its caption may hold */ max: number }[] = [
  { id: "instagram", name: "Instagram", max: 2200 },
  { id: "tiktok", name: "TikTok", max: 2200 },
  { id: "youtube", name: "YouTube", max: 5000 },
  { id: "facebook", name: "Facebook", max: 5000 },
];
export const TITLE_MAX = 100;
/** where each app hides its own scheduling, once the video is in it (checked on 29 Dec 2026) */
export const NATIVE: Record<Net, { app: string; steps: string; need?: string; days: number }> = {
  instagram: { app: "Instagram", steps: "Colle la légende, puis «\u00a0Paramètres avancés\u00a0» (ou «\u00a0Plus d'options\u00a0»), «\u00a0Programmer\u00a0».", need: "Il te faut un compte professionnel ou créateur, gratuit.", days: 75 },
  tiktok: { app: "TikTok Studio", steps: "Choisis «\u00a0TikTok Studio\u00a0» dans la feuille de partage. Colle la légende, puis active «\u00a0Programmer\u00a0».", need: "C'est une appli à part, gratuite : TikTok tout court publie tout de suite.", days: 10 },
  youtube: { app: "YouTube", steps: "Colle le titre et la description, puis «\u00a0Visibilité\u00a0», «\u00a0Programmer\u00a0».", days: 365 },
  facebook: { app: "Facebook", steps: "Le plus simple : dans Instagram, active aussi le partage sur Facebook. Sinon, partage-le ici.", days: 29 },
};
export const netName = (n: Net) => NETS.find((x) => x.id === n)!.name;

/** one network's post: made by Buffer, or shared by hand from the phone */
export interface Sent { id: string; status: "scheduled" | "sending" | "sent" | "error"; link?: string; error?: string; hand?: true }
export interface Reel {
  id: string;
  createdAt: number;
  name: string;
  /** YouTube's title */
  title: string;
  text: string;
  tags: string;
  /** a caption of its own for some networks */
  own?: Partial<Record<Net, string>>;
  nets: Net[];
  /** when (ms); none: not decided */
  at: number | null;
  /** the video, on the phone until it's posted everywhere */
  fileKey?: string;
  size: number; duration: number; width: number; height: number;
  thumb: string;
  /** the Rushs video it came from */
  projectId?: string;
  /** asked to go: the upload and the scheduling carry on until they're done, even after the app was closed */
  job?: { now: boolean; url?: string; sent: number; /** the scheduling was asked once already, its answer never came */ asked?: boolean; error?: string };
  /** the video at Buffer, and since when (left unused, it is thrown away after 7 days) */
  asset?: { id: string; at: number };
  /** its sound was seen to (fit.ts), so that Buffer leaves the picture as it was exported */
  fit?: true;
  posts?: Partial<Record<Net, Sent>>;
}

export type State = "draft" | "ready" | "going" | "scheduled" | "posted" | "trouble";
export function stateOf(r: Reel): State {
  const posts = Object.values(r.posts ?? {});
  if (r.job) return r.job.error ? "trouble" : "going";
  if (posts.some((p) => p.status === "error")) return "trouble";
  if (posts.some((p) => p.status === "scheduled" || p.status === "sending")) return "scheduled";
  if (r.nets.length && r.nets.every((n) => r.posts?.[n]?.status === "sent")) return "posted";
  return r.at && r.nets.length && r.text.trim() ? "ready" : "draft";
}
export const STATE: Record<State, string> = { draft: "Brouillon", ready: "Prêt", going: "Envoi", scheduled: "Programmé", posted: "Publié", trouble: "À revoir" };

/** "#teararoa nz, Rando à 2" -> #teararoa #nz #rando #a… : letters of any language, figures and _, no doubles */
export function tagsOf(s: string): string[] {
  const out: string[] = [];
  for (const w of s.split(/[\s,;#]+/)) { const t = w.replace(/[^\p{L}\p{M}\p{N}_]/gu, ""); if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t); }
  return out.map((t) => `#${t}`);
}
/** what a network receives: its own words or the common ones, then the hashtags not already in them */
export function captionFor(r: Pick<Reel, "text" | "tags" | "own">, n: Net): string {
  const body = (r.own?.[n]?.trim() || r.text).trim(), low = body.toLowerCase();
  const tags = tagsOf(r.tags).filter((t) => !new RegExp(`${t.toLowerCase()}(?![\\p{L}\\p{M}\\p{N}_])`, "u").test(low));
  return [body, tags.join(" ")].filter(Boolean).join("\n\n");
}
export const titleFor = (r: Pick<Reel, "title" | "text" | "name">) => (r.title.trim() || r.text.trim().split("\n")[0] || r.name).slice(0, TITLE_MAX);

/** what is still missing before it can go (nothing: it can) */
export function missing(r: Reel): string[] {
  const out: string[] = [];
  if (!r.nets.length) out.push("Choisis au moins un réseau.");
  for (const n of r.nets) {
    const long = captionFor(r, n).length, max = NETS.find((x) => x.id === n)!.max;
    if (long > max) out.push(`Légende trop longue pour ${netName(n)} : ${long} signes, ${max} maximum.`);
  }
  if (r.nets.includes("instagram") && r.size > 300e6) out.push(`Trop lourde pour Instagram : ${Math.round(r.size / 1e6)} Mo, 300 maximum. Exporte-la à nouveau depuis Rushs.`);
  if (r.nets.includes("youtube") && r.duration > 180) out.push("Plus de 3 minutes : YouTube n'en fera pas un Short.");
  if (r.nets.includes("youtube") && r.width > r.height) out.push("Vidéo couchée : YouTube n'en fera pas un Short.");
  return out;
}
/** …and what really stops it (a Short that becomes a plain video doesn't) */
export const blocking = (r: Reel) => missing(r).filter((m) => !/Short/.test(m));

// ---------------------------------------------------------------- time: his phone's, and France's, where people watch
export const FRANCE = "Europe/Paris";
export const here = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
function parts(ms: number, tz: string) {
  const o: Record<string, number> = {};
  for (const p of new Intl.DateTimeFormat("en-GB", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(ms)) if (p.type !== "literal") o[p.type] = Number(p.value);
  return o as { year: number; month: number; day: number; hour: number; minute: number };
}
/** the instant when a clock of that place shows this day and time */
export function instant(tz: string, y: number, m: number, d: number, h: number, min = 0): number {
  const want = Date.UTC(y, m - 1, d, h, min);
  let t = want;
  for (let i = 0; i < 3; i++) { const p = parts(t, tz); t += want - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); }
  return t;
}
export const dayKey = (ms: number, tz = here()) => { const p = parts(ms, tz); return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`; };
const clock = (ms: number, tz: string) => { const p = parts(ms, tz); return p.minute ? `${p.hour} h ${String(p.minute).padStart(2, "0")}` : `${p.hour} h`; };
const dayName = (ms: number, tz: string) => new Intl.DateTimeFormat("fr-FR", { timeZone: tz, weekday: "short", day: "numeric", month: "short" }).format(ms);
/** "jeu. 31 déc. à 7 h" */
export const when = (ms: number, tz = here()) => `${dayName(ms, tz)} à ${clock(ms, tz)}`;
/** "19 h la veille en France", nothing when the phone is already on French time */
export function inFrance(ms: number, tz = here()): string | null {
  const a = parts(ms, tz), b = parts(ms, FRANCE);
  if (a.hour === b.hour && a.day === b.day) return null;
  const gap = Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / 86400000);
  return `${clock(ms, FRANCE)}${gap < 0 ? " la veille" : gap > 0 ? " le lendemain" : ""} en France`;
}
/** good moments from now on: lunch and the evening in France, and the evening here */
export function moments(now: number, tz = here(), day?: string): { at: number; label: string }[] {
  const out: { at: number; label: string }[] = [], soon = now + 20 * 60_000;
  const add = (zone: string, h: number, label: string) => {
    for (let k = 0; k < 3; k++) {
      const p = parts(now + k * 86400000, zone), at = instant(zone, p.year, p.month, p.day, h);
      if (at > soon) { out.push({ at, label }); return; }
    }
  };
  if (day) {
    // (a day chosen in the calendar: the same moments, on that day here)
    const [y, m, d] = day.split("-").map(Number), noon = instant(tz, y, m, d, 12);
    for (const [h, label] of [[12, "Midi en France"], [19, "Soir en France"]] as const) for (const k of [-1, 0, 1]) { const p = parts(noon + k * 86400000, FRANCE), at = instant(FRANCE, p.year, p.month, p.day, h); if (dayKey(at, tz) === day && at > soon) { out.push({ at, label }); break; } }
    const at = instant(tz, y, m, d, 18);
    if (at > soon && tz !== FRANCE) out.push({ at, label: "18 h ici" });
  } else {
    add(FRANCE, 12, "Midi en France"); add(FRANCE, 19, "Soir en France");
    if (inFrance(now, tz)) add(tz, 18, "18 h ici");
  }
  return out.sort((a, b) => a.at - b.at);
}
/** for the phone's own date and time picker, and back */
export const toField = (ms: number, tz = here()) => { const p = parts(ms, tz); return `${dayKey(ms, tz)}T${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")}`; };
export function fromField(s: string, tz = here()): number | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(s);
  return m ? instant(tz, +m[1], +m[2], +m[3], +m[4], +m[5]) : null;
}

/** weeks from the one holding this day, Monday first */
export function weeks(from: string, n: number): { key: string; day: number }[] {
  const d0 = Date.parse(`${from}T12:00:00Z`), monday = d0 - ((new Date(d0).getUTCDay() + 6) % 7) * 86400000;
  return Array.from({ length: n * 7 }, (_, i) => { const d = new Date(monday + i * 86400000); return { key: d.toISOString().slice(0, 10), day: d.getUTCDate() }; });
}
export const shift = (key: string, days: number) => new Date(Date.parse(`${key}T12:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
/** "Décembre 2026", "Décembre et janvier 2027" */
export function span(a: string, b: string): string {
  const f = (k: string, y: boolean) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "long", ...(y ? { year: "numeric" } : {}) }).format(new Date(`${k}T12:00:00Z`));
  const s = a.slice(0, 7) === b.slice(0, 7) ? f(b, true) : `${f(a, false)} et ${f(b, true)}`;
  return s[0].toUpperCase() + s.slice(1);
}
