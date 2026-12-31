// The way to Buffer, against a stand-in that behaves as its documentation says (developers.buffer.com, 29 Dec 2026).
import { describe, expect, it } from "vitest";
import { buffer, BufferError, uploadUrl } from "../../supabase/functions/publier/buffer";
import { handle } from "../../supabase/functions/publier/index";
import { upload } from "../src/publish/upload";
import { ServerError } from "../src/publish/server";

function standIn() {
  const s = { forgets: false, ups: new Map<string, { size: number; data: number[]; meta: string }>(), assets: new Map<string, number[]>(), posts: [] as Record<string, any>[], refuse: "", n: 0 };
  const res = (status: number, body: unknown = null, headers: Record<string, string> = {}) => new Response(body === null ? null : JSON.stringify(body), { status, headers });
  const f = (async (url: string, o: RequestInit) => {
    const h = new Headers(o.headers);
    if (h.get("authorization") !== "Bearer good-key-123456") return res(401);
    if (url.startsWith("https://uploads.buffer.com")) {
      expect(h.get("tus-resumable")).toBe("1.0.0");
      if (o.method === "POST") { const id = `up${++s.n}`; s.ups.set(id, { size: Number(h.get("upload-length")), data: [], meta: h.get("upload-metadata")! }); return res(201, null, { location: `/uploads/${id}` }); }
      const u = s.ups.get(url.split("/").pop()!);
      if (!u) return res(404);
      if (o.method === "HEAD") return res(200, null, { "upload-offset": String(u.data.length), "upload-length": String(u.size) });
      expect(h.get("content-type")).toBe("application/offset+octet-stream");
      if (Number(h.get("upload-offset")) !== u.data.length) return res(409);
      for (const b of o.body as Uint8Array) u.data.push(b);
      if (u.data.length < u.size) return res(204, null, { "upload-offset": String(u.data.length) });
      const had = [...s.assets].find(([, d]) => d === u.data)?.[0];
      if (had) return s.forgets ? res(409) : res(200, { id: had, status: "ready", type: "video" });
      const id = `asset${s.assets.size + 1}`; s.assets.set(id, u.data);
      return res(200, { id, status: "ready", type: "video" });
    }
    const { query, variables: v } = JSON.parse(String(o.body));
    if (/account \{/.test(query)) return res(200, { data: { account: { organizations: [{ id: "org-1" }] } } });
    if (/channels\(/.test(query)) return res(200, { data: { channels: ["instagram", "tiktok", "youtube", "linkedin"].map((x) => ({ id: `ch-${x}`, service: x, name: x, displayName: null, isDisconnected: false, isLocked: false })) } });
    if (/createPost/.test(query)) {
      const i = v.input;
      if (s.refuse === i.channelId) return res(200, { data: { createPost: { message: "Channel limit reached" } } });
      const p = { id: `post-${s.posts.length + 1}`, status: "scheduled", dueAt: i.dueAt ?? null, channelId: i.channelId, assets: i.assets.map((a: any) => a.video), input: i };
      s.posts.push(p); return res(200, { data: { createPost: { post: p } } });
    }
    if (/deletePost/.test(query)) { s.posts = s.posts.filter((p) => p.id !== v.id); return res(200, { data: { deletePost: { __typename: "DeletePostSuccess", id: v.id } } }); }
    if (/posts\(/.test(query)) return res(200, { data: { posts: { edges: s.posts.filter((p) => v.input.filter.channelIds.includes(p.channelId)).map((node) => ({ node })), pageInfo: { hasNextPage: false, endCursor: null } } } });
    if (/post\(/.test(query)) { const p = s.posts.find((x) => x.id === v.id); return p ? res(200, { data: { post: p } }) : res(200, { errors: [{ message: "Post not found", extensions: { code: "NOT_FOUND" } }] }); }
    throw new Error(query);
  }) as unknown as typeof fetch;
  return { s, f, buf: buffer("good-key-123456", f), bad: buffer("wrong", f) };
}
const video = (n: number) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + (i >> 8)) & 255);

describe("the server's part", () => {
  it("reads the account, and only the four networks", async () => {
    const { buf, bad } = standIn();
    expect(await buf.account()).toMatchObject({ org: "org-1", channels: [{ net: "instagram", ok: true }, { net: "tiktok" }, { net: "youtube" }] });
    await expect(bad.account()).rejects.toMatchObject({ code: "bad_key" } satisfies Partial<BufferError>);
  });
  it("sends only to Buffer's own upload address", () => {
    expect(uploadUrl("/uploads/x")).toBe("https://uploads.buffer.com/uploads/x");
    for (const u of ["https://evil.example/uploads/x", "http://uploads.buffer.com/x", "https://uploads.buffer.com.evil.example/x", "https://a@uploads.buffer.com/x", "https://uploads.buffer.com:8443/x", null]) expect(uploadUrl(u)).toBeNull();
  });
  it("gives each network what it needs, at the hour asked", async () => {
    const { s, buf } = standIn();
    s.refuse = "ch-tiktok";
    const r = await buf.post("org-1", "asset1", "2026-12-30T18:00:00.000Z", [
      { net: "instagram", channelId: "ch-instagram", text: "a" }, { net: "tiktok", channelId: "ch-tiktok", text: "b" }, { net: "youtube", channelId: "ch-youtube", text: "c", title: "Jour 12" }], false);
    expect(r.instagram.status).toBe("scheduled");
    expect(r.tiktok).toMatchObject({ status: "error", error: "Channel limit reached" });
    expect(s.posts.map((p) => p.input.metadata)).toEqual([{ instagram: { type: "reel", shouldShareToFeed: true } }, { youtube: { title: "Jour 12", categoryId: "19", type: "short", privacy: "public", madeForKids: false } }]);
    expect(s.posts[0].input).toMatchObject({ schedulingType: "automatic", mode: "customScheduled", dueAt: "2026-12-30T18:00:00.000Z", assets: [{ video: { id: "asset1" } }] });
  });
  it("never posts twice when the first answer was lost", async () => {
    const { s, buf } = standIn();
    const w = [{ net: "instagram" as const, channelId: "ch-instagram", text: "a" }, { net: "youtube" as const, channelId: "ch-youtube", text: "c" }];
    await buf.post("org-1", "asset1", null, w.slice(0, 1), false);
    const r = await buf.post("org-1", "asset1", null, w, true);
    expect(s.posts.length).toBe(2);
    expect(r.instagram.id).toBe("post-1");
    expect(await buf.follow(["post-1", "nope"])).toMatchObject({ "post-1": { status: "scheduled" }, nope: null });
    expect(await buf.remove(["post-1"])).toEqual([]);
    expect(s.posts.length).toBe(1);
  });
});

describe("the relay itself", () => {
  const ask = (f: typeof fetch, what: string, body: unknown, key?: string, more: Record<string, string> = {}) =>
    handle(new Request(`https://x.example/publier?do=${what}`, { method: "POST", headers: { ...(key ? { "x-cle": key } : {}), ...more }, body: body instanceof Uint8Array ? body as unknown as BodyInit : JSON.stringify(body) }), f);
  it("does nothing without a key, and says when Buffer doesn't know it", async () => {
    const { f } = standIn(); let asked = 0; const spy = ((u: string, o: RequestInit) => { asked++; return f(u, o); }) as unknown as typeof fetch;
    for (const w of ["etat", "envoi", "morceau", "ou", "publier", "suivi", "annuler"]) expect((await ask(spy, w, {})).status).toBe(401);
    expect(asked).toBe(0);
    const r = await ask(spy, "etat", {}, "some-other-key-1");
    expect(r.status).toBe(401); expect(await r.json()).toMatchObject({ error: "bad_key" });
    expect((await handle(new Request("https://x.example/publier", { method: "GET" }), spy)).status).toBe(405);
  });
  it("goes from the key to the posts, and hands nothing of the key back", async () => {
    const { s, f } = standIn(), K = "good-key-123456", all: string[] = [];
    const say = async (r: Response) => { const t = await r.text(); all.push(t); expect(r.status).toBe(200); return JSON.parse(t); };
    const st = await say(await ask(f, "etat", {}, K)); expect(st).toMatchObject({ connected: true, org: "org-1" });
    const { url } = await say(await ask(f, "envoi", { name: "jour 8.mp4", size: 5, org: st.org }, K));
    const { asset } = await say(await ask(f, "morceau", Uint8Array.from([1, 2, 3, 4, 5]), K, { "x-envoi": url, "x-depuis": "0" }));
    const { posts } = await say(await ask(f, "publier", { asset, at: null, org: st.org, posts: [{ net: "tiktok", text: "a" }, { net: "facebook", text: "b" }] }, K));
    expect(Object.keys(posts)).toEqual(["tiktok"]); expect(s.posts[0].input).toMatchObject({ mode: "shareNow", channelId: "ch-tiktok" });
    expect(all.join()).not.toContain(K);
  });
});

describe("a video over a trail's network", () => {
  /** the phone's side, with a relay that loses requests and answers when told */
  function trip(size: number, lose: (n: number) => "" | "before" | "after", from: { url?: string; sent: number } = { sent: 0 }) {
    const { s, buf } = standIn(), kept: [string | undefined, number][] = []; let n = 0, waits = 0;
    const net = async <T>(run: () => Promise<T>): Promise<T> => {
      const how = lose(++n);
      if (how === "before") throw new ServerError("offline", "x");
      const r = await run().catch((e) => { throw e instanceof BufferError ? new ServerError(e.code, e.message) : e; });
      if (how === "after") throw new ServerError("offline", "x");
      return r;
    };
    const way = {
      start: (name: string, z: number) => net(async () => ({ url: await buf.start("org-1", name, z) })),
      where: (url: string) => net(() => buf.again(url)),
      piece: (url: string, at: number, b: ArrayBuffer) => net(() => buf.piece(url, at, new Uint8Array(b))),
    };
    const data = video(size), hooks = { keep: (u: string | undefined, x: number) => { kept.push([u, x]); }, progress: () => {}, pause: async () => { waits++; } };
    return { s, data, kept, waits: () => waits, go: (signal = new AbortController().signal) => upload(way, new Blob([data]), "reel.mp4", from, hooks, signal) };
  }
  const whole = (t: ReturnType<typeof trip>, id: string) => { const got = t.s.assets.get(id)!; expect(got.length).toBe(t.data.length); expect(t.data.every((b, i) => b === got[i])).toBe(true); };

  it("arrives whole on a good day", async () => { const t = trip(3_300_000, () => ""); whole(t, await t.go()); });
  it("arrives whole when one request in three is lost, before or after it got there", async () => {
    const t = trip(4_200_000, (n) => (n % 3 === 0 ? "before" : n % 3 === 1 ? "" : n % 2 ? "after" : ""));
    whole(t, await t.go());
    expect(t.waits()).toBeGreaterThan(1);
    expect(t.s.assets.size).toBe(1);
  });
  it("finds its video again when only the very last answer was lost", async () => {
    const t = trip(900_000, (n) => (n === 3 ? "after" : ""));
    whole(t, await t.go());
    expect(t.s.assets.size).toBe(1);
  });
  it("sends it again if Buffer won't say its id a second time", async () => {
    const t = trip(900_000, (n) => (n === 3 ? "after" : ""));
    t.s.forgets = true;
    whole(t, await t.go());
    expect(t.s.assets.size).toBe(2);
  });
  it("starts again when the upload it was carrying on no longer exists", async () => { const t = trip(700_000, () => "", { url: "https://uploads.buffer.com/uploads/old", sent: 300_000 }); whole(t, await t.go()); });
  it("stops when asked", async () => { const c = new AbortController(), t = trip(700_000, () => { c.abort(); return "before"; }); await expect(t.go(c.signal)).rejects.toMatchObject({ code: "stopped" }); });
});
