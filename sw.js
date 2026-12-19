// Service worker: instant reloads, an offline shell for the "Carnet" (Ewan's admin on the trail),
// and caching of map tiles & photos so repeat visits cost less bandwidth.
const SHELL = "shell-v2"; // the HTML pages (never trimmed: the Carnet must open with no signal)
const ASSETS = "assets-v1"; // hashed JS/CSS/fonts: safe to keep forever, trimmed by count
// (v2: December 2026, the relief moved to Mapterhorn; the old cache, thousands of tiles, goes)
const TILES = "tiles-v2";
const MEDIA = "media-v1";
const DATA = "data-v1";
const KEEP = [SHELL, ASSETS, TILES, MEDIA, DATA];
const SCOPE = new URL("./", self.location.href).href;
const SHELL_FILES = ["./", "./index.html", "./admin/", "./admin/index.html", "./manifest.webmanifest", "./admin/manifest.webmanifest"];
const NAV_TIMEOUT_MS = 3500;
// This version's files (its code, styles and fonts), written in at build time (vite.config.js `precacheList`): they
// are all fetched when this worker installs, so the pages open with no signal even if they were never fully loaded
// with one. A new version of the site is a new worker, which fetches its own.
const BUILD = {"id":"42468f4feb59","files":["assets/Diag-C4vPnkZV.js","assets/MapPicker-BWozvGKl.js","assets/PhotoTunnel-CHzA3wT7.js","assets/PointsMap-DBFThC5m.js","assets/TrailSections-Qw5IQA54.js","assets/_commonjsHelpers-Cpj98o6Y.js","assets/_virtual_activation-CN3MY8is.js","assets/admin-BqZ4J1hE.js","assets/admin-ilCPEXZP.css","assets/archivo-latin-ext-wdth-italic-Cq9u_6Zz.woff2","assets/archivo-latin-ext-wdth-normal-7khWdh9v.woff2","assets/archivo-latin-wdth-italic-BuvkOFDm.woff2","assets/archivo-latin-wdth-normal-DY7AcnAa.woff2","assets/archivo-vietnamese-wdth-normal-rJmnGBSt.woff2","assets/full.esm-DoFl4RTa.js","assets/glassArt.worker-Do_nP_Vt.js","assets/index-0UN-Oe4M.js","assets/index-BjlPKqNY.js","assets/main-BIC6gaLj.css","assets/main-GxkguhXH.js","assets/map-B13BtXWp.js","assets/michroma-latin-400-normal-4gS0VCia.woff2","assets/michroma-latin-ext-400-normal-BeYM1uOO.woff2","assets/mock--0c9qfIJ.js","assets/photoswipe-DZU1WGtr.css","assets/photoswipe-lightbox.esm-ChnMenJc.js","assets/photoswipe.esm-BXDdABy_.js","assets/style-DNVN2dqC.css","assets/style-NZPsSvAg.js","assets/weather-BKCDUnPg.js","assets/weather-Bc26I2Jw.css"]};
const CURRENT = new Set(BUILD.files.map((f) => new URL(f, SCOPE).href));
// a file is found by its address alone: a page asks for its code with headers (Origin…) that the worker's own fetch
// at install didn't send, and a "Vary" on the reply would otherwise make the copy on the phone not count
const ANY = { ignoreVary: true };
// files of the site that keep their names when they change (the icons, the manifest, the link preview), unlike
// the hashed files in assets/
const UNHASHED = /\.(png|svg|webmanifest|jpg)$/;
const unhashed = (path) => UNHASHED.test(path) && !/\/assets\//.test(path);

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil((async () => {
    // the code first, then the pages that use it (fresh, not the browser's ten-minute copy): never a page whose
    // code isn't on the phone
    const assets = await caches.open(ASSETS);
    await Promise.all([...CURRENT].map(async (url) => {
      if (await assets.match(url, ANY)) return; // (a font that hasn't changed: already here)
      try { const res = await fetch(url, { cache: "reload" }); if (res.ok) await assets.put(url, res); } catch (_) { /* next time */ }
    }));
    const shell = await caches.open(SHELL);
    await Promise.all(SHELL_FILES.map(async (f) => {
      try { const res = await fetch(new Request(f, { cache: "reload" })); if (res.ok) await shell.put(new URL(f, SCOPE).href, res); } catch (_) { /* keep the old copy */ }
    }));
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // only this worker's own old caches (the Carnet keeps its own, e.g. the full trail for offline use)
    const mine = /^(shell|assets|tiles|media|data)-v\d+$/;
    await Promise.all(keys.filter((k) => mine.test(k) && !KEEP.includes(k)).map((k) => caches.delete(k)));
    // a new version of the site may bring new icons under the same names: they come fresh next time they are asked for
    const assets = await caches.open(ASSETS);
    for (const k of await assets.keys()) if (unhashed(new URL(k.url).pathname)) await assets.delete(k);
    // the page is asked for while this worker is still waking up, not after (see navigate)
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {});
    await self.clients.claim();
  })());
});

/**
 * Keep at most `max` entries, the oldest going first, but never this version's own files; down to nine tenths, so it
 * isn't needed again with the next file. Listing a cache of thousands of tiles is slow on a phone: it was done after
 * every tile and held up the worker, so every other tile waited behind it. Now at most once a minute per cache.
 */
const trimmedAt = {};
function trim(cacheName, max) {
  const now = Date.now();
  if (now - (trimmedAt[cacheName] || 0) < 60_000) return Promise.resolve();
  trimmedAt[cacheName] = now;
  return (async () => {
    const cache = await caches.open(cacheName);
    const keys = (await cache.keys()).filter((k) => !CURRENT.has(k.url));
    if (keys.length <= max) return;
    const over = keys.length - Math.floor(max * 0.9);
    for (let i = 0; i < over; i++) await cache.delete(keys[i]);
  })();
}

/** The code and styles a page asks for in its HTML (assets/…), as full addresses. */
function assetsOf(html, base) {
  const out = new Set();
  for (const m of html.matchAll(/(?:src|href)="([^"]*assets\/[^"]+)"/g)) out.add(new URL(m[1], base).href);
  return [...out];
}

/**
 * A fresh page from the network replaces the copy on the phone only once the code it asks for is on the phone too
 * (else, opened later with no signal, it would stay black).
 */
async function keepPage(cache, req, res) {
  try {
    const html = await res.clone().text();
    const assets = await caches.open(ASSETS);
    for (const url of assetsOf(html, req.url)) {
      if (await assets.match(url, ANY)) continue;
      const a = await fetch(url);
      if (!a.ok) return;
      await assets.put(url, a);
    }
    await cache.put(req, res);
  } catch (_) { /* no signal halfway: the old copy stays, with its code */ }
}

/**
 * Pages: fresh from the network when it answers quickly; otherwise (one bar of signal on the trail,
 * or none) the copy on the phone right away, and the network copy, if it ever arrives, is kept for next time.
 */
async function navigate(event) {
  const req = event.request;
  // the browser has already asked for the page while the worker woke up (navigation preload): that answer, else ask now
  const network = Promise.resolve(event.preloadResponse).then((pre) => pre || fetch(req));
  const cache = await caches.open(SHELL);
  event.waitUntil(network.then((res) => (res.ok && (res.type === "basic" || res.type === "default") ? keepPage(cache, req, res.clone()) : undefined), () => {}));
  const fallback = async () => {
    const hit = await cache.match(req, { ignoreSearch: true, ignoreVary: true });
    if (hit) return hit;
    const admin = new URL(req.url).pathname.includes("/admin");
    return cache.match(new URL(admin ? "admin/index.html" : "index.html", SCOPE).href, ANY);
  };
  let timer;
  const slow = new Promise((resolve) => { timer = setTimeout(resolve, NAV_TIMEOUT_MS, "slow"); });
  try {
    const first = await Promise.race([network, slow]);
    if (first !== "slow") return first;
    const hit = await fallback();
    return hit || (await network); // nothing on the phone yet: keep waiting for the network
  } catch (e) {
    const hit = await fallback();
    if (hit) return hit;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

// Mapterhorn has no tile for open sea (it answers 404): the phone gets a flat tile at sea level instead (512 px,
// lossless WebP, 52 bytes), kept like the others, so it isn't asked for again and the relief has no hole.
const SEA = Uint8Array.from(atob("UklGRiwAAABXRUJQVlA4TCAAAAAv/8F/AAcQBYz+BwQCyf7eMxTR/4z//Oc///nPf/7zfw=="), (c) => c.charCodeAt(0));
async function reliefTile(req) {
  const cache = await caches.open(TILES);
  const hit = await cache.match(req, ANY);
  if (hit) return hit;
  let res = await fetch(req);
  if (res.status === 404) res = new Response(SEA, { status: 200, headers: { "Content-Type": "image/webp", "Access-Control-Allow-Origin": "*" } });
  if (res.ok && res.status === 200) cache.put(req, res.clone()).then(() => trim(TILES, 3000)).catch(() => {});
  return res;
}

async function cacheFirst(req, cacheName, max) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req, ANY);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.status === 200) {
    cache.put(req, res.clone()).then(() => max && trim(cacheName, max)).catch(() => {});
  }
  return res;
}

async function staleWhileRevalidate(event, cacheName, max) {
  const req = event.request;
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const refresh = fetch(req).then((res) => {
    if (res.ok && res.status === 200) cache.put(req, res.clone()).then(() => max && trim(cacheName, max)).catch(() => {});
    return res;
  });
  if (hit) {
    event.waitUntil(refresh.then(() => {}, () => {}));
    return hit;
  }
  return refresh;
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  // Rushs (the video editor under studio/) is its own app with its own worker: nothing of it goes through here
  if (url.origin === self.location.origin && url.pathname.startsWith(new URL("studio/", SCOPE).pathname)) return;

  if (req.mode === "navigate" && url.origin === self.location.origin) {
    event.respondWith(navigate(event));
    return;
  }
  if (url.origin === self.location.origin) {
    if (/\/data\/[^/]+\.json$/.test(url.pathname)) { event.respondWith(staleWhileRevalidate(event, DATA)); return; }
    if (unhashed(url.pathname)) event.respondWith(staleWhileRevalidate(event, ASSETS, 200)); // the copy on the phone now, a fresh one for next time
    else if (/\/assets\//.test(url.pathname) || /\.woff2$/.test(url.pathname)) event.respondWith(cacheFirst(req, ASSETS, 200));
    return;
  }
  if (url.host === "tiles.mapterhorn.com") { event.respondWith(reliefTile(req)); return; }
  if (/server\.arcgisonline\.com$/.test(url.host) || url.pathname.includes("/elevation-tiles-prod/") || url.host === "basemaps.linz.govt.nz") {
    // aerial imagery and relief don't change during a season: no need to download a tile twice
    event.respondWith(cacheFirst(req, TILES, 3000));
    return;
  }
  if (url.host === "tiles.openfreemap.org") {
    // the map's description changes with each weekly build; its tiles and fonts live at versioned addresses
    if (/\.(pbf|mvt)$/.test(url.pathname)) event.respondWith(cacheFirst(req, TILES, 3000));
    else event.respondWith(staleWhileRevalidate(event, DATA));
    return;
  }
  // (films and voice notes are read in pieces as they play: left to the network)
  if (url.pathname.includes("/storage/v1/object/public/media/") && !/\.(mp4|mov|webm|m4a|aac|ogg|mp3)$/i.test(url.pathname)) {
    event.respondWith(cacheFirst(req, MEDIA, 600));
    return;
  }
  if (url.pathname.endsWith("/storage/v1/object/public/site/trail.json")) {
    event.respondWith(staleWhileRevalidate(event, DATA));
  }
});

// ---------------------------------------------------------------- notifications
// A day published: the "push" server function sends {title, body, url, tag, icon} (src/lib/push.ts signs the phone
// up). A tap opens the day: in the site if it is already open, else in a new window. My own alerts (a sponsor, a
// note, a question: src/admin/alerts.ts signs the Carnet up) open the Carnet, on the page they are about.
self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch (_) { d = { body: event.data ? event.data.text() : "" }; }
  const scope = self.registration.scope;
  event.waitUntil(self.registration.showNotification(d.title || "Te Araroa", {
    body: d.body || "",
    icon: d.icon || new URL("icons/ecran/icon-192.png", scope).href,
    badge: new URL("icons/ecran/icon-192.png", scope).href,
    tag: d.tag || "te-araroa",
    data: { url: d.url || scope },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const scope = self.registration.scope;
  const url = new URL((event.notification.data && event.notification.data.url) || scope, scope).href;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (url.includes("/admin/")) {
      // the Carnet already open: it goes to that page; else the Carnet opens there
      const carnet = open.find((c) => c.url.includes("/admin/"));
      if (carnet) {
        await carnet.focus();
        carnet.postMessage({ type: "open", url });
        return;
      }
      await self.clients.openWindow(url);
      return;
    }
    // the site itself (not the Carnet, which lives under admin/)
    const site = open.find((c) => c.url.startsWith(scope) && !c.url.includes("/admin/"));
    if (site) {
      await site.focus();
      site.postMessage({ type: "open", url });
      return;
    }
    await self.clients.openWindow(url);
  })());
});
