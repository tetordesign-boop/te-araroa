// Rushs: the whole app is kept on the phone, so it opens and edits with no signal at all.
// Nothing else goes through here: the rushs never leave the phone.
const BUILD = {"id":"mxgue908","files":["assets/archivo-latin-ext-wdth-normal-7khWdh9v.woff2","assets/archivo-latin-wdth-normal-DY7AcnAa.woff2","assets/archivo-vietnamese-wdth-normal-rJmnGBSt.woff2","assets/caveat-latin-700-normal-D8_1Nw6V.woff2","assets/caveat-latin-700-normal-cPyBTTZN.woff","assets/caveat-latin-ext-700-normal-DFbRgDry.woff2","assets/caveat-latin-ext-700-normal-DjJQd59I.woff","assets/index-26dGGIgO.css","assets/index-Bmx8u4h0.js","assets/index-uVqne9Hy.js","assets/instrument-serif-latin-400-italic-DKMiL14s.woff2","assets/instrument-serif-latin-400-italic-u__WvvIK.woff","assets/instrument-serif-latin-ext-400-italic-C9HzH3YL.woff2","assets/instrument-serif-latin-ext-400-italic-D7-lnxEk.woff","assets/mediabunny-aac-encoder-DScL3TU-.js","assets/poppins-latin-600-normal-BJdTmd5m.woff","assets/poppins-latin-600-normal-zEkxB9Mr.woff2","assets/poppins-latin-700-normal-BVuQR_eA.woff","assets/poppins-latin-700-normal-Qrb0O0WB.woff2","assets/poppins-latin-800-normal-Bd8-pIP1.woff2","assets/poppins-latin-800-normal-YoItoZZV.woff","assets/poppins-latin-ext-600-normal-CAhIAdZj.woff2","assets/poppins-latin-ext-600-normal-Df5ffKXP.woff","assets/poppins-latin-ext-700-normal-DctTR6Tg.woff","assets/poppins-latin-ext-700-normal-cby-RkWa.woff2","assets/poppins-latin-ext-800-normal-CDgOlX-1.woff2","assets/poppins-latin-ext-800-normal-CIZaRbSk.woff","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512-maskable.png","icons/icon-512.png","icons/icon.svg","index.html","manifest.webmanifest"]};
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
