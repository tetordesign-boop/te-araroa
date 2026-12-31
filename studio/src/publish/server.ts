// The way to Buffer, through the site's own server (supabase/functions/publier), which keeps nothing: his Buffer key
// (pasted here once, kept on this phone, sent along with each request), the video in pieces, the posts. Nothing else of
// Rushs goes out.

import { signal } from "@preact/signals";
import type { Net } from "./model";

export const SERVER: string = import.meta.env?.VITE_SUPABASE_URL || "https://jmedorwtksxxnzwyjvbz.supabase.co";
const PUBLIC_KEY: string = import.meta.env?.VITE_SUPABASE_KEY || "sb_publishable_-XKxRnwVevyUpGjZ9HF0NQ_4B_ykHCx";
const FN = `${SERVER}/functions/v1/publier`;

export class ServerError extends Error { constructor(public code: string, message: string) { super(message); } }
/** no signal, or a server that doesn't answer: worth another try later, on its own */
export const passing = (e: unknown) => e instanceof ServerError && ["offline", "down", "too_many", "server"].includes(e.code);

// ---------------------------------------------------------------- his Buffer key, kept on the phone
interface Kept { key: string; org?: string }
const KEPT = "rushs-cle";
const read = (): Kept | null => { try { const k = JSON.parse(localStorage.getItem(KEPT) ?? "null"); return k?.key ? k : null; } catch { return null; } };
export const kept = signal<Kept | null>(typeof localStorage === "undefined" ? null : read());
function keep(k: Kept | null) {
  kept.value = k;
  // (rushs-session: the sign-in this key replaced)
  try { if (k) localStorage.setItem(KEPT, JSON.stringify(k)); else localStorage.removeItem(KEPT); localStorage.removeItem("rushs-session"); } catch { /* until the app closes */ }
}
const own = () => { if (!kept.value) throw new ServerError("no_key", "Colle ta clé Buffer"); return kept.value.key; };

// ---------------------------------------------------------------- calls
export interface Channel { id: string; net: Net; name: string; ok: boolean; link: string | null }
export interface State { connected: boolean; org?: string; channels: Channel[] }
export interface Post { id: string; status: string; at: string | null; link: string | null; error: string | null }

function answer(status: number, text: string): unknown {
  let j: { error?: string; message?: string } | null = null;
  try { j = JSON.parse(text); } catch { /* a page: a hut's network asking to sign in, or the server down */ }
  if (status >= 200 && status < 300 && j) return j;
  if (status === 404 && !j?.message) throw new ServerError("missing", "La partie serveur n'est pas encore en ligne");
  if (j?.error) throw new ServerError(j.error, j.message ?? "Le serveur a refusé");
  throw new ServerError("down", "Le serveur ne répond pas, réessaie dans un instant");
}
async function call<T>(what: string, body: unknown = {}, key = own()): Promise<T> {
  let r: Response;
  try { r = await fetch(`${FN}?do=${what}`, { method: "POST", headers: { apikey: PUBLIC_KEY, "x-cle": key, "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  catch { throw new ServerError("offline", "Pas de réseau : réessaie quand tu en as un peu"); }
  return answer(r.status, await r.text()) as T;
}
export const server = {
  async state() { const k = own(), s = await call<State>("etat", {}, k); if (kept.value?.key === k) keep({ key: k, org: s.org }); return s; },
  /** a new key: kept only once Buffer knows it */
  async key(key: string) {
    if (!/^[\x21-\x7e]{12,400}$/.test(key)) throw new ServerError("bad_key", "Ce n'est pas une clé entière : recopie-la avec «\u00a0Copy key\u00a0» dans Buffer");
    const s = await call<State>("etat", {}, key); keep({ key, org: s.org });
    return s;
  },
  forget() { keep(null); },
  start: (name: string, size: number) => call<{ url: string }>("envoi", { name, size, org: kept.value?.org }),
  where: (url: string) => call<{ at: number; asset: string | null }>("ou", { url }),
  post: (b: { asset: string; at: string | null; posts: { net: Net; text: string; title: string }[]; again: boolean }) => call<{ posts: Partial<Record<Net, Post>> }>("publier", { ...b, org: kept.value?.org }),
  follow: (ids: string[]) => call<{ posts: Record<string, Post | null> }>("suivi", { ids }),
  cancel: (ids: string[]) => call<{ left: string[] }>("annuler", { ids }),
  /** one piece of the video; an XMLHttpRequest, the only one that tells how much has already left */
  async piece(url: string, at: number, bytes: ArrayBuffer, onSent: (n: number) => void, signal: AbortSignal): Promise<{ at: number; asset: string | null }> {
    const key = own();
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest(), stop = () => x.abort();
      const off = () => signal.removeEventListener("abort", stop);
      x.open("POST", `${FN}?do=morceau`);
      x.setRequestHeader("apikey", PUBLIC_KEY); x.setRequestHeader("x-cle", key); x.setRequestHeader("Content-Type", "application/octet-stream");
      x.setRequestHeader("x-envoi", url); x.setRequestHeader("x-depuis", String(at));
      x.timeout = 140_000;
      x.upload.onprogress = (e) => onSent(e.loaded);
      x.onload = () => { off(); try { resolve(answer(x.status, x.responseText) as { at: number; asset: string | null }); } catch (e) { reject(e); } };
      x.onerror = x.ontimeout = () => { off(); reject(new ServerError("offline", "Pas de réseau")); };
      x.onabort = () => { off(); reject(new ServerError("stopped", "Envoi arrêté")); };
      signal.addEventListener("abort", stop);
      if (signal.aborted) { off(); reject(new ServerError("stopped", "Envoi arrêté")); return; }
      x.send(bytes);
    });
  },
};
