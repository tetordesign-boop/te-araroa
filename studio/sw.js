// Rushs: the whole app is kept on the phone, so it opens and edits with no signal at all.
// Nothing else goes through here: the rushs never leave the phone (a reel he posts goes to the server directly).
const BUILD = {"id":"mybiox14","files":["assets/archivo-latin-ext-wdth-italic-Cq9u_6Zz.woff2","assets/archivo-latin-ext-wdth-normal-7khWdh9v.woff2","assets/archivo-latin-wdth-italic-BuvkOFDm.woff2","assets/archivo-latin-wdth-normal-DY7AcnAa.woff2","assets/archivo-vietnamese-wdth-italic-DS6JCx7O.woff2","assets/archivo-vietnamese-wdth-normal-rJmnGBSt.woff2","assets/caveat-latin-700-normal-D8_1Nw6V.woff2","assets/caveat-latin-ext-700-normal-DFbRgDry.woff2","assets/index-Bmx8u4h0.js","assets/index-C8Eo_50q.js","assets/index-gq8TcjDr.css","assets/instrument-serif-latin-400-italic-DKMiL14s.woff2","assets/instrument-serif-latin-ext-400-italic-C9HzH3YL.woff2","assets/island-CO0StDCE.js","assets/mediabunny-aac-encoder-D0p_gWgv.js","assets/michroma-latin-400-normal-4gS0VCia.woff2","assets/michroma-latin-ext-400-normal-BeYM1uOO.woff2","assets/opfs-worker-CZQa5RtK.js","icons/apple-touch-icon.png","icons/icon-192.png","icons/icon-512-maskable.png","icons/icon-512.png","icons/icon.svg","index.html","manifest.webmanifest","sfx/LICENSE.txt","sfx/appear-flip-quick.mp3","sfx/appear-poof.mp3","sfx/bass-808-short.mp3","sfx/bass-sub-drop-short.mp3","sfx/boom-hit-medium.mp3","sfx/boom-hit-soft.mp3","sfx/bot-ah.mp3","sfx/bot-giggle.mp3","sfx/bot-grr.mp3","sfx/bot-hey.mp3","sfx/bot-hmm.mp3","sfx/bot-huh.mp3","sfx/bot-laugh.mp3","sfx/bot-m1.mp3","sfx/bot-m2.mp3","sfx/bot-m3.mp3","sfx/bot-m4.mp3","sfx/bot-m5.mp3","sfx/bot-m6.mp3","sfx/bot-m7.mp3","sfx/bot-m8.mp3","sfx/bot-m9.mp3","sfx/bot-n1.mp3","sfx/bot-no.mp3","sfx/bot-oh.mp3","sfx/bot-prout.mp3","sfx/bot-q1.mp3","sfx/bot-q2.mp3","sfx/bot-scream.mp3","sfx/bot-sigh.mp3","sfx/bot-snore.mp3","sfx/bot-ugh.mp3","sfx/bot-wow.mp3","sfx/bot-yay.mp3","sfx/celebration-applause-small.mp3","sfx/celebration-popper.mp3","sfx/cinematic-drum-big.mp3","sfx/click-snap-soft.mp3","sfx/click-tap-soft.mp3","sfx/click-toggle-off-soft.mp3","sfx/click-toggle-on-soft.mp3","sfx/data-countup-medium.mp3","sfx/data-countup-short.mp3","sfx/data-number-land.mp3","sfx/data-tick.mp3","sfx/digital-blip-subtle.mp3","sfx/digital-denied.mp3","sfx/digital-glitch-clear.mp3","sfx/digital-glitch-subtle.mp3","sfx/digital-interference.mp3","sfx/digital-power-down.mp3","sfx/digital-power-up.mp3","sfx/digital-process-subtle.mp3","sfx/digital-radio.mp3","sfx/digital-scan-subtle.mp3","sfx/digital-signal-drop.mp3","sfx/digital-static.mp3","sfx/faller-1s-soft.mp3","sfx/foley-paper-slide.mp3","sfx/foley-paper-touch.mp3","sfx/foley-wood-slide.mp3","sfx/impact-deep-soft.mp3","sfx/impact-heavy-soft.mp3","sfx/impact-light-soft.mp3","sfx/impact-medium-soft.mp3","sfx/keyboard-typing-quick-short.mp3","sfx/mechanical-ratchet-light.mp3","sfx/mechanical-shutter-light.mp3","sfx/mechanical-switch-light.mp3","sfx/money-coin-drop.mp3","sfx/money-coins-pour.mp3","sfx/money-register.mp3","sfx/move-bounce.mp3","sfx/move-spring.mp3","sfx/move-zoom-in.mp3","sfx/notification-error-soft.mp3","sfx/notification-failure-deflate.mp3","sfx/notification-failure-fall.mp3","sfx/notification-failure-knock.mp3","sfx/notification-failure-thud.mp3","sfx/notification-failure-wobble.mp3","sfx/notification-message-in-soft.mp3","sfx/notification-success-chime.mp3","sfx/notification-success-sparkle.mp3","sfx/pop-large-bubble.mp3","sfx/pop-medium-bubble.mp3","sfx/pop-medium-in.mp3","sfx/pop-medium-out.mp3","sfx/pop-small-bubble.mp3","sfx/pop-small-in.mp3","sfx/props-doorbell.mp3","sfx/props-drip.mp3","sfx/props-splash.mp3","sfx/props-tape.mp3","sfx/reverse-whoosh-medium-soft.mp3","sfx/reverse-whoosh-short-soft.mp3","sfx/riser-1s-soft.mp3","sfx/riser-2s-soft.mp3","sfx/shimmer-medium-soft.mp3","sfx/shimmer-short-bright.mp3","sfx/shimmer-short-soft.mp3","sfx/sting-bold-short.mp3","sfx/sting-bright-short.mp3","sfx/sting-minimal-short.mp3","sfx/sting-playful-short.mp3","sfx/sting-warm-short.mp3","sfx/swipe-medium-soft.mp3","sfx/swish-medium.mp3","sfx/swish-soft.mp3","sfx/time-alarm.mp3","sfx/tone-ding-high.mp3","sfx/tone-ding-mid.mp3","sfx/transform-stretch.mp3","sfx/verre-casse.mp3","sfx/verre-fissure.mp3","sfx/whoosh-fast-medium.mp3","sfx/whoosh-fast-soft.mp3","sfx/whoosh-medium-soft.mp3","sfx/whoosh-slow-soft.mp3","sfx/writing-pencil-tick.mp3","sfx/writing-scribble.mp3","sfx/zip-in-soft.mp3","sfx/zip-out-soft.mp3"]};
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

// The previous version's files are kept (only older ones go): a page opened before an update, still on the phone's
// screen, loads its own pieces when it needs them (the video reader on the first import), not the new version's.
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const order = JSON.parse((await (await caches.open("rushs-meta")).match("order").then((r) => r?.text()).catch(() => null)) || "[]").filter((k) => k !== CACHE);
    order.push(CACHE);
    const keep = new Set(order.slice(-2));
    for (const k of await caches.keys()) if (k.startsWith("rushs-") && k !== "rushs-meta" && !keep.has(k)) await caches.delete(k);
    await (await caches.open("rushs-meta")).put("order", new Response(JSON.stringify([...keep])));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(SCOPE)) return;
  // what must always be the newest (which version is online, Claude's files): straight to the network
  if (/\/(version\.json|packs\/)/.test(url.pathname)) return;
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
    // (this version's files, else the previous version's)
    const hit = (await cache.match(req, { ignoreVary: true, ignoreSearch: false })) || (await caches.match(req, { ignoreVary: true }));
    if (hit) return hit;
    const res = await fetch(req);
    if (res.ok && res.status === 200 && /\/assets\//.test(url.pathname)) cache.put(req, res.clone()).catch(() => {});
    return res;
  })());
});
