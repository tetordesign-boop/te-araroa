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
    t.onerror = () => reject(t.error);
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
export async function saveFile(key: string, file: Blob): Promise<void> {
  const dir = await opfs();
  if (dir) {
    try {
      const h = await dir.getFileHandle(key, { create: true });
      const w = await (h as FileSystemFileHandle & { createWritable?: () => Promise<FileSystemWritableFileStream> }).createWritable?.();
      if (w) {
        await file.stream().pipeTo(w as unknown as WritableStream<Uint8Array>);
        await db.put("meta", `where:${key}`, "opfs");
        return;
      }
    } catch (e) {
      await dir.removeEntry(key).catch(() => {});
      if (isQuota(e)) throw new Error("Plus assez de place sur le téléphone pour ce rush");
    }
  }
  await db.put("files", key, file);
  await db.put("meta", `where:${key}`, "idb");
}

export async function loadFile(key: string): Promise<Blob> {
  const where = await db.get<string>("meta", `where:${key}`);
  if (where === "opfs") {
    const dir = await opfs();
    if (dir) {
      try { return await (await dir.getFileHandle(key)).getFile(); } catch { /* below */ }
    }
  }
  const b = await db.get<Blob>("files", key);
  if (!b) throw new Error("Ce fichier n'est plus sur le téléphone");
  return b;
}

export async function deleteFile(key: string): Promise<void> {
  const dir = await opfs();
  if (dir) await dir.removeEntry(key).catch(() => {});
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

const isQuota = (e: unknown) => e instanceof DOMException && (e.name === "QuotaExceededError" || e.code === 22);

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
