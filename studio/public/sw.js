// Rushs: the whole app is kept on the phone, so it opens and edits with no signal at all.
// Nothing else goes through here: the rushs never leave the phone.
const BUILD = { id: "dev", files: [] };
const CACHE = `rushs-${BUILD.id}`;
const SCOPE = new URL("./", self.location.href).href;
const FILES = ["./", ...BUILD.files.filter((f) => f !== "index.html")].map((f) => new URL(f, SCOPE).href);

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(FILES.map(async (url) => {
      try { const res = await fetch(url, { cache: "reload" }); if (res.ok) await cache.put(url, res); } catch (_) { /* next visit */ }
    }));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("rushs-") && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;
  if (req.mode === "navigate") {
    // the newest app when there is signal (quickly), else the one on the phone
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await Promise.race([fetch(req), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 3000))]);
        if (res.ok) { cache.put(SCOPE, res.clone()).catch(() => {}); return res; }
        throw new Error(String(res.status));
      } catch (_) {
        return (await cache.match(SCOPE)) || (await cache.match(req)) || fetch(req);
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(req, { ignoreVary: true, ignoreSearch: false });
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && res.status === 200 && /\/assets\//.test(url.pathname)) cache.put(req, res.clone()).catch(() => {});
    return res;
  })());
});
