// The way to Buffer, through the site's own server (supabase/functions/publier): his sign-in (the Carnet's account), the
// Buffer key (typed here once, kept over there), the video in pieces, the posts. Nothing else of Rushs goes out.

import { signal } from "@preact/signals";
import type { Net } from "./model";

export const SERVER: string = import.meta.env?.VITE_SUPABASE_URL || "https://jmedorwtksxxnzwyjvbz.supabase.co";
const PUBLIC_KEY: string = import.meta.env?.VITE_SUPABASE_KEY || "sb_publishable_-XKxRnwVevyUpGjZ9HF0NQ_4B_ykHCx";
const FN = `${SERVER}/functions/v1/publier`;

export class ServerError extends Error { constructor(public code: string, message: string) { super(message); } }
/** no signal, or a server that doesn't answer: worth another try later, on its own */
export const passing = (e: unknown) => e instanceof ServerError && ["offline", "down", "too_many", "server"].includes(e.code);

// ---------------------------------------------------------------- his sign-in, kept on the phone
interface Session { access: string; refresh: string; until: number }
const KEPT = "rushs-session";
const read = (): Session | null => { try { const s = JSON.parse(localStorage.getItem(KEPT) ?? "null"); return s?.refresh ? s : null; } catch { return null; } };
export const session = signal<Session | null>(typeof localStorage === "undefined" ? null : read());
function keep(s: Session | null) {
  session.value = s;
  try { if (s) localStorage.setItem(KEPT, JSON.stringify(s)); else localStorage.removeItem(KEPT); } catch { /* until the app closes */ }
}
async function auth(grant: string, body: unknown): Promise<Session> {
  let r: Response;
  try { r = await fetch(`${SERVER}/auth/v1/token?grant_type=${grant}`, { method: "POST", headers: { apikey: PUBLIC_KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  catch { throw new ServerError("offline", "Pas de réseau : la connexion en demande un peu"); }
  const j = await r.json().catch(() => ({})) as { access_token?: string; refresh_token?: string; expires_in?: number };
  if (r.status >= 500 || r.status === 429) throw new ServerError("down", "Le serveur ne répond pas, réessaie dans un instant");
  if (!r.ok || !j.access_token || !j.refresh_token) throw new ServerError("signin", grant === "password" ? "E-mail ou mot de passe incorrect" : "Reconnecte-toi avec ton compte du Carnet");
  return { access: j.access_token, refresh: j.refresh_token, until: Date.now() + (j.expires_in ?? 3600) * 1000 };
}
export async function signIn(email: string, password: string) { keep(await auth("password", { email: email.trim().toLowerCase(), password })); }
export function signOut() { keep(null); }
let renewing: Promise<Session> | null = null;
async function token(): Promise<string> {
  const s = session.value;
  if (!s) throw new ServerError("signin", "Connecte-toi avec ton compte du Carnet");
  if (s.until > Date.now() + 90_000) return s.access;
  // (one renewal at a time: each one replaces the last)
  renewing ??= auth("refresh_token", { refresh_token: s.refresh }).then((n) => { keep(n); return n; }, (e) => { if (e instanceof ServerError && e.code === "signin") keep(null); throw e; }).finally(() => { renewing = null; });
  return (await renewing).access;
}

// ---------------------------------------------------------------- calls
export interface Channel { id: string; net: Net; name: string; ok: boolean; link: string | null }
export interface State { connected: boolean; channels: Channel[] }
export interface Post { id: string; status: string; at: string | null; link: string | null; error: string | null }

function answer(status: number, text: string): unknown {
  let j: { error?: string; message?: string } | null = null;
  try { j = JSON.parse(text); } catch { /* a page: a hut's network asking to sign in, or the server down */ }
  if (status >= 200 && status < 300 && j) return j;
  if (status === 404 && !j?.message) throw new ServerError("missing", "La partie serveur n'est pas encore en ligne");
  if (j?.error) throw new ServerError(j.error, j.message ?? "Le serveur a refusé");
  throw new ServerError("down", "Le serveur ne répond pas, réessaie dans un instant");
}
async function call<T>(what: string, body: unknown = {}): Promise<T> {
  const t = await token();
  let r: Response;
  try { r = await fetch(`${FN}?do=${what}`, { method: "POST", headers: { apikey: PUBLIC_KEY, Authorization: `Bearer ${t}`, "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
  catch { throw new ServerError("offline", "Pas de réseau"); }
  return answer(r.status, await r.text()) as T;
}
export const server = {
  state: () => call<State>("etat"),
  key: (key: string) => call<State>("cle", { key }),
  forget: () => call<State>("oublier"),
  start: (name: string, size: number) => call<{ url: string }>("envoi", { name, size }),
  where: (url: string) => call<{ at: number; asset: string | null }>("ou", { url }),
  post: (b: { asset: string; at: string | null; posts: { net: Net; text: string; title: string }[]; again: boolean }) => call<{ posts: Partial<Record<Net, Post>> }>("publier", b),
  follow: (ids: string[]) => call<{ posts: Record<string, Post | null> }>("suivi", { ids }),
  cancel: (ids: string[]) => call<{ left: string[] }>("annuler", { ids }),
  /** one piece of the video; an XMLHttpRequest, the only one that tells how much has already left */
  async piece(url: string, at: number, bytes: ArrayBuffer, onSent: (n: number) => void, signal: AbortSignal): Promise<{ at: number; asset: string | null }> {
    const t = await token();
    return new Promise((resolve, reject) => {
      const x = new XMLHttpRequest(), stop = () => x.abort();
      const off = () => signal.removeEventListener("abort", stop);
      x.open("POST", `${FN}?do=morceau`);
      x.setRequestHeader("apikey", PUBLIC_KEY); x.setRequestHeader("Authorization", `Bearer ${t}`); x.setRequestHeader("Content-Type", "application/octet-stream");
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
