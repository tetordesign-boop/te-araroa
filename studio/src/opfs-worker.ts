// Copies a rush into the app's file area from a worker, with the synchronous access Safari has long offered there
// (the page's own way, createWritable, is missing or unreliable in Safari). Written in pieces: a 4K rush can weigh
// gigabytes and is never held whole in memory. Answers { ok, size } or { ok: false, quota }.

interface SyncHandle {
  write(buf: Uint8Array, o: { at: number }): number;
  truncate(n: number): void;
  flush(): void;
  getSize(): number;
  close(): void;
}

self.onmessage = async (e: MessageEvent<{ key: string; file: Blob }>) => {
  const { key, file } = e.data;
  let h: SyncHandle | null = null;
  try {
    const dir = await navigator.storage.getDirectory();
    const fh = await dir.getFileHandle(key, { create: true });
    h = await (fh as unknown as { createSyncAccessHandle(): Promise<SyncHandle> }).createSyncAccessHandle();
    h.truncate(0);
    const CH = 8 << 20;
    for (let at = 0; at < file.size;) {
      const buf = new Uint8Array(await file.slice(at, at + CH).arrayBuffer());
      for (let off = 0; off < buf.length;) {
        const n = h.write(buf.subarray(off), { at: at + off });
        if (!n) throw new Error("nothing written");
        off += n;
      }
      at += buf.length;
    }
    h.flush();
    const size = h.getSize();
    h.close();
    h = null;
    postMessage({ ok: true, size });
  } catch (err) {
    try { h?.close(); } catch { /* already */ }
    postMessage({ ok: false, quota: err instanceof DOMException && err.name === "QuotaExceededError" });
  }
};
