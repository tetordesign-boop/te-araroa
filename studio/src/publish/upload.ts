// A video sent in pieces, over a trail's network: small pieces when it's slow, bigger ones when it's good. When the
// signal goes, it waits; when it's back, it asks where it was and carries on from there.

import { passing, ServerError } from "./server";

export interface Way {
  start(name: string, size: number): Promise<{ url: string }>;
  where(url: string): Promise<{ at: number; asset: string | null }>;
  piece(url: string, at: number, bytes: ArrayBuffer, onSent: (n: number) => void, signal: AbortSignal): Promise<{ at: number; asset: string | null }>;
}
export interface Hooks {
  /** the upload's address and how far it got: kept, to carry on after the app was closed */
  keep(url: string | undefined, sent: number): void;
  progress(sent: number, waiting: boolean): void;
  /** until the signal may be back (the phone says so, or some seconds) */
  pause(seconds: number, signal: AbortSignal): Promise<void>;
}
const KB = 1024, MIN = 256 * KB, MAX = 8 * KB * KB;

export async function upload(way: Way, blob: Blob, name: string, from: { url?: string; sent: number }, hooks: Hooks, signal: AbortSignal): Promise<string> {
  let url = from.url, at = from.sent, size = KB * KB, tries = 0, lost = !!url;
  const stopped = () => { if (signal.aborted) throw new ServerError("stopped", "Envoi arrêté"); };
  for (;;) {
    stopped();
    try {
      if (!url) { url = (await way.start(name, blob.size)).url; at = 0; hooks.keep(url, 0); }
      else if (lost) {
        const w = await way.where(url);
        if (w.asset) return w.asset;
        // (all of it is there but its id was lost on the way: it starts again)
        if (w.at >= blob.size) { url = undefined; hooks.keep(undefined, 0); continue; }
        at = w.at;
      }
      lost = false;
      // (the last piece is a small one: its answer carries the video's id, the one answer not to lose)
      const rest = blob.size - at, now = size >= rest && rest > MIN ? rest - MIN : size;
      const bytes = await blob.slice(at, at + now).arrayBuffer(), t0 = Date.now(), base = at;
      hooks.progress(at, false);
      const r = await way.piece(url, at, bytes, (n) => hooks.progress(Math.min(blob.size, base + n), false), signal);
      if (r.asset) { hooks.progress(blob.size, false); return r.asset; }
      if (r.at >= blob.size) { lost = true; if (++tries > 6) throw new ServerError("refused", "Buffer a reçu la vidéo sans la confirmer"); continue; }
      at = r.at; tries = 0; hooks.keep(url, at); hooks.progress(at, false);
      const s = (Date.now() - t0) / 1000;
      if (s < 5) size = Math.min(MAX, size * 2); else if (s > 25) size = Math.max(MIN, size / 2);
    } catch (e) {
      stopped();
      if (e instanceof ServerError && e.code === "gone" && url) { url = undefined; at = 0; hooks.keep(undefined, 0); if (++tries > 4) throw e; continue; }
      if (!passing(e)) throw e;
      lost = !!url; tries++; size = Math.max(MIN, size / 2);
      hooks.progress(at, true);
      await hooks.pause(Math.min(60, 2 ** Math.min(6, tries)), signal);
    }
  }
}
