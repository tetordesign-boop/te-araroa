// publier — posts Ewan's reels on Instagram, TikTok, YouTube and Facebook at the time he chose in Rushs, through his own
// Buffer account. Rushs can't talk to Buffer itself (Buffer refuses web pages, and the key must not live on a public
// site): this function holds the key and passes things on. Only for him: every call needs his Carnet sign-in.
//   POST ?do=etat                                    → { connected, channels }
//   POST ?do=cle      { key }                        → { connected, channels }   (the key is checked, then kept in private.secrets)
//   POST ?do=oublier                                 → { connected: false }
//   POST ?do=envoi    { name, size }                 → { url }
//   POST ?do=morceau  x-envoi, x-depuis + the bytes  → { at, asset }
//   POST ?do=ou       { url }                        → { at, asset }
//   POST ?do=publier  { asset, at, posts, again }    → { posts }
//   POST ?do=suivi    { ids }                        → { posts }
//   POST ?do=annuler  { ids }                        → { left }
// The videos are never stored here: each piece goes straight through.
import { adminClient, getSecret, isAdminRequest } from "../_shared/util.ts";
import { buffer, BufferError, NETS, uploadUrl, type Net, type Wanted } from "./buffer.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-envoi, x-depuis",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
const no = (error: string, message: string, status: number) => json({ error, message }, status);
const MAX = 1024 ** 3, PIECE = 10 * 1024 * 1024;

interface Kept { key: string; org: string }
const kept = async (): Promise<Kept | null> => { const v = await getSecret("buffer"); return v ? JSON.parse(v) as Kept : null; };
async function keep(name: string, value: unknown) {
  const { error } = await adminClient().rpc("svc_set_secret", { p_key: name, p_value: value === null ? "" : JSON.stringify(value) });
  if (error) throw error;
}
/** the last videos that arrived whole: a phone that lost the very last answer finds its video's id here */
const arrived = async (): Promise<[string, string][]> => { try { return JSON.parse((await getSecret("buffer_videos")) || "[]"); } catch { return []; } };

const text = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
const ids = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && /^[\w-]{6,80}$/.test(x)).slice(0, 40);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return no("method", "POST seulement", 405);
  try {
    if (!(await isAdminRequest(req))) return no("signin", "Connecte-toi avec ton compte du Carnet", 401);
    const what = new URL(req.url).searchParams.get("do");
    const k = await kept();

    if (what === "morceau") {
      if (!k) return no("no_key", "Pas de clé Buffer", 409);
      const url = uploadUrl(req.headers.get("x-envoi")), at = Number(req.headers.get("x-depuis"));
      if (!url || !Number.isSafeInteger(at) || at < 0) return no("bad_request", "Envoi inconnu", 400);
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (!bytes.length || bytes.length > PIECE) return no("bad_request", "Morceau vide ou trop gros", 400);
      const r = await buffer(k.key).piece(url, at, bytes);
      if (r.asset) await keep("buffer_videos", [[url, r.asset], ...(await arrived())].slice(0, 20));
      return json(r);
    }

    const b = await req.json().catch(() => ({})) as Record<string, unknown>;
    if (what === "cle") {
      const key = text(b.key, 400).trim();
      if (key.length < 12) return no("bad_key", "Cette clé est trop courte", 400);
      const a = await buffer(key).account();
      await keep("buffer", { key, org: a.org });
      return json({ connected: true, channels: a.channels });
    }
    if (what === "oublier") { await keep("buffer", null); return json({ connected: false, channels: [] }); }
    if (!k) return what === "etat" ? json({ connected: false, channels: [] }) : no("no_key", "Pas de clé Buffer", 409);
    const buf = buffer(k.key);

    if (what === "etat") {
      // (looked up again each time: a channel added at Buffer appears by itself)
      const a = await buf.account();
      if (a.org !== k.org) await keep("buffer", { key: k.key, org: a.org });
      return json({ connected: true, channels: a.channels });
    }
    if (what === "envoi") {
      const size = Number(b.size), name = text(b.name, 120).replace(/[^\w.-]+/g, "-") || "reel.mp4";
      if (!Number.isSafeInteger(size) || size < 1) return no("bad_request", "Vidéo vide", 400);
      if (size > MAX) return no("too_big", "Vidéo trop lourde pour Buffer (1 Go maximum)", 413);
      return json({ url: await buf.start(k.org, /\.(mp4|mov|m4v)$/i.test(name) ? name : `${name}.mp4`, size) });
    }
    if (what === "ou") {
      const url = uploadUrl(b.url);
      if (!url) return no("bad_request", "Envoi inconnu", 400);
      const asset = (await arrived()).find(([u]) => u === url)?.[1] ?? null;
      return json({ at: asset ? 0 : await buf.where(url), asset });
    }
    if (what === "publier") {
      const asset = ids([b.asset])[0], at = b.at === null || b.at === undefined ? null : new Date(String(b.at));
      if (!asset || (at && Number.isNaN(+at))) return no("bad_request", "Vidéo ou heure manquante", 400);
      if (at && +at < Date.now() + 30_000) return no("past", "Cette heure est passée", 400);
      const mine = await buf.channels(k.org), posts: Wanted[] = [];
      for (const p of (Array.isArray(b.posts) ? b.posts : []).slice(0, 4) as Record<string, unknown>[]) {
        const net = p.net as Net, c = NETS.includes(net) ? mine.find((x) => x.net === net) : undefined;
        if (c) posts.push({ net, channelId: c.id, text: text(p.text, 5000), title: text(p.title, 100) });
      }
      if (!posts.length) return no("no_channel", "Aucun de ces réseaux n'est connecté à Buffer", 409);
      return json({ posts: await buf.post(k.org, asset, at ? at.toISOString() : null, posts, b.again === true) });
    }
    if (what === "suivi") return json({ posts: await buf.follow(ids(b.ids)) });
    if (what === "annuler") return json({ left: await buf.remove(ids(b.ids)) });
    return no("unknown", "Demande inconnue", 404);
  } catch (e) {
    if (e instanceof BufferError) return no(e.code, e.message, { bad_key: 401, no_scope: 403, too_many: 429, too_big: 413, gone: 410, refused: 422, down: 502 }[e.code]);
    // (never the key, never an address, in the logs)
    console.error("publier", e instanceof Error ? e.name : "error");
    return no("server", "Le serveur a eu un souci, réessaie", 500);
  }
});
