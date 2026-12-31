// Screenshots of the site with the real map (run in GitHub Actions, which can reach the tile servers).
// Usage: node scripts/qa/shots.mjs <outdir> [only-prefix]
import { chromium } from "playwright";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

// which views to take: all, or the ids starting with one of the prefixes in scripts/qa/only.txt (one per line)
const onlyFile = new URL("./only.txt", import.meta.url);
const [, , OUT = "/tmp/shots", only = process.env.ONLY ?? (existsSync(onlyFile) ? readFileSync(onlyFile, "utf8") : "")] = process.argv;
const prefixes = only.split(/[\s,]+/).filter(Boolean);
mkdirSync(OUT, { recursive: true });
// the address to photograph: the local dev server, or (scripts/qa/base.txt) the site as it is online
const baseFile = new URL("./base.txt", import.meta.url);
const BASE = process.env.BASE || (existsSync(baseFile) ? readFileSync(baseFile, "utf8").trim() : "") || "http://localhost:5173/";
// WebKit (Safari's engine, what every iPhone browser runs) for the scenes that ask for it, launched only then
let wkBrowser = null;
const engineFor = async (s) => {
  if (s.engine !== "webkit") return browser;
  if (!wkBrowser) { const { webkit } = await import("playwright"); wkBrowser = await webkit.launch(); }
  return wkBrowser;
};
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const mobile = (dark, locale = "fr-FR") => ({ viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: dark ? "dark" : "light", locale, timezoneId: "Pacific/Auckland", userAgent: IPHONE });
const desktop = (dark) => ({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, colorScheme: dark ? "dark" : "light", locale: "fr-FR", timezoneId: "Pacific/Auckland" });
// a phone held sideways, and an iPad held upright (Safari on iPad says it is a Mac)
const sideways = () => ({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: "fr-FR", timezoneId: "Pacific/Auckland", userAgent: IPHONE });
const tablet = () => ({ viewport: { width: 820, height: 1180 }, deviceScaleFactor: 1, hasTouch: true, locale: "fr-FR", timezoneId: "Pacific/Auckland" });

const grip = async (p, n = 1) => { for (let i = 0; i < n; i++) { await p.click(".sheet__grip"); await p.waitForTimeout(700); } };
/** wait until the map has loaded what it needs for the current view */
async function settle(p, extra = 1500, timeout = 40000) {
  await p.waitForFunction(() => { const m = window.__tm?.map; return !!m && !m.isMoving() && m.loaded() && m.areTilesLoaded(); }, null, { timeout, polling: 500 }).catch(() => {});
  await p.waitForTimeout(extra);
}
/** the switches a visitor would flip, without clicking (clicks are flaky while software WebGL keeps the page busy) */
const ui = (fn, arg) => (p) => p.evaluate(([fn, arg]) => { const u = window.__ui; return new Function("u", "arg", fn)(u, arg); }, [fn, arg]);
const half = ui("u.detent.value = 'half'");
const full = ui("u.detent.value = 'full'");
const tap = (sel) => (p) => p.evaluate((sel) => document.querySelector(sel)?.click(), sel);
// (claimCamera: the arrival flight must not take the camera back)
const camera = (p, c) => p.evaluate((c) => { window.__tm?.claimCamera(); window.__tm?.map.jumpTo(c); }, c);
// (with the marker that the aerial view became the default here, so the base asked for is kept)
const prefs = (v) => (p) => p.addInitScript((v) => { try { localStorage.setItem("map-prefs-v1", JSON.stringify(v)); localStorage.setItem("map-sat-default", "1"); } catch (_) {} }, v);
const click = (sel) => (p) => p.click(sel);
const wait = (ms) => (p) => p.waitForTimeout(ms);
const seq = (...fs) => async (p) => { for (const f of fs) await f(p); };
/** reload while listening: the REST answers (status, table or function) and the realtime replies (status, topic) */
const watchData = async (p) => {
  const log = [];
  p.on("response", (r) => { const u = r.url(); if (u.includes("/rest/v1/")) log.push(`${r.status()} ${u.split("/rest/v1/")[1].split("?")[0]}`); });
  p.on("websocket", (ws) => {
    log.push(`ws open ${ws.url().split("?")[0].split("/").slice(-2).join("/")}`);
    ws.on("framereceived", (f) => { const t = String(f.payload); if (t.includes("phx_reply")) log.push(`ws reply ${(t.match(/"status":"(\w+)"/) || [])[1] || "?"} ${(t.match(/"topic":"([^"]+)"/) || [])[1] || ""}`); });
  });
  p.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") log.push(`console ${m.type()}: ${m.text().slice(0, 140)}`); });
  await p.reload({ waitUntil: "domcontentloaded" });
  await p.waitForTimeout(14000);
  await p.evaluate((l) => { window.__qa = l.join(" | "); }, log);
};
/**
 * How the map loads on a phone, from an empty cache: every request (host, size, time, failures) and when the map
 * is created, first drawn and first idle. pre (before the page opens) listens and can slow the network like 4G;
 * act (after the wait) puts the summary in window.__qa for the log.
 */
const perfPre = (net, id) => async (p) => {
  const t0 = (p.__t0 = Date.now()), reqs = (p.__reqs = []); p.__id = id;
  if (net) {
    const cdp = await p.context().newCDPSession(p);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions", { offline: false, ...net });
  }
  const started = new Map();
  p.on("request", (r) => started.set(r, Date.now() - t0));
  p.on("requestfinished", async (r) => {
    const at = Date.now() - t0;
    const st = started.get(r) ?? 0;
    try { const z = await r.sizes(); const tm = r.timing(); reqs.push({ u: r.url(), b: z.responseBodySize + z.responseHeadersSize, ms: Math.round(tm.responseEnd), at, st }); } catch (_) { reqs.push({ u: r.url(), at, st }); }
  });
  p.on("requestfailed", (r) => reqs.push({ u: r.url(), fail: r.failure()?.errorText || "failed", at: Date.now() - t0, st: started.get(r) ?? 0 }));
  await p.addInitScript(() => {
    const t = (window.__perf = {});
    const iv = setInterval(() => {
      const m = window.__tm?.map; if (!m) return;
      if (t.map == null) {
        t.map = Math.round(performance.now());
        if (m.loaded()) t.load = t.map; else m.once("load", () => (t.load = Math.round(performance.now())));
        m.once("idle", () => (t.idle = Math.round(performance.now())));
        m.on("idle", () => (t.lastIdle = Math.round(performance.now())));
        m.on("data", (e) => { if (e.dataType === "source" && e.tile) t.tiles = (t.tiles || 0) + 1; });
      }
      if (t.map != null) { t.fullyLoaded ??= m.areTilesLoaded() && m.loaded() ? Math.round(performance.now()) : undefined; }
      if (performance.now() > 60000) clearInterval(iv);
    }, 100);
  });
};
const DEM_PROBE = {
  mapterhorn: (z, x, y) => `https://tiles.mapterhorn.com/${z}/${x}/${y}.webp`,
  s3: (z, x, y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`,
};
const probeDem = async (p) => {
  const cdp = await p.context().newCDPSession(p);
  await cdp.send("Network.enable");
  const proto = new Map();
  cdp.on("Network.responseReceived", (e) => proto.set(e.response.url, `${e.response.protocol} ${e.response.status} ${(e.response.headers["server"] || e.response.headers["Server"] || "")} cf=${e.response.headers["cf-cache-status"] || "-"} ray=${(e.response.headers["cf-ray"] || "-").split("-")[1] || "-"} xc=${e.response.headers["x-cache"] || "-"} age=${e.response.headers["age"] || "-"} cc=${e.response.headers["cache-control"] || "-"} acao=${e.response.headers["access-control-allow-origin"] || "-"} ct=${e.response.headers["content-type"] || "-"}`));
  // which zooms exist over the trail (Havelock, Arthur's Pass, Queenstown)
  const spots = [[173.77, -41.28], [171.56, -42.94], [168.66, -45.03]];
  const tile = (lon, lat, z) => { const n = 2 ** z; return [z, Math.floor((lon + 180) / 360 * n), Math.floor((1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2 * n)]; };
  const list = [];
  for (const [lon, lat] of spots) for (const z of [10, 12, 13, 14, 15, 16]) list.push(tile(lon, lat, z));
  // tiles of open sea around the island (the overview asks for them)
  list.push([5, 31, 21], [5, 30, 19], [7, 124, 79], [7, 126, 81], ...[[164, -40], [175, -44], [170, -49]].map(([lon, lat]) => tile(lon, lat, 8)));
  const one = (url) => p.evaluate(async (u) => {
    const t = performance.now();
    try { const r = await fetch(u, { cache: "no-store" }); const b = await r.arrayBuffer(); return `${r.status} ${b.byteLength}B ${Math.round(performance.now() - t)}ms`; }
    catch (e) { return `ERR ${e} ${Math.round(performance.now() - t)}ms`; }
  }, url);
  const out = [];
  for (const [name, f] of Object.entries(DEM_PROBE)) for (const [z, x, y] of list) { const u = f(z, x, y); out.push(`${name} ${z}/${x}/${y}: ${await one(u)} | ${proto.get(u) || "?"}`); }
  // a burst like the map asks for: 16 tiles at once around Havelock, cold then again
  for (const [name, f] of Object.entries(DEM_PROBE)) for (const round of ["cold", "again"]) {
    const [z, x0, y0] = tile(173.77, -41.28, 12);
    const urls = []; for (let dx = -2; dx < 2; dx++) for (let dy = -2; dy < 2; dy++) urls.push(f(z, x0 + dx, y0 + dy));
    const r = await p.evaluate(async (us) => {
      const t = performance.now(); const each = await Promise.all(us.map(async (u) => { const s = performance.now(); try { const r = await fetch(u, { cache: "no-store" }); await r.arrayBuffer(); return Math.round(performance.now() - s); } catch (_) { return -1; } }));
      return `all ${Math.round(performance.now() - t)}ms, each ${each.join(",")}`;
    }, urls);
    out.push(`BURST ${name} ${round} z12x16: ${r}`);
  }
  writeFileSync(`${OUT}/probe-dem.txt`, out.join("\n") + "\n");
  await p.evaluate((x) => { window.__qa = x; }, out.filter((l) => l.startsWith("BURST")).join(" | "));
};
const filmLoad = (times) => async (p) => {
  const t0 = p.__t0 || Date.now();
  for (const t of times) {
    const wait = t * 1000 - (Date.now() - t0);
    if (wait > 0) await p.waitForTimeout(wait);
    await p.screenshot({ path: `${OUT}/${p.__id}-${String(t).padStart(2, "0")}s.png` }).catch(() => {});
  }
  await perfReport(p);
};
const perfReport = async (p) => {
  const reqs = p.__reqs || [];
  const host = (u) => { try { const x = new URL(u); return x.protocol === "data:" || x.protocol === "blob:" ? x.protocol : x.host; } catch (_) { return "?"; } };
  const by = {};
  for (const r of reqs) {
    const h = host(r.u); const o = (by[h] ??= { n: 0, kb: 0, ms: [], fail: 0, last: 0 });
    o.n++; if (r.fail) o.fail++; else { o.kb += (r.b || 0) / 1024; o.ms.push(r.ms); } o.last = Math.max(o.last, r.at);
  }
  const med = (a) => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0);
  const p90 = (a) => (a.length ? a.slice().sort((x, y) => x - y)[Math.floor(a.length * 0.9)] : 0);
  const hosts = Object.entries(by).sort((a, b) => b[1].kb - a[1].kb)
    .map(([h, o]) => `${h}: ${o.n} req ${Math.round(o.kb)} kB med ${med(o.ms)}ms p90 ${p90(o.ms)}ms last at ${(o.last / 1000).toFixed(1)}s${o.fail ? ` FAIL ${o.fail}` : ""}`);
  const slow = reqs.filter((r) => !r.fail).sort((a, b) => b.ms - a.ms).slice(0, 6).map((r) => `${r.ms}ms ${Math.round((r.b || 0) / 1024)}kB ${r.u.replace(/\?.*$/, "").slice(0, 90)}`);
  const fails = [...new Set(reqs.filter((r) => r.fail).map((r) => `${r.fail} ${r.u.replace(/\?.*$/, "").slice(0, 80)}`))].slice(0, 6);
  const perf = await p.evaluate(() => JSON.stringify({ ...(window.__perf || {}), light: localStorage.getItem("map-light-until") || "no" }));
  const total = reqs.reduce((a, r) => a + (r.b || 0), 0) / 1048576;
  // the whole waterfall, in the order the requests started, with the site's own marks
  const marks = await p.evaluate(() => performance.getEntriesByType("mark").map((m) => `${(m.startTime / 1000).toFixed(2)}s mark ${m.name}`)).catch(() => []);
  const rows = reqs.slice().sort((a, b) => a.st - b.st).map((r) => `${(r.st / 1000).toFixed(2)}s -> ${(r.at / 1000).toFixed(2)}s ${r.fail ? "FAIL " + r.fail : Math.round((r.b || 0) / 1024) + "kB"} ${r.u.replace(/\?.*$/, "").slice(0, 120)}`);
  if (p.__id) writeFileSync(`${OUT}/${p.__id}-waterfall.txt`, [...marks, ...rows].join("\n") + "\n");
  const summary = `PERF ${perf} | total ${reqs.length} req ${total.toFixed(1)} MB || ${hosts.join(" || ")} || SLOWEST ${slow.join(" ; ")}${fails.length ? " || FAILED " + fails.join(" ; ") : ""}`;
  await p.evaluate((x) => { window.__qa = x; }, summary);
};
/** the journal's albums (the shelf of sections) at the top of the sheet */
const toShelf = (p) => p.evaluate(() => {
  const b = document.querySelector(".sheet__body"), h = document.querySelector(".shelf-head");
  if (b && h) b.scrollTop += h.getBoundingClientRect().top - b.getBoundingClientRect().top - 12;
});
/**
 * The Carnet with no network: a second visit under the service worker, then the network cut and the page opened
 * again. What it says goes to window.__qa.
 * Not proof on its own: the browser's offline switch (and request blocking) doesn't cut the service worker off, which
 * still reaches the network. The real test stops the server (see the November 2026 fix in public/sw.js): a first
 * visit, the server stopped, the page opened again.
 */
const carnetOffline = async (p) => {
  // (the development server registers no service worker: "ready" would never come, and the run waited until its limit)
  await p.evaluate(() => Promise.race([navigator.serviceWorker?.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 8000))]));
  await p.reload({ waitUntil: "load" });
  await p.waitForTimeout(5000);
  await p.context().setOffline(true);
  const status = await p.reload({ waitUntil: "load", timeout: 20000 }).then((r) => r?.status() ?? "no response", (e) => `reload failed: ${e.message.split("\n")[0]}`);
  await p.waitForTimeout(5000);
  await p.evaluate((st) => {
    window.__qa = `reload offline: ${st} | navigator.onLine ${navigator.onLine} | worker ${!!navigator.serviceWorker?.controller} | ${document.body.innerText.replace(/\s+/g, " ").slice(0, 220)}`;
  }, status);
};

/** what the page says, for the log (probe: an expression evaluated in the page) */
/** the map's state, and a LINZ elevation tile over Havelock decoded as the contour library does it (and without
 * colour management): where the camera is, whether the relief is sane, what each source holds. The key stays here. */
const DIAG = async () => {
  const out = [];
  const m = window.__tm?.map;
  if (!m) return "no map";
  const safe = (f) => { try { return f(); } catch (e) { return `ERR ${e.message}`; } };
  const c = m.getCenter();
  out.push(`z ${m.getZoom().toFixed(2)} pitch ${m.getPitch().toFixed(0)} at ${c.lng.toFixed(3)},${c.lat.toFixed(3)} loaded ${m.loaded()} tiles ${m.areTilesLoaded()}`);
  out.push(`terrain ${JSON.stringify(m.getTerrain())} elev@center ${safe(() => Math.round(m.queryTerrainElevation(c) ?? NaN))}`);
  out.push(`camAlt ${safe(() => Math.round(m.transform.getCameraAltitude?.() ?? m.getFreeCameraOptions().position.toAltitude()))}`);
  const caches = m.style.sourceCaches || m.style.tileManagers || {};
  out.push("sources " + Object.entries(caches).map(([id, sc]) => { const by = {}; Object.values(sc._tiles || {}).forEach((t) => { by[t.state] = (by[t.state] || 0) + 1; }); return `${id}:${JSON.stringify(by)}`; }).join(" "));
  out.push(`layers ${m.getStyle().layers.length} ${m.getLayer("imagery-linz") ? "linz" : m.getLayer("imagery") ? "esri" : "plan"}`);
  out.push(`gl lost ${safe(() => m.painter.context.gl.isContextLost())} canvas ${m.getCanvas().width}x${m.getCanvas().height} dem ${m.getStyle().sources.dem?.tiles?.[0]?.split("/")[2] ?? "?"}`);
  try { const perf = await import(new URL("src/lib/perf.ts", document.baseURI).href); out.push(`mapLog ${JSON.stringify(perf.mapLog)}`); } catch (e) { out.push(`mapLog ? ${e.message}`); }
  const tpl = m.getStyle().sources["imagery-linz"]?.tiles?.[0];
  const key = tpl ? new URL(tpl.replace("{z}/{x}/{y}", "0/0/0")).searchParams.get("api") : null;
  if (!key) return out.join(" / ") + " / no key";
  const zz = 12, lng = 173.77, lat = -41.28, r0 = (lat * Math.PI) / 180;
  const x = Math.floor(((lng + 180) / 360) * 2 ** zz);
  const y = Math.floor(((1 - Math.log(Math.tan(r0) + 1 / Math.cos(r0)) / Math.PI) / 2) * 2 ** zz);
  const r = await fetch(`https://basemaps.linz.govt.nz/v1/tiles/elevation/WebMercatorQuad/${zz}/${x}/${y}.png?api=${key}&pipeline=terrain-rgb`);
  const buf = await r.arrayBuffer();
  const b = new Uint8Array(buf);
  const chunks = [];
  for (let i = 8; i + 8 <= b.length && chunks.length < 40;) {
    const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
    const t = String.fromCharCode(b[i + 4], b[i + 5], b[i + 6], b[i + 7]);
    chunks.push(t === "IHDR" ? `IHDR(${b[i + 16]}bit ct${b[i + 17]})` : t);
    i += 12 + len;
  }
  out.push(`linz dem ${r.status} ${r.headers.get("content-type")} ${buf.byteLength}B ${[...new Set(chunks)].join(",")}`);
  const dec = async (opts) => {
    const img = await createImageBitmap(new Blob([buf], { type: "image/png" }), opts);
    const cv = new OffscreenCanvas(img.width, img.height);
    const g = cv.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const d = g.getImageData(0, 0, img.width, img.height).data;
    let mn = 1e9, mx = -1e9, transp = 0;
    for (let k = 0; k < d.length; k += 4) {
      if (d[k + 3] < 255) transp++;
      const e = -10000 + (d[k] * 65536 + d[k + 1] * 256 + d[k + 2]) * 0.1;
      if (e < mn) mn = e;
      if (e > mx) mx = e;
    }
    const mid = (128 * img.width + 128) * 4;
    return `${img.width}px ${Math.round(mn)}..${Math.round(mx)}m mid ${d[mid]},${d[mid + 1]},${d[mid + 2]},${d[mid + 3]} transp ${transp}`;
  };
  out.push(`decode default ${await dec().catch((e) => `ERR ${e.message}`)}`);
  out.push(`decode none ${await dec({ colorSpaceConversion: "none", premultiplyAlpha: "none" }).catch((e) => `ERR ${e.message}`)}`);
  out.push(`VideoFrame ${typeof VideoFrame} OffscreenCanvas ${typeof OffscreenCanvas}`);
  return out.join(" / ");
};
const probe = async (p, s) => {
  if (!s.probe) return "";
  const v = await p.evaluate((x) => { try { return String(new Function(`return (${x})`)() ?? ""); } catch (e) { return `probe failed: ${e}`; } }, s.probe).catch((e) => `probe failed: ${e}`);
  return `\n  SAYS ${v.replace(/\s*\n\s*/g, " / ").slice(0, (s.id.startsWith("perf") || s.id.startsWith("load") || s.id.includes("diag") || s.id.includes("wk-") || s.id.startsWith("v-")) ? 6000 : 1500)}`;
};


const studioExport = (id, files = ["rush-a.mp4", "rush-b.mp4"]) => async (p) => {
    p.on("dialog", (d) => d.accept());
    await p.getByRole("button", { name: "Nouveau montage" }).click();
    const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url).pathname;
    await p.locator(".stage__empty input[type=file]").setInputFiles(files.map(fx));
    // (a failed import says why in the toast)
    const seg = await p.waitForSelector(".strip__seg", { timeout: 120000 }).catch(() => null);
    if (!seg) { console.log(`  ${id} SAYS import failed: ${await p.locator(".toast").allInnerTexts().then((l) => l.join(" | ")).catch(() => "?")} | ${await p.locator(".busy").innerText().catch(() => "")}`); return; }
    await p.waitForSelector(".busy", { state: "detached", timeout: 120000 });
    console.log(`  ${id} SAYS montage: ${await p.locator(".panel .muted.small").first().innerText().catch(() => "?")}`);
    await p.getByRole("button", { name: "Exporter" }).click();
    await p.getByText("C'est prêt").or(p.getByText("L'export n'a pas marché")).waitFor({ timeout: 300000 });
    await p.waitForTimeout(800);
    const said = await p.locator(".sheet__card .muted.small, .sheet__card .error").first().innerText().catch(() => "no result");
    console.log(`  ${id} SAYS`, said, "|", await p.locator(".strip__seg").count(), "shots");
};

// Rushs, finish mode: a video already edited elsewhere → the .zip for Claude → Claude's file (FR/EN subtitles,
// motion, sounds) → the language switch → a full export
const studioFinish = (id) => async (p) => {
  const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url).pathname;
  await p.evaluate(() => { try { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); } catch (_) {} });
  await p.locator(".cta--ghost input[type=file]").setInputFiles(fx("rush-talk.mp4"));
  const ok = await p.waitForSelector(".finish .step", { timeout: 120000 }).catch(() => null);
  if (!ok) { console.log(`  ${id} SAYS import failed: ${await p.locator(".toast").allInnerTexts().then((l) => l.join(" | ")).catch(() => "?")}`); return; }
  await p.waitForSelector(".busy", { state: "detached", timeout: 120000 }).catch(() => {});
  const dl = p.waitForEvent("download", { timeout: 120000 }).catch(() => null);
  await p.getByRole("button", { name: "Envoyer à Claude" }).click();
  const d = await dl;
  let zip = "no download";
  if (d) {
    const buf = readFileSync(await d.path());
    const txt = buf.toString("latin1");
    zip = `${d.suggestedFilename()} ${buf.length} B PK=${buf[0] === 0x50 && buf[1] === 0x4b} meta=${txt.includes("meta.json")} wav=${txt.includes("audio.wav")} frames=${(txt.match(/frames\/\d{4}_[\d.]+s\.jpg/g) || []).length / 2}`;
  }
  console.log(`  ${id} SAYS zip: ${zip}`);
  // one tap: nothing on the site yet for this new video
  await p.getByRole("button", { name: "Récupérer de Claude" }).click();
  await p.waitForTimeout(2500);
  console.log(`  ${id} SAYS fetch before: ${await p.locator(".toast").allInnerTexts().then((l) => l.join(" | ")).catch(() => "?")}`);
  const cap = (i, a, b, fr, en) => ({ id: `c${i}`, kind: "caption", text: fr, en, start: a, end: b, x: 0.5, y: 0.765, size: 0.046, anim: "none" });
  const pack = { kind: "rushs-edit", app: "Rushs", v: 1, note: "robot", edit: {
    texts: [cap(1, 0.2, 2.4, "Premier sous-titre", "First subtitle"), cap(2, 2.5, 4.8, "Me voilà à Picton", "Here I am in Picton"), cap(3, 5, 8.6, "Sur le Te Araroa", "On the Te Araroa"), { id: "h1", kind: "hook", text: "1 334 km / Te Araroa", start: 0, end: 2.3, x: 0.5, y: 0.3, size: 0.1, anim: "tube" }],
    motion: [
      { id: "m1", kind: "title", start: 0.1, end: 2.4, x: 0.5, y: 0.2, size: 1, text: "JOUR 2 / DAY 2 · QUEEN CHARLOTTE TRACK" },
      { id: "m2", kind: "sticker", start: 2.5, end: 4.8, x: 0.5, y: 0.16, size: 1, text: "ALERTE POSSUM", sub: "POSSUM ALERT", icon: "alert", tone: "marker" },
      { id: "m3", kind: "route", start: 4.9, end: 8.6, x: 0.5, y: 0.3, size: 1, text: "QUEEN CHARLOTTE TRACK", sub: "CAMP BAY → BLACK ROCK", km: 19, gain: 782,
        path: [[174.147, -41.128], [174.12, -41.14], [174.1, -41.16], [174.09, -41.18], [174.066, -41.2]], elev: [20, 180, 400, 300, 468, 350, 420] },
      { id: "m4", kind: "impact", start: 8.6, end: 9.3, x: 0.5, y: 0.22, size: 1, text: "1 CM", sub: "DE MA TÊTE" },
      { id: "m5", kind: "cta", start: 9.3, end: 10, x: 0.5, y: 0.17, size: 1, text: "LIEN EN BIO · LINK IN BIO" },
    ],
    sfx: [{ id: "s1", kind: "reverse-whoosh-short-soft", t: 0.4, gain: 0.8 }, { id: "s2", kind: "pop-medium-in", t: 2.7, gain: 0.9 }, { id: "s3", kind: "whoosh", t: 5.2, gain: 0.6 }, { id: "s4", kind: "money-register", t: 8.9, gain: 0.6 }],
  } };
  const pf = `${OUT}/${id}-pack.rushs-edit.json`;
  writeFileSync(pf, JSON.stringify(pack));
  await p.locator('input[aria-label="Importer de Claude"]').setInputFiles(pf);
  await p.waitForSelector(".langs", { timeout: 15000 }).catch(() => null);
  console.log(`  ${id} SAYS import: ${await p.locator(".toast").allInnerTexts().then((l) => l.join(" | ")).catch(() => "?")} | langs ${await p.locator(".langs [role=radio]").allInnerTexts().then((l) => l.join("/")).catch(() => "none")}`);
  const still = async (t, name) => {
    await p.evaluate((t) => { const s = document.querySelector(".scrub"); s.value = String(t); s.dispatchEvent(new Event("input", { bubbles: true })); }, t);
    await p.waitForTimeout(900);
    const url = await p.evaluate(() => document.querySelector(".stage__canvas")?.toDataURL("image/jpeg", 0.85) ?? "");
    if (url) writeFileSync(`${OUT}/${id}-${name}.jpg`, Buffer.from(url.split(",")[1], "base64"));
  };
  await still(1.2, "title");
  await still(3.2, "both");
  await p.locator('.langs button:has-text("English")').click();
  await still(3.2, "en");
  await still(7.5, "map");
  await still(8.9, "impact");
  await p.locator('.langs button:has-text("Les deux")').click();
  await p.getByRole("button", { name: "Exporter la vidéo" }).click();
  await p.locator(".sheet__card").getByText(/C'est prêt|L'export n'a pas marché/).first().waitFor({ timeout: 300000 });
  await p.waitForTimeout(800);
  console.log(`  ${id} SAYS export:`, await p.locator(".sheet__card").innerText().then((t) => t.replace(/\s+/g, " ").slice(0, 220)).catch(() => "no result"));
};

// Rushs, a published vlog's real pack in this engine: each scene alone on the robot's own video, one still of each on a
// contact sheet, then an export with a few of the heaviest
const studioVlog = (id, name) => async (p) => {
  p.on("dialog", (d) => void d.accept()); // "Remplacer… ?" at each new import
  const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url).pathname;
  await p.evaluate(() => { try { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); } catch (_) {} });
  await p.locator(".cta--ghost input[type=file]").setInputFiles(fx("rush-talk.mp4"));
  await p.waitForSelector(".finish .step", { timeout: 120000 });
  await p.waitForSelector(".busy", { state: "detached", timeout: 120000 }).catch(() => {});
  const src = JSON.parse(readFileSync(new URL(`../../studio/public/packs/${name}.json`, import.meta.url), "utf8"));
  const load = async (motion, sfx) => {
    const pf = `${OUT}/${id}-pack.rushs-edit.json`;
    writeFileSync(pf, JSON.stringify({ ...src, edit: { ...src.edit, texts: [], motion, sfx } }));
    await p.locator('input[aria-label="Importer de Claude"]').setInputFiles(pf);
    await p.waitForTimeout(350);
  };
  const shift = (m, t0) => { const d = t0 - m.start; return { ...m, start: t0, end: Math.min(9.9, m.end + d) }; };
  const n = src.edit.motion.length, cols = 8;
  await p.evaluate(([n, cols]) => { const c = document.createElement("canvas"); c.width = cols * 270; c.height = Math.ceil(n / cols) * 480; window.__sheet = c; }, [n, cols]);
  for (const [i, m] of src.edit.motion.entries()) {
    await load([shift(m, 0.2)], []);
    const t = 0.2 + (m.end - m.start) * 0.62;
    await p.evaluate((t) => { const s = document.querySelector(".scrub"); s.value = String(t); s.dispatchEvent(new Event("input", { bubbles: true })); }, t);
    await p.waitForTimeout(650);
    await p.evaluate(([i, cols]) => window.__sheet.getContext("2d").drawImage(document.querySelector(".stage__canvas"), (i % cols) * 270, Math.floor(i / cols) * 480, 270, 480), [i, cols]);
  }
  const url = await p.evaluate(() => window.__sheet.toDataURL("image/jpeg", 0.85));
  writeFileSync(`${OUT}/${id}-scenes.jpg`, Buffer.from(url.split(",")[1], "base64"));
  console.log(`  ${id} SAYS ${n} scenes drawn`);
  const pick = (k, j = 0) => src.edit.motion.filter((m) => m.kind === k)[j];
  await load([shift(pick("night"), 0.1), shift(pick("relief", 1), 2.8), shift(pick("finder"), 6.9)], src.edit.sfx.slice(0, 40).map((s, i) => ({ ...s, t: 0.2 + i * 0.24 })));
  console.log(`  ${id} SAYS import: ${await p.locator(".toast").allInnerTexts().then((l) => l.join(" | ")).catch(() => "?")}`);
  await p.getByRole("button", { name: "Exporter la vidéo" }).click();
  await p.locator(".sheet__card").getByText(/C'est prêt|L'export n'a pas marché/).first().waitFor({ timeout: 300000 });
  await p.waitForTimeout(800);
  console.log(`  ${id} SAYS export:`, await p.locator(".sheet__card").innerText().then((t) => t.replace(/\s+/g, " ").slice(0, 220)).catch(() => "no result"));
};

// what this engine does with the faces drawn on a canvas: loaded files, the width of a space
const studioFaces = (id) => async (p) => {
  const r = await p.evaluate(async () => {
    const A = '"Archivo Variable"', specs = ['900 100px "Archivo W62"', '900 100px "Archivo W112"', '900 100px "Archivo W125"', 'italic 900 100px "Archivo W125"', `italic expanded 900 100px ${A}`, `expanded 900 100px ${A}`, `expanded 800 100px ${A}`, `italic semi-expanded 900 100px ${A}`, `italic 900 100px ${A}`, `900 100px ${A}`, '700 100px "Caveat"', 'italic 400 100px "Instrument Serif"', '700 100px "Poppins"', '400 100px "Michroma"'];
    await Promise.all(specs.map((f) => document.fonts.load(f, "AÉ jour ā")));
    const c = document.createElement("canvas").getContext("2d");
    const out = { stretch: "fontStretch" in c, word: "wordSpacing" in c, letter: "letterSpacing" in c, loaded: [...document.fonts].filter((f) => f.status === "loaded").map((f) => `${f.family}/${f.weight}/${f.style}`).length, rows: [] };
    for (const f of specs) { if ("fontStretch" in c) c.fontStretch = "normal"; c.font = f; const w = (s) => c.measureText(s).width; out.rows.push(`${f} -> ${c.font} | K R ${(w("K R") - w("K") - w("R")).toFixed(1)} F T ${(w("F T") - w("F") - w("T")).toFixed(1)} space ${w(" ").toFixed(1)} nbsp ${w("\u00a0").toFixed(1)} JOUR ${w("JOUR").toFixed(1)} Sac ${w("Sac").toFixed(1)}`); }
    return out;
  });
  console.log(`  ${id} SAYS stretch ${r.stretch} word ${r.word} letter ${r.letter} loaded ${r.loaded}`);
  for (const l of r.rows) console.log(`  ${id} SAYS ${l}`);
};

// Rushs with Claude: the video in, the .zip out, his pack and its music fetched (served here, from the fixtures), the
// scenes on a contact sheet, a few seconds played across his pause, the export
// "Publier": a reel added, written, dated, kept after a reload, shared by hand
const studioPublier = (id) => async (p) => {
  const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url).pathname, says = (...a) => console.log(`  ${id} SAYS`, ...a);
  p.on("dialog", (d) => void d.accept());
  await p.evaluate(() => { Object.defineProperty(navigator, "canShare", { value: () => true, configurable: true }); Object.defineProperty(navigator, "share", { value: async (d) => { (window.__s ??= []).push(`${d.files[0].name} ${d.files[0].size}`); }, configurable: true }); });
  await p.getByRole("button", { name: "Publier", exact: true }).click(); await p.waitForTimeout(700);
  await p.locator(".pub__cta input[type=file]").setInputFiles(fx("rush-talk.mp4"));
  await p.waitForSelector(".rv__video video", { timeout: 90000 }); await p.waitForTimeout(500);
  await p.locator(".rv__text").fill("28 kilomètres et une rivière jusqu'aux genoux."); await p.locator(".chips button", { hasText: "Soir en France" }).click(); await p.waitForTimeout(300);
  says("button", await p.locator(".rv__go").innerText(), "|", await p.locator(".rv__box .hint").first().innerText()); await p.locator(".rv__go").click(); await p.waitForTimeout(400);
  const n = await p.locator(".hand").count(); for (let i = 0; i < n; i++) { await p.locator(".hand__top button").nth(i).click(); await p.waitForTimeout(600); }
  says("shared", await p.evaluate(() => (window.__s ?? []).join(", ")), "|", await p.locator(".rv__going").first().innerText().catch(() => "?")); await p.screenshot({ path: `${OUT}/${id}-1.png`, fullPage: true });
  await p.getByRole("button", { name: "Retour" }).click(); await p.waitForTimeout(500); await p.reload(); await p.waitForTimeout(3500);
  says("after a reload", await p.locator(".reel").allInnerTexts().then((l) => l.join(" / ").replace(/\s+/g, " ")), "| wide", await p.evaluate(() => document.documentElement.scrollWidth)); await p.screenshot({ path: `${OUT}/${id}-2.png` });
};
// the figurine in Safari's engine: is the 3D there, and does she move?
const studioFig = (id) => async (p) => {
  const logs = []; p.on("console", (m) => { if (/figurine|WebGL|THREE/i.test(m.text())) logs.push(m.text().slice(0, 300)); });
  await p.reload(); await p.waitForTimeout(5000); await p.screenshot({ path: `${OUT}/${id}-1.png` }); await p.waitForTimeout(1300); await p.screenshot({ path: `${OUT}/${id}-2.png` });
  console.log(`  ${id} SAYS webgl2`, await p.evaluate(() => { const g = document.createElement("canvas").getContext("webgl2"); return g ? g.getParameter(g.VERSION) : "none"; }), "|", logs.join(" / ") || "no message");
};
const studioDuo = (id) => async (p) => {
  const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url).pathname;
  p.on("dialog", (d) => void d.accept());
  await p.evaluate(() => { try { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); } catch (_) {} });
  await p.screenshot({ path: `${OUT}/${id}-home.png` });
  // (answered in the page itself: with the app's service worker on, WebKit doesn't show these requests to the robot)
  await p.evaluate(([json, music]) => {
    const real = window.fetch, bytes = Uint8Array.from(atob(music), (c) => c.charCodeAt(0));
    window.fetch = (u, o) => { const s = String(u?.url ?? u); return /\/packs\/duo\.m4a/.test(s) ? Promise.resolve(new Response(bytes, { headers: { "content-type": "audio/mp4", "content-length": String(bytes.length) } })) : /\/packs\/[^/]+\.json/.test(s) ? Promise.resolve(new Response(json, { headers: { "content-type": "application/json" } })) : real(u, o); };
  }, [readFileSync(fx("duo.json"), "utf8"), readFileSync(fx("duo-music.m4a")).toString("base64")]);
  await p.locator(".cta input[type=file]").setInputFiles(fx("rush-talk.mp4"));
  await p.waitForSelector(".finish .step", { timeout: 120000 });
  await p.waitForSelector(".busy", { state: "detached", timeout: 120000 }).catch(() => {});
  await p.locator(".note textarea").fill("Vanne-moi sur mes pieds.");
  await p.getByRole("button", { name: "Récupérer de Claude" }).click();
  await p.waitForTimeout(3500);
  console.log(`  ${id} SAYS import: ${await p.locator(".toast").allInnerTexts().then((l) => l.join(" | ")).catch(() => "?")} / ${await p.locator(".stage__time").innerText().catch(() => "?")}`);
  await p.screenshot({ path: `${OUT}/${id}-view.png` });
  const ts = [...Array(14)].map((_, i) => i * 1.5 + 0.95).concat([21.85, 22.6]), cols = 8;
  await p.evaluate(([n, cols]) => { const c = document.createElement("canvas"); c.width = cols * 300; c.height = Math.ceil(n / cols) * 533; window.__sheet = c; }, [ts.length, cols]);
  for (const [i, t] of ts.entries()) {
    await p.evaluate((t) => { const s = document.querySelector(".scrub"); s.value = String(t); s.dispatchEvent(new Event("input", { bubbles: true })); }, t);
    await p.waitForTimeout(700);
    await p.evaluate(([i, cols]) => { const c = document.querySelector(".stage__canvas"), h = Math.min(533, (300 * c.height) / c.width); window.__sheet.getContext("2d").drawImage(c, (i % cols) * 300, Math.floor(i / cols) * 533, 300, h); }, [i, cols]);
  }
  writeFileSync(`${OUT}/${id}-scenes.jpg`, Buffer.from((await p.evaluate(() => window.__sheet.toDataURL("image/jpeg", 0.88))).split(",")[1], "base64"));
  await p.evaluate(() => { const s = document.querySelector(".scrub"); s.value = "3"; s.dispatchEvent(new Event("input", { bubbles: true })); });
  await p.waitForTimeout(500); await p.locator(".stage__canvas").click(); await p.waitForTimeout(3000);
  console.log(`  ${id} SAYS playing: ${await p.locator(".stage__time").innerText()} video paused: ${await p.evaluate(() => document.querySelector("video")?.paused)}`);
  await p.locator(".stage__canvas").click(); await p.waitForTimeout(300);
  await p.getByRole("button", { name: "Exporter la vidéo" }).click();
  await p.locator(".sheet__card").getByText(/C'est prêt|L'export n'a pas marché/).first().waitFor({ timeout: 330000 });
  console.log(`  ${id} SAYS export:`, await p.locator(".sheet__card").innerText().then((t) => t.replace(/\s+/g, " ").slice(0, 200)).catch(() => "no result"));
};

// day 8's scenes on a made-up video: stills in this engine, and what they cost
const studioJ8 = (id) => async (p) => {
  const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url).pathname, ts = [0.9, 2.6, 7.75, 9.7, 12.7, 16.45, 19.7, 22.1, 24.65, 30.2, 34.45, 40.6, 42.2, 45.35, 48.2, 52.5, 54.45, 56.55], cols = 8;
  p.on("dialog", (d) => void d.accept());
  await p.evaluate((json) => { const real = window.fetch; window.fetch = (u, o) => (/\/packs\/[^/]+\.json/.test(String(u?.url ?? u)) ? Promise.resolve(new Response(json, { headers: { "content-type": "application/json" } })) : real(u, o)); }, readFileSync(fx("j8.json"), "utf8"));
  await p.locator(".cta input[type=file]").setInputFiles(fx("rush-talk.mp4")); await p.waitForSelector(".finish .step", { timeout: 120000 }); await p.waitForSelector(".busy", { state: "detached", timeout: 120000 }).catch(() => {});
  await p.getByRole("button", { name: "Récupérer de Claude" }).click(); await p.waitForTimeout(3500);
  console.log(`  ${id} SAYS import: ${await p.locator(".toast").allInnerTexts().then((l) => l.join(" | ")).catch(() => "?")} / ${await p.locator(".stage__time").innerText().catch(() => "?")}`);
  await p.evaluate(([n, cols]) => { const c = document.createElement("canvas"); c.width = cols * 300; c.height = Math.ceil(n / cols) * 533; window.__sheet = c; }, [ts.length, cols]);
  for (const [i, t] of ts.entries()) {
    await p.evaluate((t) => { const s = document.querySelector(".scrub"); s.value = String(t); s.dispatchEvent(new Event("input", { bubbles: true })); }, t); await p.waitForTimeout(i ? 1200 : 4000);
    await p.evaluate(([i, cols]) => { const c = document.querySelector(".stage__canvas"), h = Math.min(533, (300 * c.height) / c.width); window.__sheet.getContext("2d").drawImage(c, (i % cols) * 300, Math.floor(i / cols) * 533, 300, h); }, [i, cols]);
  }
  writeFileSync(`${OUT}/${id}-scenes.jpg`, Buffer.from((await p.evaluate(() => window.__sheet.toDataURL("image/jpeg", 0.88))).split(",")[1], "base64")); console.log(`  ${id} SAYS stills done`);
  await p.getByRole("button", { name: "Exporter la vidéo" }).click(); await p.locator(".sheet__card").getByText(/C'est prêt|L'export n'a pas marché/).first().waitFor({ timeout: 900000 });
  console.log(`  ${id} SAYS export:`, await p.locator(".sheet__card").innerText().then((t) => t.replace(/\s+/g, " ").slice(0, 200)).catch(() => "no result"));
};

// the documentary cut (made-up video and matte): cut-out, 3D objects, breaking wall, preview and export
const studioDoc = (id) => async (p) => {
  const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url).pathname, logs = []; p.on("console", (m) => { if (/cut|studio|WebGL|THREE|shader/i.test(m.text())) logs.push(m.text().slice(0, 300)); });
  p.on("dialog", (d) => void d.accept());
  await p.evaluate(() => { try { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); } catch (_) {} });
  await p.evaluate(([json, film]) => {
    const real = window.fetch, bytes = Uint8Array.from(atob(film), (c) => c.charCodeAt(0));
    window.fetch = (u, o) => { const s = String(u?.url ?? u); return /\/packs\/doc-cut\.mp4/.test(s) ? Promise.resolve(new Response(bytes, { headers: { "content-type": "video/mp4", "content-length": String(bytes.length) } })) : /\/packs\/[^/]+\.json/.test(s) ? Promise.resolve(new Response(json, { headers: { "content-type": "application/json" } })) : real(u, o); };
  }, [readFileSync(fx("doc.json"), "utf8"), readFileSync(fx("doc-cut.mp4")).toString("base64")]);
  await p.locator(".cta input[type=file]").setInputFiles(fx("rush-talk.mp4"));
  await p.waitForSelector(".finish .step", { timeout: 120000 }); await p.waitForSelector(".busy", { state: "detached", timeout: 120000 }).catch(() => {});
  await p.screenshot({ path: `${OUT}/${id}-step.png` });
  await p.getByRole("button", { name: "Récupérer de Claude" }).click(); await p.waitForTimeout(5000);
  console.log(`  ${id} SAYS import: ${await p.locator(".toast").allInnerTexts().then((l) => l.join(" | ")).catch(() => "?")}`);
  const ts = [0.8, 1.7, 2.05, 3, 4.4, 5.4, 6, 6.9, 7.8, 8.2, 8.45, 8.65, 9.2, 9.8], cols = 7;
  await p.evaluate(([n, cols]) => { const c = document.createElement("canvas"); c.width = cols * 300; c.height = Math.ceil(n / cols) * 533; window.__sheet = c; }, [ts.length, cols]);
  for (const [i, t] of ts.entries()) {
    await p.evaluate((t) => { const s = document.querySelector(".scrub"); s.value = String(t); s.dispatchEvent(new Event("input", { bubbles: true })); }, t); await p.waitForTimeout(1200);
    await p.evaluate(([i, cols]) => { const c = document.querySelector(".stage__canvas"), h = Math.min(533, (300 * c.height) / c.width); window.__sheet.getContext("2d").drawImage(c, (i % cols) * 300, Math.floor(i / cols) * 533, 300, h); }, [i, cols]);
  }
  writeFileSync(`${OUT}/${id}-scenes.jpg`, Buffer.from((await p.evaluate(() => window.__sheet.toDataURL("image/jpeg", 0.88))).split(",")[1], "base64"));
  await p.getByRole("button", { name: "Exporter la vidéo" }).click();
  await p.locator(".sheet__card").getByText(/C'est prêt|L'export n'a pas marché/).first().waitFor({ timeout: 330000 }).catch(() => {});
  console.log(`  ${id} SAYS export:`, await p.locator(".sheet__card").innerText().then((t) => t.replace(/\s+/g, " ").slice(0, 200)).catch(() => "no result"), "|", [...new Set(logs)].join(" / ") || "no message");
  const dl = p.waitForEvent("download", { timeout: 60000 }).catch(() => null); await p.locator('button:has-text("Enregistrer ou partager")').click().catch(() => {}); const d = await dl; if (d) await d.saveAs(`${OUT}/${id}-export.mp4`); console.log(`  ${id} SAYS saved:`, !!d);
};

// his own song over the free music: picked on the phone, laid there, exported with and without
const studioSong = (id) => async (p) => {
  const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url).pathname, quiet = () => p.waitForSelector(".busy", { state: "detached", timeout: 90000 }).catch(() => {}), toast = () => p.locator(".toast").allInnerTexts().then((l) => l.join(" | ")).catch(() => "?");
  p.on("dialog", (d) => void d.accept());
  await p.evaluate(([json, bed]) => {
    try { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); } catch (_) {}
    const real = window.fetch, bytes = Uint8Array.from(atob(bed), (c) => c.charCodeAt(0));
    window.fetch = (u, o) => { const s = String(u?.url ?? u); return /\/packs\/song-bed\.m4a/.test(s) ? Promise.resolve(new Response(bytes, { headers: { "content-type": "audio/mp4", "content-length": String(bytes.length) } })) : /\/packs\/[^/]+\.json/.test(s) ? Promise.resolve(new Response(json, { headers: { "content-type": "application/json" } })) : real(u, o); };
  }, [readFileSync(fx("song.json"), "utf8"), readFileSync(fx("song-bed.m4a")).toString("base64")]);
  await p.locator(".cta input[type=file]").setInputFiles(fx("rush-talk.mp4")); await p.waitForSelector(".finish .step", { timeout: 120000 }); await quiet();
  await p.getByRole("button", { name: "Récupérer de Claude" }).click(); await p.waitForTimeout(4000); await quiet();
  for (const f of ["song-tones.mp3", "song-cc0.mp3"]) { await p.locator(".songpick input").setInputFiles(fx(f)); await p.waitForTimeout(2500); await quiet(); console.log(`  ${id} SAYS pick ${f}: ${await toast()}`); }
  await p.locator(".switchrow", { hasText: "TikTok seulement" }).scrollIntoViewIfNeeded().catch(() => {}); await p.screenshot({ path: `${OUT}/${id}-step.png` });
  for (const name of ["avec", "sans"]) {
    if (name === "sans") await p.locator(".switchrow", { hasText: "TikTok seulement" }).click();
    await p.getByRole("button", { name: "Exporter la vidéo" }).click(); await p.locator(".sheet__card").getByText(/C'est prêt|L'export n'a pas marché/).first().waitFor({ timeout: 330000 }).catch(() => {});
    console.log(`  ${id} SAYS ${name}:`, await p.locator(".sheet__card").innerText().then((t) => t.replace(/\s+/g, " ").slice(0, 160)).catch(() => "no result"));
    const dl = p.waitForEvent("download", { timeout: 60000 }).catch(() => null); await p.locator('button:has-text("Enregistrer ou partager")').click().catch(() => {}); const d = await dl; if (d) await d.saveAs(`${OUT}/${id}-${name}.mp4`);
    await p.locator('.sheet__card button:has-text("Fermer")').click().catch(() => {});
  }
};

// the loudness line of the video's own sound, across two pauses (one at the very end): exported in Safari's engine
const studioVoice = (id) => async (p) => {
  const fx = (f) => new URL(`./fixtures/${f}`, import.meta.url).pathname, quiet = () => p.waitForSelector(".busy", { state: "detached", timeout: 90000 }).catch(() => {});
  p.on("dialog", (d) => void d.accept());
  await p.evaluate((json) => {
    try { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); } catch (_) {}
    const real = window.fetch;
    window.fetch = (u, o) => /\/packs\/[^/]+\.json/.test(String(u?.url ?? u)) ? Promise.resolve(new Response(json, { headers: { "content-type": "application/json" } })) : real(u, o);
  }, readFileSync(fx("voice.json"), "utf8"));
  await p.locator(".cta input[type=file]").setInputFiles(fx("rush-talk.mp4")); await p.waitForSelector(".finish .step", { timeout: 120000 }); await quiet();
  await p.getByRole("button", { name: "Récupérer de Claude" }).click(); await p.waitForTimeout(4000); await quiet();
  await p.getByRole("button", { name: "Exporter la vidéo" }).click(); await p.locator(".sheet__card").getByText(/C'est prêt|L'export n'a pas marché/).first().waitFor({ timeout: 330000 }).catch(() => {});
  console.log(`  ${id} SAYS:`, await p.locator(".sheet__card").innerText().then((t) => t.replace(/\s+/g, " ").slice(0, 160)).catch(() => "no result"));
  const dl = p.waitForEvent("download", { timeout: 60000 }).catch(() => null); await p.locator('button:has-text("Enregistrer ou partager")').click().catch(() => {}); const d = await dl; if (d) await d.saveAs(`${OUT}/${id}.mp4`);
};

// Rushs says when a newer version is online, and one tap reloads it (version.json made to differ from this build)
const studioUpdate = (id) => async (p) => {
  await p.route("**/studio/version.json*", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ id: "zzzzzzzz" }) }));
  await p.reload();
  const shown = await p.waitForSelector(".update", { timeout: 15000 }).then(() => true).catch(() => false);
  console.log(`  ${id} SAYS banner: ${shown ? await p.locator(".update").innerText().then((t) => t.replace(/\s+/g, " ")) : "none"} | ${await p.locator(".home__ver").innerText().catch(() => "no version line")}`);
  if (!shown) return;
  const nav = p.waitForEvent("framenavigated", { timeout: 12000 }).then(() => "reloaded").catch(() => "no reload");
  await p.getByRole("button", { name: "Mettre à jour" }).click();
  console.log(`  ${id} SAYS after tap: ${await nav}`);
  await p.waitForTimeout(1500);
};

const shots = JSON.parse(process.env.SHOTS_JSON || "null") ?? [
  // 31 Dec: the site as it is today, for two animated posts: the flight to where he is, picture by picture, and its pages (no photo is ever loaded)
  ...(() => {
    // his photos never reach this branch: a drawn stand-in takes their place, and the sponsors' coins (their logos) are left out
    const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd9c4"/><stop offset="1" stop-color="#1b6b78"/></linearGradient></defs><rect width="400" height="400" fill="url(#g)"/><path d="M0 290 120 150 190 230 270 110 400 280V400H0Z" fill="#0f4a4c"/><path d="M0 350 150 250 250 330 400 240V400H0Z" fill="#082e30"/></svg>`;
    const noPhoto = async (p) => { await p.route(/\/storage\/v1\/.*\/media\//, (r) => r.fulfill({ status: 200, contentType: "image/svg+xml", body: SVG })); await p.addInitScript(() => addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = ".spin{display:none!important}"; document.head.append(s); })); };
    const sat = seq(noPhoto, prefs({ base: "satellite", contours: true, sun: false, relief3d: true, quality: "full" }));
    const page = (id, url, top = 0) => ({ id, ctx: mobile(true), url, pre: sat, plain: 15000, act: seq(full, wait(1200), (p) => p.evaluate((t) => { const b = document.querySelector(".sheet__body"); if (b) b.scrollTop = t; }, top), wait(1500)), probe: "document.querySelector('.sheet')?.innerText" });
    const fly = async (p) => {
      // from the whole island down to where he is, on one point that stays under the eye
      const A = [171.0, -43.9], Z = [172.8481, -41.8012], N = 84, z0 = 5.35, z1 = 11.35, t0 = Date.now();
      await ui("u.detent.value = 'peek'")(p); await p.waitForTimeout(1500);
      for (let i = 0; i < N; i++) {
        const q = i / (N - 1), e = q * q * (3 - 2 * q), zoom = z0 + (z1 - z0) * e, w = (1 - 2 ** -(zoom - z0)) / (1 - 2 ** -(z1 - z0)), k = Math.max(0, (e - 0.25) / 0.75);
        await camera(p, { center: [A[0] + (Z[0] - A[0]) * w, A[1] + (Z[1] - A[1]) * w], zoom, pitch: 60 * k * (2 - k), bearing: -46 * k * k, padding: { top: 60, bottom: 250, left: 0, right: 0 } });
        await p.waitForFunction(() => { const m = window.__tm?.map; return !!m && m.areTilesLoaded(); }, null, { timeout: i ? 2600 : 9000, polling: 100 }).catch(() => {});
        await p.waitForTimeout(90); await p.screenshot({ path: `${OUT}/ss-fly-${String(i).padStart(3, "0")}.jpg`, type: "jpeg", quality: 88, timeout: 90000 }).catch(() => console.log(`  ss-fly missed ${i}`));
        if (i % 12 === 0) console.log(`  ss-fly ${i} at ${Math.round((Date.now() - t0) / 1000)} s`);
      }
    };
    return [
      { id: "ss-fly", ctx: { ...mobile(true), deviceScaleFactor: 1.65 }, url: "", pre: sat, plain: 18000, act: fly },
      page("ss-jour", "#/jour/13"),
      { id: "ss-hut", ctx: mobile(true), url: "#/lieu/w1133817447", pre: sat, plain: 22000 },
    ];
  })(),
  { id: "m-intro", ctx: mobile(false), url: "?mock&intro", intro: true },
  { id: "d-intro", ctx: desktop(false), url: "?mock&intro", intro: true },
  { id: "m-home-peek", ctx: mobile(false), url: "?mock" },
  { id: "m-home-half", ctx: mobile(false), url: "?mock", act: half },
  { id: "m-home-full", ctx: mobile(false), url: "?mock", act: seq(full, wait(800), (p) => p.evaluate(() => { const b = document.querySelector(".sheet__body"); if (b) b.scrollTop = 520; })) },
  { id: "m-day-half", ctx: mobile(false), url: "?mock#/jour/12" },
  { id: "m-place-hut", ctx: mobile(false), url: "?mock#/lieu/w1133817447" },
  { id: "m-place-pass", ctx: mobile(false), url: "?mock#/lieu/n527531217" },
  { id: "m-place-gap", ctx: mobile(false), url: "?mock#/lieu/gap-rakaia" },
  { id: "m-orbit", ctx: mobile(false), url: "?mock#/lieu/n5697804356", act: seq(tap(".place .action"), wait(9000)), noSettle: true },
  { id: "m-explore", ctx: mobile(false), url: "?mock#/explorer" },
  { id: "m-search", ctx: mobile(false), url: "?mock#/explorer", act: seq((p) => p.fill(".search input", "saddle"), wait(1500)) },
  { id: "m-search-map", ctx: mobile(false), url: "?mock#/explorer", act: seq((p) => p.fill(".search input", "hut"), wait(2500), ui("u.detent.value = 'peek'"), wait(1500)) },
  { id: "m-modes", ctx: mobile(false), url: "?mock", act: seq(ui("u.modesOpen.value = true"), wait(800)), noSettle: true },
  { id: "m-alps-3d", ctx: mobile(false), url: "?mock", act: (p) => camera(p, { center: [172.62, -42.13], zoom: 11.6, pitch: 62, bearing: 160 }) },
  { id: "m-pois-close", ctx: mobile(false), url: "?mock", act: (p) => camera(p, { center: [172.73, -42.0], zoom: 12.6, pitch: 50, bearing: 190 }) },
  { id: "m-lakes", ctx: mobile(false), url: "?mock", act: (p) => camera(p, { center: [170.38, -44.05], zoom: 9.3, pitch: 50, bearing: 15 }) },
  { id: "m-island", ctx: mobile(false), url: "?mock", act: (p) => camera(p, { center: [171.6, -43.4], zoom: 5.4, pitch: 0, bearing: 0 }) },
  { id: "m-satellite", ctx: mobile(false), url: "?mock", pre: prefs({ base: "satellite", contours: true, sun: false }), act: (p) => camera(p, { center: [172.62, -42.13], zoom: 11.6, pitch: 62, bearing: 160 }) },
  { id: "m-eye", ctx: mobile(false), url: "?mock", act: seq(wait(4000), ui("u.startEyeView()"), wait(11000)) },
  { id: "m-trail", ctx: mobile(false), url: "?mock", act: seq(wait(4000), ui("u.startTrailMode(348)"), wait(10000)), noSettle: true },
  { id: "m-trail-tekapo", ctx: mobile(false), url: "?mock", act: seq(wait(4000), ui("u.startTrailMode(700)"), wait(2500), ui("document.querySelector('.trail-hud__play')?.click()"), wait(9000)), noSettle: true },
  { id: "d-home", ctx: desktop(false), url: "?mock" },
  { id: "d-place-peak", ctx: desktop(false), url: "?mock#/lieu/n5697804356" },
  { id: "d-explore-search", ctx: desktop(false), url: "?mock#/explorer", act: seq((p) => p.fill(".search input", "hut"), wait(2500)) },
  { id: "d-aoraki", ctx: desktop(false), url: "?mock", act: (p) => camera(p, { center: [170.2, -43.75], zoom: 10.4, pitch: 60, bearing: 300 }) },
  { id: "d-sun", ctx: desktop(false), url: "?mock", pre: prefs({ base: "explore", contours: true, sun: true }), act: (p) => camera(p, { center: [172.62, -42.13], zoom: 11.2, pitch: 60, bearing: 160 }) },
  { id: "d-eye", ctx: desktop(false), url: "?mock", act: seq(wait(4000), ui("u.startEyeView()"), wait(11000)) },
  { id: "d-trail", ctx: desktop(false), url: "?mock", act: seq(wait(4000), ui("u.startTrailMode(348)"), wait(10000)), noSettle: true },
  { id: "d-lakes", ctx: desktop(false), url: "?mock", act: (p) => camera(p, { center: [169.2, -44.62], zoom: 9.4, pitch: 58, bearing: 330 }) },
  { id: "d-day", ctx: desktop(false), url: "?mock#/jour/14" },
  { id: "l-intro", ctx: sideways(), url: "?mock&intro", intro: true },
  { id: "l-home", ctx: sideways(), url: "?mock" },
  { id: "l-day", ctx: sideways(), url: "?mock#/jour/12" },
  { id: "t-home", ctx: tablet(), url: "?mock" },
  { id: "t-day", ctx: tablet(), url: "?mock#/jour/12" },
  // the real site, with the real database (what family and friends see today)
  { id: "r-m-intro", ctx: mobile(false), url: "?intro", intro: true, probe: "document.querySelector('.intro')?.innerText" },
  { id: "r-m-intro-en", ctx: mobile(false, "en-NZ"), url: "?intro", intro: true, probe: "document.querySelector('.intro')?.innerText" },
  { id: "r-m-home", ctx: mobile(false), url: "", probe: "document.querySelector('.sheet')?.innerText" },
  { id: "r-m-home-half", ctx: mobile(false), url: "", act: half },
  { id: "r-m-home-full", ctx: mobile(false), url: "", act: seq(full, wait(800)) },
  { id: "r-m-home-full-2", ctx: mobile(false), url: "", act: seq(full, wait(800), (p) => p.evaluate(() => { const b = document.querySelector(".sheet__body"); if (b) b.scrollTop = 640; })) },
  { id: "r-m-about", ctx: mobile(false), url: "#/apropos", act: full },
  { id: "r-m-explore", ctx: mobile(false), url: "#/explorer" },
  { id: "r-m-journal", ctx: mobile(false), url: "#/journal", probe: "document.querySelector('.sheet')?.innerText" },
  { id: "r-m-carnet", ctx: mobile(false), url: "admin/", plain: 6000, probe: "document.body.innerText" },
  { id: "r-d-intro", ctx: desktop(false), url: "?intro", intro: true },
  { id: "r-d-home", ctx: desktop(false), url: "", probe: "document.querySelector('.sheet, .panel')?.innerText" },
  // the site online (with base.txt): no developer hooks there, so plain waits
  { id: "p-m-intro", ctx: mobile(false), url: "?intro", intro: true, probe: "document.querySelector('.intro')?.innerText" },
  { id: "p-m-home", ctx: mobile(false), url: "", plain: 16000, probe: "document.querySelector('.sheet')?.innerText" },
  { id: "p-l-home", ctx: sideways(), url: "", plain: 16000 },
  { id: "p-t-home", ctx: tablet(), url: "", plain: 16000 },
  { id: "p-d-home", ctx: desktop(false), url: "", plain: 16000, probe: "[...document.querySelectorAll('link[rel=preload]')].map((l) => l.href.split('/').pop()).join(' ') + ' | fonts ' + document.fonts.check('860 100px \"Archivo Variable\"')" },
  { id: "p-m-carnet", ctx: mobile(false), url: "admin/", plain: 6000, probe: "document.body.innerText" },
  { id: "p-m-carnet-offline", ctx: mobile(false), url: "admin/", plain: 6000, act: carnetOffline, probe: "window.__qa" },
  // the navigation, the sections and the voyage, online
  { id: "p-m-nav-journal", ctx: mobile(false), url: "", plain: 14000, act: seq(tap(".lnav__item--journal"), wait(2500)), probe: "document.querySelector('.lnav [aria-current]')?.innerText + ' | ' + location.hash" },
  // the viseur (sponsor tickets): a tap on a box of the loupe, a mouse drag on it, a place typed in (Safari's engine)
  { id: "v-tap-wk", engine: "webkit", ctx: mobile(false), url: "#/parrainer", plain: 14000,
    act: async (p) => { const r = await p.evaluate(() => { const b = document.querySelector(".viseur__ruler").getBoundingClientRect(); return [b.left + b.width * 0.82, b.top + b.height / 2]; }); await p.touchscreen.tap(r[0], r[1]); await p.waitForTimeout(3000); },
    probe: "[document.querySelector('.viseur__ruler')?.getAttribute('aria-valuetext'), document.querySelector('.tk__name')?.getAttribute('aria-label'), document.querySelector('.tk__stamp')?.innerText.replace(/\\n/g, ' '), document.querySelector('.sheet__body')?.scrollTop | 0].join(' | ')" },
  { id: "v-drag-wk", engine: "webkit", ctx: mobile(false), url: "#/parrainer", plain: 14000,
    act: async (p) => { const r = await p.evaluate(() => { const b = document.querySelector(".viseur__ruler").getBoundingClientRect(); return [b.left, b.top, b.width, b.height]; }); const y = r[1] + r[3] / 2; await p.mouse.move(r[0] + r[2] * 0.8, y); await p.mouse.down(); await p.mouse.move(r[0] + r[2] * 0.2, y, { steps: 8 }); await p.mouse.up(); await p.waitForTimeout(3500); },
    probe: "[document.querySelector('.viseur__ruler')?.getAttribute('aria-valuetext'), document.querySelector('.tk__name')?.getAttribute('aria-label'), document.querySelector('.tk__stamp')?.innerText.replace(/\\n/g, ' '), document.querySelector('.sheet__body')?.scrollTop | 0].join(' | ')" },
  { id: "v-find-wk", engine: "webkit", ctx: mobile(false), url: "#/parrainer", plain: 14000,
    act: async (p) => { const r = await p.evaluate(() => { const b = document.querySelector(".viseur__km").getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }); await p.touchscreen.tap(r[0], r[1]); await p.waitForTimeout(400); await p.keyboard.type("wanaka"); await p.waitForTimeout(500); await p.keyboard.press("Enter"); await p.waitForTimeout(3500); },
    probe: "document.activeElement?.className + ' | ' + [document.querySelector('.viseur__ruler')?.getAttribute('aria-valuetext'), document.querySelector('.tk__name')?.getAttribute('aria-label'), document.querySelector('.tk__stamp')?.innerText.replace(/\\n/g, ' '), document.querySelector('.sheet__body')?.scrollTop | 0].join(' | ')" },
  { id: "v-find-open-wk", engine: "webkit", ctx: mobile(false), url: "#/parrainer", plain: 14000,
    act: async (p) => { const r = await p.evaluate(() => { const b = document.querySelector(".viseur__km").getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }); await p.touchscreen.tap(r[0], r[1]); await p.waitForTimeout(400); await p.keyboard.type("arthur"); await p.waitForTimeout(800); },
    probe: "document.activeElement?.className + ' | ' + [...document.querySelectorAll('.vfind__opt')].map((o) => o.innerText.replace(/\\n/g, ' ')).join(' ; ')" },
  { id: "v-d", ctx: desktop(false), url: "#/parrainer", plain: 16000, probe: "[document.querySelector('.viseur__ruler')?.getAttribute('aria-valuetext'), document.querySelector('.tk__name')?.getAttribute('aria-label'), document.querySelector('.tk__stamp')?.innerText.replace(/\\n/g, ' '), document.querySelector('.sheet__body')?.scrollTop | 0].join(' | ')" },
  // the Parrainer tab and the notification question at the opening (?prompt: shown to the robots too)
  { id: "n-tab-wk", engine: "webkit", ctx: mobile(false), url: "", plain: 14000, act: seq(tap(".lnav__item--sponsors"), wait(2500)), probe: "document.querySelector('.lnav [aria-current]')?.innerText + ' | ' + location.hash + ' | ' + [...document.querySelectorAll('.lnav__label')].map((e) => e.textContent + (e.scrollWidth > e.clientWidth + 0.5 ? ' [CUT]' : '')).join(' | ')" },
  { id: "n-nav-320-wk", engine: "webkit", ctx: { ...mobile(false), viewport: { width: 320, height: 568 } }, url: "", plain: 14000, probe: "[...document.querySelectorAll('.lnav__label')].map((e) => e.textContent + (e.scrollWidth > e.clientWidth + 0.5 ? ' [CUT]' : '')).join(' | ')" },
  { id: "n-prompt-cr", ctx: { ...mobile(false), permissions: ["notifications"] }, url: "?prompt", plain: 16000, probe: "document.querySelector('.nprompt')?.innerText" },
  { id: "n-prompt-wk", engine: "webkit", ctx: mobile(false), url: "?prompt", plain: 16000, probe: "document.querySelector('.nprompt')?.innerText" },
  { id: "n-prompt-d", ctx: { ...desktop(false), permissions: ["notifications"] }, url: "?prompt", plain: 16000, probe: "document.querySelector('.nprompt')?.innerText" },
  { id: "p-m-shelf", ctx: mobile(false), url: "#/journal", plain: 14000, act: seq(toShelf, wait(3000)), probe: "[...document.querySelectorAll('.gf-root')].map((f) => f.querySelector('.gf-title').innerText + ' (' + f.querySelector('.gf-meta').innerText + ')').join(' ; ')" },
  { id: "p-m-shelf-open", ctx: mobile(false), url: "#/journal", plain: 14000, act: seq(toShelf, wait(1500), tap(".gf-hit"), wait(2600)), probe: "[...document.querySelectorAll('.gf-root[data-open] .gf-sheet')].map((x) => x.innerText.replace(/\\n/g, ' ')).join(' | ')" },
  { id: "p-d-shelf-open", ctx: desktop(false), url: "#/journal", plain: 14000, act: seq(toShelf, wait(1500), tap(".gf-hit"), wait(2600)) },
  { id: "p-m-about", ctx: mobile(false), url: "#/apropos", plain: 14000, act: seq((p) => p.evaluate(() => { const b = document.querySelector(".sheet__body"); if (b) b.scrollTop = b.scrollHeight; }), wait(1200)), probe: "(document.querySelector('.logo-note') ? 'logo section still there' : 'no logo section') + ' | ' + document.querySelector('.brand__title')?.innerText" },
  { id: "p-m-voyage", ctx: mobile(false), url: "#/voyage", plain: 10000, probe: "document.querySelector('.tun')?.innerText" },
  // Rushs, the video editor (studio/): two small rushs imported, the automatic montage, then a full export on the
  // device (H.264 + AAC through WebCodecs, the AAC encoder's WebAssembly worker under the page's security policy)
  // (no probes here: the editor's security policy forbids the eval they use; what it says is read with locators)
  { id: "r-studio-home", ctx: mobile(true), url: "studio/", plain: 4000, act: async (p) => { console.log("  r-studio-home SAYS", await p.locator(".brand").innerText().catch(() => "no brand")); } },
  // a rush where someone speaks and a B-roll: the derush (the words as the sound, B-roll over them)
  { id: "r-studio-faces", ctx: mobile(true), url: "studio/", plain: 1500, act: studioFaces("r-studio-faces") },
  { id: "r-studio-faces-wk", engine: "webkit", ctx: mobile(true), url: "studio/", plain: 1500, act: studioFaces("r-studio-faces-wk") },
  { id: "j8-studio-wk", engine: "webkit", ctx: mobile(true), url: "studio/", plain: 3000, act: studioJ8("j8-studio-wk") },
  { id: "r-studio-duo", ctx: mobile(true), url: "studio/", plain: 3000, act: studioDuo("r-studio-duo") },
  { id: "r-studio-publier-wk", engine: "webkit", ctx: mobile(true), url: "studio/", plain: 3000, act: studioPublier("r-studio-publier-wk") },
  { id: "r-studio-fig-wk", engine: "webkit", ctx: mobile(true), url: "studio/", plain: 3000, act: studioFig("r-studio-fig-wk") },
  { id: "r-studio-duo-wk", engine: "webkit", ctx: mobile(true), url: "studio/", plain: 3000, act: studioDuo("r-studio-duo-wk") },
  { id: "r-studio-doc-wk", engine: "webkit", ctx: mobile(true), url: "studio/", plain: 3000, act: studioDoc("r-studio-doc-wk") },
  { id: "r-studio-song-wk", engine: "webkit", ctx: mobile(true), url: "studio/", plain: 3000, act: studioSong("r-studio-song-wk") },
  { id: "r-studio-voice-wk", engine: "webkit", ctx: mobile(true), url: "studio/", plain: 3000, act: studioVoice("r-studio-voice-wk") },
  { id: "r-studio-update", ctx: mobile(true), url: "studio/", plain: 2000, act: studioUpdate("r-studio-update") },
  { id: "r-studio-update-wk", engine: "webkit", ctx: mobile(true), url: "studio/", plain: 2000, act: studioUpdate("r-studio-update-wk") },
  // the map's loading settings (December 2026): the card, the light map, the relief up close, the diagnostic panel
  { id: "q-m-modes", ctx: mobile(false), url: "?mock", act: seq(ui("u.modesOpen.value = true"), wait(900)), noSettle: true },
  { id: "q-m-modes-light", ctx: mobile(false), url: "?mock", pre: prefs({ base: "explore", contours: true, sun: false, relief3d: true, quality: "light" }), act: seq(ui("u.modesOpen.value = true"), wait(900)), noSettle: true },
  { id: "q-m-alps-full", ctx: mobile(false), url: "?mock", act: (p) => camera(p, { center: [172.62, -42.13], zoom: 11.6, pitch: 62, bearing: 160 }) },
  { id: "q-m-alps-light", ctx: mobile(false), url: "?mock", pre: prefs({ base: "explore", contours: true, sun: false, relief3d: true, quality: "light" }), act: (p) => camera(p, { center: [172.62, -42.13], zoom: 11.6, pitch: 62, bearing: 160 }) },
  { id: "q-m-close", ctx: mobile(false), url: "?mock", act: (p) => camera(p, { center: [171.56, -42.94], zoom: 13.4, pitch: 0, bearing: 0 }) },
  { id: "q-m-sat-light", ctx: mobile(false), url: "?mock", pre: prefs({ base: "satellite", contours: true, sun: false, relief3d: true, quality: "light" }), act: (p) => camera(p, { center: [171.56, -42.94], zoom: 12.5, pitch: 0, bearing: 0 }) },
  { id: "q-m-diag", ctx: mobile(false), url: "?mock&diag", act: wait(4000), noSettle: true },
  // the phone takes the map's drawing surface back and never gives it: the map must come back, light, where it was
  { id: "q-lost", ctx: mobile(false), url: "#/lieu/s2", plain: 9000, act: async (p) => {
    await p.evaluate(() => { const c = document.querySelector(".maplibregl-canvas"); const gl = c?.getContext("webgl2") || c?.getContext("webgl"); gl?.getExtension("WEBGL_lose_context")?.loseContext(); });
    await p.waitForTimeout(1200);
    await p.screenshot({ path: `${OUT}/q-lost-1.png` });
    await p.waitForTimeout(20000);
    await p.evaluate(() => { window.__qa = `canvases ${document.querySelectorAll(".maplibregl-canvas").length} | light ${localStorage.getItem("map-light-until") || "no"} | toast ${document.querySelector(".toast")?.textContent || ""}`; });
  }, probe: "window.__qa" },
  // a very slow network (one bar far away): Auto should turn the map light by itself
  { id: "load-cr-slow", ctx: mobile(false), url: "#/lieu/s2", pre: perfPre({ latency: 700, downloadThroughput: (0.8 * 1e6) / 8, uploadThroughput: (0.3 * 1e6) / 8 }, "load-cr-slow"), plain: 300, act: filmLoad([5, 15, 30, 45]), probe: "window.__qa" },
  // the site on the days around the departure (live data, the page's clock moved; nothing is written)
  ...[["eve", "2026-12-19T20:30:00+13:00"], ["d1-morning", "2026-12-20T06:45:00+13:00"], ["d1-evening", "2026-12-20T20:00:00+13:00"], ["d3-silent", "2026-12-23T12:00:00+13:00"]].flatMap(([n, at]) => [
    { id: `date-${n}`, ctx: mobile(false), url: "", clock: at, plain: 9000, act: wait(500), probe: "document.querySelector('.sheet')?.innerText ?? document.body.innerText" },
    { id: `date-${n}-journal`, ctx: mobile(false), url: "#/journal", clock: at, plain: 7000, act: wait(500), probe: "document.querySelector('.sheet')?.innerText ?? document.body.innerText" },
  ]),
  // pictures for Ewan's trek carousel (9:16, 1080 x 1920): the site's own map, the real relief, the trail in orange,
  // without the interface. Taken from the map's own canvas the moment it draws (a page screenshot waits for a quiet
  // frame that software 3D never gives), then the map is closed so the robot's own picture is quick.
  ...[
    ["art-thumbs", { center: [170.64, -43.84], zoom: 10.9, pitch: 64, bearing: 205 }],
    ["art-thumbs-dusk", { center: [170.64, -43.84], zoom: 10.9, pitch: 64, bearing: 205 }, "2026-12-20T20:40:00+13:00"],
    ["art-travers", { center: [172.74, -42.07], zoom: 11.2, pitch: 64, bearing: 175 }],
    ["art-travers-dusk", { center: [172.74, -42.07], zoom: 11.2, pitch: 64, bearing: 175 }, "2026-12-20T20:40:00+13:00"],
    ["art-shipcove", { center: [174.15, -41.17], zoom: 10.7, pitch: 56, bearing: 215 }],
    ["art-island", { center: [171.15, -43.62], zoom: 5.95, pitch: 0, bearing: 36 }],
    ["art-richmond", { center: [173.25, -41.47], zoom: 11.0, pitch: 62, bearing: 215 }],
    ["art-harper", { center: [171.86, -42.76], zoom: 11.1, pitch: 62, bearing: 160 }],
    ["art-wanaka", { center: [169.12, -44.72], zoom: 10.8, pitch: 60, bearing: 200 }],
    ["art-bluff", { center: [168.34, -46.56], zoom: 10.8, pitch: 52, bearing: 190 }],
    ["art-island2", { center: [171.42, -43.30], zoom: 5.78, pitch: 0, bearing: 36 }],
    ["art-island3", { center: [171.55, -43.15], zoom: 5.7, pitch: 0, bearing: 36 }],
    ["art-richmond-dusk", { center: [173.25, -41.47], zoom: 11.0, pitch: 62, bearing: 215 }, "2026-12-20T20:40:00+13:00"],
    ["art-harper-dusk", { center: [171.86, -42.76], zoom: 11.1, pitch: 62, bearing: 160 }, "2026-12-20T20:40:00+13:00"],
    ["art-wanaka-dusk", { center: [169.12, -44.72], zoom: 10.8, pitch: 60, bearing: 200 }, "2026-12-20T20:40:00+13:00"],
  ].map(([id, cam, clock]) => ({
    id, ctx: { ...mobile(true), viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 }, url: "", clock, noSettle: true,
    pre: seq(prefs({ base: "explore", contours: true, sun: !!clock, relief3d: true, quality: "full" }), (p) => p.addInitScript(() => {
      const add = () => { const st = document.createElement("style"); st.textContent = "#app > :not(.map), .maplibregl-control-container, .toast { display: none !important; }"; document.head.appendChild(st); };
      if (document.head) add(); else document.addEventListener("DOMContentLoaded", add);
    })),
    act: async (p) => {
      await camera(p, cam);
      // the trail in Ewan's orange, wider, with a glow
      await p.evaluate(() => {
        const m = window.__tm.map;
        try {
          m.setPaintProperty("route", "line-color", "#FF8B3D");
          m.setPaintProperty("route", "line-opacity", 1);
          m.setPaintProperty("route", "line-width", ["interpolate", ["linear"], ["zoom"], 5, 2.4, 10, 4.2, 13, 6]);
          if (!m.getLayer("art-glow")) m.addLayer({ id: "art-glow", type: "line", source: "route", layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#FF6B12", "line-width": ["interpolate", ["linear"], ["zoom"], 5, 8, 10, 14, 13, 20], "line-blur": 9, "line-opacity": 0.55 } }, "route-casing");
        } catch (e) { console.warn("art paint", e.message); }
      });
      await p.waitForFunction(() => { const m = window.__tm?.map; return !!m && !m.isMoving() && m.loaded() && m.areTilesLoaded(); }, null, { timeout: 90000, polling: 1000 }).catch(() => {});
      await p.waitForTimeout(1500);
      const data = await p.evaluate(() => new Promise((res) => {
        const m = window.__tm.map;
        m.once("render", () => res(m.getCanvas().toDataURL("image/jpeg", 0.93)));
        m.triggerRepaint();
      }));
      writeFileSync(`${OUT}/${id}.jpg`, Buffer.from(data.split(",")[1], "base64"));
      await p.evaluate(() => { try { window.__tm.map.remove(); } catch (_) { /* gone */ } });
    },
  })),
  { id: "art-site-home", ctx: { ...mobile(true), deviceScaleFactor: 3 }, url: "", plain: 16000, pre: prefs({ base: "explore", contours: true, sun: false, relief3d: true, quality: "full" }) },
  { id: "art-site-stats", ctx: { ...mobile(true), deviceScaleFactor: 3 }, url: "#/stats", plain: 14000, pre: prefs({ base: "explore", contours: true, sun: false, relief3d: true, quality: "full" }) },
  // the "Écran" look (lib/da.ts, chosen by ?da=ecran), on the real map, Safari's engine where masks could differ
  // every view of the site as it is online, both engines, looking for errors (z-: live, plain pages, no settling)
  // 16 Dec: the aerial view by default (the opening's black lifting off it), and the sea floor on the Plan map
  { id: "p-m-globe", ctx: mobile(false), url: "?mock", pre: prefs({ base: "explore", contours: true, sun: false }), act: (p) => camera(p, { center: [172, -42], zoom: 3.1, pitch: 0, bearing: 0 }) },
  { id: "p-m-island", ctx: mobile(false), url: "?mock", pre: prefs({ base: "explore", contours: true, sun: false }), act: (p) => camera(p, { center: [172.4, -43.2], zoom: 5.3, pitch: 0, bearing: 0 }) },
  { id: "p-m-coast", ctx: mobile(false), url: "?mock", pre: prefs({ base: "explore", contours: true, sun: false }), act: (p) => camera(p, { center: [174.05, -41.05], zoom: 9.6, pitch: 0, bearing: 0 }) },
  { id: "p-m-near", ctx: mobile(false), url: "?mock", pre: prefs({ base: "explore", contours: true, sun: false }), act: (p) => camera(p, { center: [174.2, -41.18], zoom: 12, pitch: 0, bearing: 0 }) },
  { id: "p-d-classique-globe", ctx: desktop(false), url: "?mock&da=classique", pre: prefs({ base: "explore", contours: true, sun: false }), act: (p) => camera(p, { center: [172, -42], zoom: 3.6, pitch: 0, bearing: 0 }) },
  { id: "p-m-sat-home", ctx: mobile(false), url: "?mock" },
  { id: "p-m-sat-splash", ctx: mobile(false), url: "?mock&splash=hold", plain: 16000 },
  { id: "p-m-sat-after", ctx: mobile(false), url: "?mock&splash", plain: 16000 },
  { id: "p-d-sat-splash", ctx: desktop(false), url: "?mock&splash=hold", plain: 16000 },
  // 16 Dec: the LINZ key is set (in the site's settings): LINZ's aerial photos from zoom 7 over Esri, LINZ's relief
  ...(() => {
    const wheel = (n, x, y) => async (p) => { await p.mouse.move(x, y); for (let i = 0; i < Math.abs(n); i++) { await p.mouse.wheel(0, n > 0 ? -420 : 420); await p.waitForTimeout(350); } await p.waitForTimeout(9000); };
    return [
      { id: "k-place-cr", ctx: mobile(false), url: "#/lieu/s2", plain: 20000 },
      { id: "k-place-wk", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 20000 },
      { id: "k-zoom-cr", ctx: mobile(false), url: "", plain: 14000, act: wheel(7, 196, 300) },
      { id: "k-d-zoom", ctx: desktop(false), url: "", plain: 14000, act: wheel(8, 900, 420) },
      { id: "k-d-zoom-wk", engine: "webkit", ctx: desktop(false), url: "", plain: 14000, act: wheel(8, 900, 420) },
      { id: "k-d-globe", ctx: desktop(false), url: "", plain: 14000, act: wheel(-6, 900, 420) },
      { id: "k-flyover", ctx: mobile(false), url: "#/survol", plain: 24000 },
      { id: "k-plan-place", ctx: mobile(false), url: "#/lieu/s2", pre: prefs({ base: "explore", contours: true, sun: false }), plain: 20000 },
    ];
  })(),
  // 16 Dec: the water on the aerial view (a dark veil over the photos' sea), the Plan map's shallows, and why WebKit
  // showed nothing but black at a place once the key was set (real data, not ?mock: the key is in the settings)
  ...(() => {
    const at = (c) => (p) => camera(p, { pitch: 0, bearing: 0, ...c });
    const sat = prefs({ base: "satellite", contours: true, sun: false });
    const plan = prefs({ base: "explore", contours: true, sun: false });
    const diag = async (p) => { const r = await p.evaluate(DIAG).catch((e) => `diag failed ${e.message}`); await p.evaluate((r) => { window.__qa = r; }, r); };
    return [
      { id: "w-sat-bight", ctx: mobile(false), url: "", pre: sat, act: at({ center: [172.6, -43.9], zoom: 8.2 }) },
      { id: "w-sat-sounds", ctx: mobile(false), url: "", pre: sat, act: at({ center: [174.0, -41.2], zoom: 10.8 }) },
      { id: "w-sat-havelock", ctx: mobile(false), url: "", pre: sat, act: at({ center: [173.77, -41.265], zoom: 13.2 }) },
      { id: "w-sat-tekapo", ctx: mobile(false), url: "", pre: sat, act: at({ center: [170.5, -43.95], zoom: 11 }) },
      { id: "w-plan-sounds", ctx: mobile(false), url: "", pre: plan, act: at({ center: [174.0, -41.2], zoom: 9.8 }) },
      { id: "w-diag-cr", ctx: mobile(false), url: "#/lieu/s2", plain: 20000, act: diag, probe: "window.__qa" },
      { id: "w-diag-wk", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 25000, act: diag, probe: "window.__qa" },
      { id: "w-wk-sounds", engine: "webkit", ctx: mobile(false), url: "", pre: sat, plain: 14000, act: seq(at({ center: [174.0, -41.2], zoom: 10.8 }), wait(15000), diag), probe: "window.__qa" },
    ];
  })(),
  // the same place in WebKit, three ways: as it is (LINZ relief), with Mapterhorn's relief, and without the 3D terrain
  ...(() => {
    const diag = async (p) => { const r = await p.evaluate(DIAG).catch((e) => `diag failed ${e.message}`); await p.evaluate((r) => { window.__qa = r; }, r); };
    const drop = (ids) => async (p) => { await p.evaluate((ids) => { const m = window.__tm.map; for (const id of ids) if (m.getLayer(id)) m.removeLayer(id); m.triggerRepaint(); }, ids); await p.waitForTimeout(9000); await diag(p); };
    const noTerrain = async (p) => { await p.evaluate(() => window.__tm.map.setTerrain(null)); await p.waitForTimeout(9000); await diag(p); };
    return [
      { id: "v-wk-linz", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 25000, act: diag, probe: "window.__qa" },
      { id: "v-wk-mt", engine: "webkit", ctx: mobile(false), url: "?dem=mapterhorn#/lieu/s2", plain: 25000, act: diag, probe: "window.__qa" },
      { id: "v-wk-noterrain", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 20000, act: noTerrain, probe: "window.__qa" },
      { id: "v-cr-mt", ctx: mobile(false), url: "?dem=mapterhorn#/lieu/s2", plain: 20000, act: diag, probe: "window.__qa" },
      // (which part of the 3D map WebKit can't draw: the old look, the Plan map, without the opening's layers, without the shading)
      { id: "v2-wk-classique", engine: "webkit", ctx: mobile(false), url: "?da=classique#/lieu/s2", plain: 25000, act: diag, probe: "window.__qa" },
      { id: "v2-wk-plan", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", pre: prefs({ base: "explore", contours: true, sun: false }), plain: 25000, act: diag, probe: "window.__qa" },
      { id: "v2-wk-noveil", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 20000, act: drop(["logo-veil", "island-lines", "island-coast"]), probe: "window.__qa" },
      // (after the fix: the opening's layers switched off once faded, and absent from the start on a deep link)
      // (what brings the 3D map back in WebKit: a resize, repaints alone, a small change to the style, more time)
      { id: "k2-cr-arrive", ctx: mobile(false), url: "#/lieu/s2", plain: 20000 },
      { id: "k2-cr-arrive-light", ctx: mobile(false), url: "#/lieu/s2", pre: prefs({ base: "satellite", contours: true, sun: false, relief3d: true, quality: "light" }), plain: 20000 },
      { id: "v7-wk-place", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 30000 },
      { id: "v7-wk-place-long", engine: "webkit", ctx: mobile(false), url: "#/lieu/s3", plain: 45000 },
      { id: "v7-wk-splash-place", engine: "webkit", ctx: mobile(false), url: "?splash", plain: 14000, act: async (p) => { await p.evaluate(() => { location.hash = "#/lieu/s2"; }); await p.waitForTimeout(18000); } },
      { id: "v7-cr-place", ctx: mobile(false), url: "#/lieu/s2", plain: 20000, act: async (p) => { await p.evaluate(() => { window.__idles = 0; window.__tm.map.on("idle", () => window.__idles++); }); await p.waitForTimeout(8000); }, probe: "'idles in 8 s once settled: ' + window.__idles" },
      { id: "v6-wk-resize", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 24000, act: async (p) => { await p.evaluate(() => window.__tm.map.resize()); await p.waitForTimeout(8000); } },
      { id: "v6-wk-repaint", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 24000, act: async (p) => { await p.evaluate(() => { const m = window.__tm.map; let n = 0; const t = setInterval(() => { m.triggerRepaint(); if (++n > 40) clearInterval(t); }, 150); }); await p.waitForTimeout(8000); } },
      { id: "v6-wk-nudge", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 24000, act: async (p) => { await p.evaluate(() => { const m = window.__tm.map; const v = m.getPaintProperty("hillshade", "hillshade-exaggeration"); m.setPaintProperty("hillshade", "hillshade-exaggeration", (typeof v === "number" ? v : 0.3) + 0.001); }); await p.waitForTimeout(8000); } },
      { id: "v6-wk-long", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 60000 },
      { id: "v6-wk-terrain-again", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 24000, act: async (p) => { await p.evaluate(() => { const m = window.__tm.map; const t = m.getTerrain(); m.setTerrain(null); m.setTerrain(t); }); await p.waitForTimeout(8000); } },
      { id: "v6-wk-sky", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 24000, act: async (p) => { await p.evaluate(() => { const m = window.__tm.map; m.setSky({ "sky-color": "#040A17", "horizon-color": "#1B3560", "fog-color": "#0C1829" }); }); await p.waitForTimeout(8000); } },
      { id: "v5-wk-place", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 25000, act: diag, probe: "window.__qa" },
      { id: "v5-wk-splash-place", engine: "webkit", ctx: mobile(false), url: "?splash", plain: 14000, act: async (p) => { await p.evaluate(() => { location.hash = "#/lieu/s2"; }); await p.waitForTimeout(16000); }, probe: "window.__tm.map.getStyle().layers.filter((l) => ['logo-veil','island-lines','island-coast'].includes(l.id)).map((l) => l.id).join(' ') || 'opening layers gone'" },
      { id: "v5-wk-3d-home", engine: "webkit", ctx: mobile(false), url: "", pre: prefs({ base: "satellite", contours: true, sun: false, terrain: true }), plain: 16000, act: async (p) => { await p.evaluate(() => { window.__tm.claimCamera(); window.__tm.map.jumpTo({ center: [171.6, -42.95], zoom: 12, pitch: 65, bearing: 20 }); }); await p.waitForTimeout(12000); } },
      { id: "v5-cr-splash-hold", ctx: mobile(false), url: "?splash=hold", plain: 9000 },
      { id: "v5-cr-splash-after", ctx: mobile(false), url: "?splash", plain: 16000, probe: "window.__tm.map.getStyle().layers.filter((l) => ['logo-veil','island-lines','island-coast'].includes(l.id)).map((l) => l.id).join(' ') || 'opening layers gone'" },
      { id: "v4-wk-place", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 25000, act: diag, probe: "window.__qa" },
      { id: "v4-wk-splash-place", engine: "webkit", ctx: mobile(false), url: "?splash", plain: 14000, act: async (p) => { await p.evaluate(() => { location.hash = "#/lieu/s2"; }); await p.waitForTimeout(16000); await diag(p); }, probe: "window.__qa" },
      { id: "v4-cr-splash-place", ctx: mobile(false), url: "?splash", plain: 14000, act: async (p) => { await p.evaluate(() => { location.hash = "#/lieu/s2"; }); await p.waitForTimeout(16000); }, probe: "[...new Set(window.__tm.map.getStyle().layers.filter((l) => ['logo-veil','island-lines','island-coast'].includes(l.id)).map((l) => l.id + ':' + (l.layout?.visibility ?? 'visible')))].join(' ')" },
      { id: "v3-wk-noveilonly", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 20000, act: drop(["logo-veil"]), probe: "window.__qa" },
      { id: "v3-wk-noislands", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 20000, act: drop(["island-lines", "island-coast"]), probe: "window.__qa" },
      { id: "v3-wk-veilhidden", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 20000, act: async (p) => { await p.evaluate(() => { const m = window.__tm.map; m.setLayoutProperty("logo-veil", "visibility", "none"); m.triggerRepaint(); }); await p.waitForTimeout(9000); await diag(p); }, probe: "window.__qa" },
      { id: "v2-wk-nohs", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", plain: 20000, act: drop(["hillshade", "water-tint"]), probe: "window.__qa" },
    ];
  })(),
  // the open sea on the aerial view: LINZ's photos from zoom 7 (as now) or 10, near and off the coast
  ...(() => {
    const at = (c) => (p) => camera(p, { pitch: 0, bearing: 0, ...c });
    const sat = prefs({ base: "satellite", contours: true, sun: false });
    return [
      { id: "x2-bight-8-from7", ctx: mobile(false), url: "", pre: sat, act: at({ center: [172.6, -43.9], zoom: 8.2 }) },
      { id: "x2-bight-8-from10", ctx: mobile(false), url: "?linzfrom=10", pre: sat, act: at({ center: [172.6, -43.9], zoom: 8.2 }) },
      { id: "x2-kaikoura-10.5-from10", ctx: mobile(false), url: "?linzfrom=10", pre: sat, act: at({ center: [173.75, -42.45], zoom: 10.5 }) },
      { id: "x2-kaikoura-12-from10", ctx: mobile(false), url: "?linzfrom=10", pre: sat, act: at({ center: [173.71, -42.43], zoom: 12 }) },
      { id: "x2-sounds-9.5-from7", ctx: mobile(false), url: "", pre: sat, act: at({ center: [174.1, -41.15], zoom: 9.5 }) },
      { id: "x2-sounds-9.5-from10", ctx: mobile(false), url: "?linzfrom=10", pre: sat, act: at({ center: [174.1, -41.15], zoom: 9.5 }) },
    ];
  })(),
  // the water once more, LINZ from zoom 10 and the deeper veil: off Kaikōura, Canterbury, Havelock, the Pelorus
  ...(() => {
    const at = (c) => (p) => camera(p, { pitch: 0, bearing: 0, ...c });
    const sat = prefs({ base: "satellite", contours: true, sun: false });
    return [
      { id: "x3-bight-8", ctx: mobile(false), url: "", pre: sat, act: at({ center: [172.6, -43.9], zoom: 8.2 }) },
      { id: "x3-kaikoura-10.5", ctx: mobile(false), url: "", pre: sat, act: at({ center: [173.75, -42.45], zoom: 10.5 }) },
      { id: "x3-kaikoura-12", ctx: mobile(false), url: "", pre: sat, act: at({ center: [173.71, -42.43], zoom: 12 }) },
      { id: "x3-pelorus-11", ctx: mobile(false), url: "", pre: sat, act: at({ center: [173.85, -41.2], zoom: 11 }) },
      { id: "x3-havelock-13", ctx: mobile(false), url: "", pre: sat, act: at({ center: [173.77, -41.265], zoom: 13.2 }) },
      { id: "x3-beach-16", ctx: mobile(false), url: "", pre: sat, act: at({ center: [173.684, -42.405], zoom: 16 }) },
    ];
  })(),
  // clean 3D aerial views (no interface, no labels, no trail), 1080×1920: backgrounds to try Rushs' look on
  ...(() => {
    const tall = () => ({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2, locale: "fr-FR", timezoneId: "Pacific/Auckland" });
    const clean = (c) => async (p) => {
      await p.addStyleTag({ content: "body * { visibility: hidden !important; } .maplibregl-canvas-container, .maplibregl-canvas-container * { visibility: visible !important; }" });
      await p.evaluate((c) => {
        const m = window.__tm.map;
        window.__tm.claimCamera();
        for (const l of m.getStyle().layers) if (l.type === "symbol" || l.type === "line" || l.type === "circle" || (l.source && !["imagery", "imagery-linz", "dem-hs", "ofm"].includes(l.source))) m.setLayoutProperty(l.id, "visibility", "none");
        m.jumpTo(c);
      }, c);
    };
    const sat = prefs({ base: "satellite", contours: false, sun: false });
    return [
      { id: "bg-arthurs", ctx: tall(), url: "", pre: sat, act: clean({ center: [171.6, -42.95], zoom: 12.6, pitch: 72, bearing: 25 }) },
      { id: "bg-sounds", ctx: tall(), url: "", pre: sat, act: clean({ center: [174.12, -41.2], zoom: 12, pitch: 70, bearing: -30 }) },
      { id: "bg-tekapo", ctx: tall(), url: "", pre: sat, act: clean({ center: [170.48, -43.92], zoom: 11.4, pitch: 74, bearing: -35 }) },
    ];
  })(),
  { id: "z-splash", ctx: mobile(false), url: "?splash", plain: 12000, probe: "'intro gone: ' + !document.querySelector('.intro') + ' | ' + document.documentElement.dataset.da" },
  { id: "z-splash-hold-wk", engine: "webkit", ctx: mobile(false), url: "?splash=hold", plain: 9000 },
  { id: "z-first", ctx: mobile(false), url: "?intro", intro: true },
  { id: "z-first-en-wk", engine: "webkit", ctx: mobile(false, "en-NZ"), url: "?intro", intro: true, probe: "document.querySelector('.intro')?.innerText" },
  { id: "z-home-wk", engine: "webkit", ctx: mobile(false), url: "", plain: 14000, act: (p) => grip(p, 2), probe: "document.querySelector('.sheet')?.innerText.slice(0, 300)" },
  { id: "z-home-en", ctx: mobile(false, "en-NZ"), url: "", plain: 14000, act: (p) => grip(p, 2) },
  { id: "z-journal", ctx: mobile(false), url: "#/journal", plain: 12000, act: (p) => grip(p, 2) },
  { id: "z-journal-wk", engine: "webkit", ctx: mobile(false), url: "#/journal", plain: 12000, act: (p) => grip(p, 2) },
  { id: "z-explore", ctx: mobile(false), url: "#/explorer", plain: 12000, act: (p) => grip(p, 2) },
  { id: "z-place", ctx: mobile(false), url: "#/lieu/s2", plain: 12000 },
  { id: "z-stats", ctx: mobile(false), url: "#/stats", plain: 12000, act: (p) => grip(p, 2) },
  { id: "z-about-wk", engine: "webkit", ctx: mobile(false), url: "#/apropos", plain: 12000, act: async (p) => { await grip(p, 2); await p.evaluate(() => { const b = document.querySelector(".sheet__body"); if (b) b.scrollTop = b.scrollHeight; }); await p.waitForTimeout(800); } },
  { id: "z-questions", ctx: mobile(false), url: "#/questions", plain: 12000, act: (p) => grip(p, 2) },
  { id: "z-sponsors-wk", engine: "webkit", ctx: mobile(false), url: "#/parrainer", plain: 12000, act: (p) => grip(p, 2) },
  { id: "z-voyage", ctx: mobile(false), url: "#/voyage", plain: 10000 },
  { id: "z-flyover", ctx: mobile(false), url: "#/survol", plain: 16000 },
  { id: "z-switch", ctx: mobile(false), url: "#/apropos", plain: 12000, act: async (p) => {
    await grip(p, 2);
    await p.evaluate(() => { const b = document.querySelector(".sheet__body"); if (b) b.scrollTop = b.scrollHeight; });
    await ((p) => p.evaluate((t) => [...document.querySelectorAll(".seg button")].find((b) => b.textContent.trim() === t)?.click(), "Classique"))(p); await p.waitForTimeout(5000);
    const a = await p.evaluate(() => document.documentElement.dataset.da + " " + getComputedStyle(document.body).backgroundColor);
    await ((p) => p.evaluate((t) => [...document.querySelectorAll(".seg button")].find((b) => b.textContent.trim() === t)?.click(), "Écran"))(p); await p.waitForTimeout(5000);
    const b = await p.evaluate(() => document.documentElement.dataset.da + " " + getComputedStyle(document.body).backgroundColor);
    await p.evaluate((x) => { window.__qa = x; }, `after Classique: ${a} | after Écran: ${b}`);
  }, probe: "window.__qa" },
  // a restyle while the 3D relief is on (Plan, then Satellite, then Plan again): no error between the styles
  ...["chromium", "webkit"].map((engine) => ({ id: `z-restyle-${engine === "webkit" ? "wk" : "cr"}`, engine, ctx: mobile(false), url: "", plain: 14000, act: async (p) => {
    const tapText = (t) => p.evaluate((t) => [...document.querySelectorAll(".controls button")].find((b) => b.textContent.trim() === t)?.click(), t);
    await tapText("3D"); await p.waitForTimeout(4000);
    await p.evaluate(() => document.querySelector("[data-modes-toggle]")?.click()); await p.waitForTimeout(1200);
    await p.evaluate(() => document.querySelectorAll(".modes .mbase")[1]?.click()); await p.waitForTimeout(5000);
    await p.evaluate(() => document.querySelectorAll(".modes .mbase")[0]?.click()); await p.waitForTimeout(5000);
  } })),
  { id: "z-classique", ctx: mobile(false), url: "?da=classique", plain: 14000, probe: "document.documentElement.dataset.da" },
  { id: "z-d-home", ctx: desktop(false), url: "", plain: 16000 },
  { id: "z-d-splash-hold", ctx: desktop(false), url: "?splash=hold", plain: 9000 },
  { id: "z-l-home", ctx: sideways(), url: "", plain: 14000 },
  { id: "z-t-home", ctx: tablet(), url: "", plain: 14000 },
  { id: "z-carnet", ctx: mobile(false), url: "admin/", plain: 6000, probe: "document.body.innerText.slice(0, 120)" },
  { id: "e-m-intro", ctx: mobile(false), url: "?mock&intro&da=ecran", intro: true },
  { id: "e-m-intro-wk", engine: "webkit", ctx: mobile(false), url: "?mock&intro&da=ecran", intro: true },
  { id: "e-d-intro", ctx: desktop(false), url: "?mock&intro&da=ecran", intro: true },
  { id: "e-m-home-half", ctx: mobile(false), url: "?mock&da=ecran", act: half },
  { id: "e-m-day-wk", engine: "webkit", ctx: mobile(false), url: "?mock&da=ecran#/jour/12" },
  { id: "e-m-island", ctx: mobile(false), url: "?mock&da=ecran", act: (p) => camera(p, { center: [171.6, -43.4], zoom: 5.4, pitch: 0, bearing: 0 }) },
  { id: "e-m-alps-3d", ctx: mobile(false), url: "?mock&da=ecran", act: (p) => camera(p, { center: [172.62, -42.13], zoom: 11.6, pitch: 62, bearing: 160 }) },
  { id: "e-m-lakes", ctx: mobile(false), url: "?mock&da=ecran", act: (p) => camera(p, { center: [170.38, -44.05], zoom: 9.3, pitch: 50, bearing: 15 }) },
  { id: "e-d-home", ctx: desktop(false), url: "?mock&da=ecran" },
  { id: "e-m-sat", ctx: mobile(false), url: "?mock&da=ecran", pre: prefs({ base: "satellite", contours: true, sun: false }), act: (p) => camera(p, { center: [172.62, -42.13], zoom: 11.6, pitch: 62, bearing: 160 }) },
  { id: "probe-dem", ctx: mobile(false), url: "", plain: 2000, act: probeDem, probe: "window.__qa" },
  // what a visitor sees second by second, on Safari's engine (WebKit) and on Chrome's, from an empty cache
  { id: "load-wk", engine: "webkit", ctx: mobile(false), url: "", pre: perfPre(null, "load-wk"), plain: 300, act: filmLoad([1, 3, 6, 10, 20, 30]), probe: "window.__qa" },
  { id: "load-cr", ctx: mobile(false), url: "", pre: perfPre(null, "load-cr"), plain: 300, act: filmLoad([1, 3, 6, 10, 20, 30]), probe: "window.__qa" },
  { id: "load-cr-4g", ctx: mobile(false), url: "", pre: perfPre({ latency: 250, downloadThroughput: (6 * 1e6) / 8, uploadThroughput: (1.5 * 1e6) / 8 }, "load-cr-4g"), plain: 300, act: filmLoad([1, 3, 6, 10, 20, 30]), probe: "window.__qa" },
  { id: "load2-cr-place", ctx: mobile(false), url: "#/lieu/s2", pre: perfPre(null, "load2-cr-place"), plain: 300, act: filmLoad([10, 20, 30, 45]), probe: "window.__qa" },
  { id: "load2-wk-place", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", pre: perfPre(null, "load2-wk-place"), plain: 300, act: filmLoad([10, 20, 30, 45]), probe: "window.__qa" },
  { id: "load-wk-place", engine: "webkit", ctx: mobile(false), url: "#/lieu/s2", pre: perfPre(null, "load-wk-place"), plain: 300, act: filmLoad([3, 10, 20, 30]), probe: "window.__qa" },
  // how the map loads on a phone from an empty cache: as fast as the runner's network, and slowed like 4G far away
  { id: "perf-m-fast", ctx: mobile(false), url: "", pre: perfPre(null), plain: 25000, act: perfReport, probe: "window.__qa" },
  // and zoomed in on a place in 3D (relief, contours, terrain): where the elevation tiles count
  { id: "perf-m-place", ctx: mobile(false), url: "#/lieu/s2", pre: perfPre(null), plain: 30000, act: perfReport, probe: "window.__qa" },
  { id: "perf-m-4g", ctx: mobile(false), url: "", pre: perfPre({ latency: 180, downloadThroughput: (8 * 1e6) / 8, uploadThroughput: (2 * 1e6) / 8 }), plain: 40000, act: perfReport, probe: "window.__qa" },
  // the database as visitors reach it: each request's status, and the live feed's channel joined
  { id: "p-m-data", ctx: mobile(false), url: "", plain: 3000, act: watchData, probe: "window.__qa" },
];

const log = [];
const started = Date.now();
for (const s of shots) {
  if (prefixes.length && !prefixes.some((x) => s.id.startsWith(x))) continue;
  if (Date.now() - started > 34 * 60_000) { const l = `${s.id} skipped (time budget)`; console.log(l); log.push(l); continue; }
  const ctx = await (await engineFor(s)).newContext(s.ctx);
  const page = await ctx.newPage();
  const errs = [];
  page.on("pageerror", (e) => errs.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errs.push(m.text().slice(0, 200)); });
  // which address failed, when it did (a console line alone doesn't say)
  const short = (u) => u.replace(/^https?:\/\//, "").replace(/\?.*$/, "").slice(0, 110);
  page.on("response", (r) => { if (r.status() >= 400) errs.push(`HTTP ${r.status()} ${short(r.url())}`); });
  page.on("requestfailed", (r) => { const f = r.failure()?.errorText || "failed"; if (!/ERR_ABORTED|cancelled|NS_BINDING_ABORTED/i.test(f)) errs.push(`FAILED ${f} ${short(r.url())}`); });
  // (a wedged engine must not eat the whole run: past this, the scene's context is closed and the run goes on)
  const limit = s.id.startsWith("j8-") ? 1300 : s.id.startsWith("ss-fly") ? 1900 : s.id.startsWith("r-studio") ? 420 : s.engine === "webkit" ? 150 : 240;
  const dog = setTimeout(() => { errs.push(`watchdog: scene stopped after ${limit} s`); ctx.close().catch(() => {}); }, limit * 1000);
  const t0 = Date.now();
  let status = "ok";
  let info = "";
  const marks = [];
  const mark = (name) => marks.push(`${name} ${Math.round((Date.now() - t0) / 100) / 10}s`);
  try {
    // a scene can live at another date and hour (New Zealand time): the page's clock runs from there
    if (s.clock) await page.clock.setSystemTime(new Date(s.clock));
    if (s.pre) await s.pre(page);
    // the presentation shows on a first visit only: these are return visits (except the presentation's own shots)
    if (!s.intro) await page.addInitScript(() => { try { localStorage.setItem("intro-v1", "1"); } catch (_) {} });
    await page.goto(BASE + s.url, { waitUntil: "domcontentloaded" });
    if (s.intro || s.plain) {
      // the presentation sways and its light runs: it never goes idle, so no settling, just time for the tiles
      // (plain: a page without the map, the Carnet)
      await page.waitForTimeout(s.plain ?? 14000); mark("waited");
      if (s.act) { await s.act(page); mark("acted"); }
      await page.screenshot({ path: `${OUT}/${s.id}.png`, timeout: 120000 });
      const info = await probe(page, s);
      const line = `${s.id} ${Date.now() - t0}ms ok [${marks.join(", ")}]${errs.length ? " ERR " + [...new Set(errs)].slice(0, 10).join(" | ") : ""}${info}`;
      console.log(line); log.push(line);
      clearTimeout(dog);
      await ctx.close().catch(() => {});
      continue;
    }
    await page.waitForTimeout(3000);
    await settle(page, 800); mark("settled");
    // the arrival (trail drawing in, then the flight to Ewan) runs first on the plain map
    await page.waitForFunction(() => window.__ui?.arrival?.value === null, null, { timeout: 15000, polling: 300 }).catch(() => {});
    mark("arrived");
    await settle(page, 600); mark("settled");
    if (s.act) { await s.act(page); mark("acted"); if (!s.noSettle) { await settle(page, 1800); mark("settled"); } }
    await page.screenshot({ path: `${OUT}/${s.id}.png`, timeout: 120000 });
    info = await probe(page, s);
  } catch (e) {
    status = `FAIL ${String(e.message || e).split("\n")[0]}`;
    await page.screenshot({ path: `${OUT}/${s.id}.png`, timeout: 120000 }).catch(() => {});
  }
  const line = `${s.id} ${Date.now() - t0}ms ${status} [${marks.join(", ")}]${errs.length ? " ERR " + [...new Set(errs)].slice(0, 10).join(" | ") : ""}${info}`;
  console.log(line); log.push(line);
  clearTimeout(dog);
  await ctx.close().catch(() => {});
}
writeFileSync(`${OUT}/log.txt`, log.join("\n") + "\n");
await browser.close();
if (wkBrowser) await wkBrowser.close();
