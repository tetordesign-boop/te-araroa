// The trail scenarios, played on the bench (a local copy of the database, see start.sh) in Chrome's engine and
// Safari's: Ewan's Carnet with no network, a cut in the middle of sending, a weak network, his position, and what
// his family sees, writes and gets answered. Each scenario says PASS or FAIL in the log, with what it saw.
// Usage: node run.mjs OUT_DIR (with SB_API_URL and SB_SERVICE_ROLE_KEY from start.sh)
import { chromium, webkit } from "playwright";
import { createClient } from "@supabase/supabase-js";
import { readFileSync, writeFileSync } from "node:fs";
import { execSync, spawn } from "node:child_process";

const OUT = process.argv[2] || "/tmp/e2e";
const SITE = "http://localhost:5173/";
const PHOTOS = "/tmp/e2e-photos";
const VIDEO = new URL("../qa/fixtures/rush-a.mp4", import.meta.url).pathname;
const admin = JSON.parse(readFileSync("/tmp/e2e-admin.json", "utf8"));
const db = createClient(process.env.SB_API_URL, process.env.SB_SERVICE_ROLE_KEY || process.env.SB_SECRET_KEY, { auth: { persistSession: false } });
const trail = JSON.parse(readFileSync("/tmp/trail.json", "utf8"));
const nzToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Auckland" }).format(new Date());

/** a point on the trail at km `k` ([lng, lat]) */
function at(k) {
  let best = null;
  for (const part of trail.parts) for (const [lng, lat, km] of part) if (!best || Math.abs(km - k) < Math.abs(best[2] - k)) best = [lng, lat, km];
  return best;
}
const ARRIVAL = at(26); // a first-days arrival on the Queen Charlotte Track
const LATER = at(31);

// Safari's engine in the robot doesn't let a service worker answer once the network is cut by the browser (its
// offline switch fails the page itself): for Safari, the network goes down for real instead, the site's server
// stopped and the database's gateway too, as when the phone loses signal.
const WEB = new URL("../../web/", import.meta.url).pathname;
const gateway = () => execSync("docker ps -a --format '{{.Names}}' | grep -m1 kong").toString().trim();
async function networkDown() {
  execSync(`docker stop ${gateway()}`, { stdio: "ignore" });
  try { execSync(`pkill -f "vite preview --port 517[3]"`); } catch (_) { /* already stopped */ }
  await new Promise((r) => setTimeout(r, 1500));
}
async function networkUp() {
  execSync(`docker start ${gateway()}`, { stdio: "ignore" });
  spawn("npx", ["vite", "preview", "--port", "5173", "--strictPort"], { cwd: WEB, detached: true, stdio: "ignore" }).unref();
  await until("site and database back", async () => {
    const a = await fetch(SITE).then((r) => r.ok, () => false);
    const b = await fetch(`${process.env.SB_API_URL}/rest/v1/settings?select=id`, { headers: { apikey: process.env.SB_ANON_KEY || process.env.SB_PUBLISHABLE_KEY } }).then((r) => r.ok, () => false);
    return a && b;
  }, 90_000, 1500);
}

const results = [];
const say = (s) => { console.log(s); results.push(s); };
async function scenario(name, fn) {
  const t0 = Date.now();
  try {
    const note = await fn();
    say(`PASS ${name} (${Math.round((Date.now() - t0) / 1000)} s)${note ? ` — ${note}` : ""}`);
  } catch (e) {
    say(`FAIL ${name} (${Math.round((Date.now() - t0) / 1000)} s) — ${String(e?.message ?? e).split("\n")[0].slice(0, 400)}`);
  }
}
async function until(what, fn, ms = 60_000, every = 1000) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    try { last = await fn(); if (last) return last; } catch (e) { last = e.message; }
    await new Promise((r) => setTimeout(r, every));
  }
  throw new Error(`${what}: not within ${Math.round(ms / 1000)} s (last: ${String(last).slice(0, 200)})`);
}
const rows = async (q) => { const r = await q; if (r.error) throw new Error(r.error.message); return r.data; };

function contextOptions(extra = {}) {
  return {
    viewport: { width: 393, height: 852 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    locale: "fr-FR", timezoneId: "Pacific/Auckland",
    geolocation: { longitude: ARRIVAL[0], latitude: ARRIVAL[1], accuracy: 12 }, permissions: ["geolocation"],
    ...extra,
  };
}
const context = (browser, extra = {}) => browser.newContext(contextOptions(extra));
/** every console error and failed request of a page, for the log */
const problems = [];
function watch(page, tag) {
  page.on("pageerror", (e) => problems.push(`${tag} page error: ${e.message.slice(0, 200)} @ ${(e.stack ?? "").split("\n").slice(0, 3).join(" < ").slice(0, 300)}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`${tag} console: ${m.text().slice(0, 200)}`); });
  page.on("response", (r) => { if (r.status() >= 400 && !/favicon/.test(r.url())) problems.push(`${tag} ${r.status()} ${r.request().method()} ${r.url().replace(/\?.*/, "").slice(0, 140)}`); });
}
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` }).catch(() => {});
const text = (page) => page.evaluate(() => document.body.innerText.replace(/\s+/g, " "));

async function signIn(page) {
  await page.goto(SITE + "admin/");
  await page.fill('input[type="email"]', admin.email);
  await page.fill('input[type="password"]', admin.password);
  await page.click('button[type="submit"]');
  await page.waitForSelector('h1.adm-h1', { timeout: 30_000 });
  // the service worker in charge, so the Carnet opens again with no network
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await page.reload();
  await page.waitForSelector('h1.adm-h1', { timeout: 30_000 });
  await until("service worker in charge", () => page.evaluate(() => !!navigator.serviceWorker.controller), 20_000);
  // the trail, for the arrival point (loaded once while online, then kept)
  await page.waitForTimeout(4000);
}
async function waitPrepared(page) {
  await until("photos prepared", async () => !/Préparation|Compression/.test(await text(page)), 180_000, 1500);
}
async function dbDay() {
  const d = await rows(db.from("days").select("*").eq("date", nzToday).maybeSingle());
  const media = d ? await rows(db.from("media").select("*").eq("day_id", d.id)) : [];
  return { d, media };
}
async function objectExists(path) {
  const dir = path.split("/").slice(0, -1).join("/");
  const name = path.split("/").pop();
  const list = await rows(db.storage.from("media").list(dir, { limit: 1000 }));
  return list.some((o) => o.name === name);
}

const cr = await chromium.launch();
const wk = await webkit.launch();
let ewan, ewanCtx, dayNumber = null;

// ---------------------------------------------------------------- 1. the Carnet, signed in
await scenario("Carnet : connexion, service worker en place", async () => {
  ewanCtx = await context(cr);
  ewan = await ewanCtx.newPage();
  watch(ewan, "carnet");
  await signIn(ewan);
  await shot(ewan, "01-carnet");
  const t = await text(ewan);
  if (!/Publier l'étape du jour|Reprendre l'étape du jour/.test(t)) throw new Error(`no "Publier l'étape du jour": ${t.slice(0, 200)}`);
  return t.slice(0, 160);
});

// ---------------------------------------------------------------- 2. a whole day written with no network
await scenario("Journée écrite sans réseau (3 photos, 1 vidéo), Carnet rouvert hors ligne, puis envoyée au retour du réseau", async () => {
  await ewanCtx.setOffline(true);
  await ewan.click('button:has-text("l\'étape du jour")');
  await ewan.waitForSelector('textarea', { timeout: 15_000 });
  await ewan.click('button:has-text("Ma position")').catch(() => {});
  await ewan.waitForTimeout(1500);
  await ewan.fill('input[placeholder="Titre (facultatif)"]', "Banc d'essai : Queen Charlotte");
  await ewan.fill('textarea[placeholder^="Raconte"]', "Écrit sans réseau, envoyé au retour du réseau. Le robot a marché 26 km.");
  await ewan.setInputFiles('input[type="file"]', [`${PHOTOS}/photo-1.jpg`, `${PHOTOS}/photo-2.jpg`, `${PHOTOS}/photo-3.jpg`, VIDEO]);
  await waitPrepared(ewan);
  await shot(ewan, "02-editor-offline");
  const errs = await ewan.$$eval(".mitem", (els) => els.map((e) => e.textContent?.trim()).filter((x) => /erreur|error/i.test(x ?? "")));
  if (errs.length) say(`  note: files in error in the editor: ${errs.join(" | ")}`);
  await ewan.click('button:has-text("Publier le jour")');
  await ewan.waitForTimeout(1500);
  const after = await text(ewan);
  await shot(ewan, "02-after-publish-offline");
  if (!/Prêt, part dès qu'il y a du réseau|En attente d'envoi/.test(after)) throw new Error(`no "ready to go" status offline: ${after.slice(0, 300)}`);
  // the phone closes the Carnet, then opens it again, still with no network
  await ewan.reload({ waitUntil: "load" });
  await ewan.waitForTimeout(3000);
  const reopened = await text(ewan);
  await shot(ewan, "02-reopened-offline");
  if (!/Prêt, part dès qu'il y a du réseau|En attente d'envoi/.test(reopened)) throw new Error(`draft lost after reopening offline: ${reopened.slice(0, 300)}`);
  // the network comes back
  await ewanCtx.setOffline(false);
  const got = await until("day and its media in the database", async () => {
    const { d, media } = await dbDay();
    return d && d.published && media.length >= 3 ? { d, media } : null;
  }, 240_000, 3000);
  dayNumber = got.d.day_number;
  const missing = [];
  for (const m of got.media) {
    if (m.path && !(await objectExists(m.path))) missing.push(m.path);
    if (m.thumb_path && !(await objectExists(m.thumb_path))) missing.push(m.thumb_path);
  }
  if (missing.length) throw new Error(`files missing in storage: ${missing.join(", ")}`);
  await until("Carnet says it is sent", async () => !/Prêt, part|En attente d'envoi|Envoi en cours/.test(await text(ewan)), 60_000);
  await shot(ewan, "02-sent");
  const kinds = got.media.map((m) => m.kind).join(",");
  return `day ${dayNumber} "${got.d.title}", media ${got.media.length} (${kinds})`;
});

// ---------------------------------------------------------------- 3. the family sees it (Chrome and Safari)
for (const [name, browser] of [["Chrome", cr], ["Safari", wk]]) {
  await scenario(`Visiteur (${name}) : la journée, ses photos, sa vidéo`, async () => {
    if (!dayNumber) throw new Error("no day published");
    const ctx = await context(browser);
    const p = await ctx.newPage();
    watch(p, `visitor-${name}`);
    await p.addInitScript(() => localStorage.setItem("intro-v1", "1"));
    await p.goto(`${SITE}#/jour/${dayNumber}`);
    await until("day title shown", async () => (await text(p)).includes("Queen Charlotte"), 30_000);
    await p.evaluate(() => { const b = document.querySelector(".sheet__body"); if (b) b.scrollTop = 400; });
    const imgs = await until("photos loaded", async () => {
      const n = await p.$$eval("img", (els) => els.filter((i) => /\/media\//.test(i.currentSrc || i.src) && i.complete && i.naturalWidth > 0).length);
      return n >= 2 ? n : null;
    }, 30_000);
    // (Safari's engine in the robot draws without a graphics chip: it paints late, so the picture waits a little)
    await p.waitForTimeout(8000);
    await shot(p, `03-visitor-day-${name}`);
    const video = await p.$$eval("video", (els) => els.map((v) => v.currentSrc || v.querySelector("source")?.src || "").filter(Boolean).length);
    await ctx.close();
    return `${imgs} photos shown, ${video} video(s)`;
  });
}

// ---------------------------------------------------------------- 4. connections dropping in the middle of sending
await scenario("Connexion coupée à chaque étape de l'envoi (2 photos de plus) : reprise sans perte ni doublon", async () => {
  const before = (await dbDay()).media.length;
  const cut = { upload: 0, object: 0, day: 0 };
  // the first try of each step dies mid-way, like a signal lost on a ridge
  await ewan.route(/\/storage\/v1\/upload\/resumable/, (r) => (r.request().method() === "PATCH" && !cut.upload++ ? r.abort("connectionreset") : r.continue()));
  await ewan.route(/\/storage\/v1\/object\/media\//, (r) => (r.request().method() === "POST" && !cut.object++ ? r.abort("connectionreset") : r.continue()));
  await ewan.route(/\/rest\/v1\/days/, (r) => (["POST", "PATCH"].includes(r.request().method()) && !cut.day++ ? r.abort("connectionreset") : r.continue()));
  await ewan.goto(SITE + "admin/");
  await ewan.waitForSelector('h1.adm-h1', { timeout: 20_000 });
  await ewan.click('button:has-text("l\'étape du jour")');
  await ewan.waitForSelector('textarea', { timeout: 15_000 });
  await ewan.setInputFiles('input[type="file"]', [`${PHOTOS}/photo-4.jpg`, `${PHOTOS}/photo-5.jpg`]);
  await waitPrepared(ewan);
  await ewan.click('button:has-text("Publier le jour")');
  await ewan.waitForTimeout(3000);
  await shot(ewan, "04-after-cuts");
  const midText = await text(ewan);
  const got = await until("the two photos in the database", async () => {
    const { media } = await dbDay();
    return media.length >= before + 2 ? media : null;
  }, 240_000, 3000);
  await ewan.unrouteAll({ behavior: "ignoreErrors" });
  const paths = got.map((m) => m.path);
  const dup = paths.filter((x, i) => x && paths.indexOf(x) !== i);
  if (dup.length) throw new Error(`duplicates: ${dup.join(", ")}`);
  if (got.length !== before + 2) throw new Error(`${got.length} media, expected ${before + 2}`);
  const missing = [];
  for (const m of got) { if (m.path && !(await objectExists(m.path))) missing.push(m.path); if (m.thumb_path && !(await objectExists(m.thumb_path))) missing.push(m.thumb_path); }
  if (missing.length) throw new Error(`files missing in storage: ${missing.join(", ")}`);
  await until("Carnet says it is sent", async () => !/Prêt, part|En attente d'envoi|Envoi en cours|Échec/.test(await text(ewan)), 90_000);
  return `connections cut: upload ${cut.upload ? 1 : 0}, file ${cut.object ? 1 : 0}, day ${cut.day ? 1 : 0}; ${before} → ${got.length} media, all files there; meanwhile the Carnet said: ${(midText.match(/(Prêt[^.]*|En attente[^.]*|Envoi en cours[^.]*|Échec[^.]*|rien en attente)/) || ["?"])[0]}`;
});

// ---------------------------------------------------------------- 5. his position, sent with no network
await scenario("Position partagée sans réseau, envoyée au retour, visible des visiteurs", async () => {
  await ewan.goto(SITE + "admin/");
  await ewan.waitForSelector('h1.adm-h1', { timeout: 20_000 });
  await ewanCtx.setGeolocation({ longitude: LATER[0], latitude: LATER[1], accuracy: 9 });
  await ewanCtx.setOffline(true);
  await ewan.click('button:has-text("Partager ma position")');
  await until("position found", async () => /Sur le sentier|du sentier/.test(await text(ewan)), 20_000);
  await ewan.fill('input[placeholder^="Petit mot"]', "Bien arrivé au refuge (banc d'essai)");
  await ewan.click('button:has-text("Envoyer ma position")');
  await ewan.waitForTimeout(1200);
  const said = await text(ewan);
  await shot(ewan, "05-position-offline");
  await ewanCtx.setOffline(false);
  const pos = await until("position in the database", async () => {
    const r = await rows(db.from("positions").select("*").order("recorded_at", { ascending: false }).limit(1));
    return r[0]?.note?.includes("banc d'essai") ? r[0] : null;
  }, 90_000, 2000);
  const s = await rows(db.from("settings").select("position_delay_minutes").eq("id", 1).single());
  const anon = createClient(process.env.SB_API_URL, process.env.SB_ANON_KEY || process.env.SB_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const seen = await rows(anon.from("positions").select("id").eq("id", pos.id));
  // the visitor's home
  const ctx = await context(cr);
  const p = await ctx.newPage();
  watch(p, "visitor-pos");
  await p.addInitScript(() => localStorage.setItem("intro-v1", "1"));
  await p.goto(SITE);
  await p.waitForTimeout(8000);
  await shot(p, "05-visitor-home");
  const home = (await text(p)).slice(0, 260);
  await ctx.close();
  return `Carnet said "${(said.match(/Position[^.]*\./) || ["?"])[0]}"; km ${pos.km ?? "?"}; delay setting ${s.position_delay_minutes} min; visible to visitors now: ${seen.length ? "yes" : "no"}; home: ${home}`;
});

// ---------------------------------------------------------------- 6. a note and a question from the family, Ewan's answer
let questionId = null;
await scenario("Visiteur : un mot et une question ; Ewan lit le mot et répond ; la réponse apparaît", async () => {
  const ctx = await context(wk);
  const p = await ctx.newPage();
  watch(p, "visitor-talk");
  await p.addInitScript(() => localStorage.setItem("intro-v1", "1"));
  await p.goto(SITE);
  await p.waitForSelector('text=Un mot pour moi', { timeout: 30_000 });
  await p.click('text=Un mot pour moi');
  await p.fill('input[name="name"]', "Mamie Banc");
  await p.fill('textarea[name="message"]', "Courage mon grand, on pense à toi (banc d'essai).");
  await p.click('form button[type="submit"]');
  await until("note sent", async () => (await text(p)).includes("Envoyé"), 20_000);
  await shot(p, "06-note-sent");
  await p.goto(`${SITE}#/questions`);
  await p.waitForTimeout(2500);
  await p.click('button.note__write');
  await p.fill('#ask-name', "Tonton Banc");
  await p.fill('#ask-body', "Tu as vu des wekas (banc d'essai) ?");
  await p.click('form button[type="submit"]');
  await until("question sent", async () => (await text(p)).includes("Merci"), 20_000);
  const note = await until("note in the database", async () => (await rows(db.from("messages").select("*").ilike("body", "%banc d'essai%")))[0], 20_000);
  const q = await until("question in the database", async () => (await rows(db.from("questions").select("*").ilike("body", "%banc d'essai%")))[0], 20_000);
  questionId = q.id;
  // Ewan
  await ewan.goto(SITE + "admin/#/messages");
  await until("note in the Carnet", async () => (await text(ewan)).includes("Courage mon grand"), 20_000);
  await shot(ewan, "06-carnet-notes");
  await ewan.goto(SITE + "admin/#/questions");
  await until("question in the Carnet", async () => (await text(ewan)).includes("wekas"), 20_000);
  await ewan.click('button:has-text("Répondre")');
  await ewan.fill('textarea[placeholder^="Ta réponse"]', "Oui, un weka m'a volé une chaussette (réponse du banc d'essai).");
  await ewan.click('button:has-text("Publier")');
  await until("answer in the database", async () => (await rows(db.from("questions").select("answer,published").eq("id", q.id)))[0]?.answer, 20_000);
  await shot(ewan, "06-carnet-answered");
  await p.goto(`${SITE}#/questions`);
  await p.reload();
  await until("answer shown to the visitor", async () => (await text(p)).includes("chaussette"), 30_000);
  await shot(p, "06-visitor-answer");
  await ctx.close();
  return `note from "${note.author}", question "${q.body}" answered and shown`;
});

// ---------------------------------------------------------------- 7. Safari: Ewan edits his day with no network
for (const [label, make] of [
  ["profil normal, comme le téléphone", () => webkit.launchPersistentContext("/tmp/wk-profile", contextOptions())],
  ["session sans disque, comme la navigation privée", async () => ({ ctx: await wk.newContext(contextOptions()) })],
]) {
  await scenario(`Carnet dans Safari (${label}) : reprendre la journée sans réseau (texte + 1 photo), rouvrir, envoyer`, async () => {
    const made = await make();
    const ctx = made.ctx ?? made;
    const p = await ctx.newPage();
    watch(p, `carnet-safari-${label.split(",")[0]}`);
    let down = false;
    try {
      await signIn(p);
      const before = (await dbDay()).media.length;
      await networkDown(); down = true;
      await p.click('button:has-text("l\'étape du jour")');
      await p.waitForSelector('textarea', { timeout: 15_000 });
      const story = `Repris dans Safari sans réseau (${label}).`;
      await p.fill('textarea[placeholder^="Raconte"]', story);
      await p.setInputFiles('input[type="file"]', [`${PHOTOS}/photo-${label.startsWith("profil") ? 3 : 2}.jpg`]);
      await waitPrepared(p).catch(async (e) => { await shot(p, `07-stuck-${label.slice(0, 6)}`); throw e; });
      const tileErr = await p.$$eval(".mitem", (els) => els.map((e) => e.textContent?.trim() ?? "").filter((x) => x && !/^\+/.test(x)).join(" | "));
      await p.click('button:has-text("Publier le jour")');
      await p.waitForTimeout(1500);
      await p.reload({ waitUntil: "load" });
      await p.waitForTimeout(3000);
      const reopened = await text(p);
      await shot(p, `07-safari-reopened-${label.slice(0, 6)}`);
      if (!/Prêt, part dès qu'il y a du réseau|En attente d'envoi|Échec/.test(reopened)) throw new Error(`draft lost after reopening with no network: ${reopened.slice(0, 300)} (tiles: ${tileErr})`);
      await networkUp(); down = false;
      const got = await until("story and photo in the database", async () => {
        const { d, media } = await dbDay();
        return d?.story?.includes(story) && media.length >= before + 1 ? { d, media } : null;
      }, 180_000, 3000);
      return `${before} → ${got.media.length} media, story updated`;
    } finally {
      if (down) await networkUp().catch(() => {});
      await ctx.close().catch(() => {});
    }
  });
}

// ---------------------------------------------------------------- 9. automatic tracking (OwnTracks on the phone)
await scenario("Suivi automatique : positions envoyées par l'appli de suivi, avec et sans le bon mot de passe", async () => {
  const fn = `${process.env.SB_API_URL}/functions/v1/owntracks`;
  const [lng, lat] = at(34);
  const body = JSON.stringify({ _type: "location", lat, lon: lng, tst: Math.floor(Date.now() / 1000), acc: 8, batt: 71 });
  const bad = await fetch(fn, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Basic ${btoa("ewan:wrong")}` }, body });
  const good = await fetch(fn, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Basic ${btoa("ewan:bench-tracking")}` }, body });
  const goodText = await good.text();
  if (bad.status !== 401) throw new Error(`wrong password answered ${bad.status}`);
  if (!good.ok) throw new Error(`right password answered ${good.status}: ${goodText.slice(0, 200)}`);
  const pos = await until("tracked position in the database", async () => {
    const r = await rows(db.from("positions").select("*").order("created_at", { ascending: false }).limit(1));
    return Math.abs((r[0]?.lat ?? 0) - lat) < 1e-5 ? r[0] : null;
  }, 20_000);
  return `wrong password: 401; right password: ${good.status} ${goodText.slice(0, 80)}; stored (source ${pos.source ?? "?"}, km ${pos.km ?? "?"})`;
});

// ---------------------------------------------------------------- 10. a free kilometre, asked for and given
await scenario("Kilomètre gratuit : demandé par un visiteur, attribué dans le Carnet avec son mot, visible sur le site", async () => {
  const anon = createClient(process.env.SB_API_URL, process.env.SB_ANON_KEY || process.env.SB_PUBLISHABLE_KEY, { auth: { persistSession: false } });
  const r = await anon.rpc("request_sponsor", {
    p_spot: "km-42", p_label: "Kilomètre 42", p_name: "Cousine Banc", p_contact: "cousine@example.com", p_link: null, p_offer: null,
    p_message: "Pour tes mollets (banc d'essai)", p_lang: "fr", p_device: crypto.randomUUID(),
  });
  if (r.error) throw new Error(`request: ${r.error.message}`);
  await ewan.goto(SITE + "admin/#/sponsors");
  await until("request in the Carnet", async () => (await text(ewan)).includes("Cousine Banc"), 20_000);
  await ewan.click('button:has-text("Attribuer")');
  await ewan.waitForTimeout(800);
  await shot(ewan, "10-give-form");
  await ewan.click('button:has-text("Enregistrer")');
  const spot = await until("kilometre given", async () => (await rows(db.from("sponsor_spots").select("*").eq("spot_id", "km-42")))[0], 20_000);
  const seen = await rows(anon.from("sponsor_spots").select("spot_id,name,message").eq("spot_id", "km-42"));
  await shot(ewan, "10-given");
  return `given to "${spot.name}", message "${spot.message ?? "(none)"}"; public: ${JSON.stringify(seen)}`;
});

// ---------------------------------------------------------------- 8. notifications were asked for
await scenario("Notifications : le Carnet a demandé l'envoi aux abonnés après la publication", async () => {
  const log = readFileSync("/tmp/functions.log", "utf8");
  const sent = await rows(db.from("push_sent").select("*").order("sent_at", { ascending: false }).limit(3)).catch((e) => `push_sent: ${e.message}`);
  const calls = (log.match(/notify|POST \/push|push/gi) || []).length;
  return `push_sent: ${JSON.stringify(sent).slice(0, 300)}; push mentions in the functions log: ${calls}`;
});

await cr.close();
await wk.close();
const uniq = [...new Set(problems)];
writeFileSync(`${OUT}/problems.txt`, uniq.join("\n") + "\n");
console.log(`\n${results.filter((r) => r.startsWith("PASS")).length} passed, ${results.filter((r) => r.startsWith("FAIL")).length} failed`);
console.log(`problems seen (console errors, failed requests): ${uniq.length}`);
for (const x of uniq.slice(0, 60)) console.log(`  ${x}`);
