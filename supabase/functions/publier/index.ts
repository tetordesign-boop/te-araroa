// publier — posts Ewan's reels on Instagram, TikTok, YouTube and Facebook at the time he chose in Rushs, through his own
// Buffer account. Rushs can't talk to Buffer itself (Buffer refuses web pages): this function only passes things on.
// Nothing is kept here, neither the key nor the videos. No sign-in either (Ewan's choice, 31 Dec 2026): the Buffer key,
// kept on his phone, comes with each request (header x-cle), and is all there is to act with: without it, nothing goes
// through, and someone else's key only opens their own Buffer.
//   POST ?do=etat                                    → { connected, org, channels }
//   POST ?do=envoi    { name, size, org }            → { url }
//   POST ?do=morceau  x-envoi, x-depuis + the bytes  → { at, asset }
//   POST ?do=ou       { url }                        → { at, asset }
//   POST ?do=publier  { asset, at, posts, again, org } → { posts }
//   POST ?do=suivi    { ids }                        → { posts }
//   POST ?do=annuler  { ids }                        → { left }
import { buffer, BufferError, NETS, uploadUrl, type Net, type Wanted } from "./buffer.ts";

const cors = {
  "Access-Control-Allow-Origin": "https://tetordesign-boop.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-cle, x-envoi, x-depuis",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });
const no = (error: string, message: string, status: number) => json({ error, message }, status);
const MAX = 1024 ** 3, PIECE = 10 * 1024 * 1024;

const text = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
const ids = (v: unknown) => (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string" && /^[\w-]{6,80}$/.test(x)).slice(0, 40);

export async function handle(req: Request, f: typeof fetch = fetch): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return no("method", "POST seulement", 405);
  try {
    const key = (req.headers.get("x-cle") ?? "").trim();
    if (!/^[\x21-\x7e]{12,400}$/.test(key)) return no("no_key", "Colle ta clé Buffer", 401);
    const what = new URL(req.url).searchParams.get("do"), buf = buffer(key, f);

    if (what === "morceau") {
      const url = uploadUrl(req.headers.get("x-envoi")), at = Number(req.headers.get("x-depuis"));
      if (!url || !Number.isSafeInteger(at) || at < 0) return no("bad_request", "Envoi inconnu", 400);
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (!bytes.length || bytes.length > PIECE) return no("bad_request", "Morceau vide ou trop gros", 400);
      return json(await buf.piece(url, at, bytes));
    }

    const b = await req.json().catch(() => ({})) as Record<string, unknown>;
    if (what === "etat") { const a = await buf.account(); return json({ connected: true, org: a.org, channels: a.channels }); }
    // (the phone knows the organization since "etat"; Buffer itself refuses one that isn't the key's)
    const org = async () => ids([b.org])[0] ?? (await buf.account()).org;
    if (what === "envoi") {
      const size = Number(b.size), name = text(b.name, 120).replace(/[^\w.-]+/g, "-") || "reel.mp4";
      if (!Number.isSafeInteger(size) || size < 1) return no("bad_request", "Vidéo vide", 400);
      if (size > MAX) return no("too_big", "Vidéo trop lourde pour Buffer (1 Go maximum)", 413);
      return json({ url: await buf.start(await org(), /\.(mp4|mov|m4v)$/i.test(name) ? name : `${name}.mp4`, size) });
    }
    if (what === "ou") {
      const url = uploadUrl(b.url);
      if (!url) return no("bad_request", "Envoi inconnu", 400);
      return json(await buf.again(url));
    }
    if (what === "publier") {
      const asset = ids([b.asset])[0], at = b.at === null || b.at === undefined ? null : new Date(String(b.at));
      if (!asset || (at && Number.isNaN(+at))) return no("bad_request", "Vidéo ou heure manquante", 400);
      if (at && +at < Date.now() + 30_000) return no("past", "Cette heure est passée", 400);
      const o = await org(), mine = await buf.channels(o), posts: Wanted[] = [];
      for (const p of (Array.isArray(b.posts) ? b.posts : []).slice(0, 4) as Record<string, unknown>[]) {
        const net = p.net as Net, c = NETS.includes(net) ? mine.find((x) => x.net === net) : undefined;
        if (c) posts.push({ net, channelId: c.id, text: text(p.text, 5000), title: text(p.title, 100) });
      }
      if (!posts.length) return no("no_channel", "Aucun de ces réseaux n'est connecté à Buffer", 409);
      return json({ posts: await buf.post(o, asset, at ? at.toISOString() : null, posts, b.again === true) });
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
}
// (no Deno in the tests)
(globalThis as { Deno?: { serve(h: (r: Request) => Promise<Response>): void } }).Deno?.serve((r) => handle(r));
