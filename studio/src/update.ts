// Keeping Rushs up to date on the phone. The app is kept offline (sw.js), so an open or recently opened Rushs can be a
// version behind; when a newer one is online it says so, and one tap loads it. A file from Claude that uses pieces this
// version doesn't know asks for the update too (rather than silently leaving them out).
import { signal } from "@preact/signals";

declare const __RUSHS_BUILD__: string;
/** this build's id (base-36 time of the build), "dev" in development */
export const BUILD: string = typeof __RUSHS_BUILD__ === "string" ? __RUSHS_BUILD__ : "dev";
/** when this version was built, for the version line ("21/12 à 22h05") */
export function builtAt(): string {
  const t = parseInt(BUILD, 36);
  if (!Number.isFinite(t) || t < 1.6e12) return "dev";
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}/${p(d.getMonth() + 1)} à ${p(d.getHours())}h${p(d.getMinutes())}`;
}

export const updateReady = signal(false);

/** Whether a newer Rushs is online (version.json, never kept offline). */
export async function checkUpdate(): Promise<boolean> {
  if (BUILD === "dev") return false;
  try {
    const url = new URL(`version.json?t=${Date.now()}`, new URL(import.meta.env.BASE_URL, location.href));
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) return false;
    const v = (await r.json()) as { id?: unknown };
    if (typeof v.id === "string" && v.id && v.id !== BUILD) { updateReady.value = true; return true; }
  } catch (_) { /* no network: nothing to say */ }
  return false;
}

/** Loads the newest Rushs: the new worker takes over, then the page reloads (in any case after a few seconds). */
export async function applyUpdate(): Promise<void> {
  let done = false;
  const go = () => { if (!done) { done = true; location.reload(); } };
  try {
    navigator.serviceWorker?.addEventListener("controllerchange", go);
    const reg = await navigator.serviceWorker?.getRegistration();
    await reg?.update();
  } catch (_) { /* the reload below still fetches the new page when there is network */ }
  setTimeout(go, 4000);
}

/** Checks now and each time Rushs comes back to the screen. */
export function watchUpdates(): void {
  void checkUpdate();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") void checkUpdate(); });
}
