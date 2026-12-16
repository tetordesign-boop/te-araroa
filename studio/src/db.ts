// The phone's own database (IndexedDB): the rushs and songs (as files), the projects and every version of the style.
// Nothing is sent anywhere.

import type { Project, Style } from "./types";

const NAME = "rushs";
const VERSION = 1;
type StoreName = "files" | "projects" | "styles" | "meta";

let dbp: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of ["files", "projects", "styles", "meta"]) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
    };
    req.onsuccess = () => {
      const db = req.result;
      // another tab with a newer version: let it go
      db.onversionchange = () => { db.close(); dbp = null; };
      resolve(db);
    };
    req.onerror = () => { dbp = null; reject(req.error); };
    req.onblocked = () => { dbp = null; reject(new Error("La base de l'app est bloquée par un autre onglet")); };
  });
  return dbp;
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return open().then((db) => new Promise<T>((resolve, reject) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let result: T;
    const r = run(s);
    if (r) r.onsuccess = () => { result = r.result; };
    t.oncomplete = () => resolve(result);
    // (Safari can report an error with nothing in it: a message all the same)
    t.onerror = () => reject(t.error ?? (r as IDBRequest | undefined)?.error ?? new Error("La base du téléphone a refusé l'écriture"));
    t.onabort = () => reject(t.error ?? new Error("Écriture annulée (plus de place sur le téléphone ?)"));
  }));
}

export const db = {
  get: <T>(store: StoreName, key: string) => tx<T | undefined>(store, "readonly", (s) => s.get(key) as IDBRequest<T | undefined>),
  put: (store: StoreName, key: string, value: unknown) => tx<IDBValidKey>(store, "readwrite", (s) => s.put(value, key)),
  del: (store: StoreName, key: string) => tx<undefined>(store, "readwrite", (s) => s.delete(key)),
  all: <T>(store: StoreName) => tx<T[]>(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>),
  keys: (store: StoreName) => tx<IDBValidKey[]>(store, "readonly", (s) => s.getAllKeys()),
};

/**
 * A rush or a song is copied on the phone, so the project still works tomorrow (Photos only lends a temporary copy).
 * The browser's file area (OPFS) first: the file is streamed in, never held whole in memory (a 4K rush can weigh
 * gigabytes). The database as a fallback.
 */
export async function saveFile(key: string, file: Blob): Promise<Where> {
  const dir = await opfs();
  if (dir) {
    // the file area: written from the page (Chrome), else by a small worker (Safari)
    if ((await opfsFromPage(dir, key, file)) || (await opfsFromWorker(key, file))) {
      await db.put("meta", `where:${key}`, "opfs");
      return "opfs";
    }
  }
  // the database
  try {
    await db.put("files", key, file);
    await db.put("meta", `where:${key}`, "idb");
    return "idb";
  } catch (e) {
    if (isQuota(e)) throw new Error("Plus assez de place sur le téléphone pour ce rush");
  }
  // nothing on the phone would take it: kept while the app stays open, rather than not at all
  memory.set(key, file);
  await db.put("meta", `where:${key}`, "mem").catch(() => {});
  return "mem";
}
export type Where = "opfs" | "idb" | "mem";
const memory = new Map<string, Blob>();

const QUOTA = "Plus assez de place sur le téléphone pour ce rush";

function within<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

async function opfsFromPage(dir: FileSystemDirectoryHandle, key: string, file: Blob): Promise<boolean> {
  let h: FileSystemFileHandle;
  try { h = await dir.getFileHandle(key, { create: true }); } catch { return false; }
  const create = (h as FileSystemFileHandle & { createWritable?: () => Promise<FileSystemWritableFileStream> }).createWritable;
  if (typeof create !== "function") return false;
  let w: FileSystemWritableFileStream | null = null;
  try {
    w = await within(create.call(h), 10_000);
    const CH = 8 << 20;
    for (let at = 0; at < file.size; at += CH) await within(w.write(new Uint8Array(await file.slice(at, at + CH).arrayBuffer())), 60_000);
    await within(w.close(), 60_000);
    // (all of it: a short file would only fail later, in the middle of a montage)
    if ((await h.getFile()).size !== file.size) throw new Error("short");
    return true;
  } catch (e) {
    try { await w?.abort(); } catch { /* closed */ }
    await dir.removeEntry(key).catch(() => {});
    if (isQuota(e)) throw new Error(QUOTA);
    return false;
  }
}

async function opfsFromWorker(key: string, file: Blob): Promise<boolean> {
  let worker: Worker;
  try { worker = new Worker(new URL("./opfs-worker.ts", import.meta.url), { type: "module" }); } catch { return false; }
  try {
    const r = await within(new Promise<{ ok: boolean; size?: number; quota?: boolean }>((resolve) => {
      worker.onmessage = (e) => resolve(e.data);
      worker.onerror = () => resolve({ ok: false });
      worker.postMessage({ key, file });
    }), 15 * 60_000);
    if (r.quota) throw new Error(QUOTA);
    if (r.ok && r.size === file.size) return true;
  } catch (e) {
    if ((e as Error)?.message === QUOTA) throw e;
  } finally {
    worker.terminate();
  }
  const dir = await opfs();
  await dir?.removeEntry(key).catch(() => {});
  return false;
}

export async function loadFile(key: string): Promise<Blob> {
  const where = await db.get<string>("meta", `where:${key}`);
  if (where === "opfs") {
    const dir = await opfs();
    if (dir) {
      try { return await (await dir.getFileHandle(key)).getFile(); } catch { /* below */ }
    }
  }
  const kept = memory.get(key);
  if (kept) return kept;
  const b = await db.get<Blob>("files", key).catch(() => undefined);
  if (!b) throw new Error(where === "mem" ? "Ce rush n'était gardé que le temps d'ouvrir l'app : ajoute-le à nouveau" : "Ce fichier n'est plus sur le téléphone");
  return b;
}

export async function deleteFile(key: string): Promise<void> {
  const dir = await opfs();
  if (dir) await dir.removeEntry(key).catch(() => {});
  memory.delete(key);
  await db.del("files", key).catch(() => {});
  await db.del("meta", `where:${key}`).catch(() => {});
}

let opfsDir: Promise<FileSystemDirectoryHandle | null> | null = null;
function opfs(): Promise<FileSystemDirectoryHandle | null> {
  opfsDir ??= (async () => {
    try { return await navigator.storage.getDirectory(); } catch { return null; }
  })();
  return opfsDir;
}

const isQuota = (e: unknown) => (e instanceof DOMException && (e.name === "QuotaExceededError" || e.code === 22)) || (e as Error)?.message === QUOTA;

/** What went wrong, in words, whatever was thrown (Safari sometimes throws nothing at all). */
export const errText = (e: unknown, fallback = "erreur inconnue") => (e instanceof Error ? e.message : e == null ? "" : String(e)) || fallback;

export const saveProject = (p: Project) => db.put("projects", p.id, JSON.parse(JSON.stringify(p)));
export const loadProjects = () => db.all<Project>("projects");
export const deleteProject = (id: string) => db.del("projects", id);

export const saveStyle = (s: Style) => db.put("styles", String(s.version), s);
export const loadStyles = () => db.all<Style>("styles");

export async function storageInfo(): Promise<{ used: number; quota: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    return e ? { used: e.usage ?? 0, quota: e.quota ?? 0 } : null;
  } catch {
    return null;
  }
}
