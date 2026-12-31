// Everything Rushs asks of Buffer (buffer.com), the service that is allowed to post on Instagram, TikTok, YouTube and
// Facebook at a chosen time. No Deno here, only fetch: studio/test/publier.test.ts runs it against a stand-in.
// Written from developers.buffer.com (reference, hosting-media), read on 29 December 2026.

export const API = "https://api.buffer.com";
export const UPLOADS = "https://uploads.buffer.com";
export const NETS = ["instagram", "tiktok", "youtube", "facebook"] as const;
export type Net = (typeof NETS)[number];

export class BufferError extends Error {
  constructor(public code: "bad_key" | "no_scope" | "too_many" | "too_big" | "gone" | "refused" | "down", message: string) { super(message); }
}
export interface Channel { id: string; net: Net; name: string; ok: boolean; link: string | null }
export interface Post { id: string; status: string; at: string | null; link: string | null; error: string | null }
export interface Wanted { net: Net; channelId: string; text: string; title?: string }
type Fetch = typeof fetch;

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const cut = (s: unknown, n: number) => (typeof s === "string" ? s.slice(0, n) : "");

/** An address handed back by the phone is used only if it is one of Buffer's own upload addresses. */
export function uploadUrl(v: unknown): string | null {
  if (typeof v !== "string" || !v) return null;
  try {
    const u = new URL(v, UPLOADS);
    return u.protocol === "https:" && (u.hostname === "uploads.buffer.com" || u.hostname.endsWith(".uploads.buffer.com")) && !u.username && !u.port ? u.href : null;
  } catch { return null; }
}

/** what each network needs besides the video and its text */
function metaOf(p: Wanted) {
  if (p.net === "instagram") return { instagram: { type: "reel", shouldShareToFeed: true } };
  if (p.net === "facebook") return { facebook: { type: "reel" } };
  // (19: Travel & Events)
  if (p.net === "youtube") return { youtube: { title: cut(p.title, 100) || "Te Araroa", categoryId: "19", type: "short", privacy: "public", madeForKids: false } };
  return undefined;
}
const POST = "id status dueAt sentAt externalLink error { message }";
const postOf = (p: Record<string, unknown>): Post => ({
  id: String(p.id), status: String(p.status), at: (p.sentAt ?? p.dueAt ?? null) as string | null, link: (p.externalLink as string) || null,
  error: ((p.error as { message?: string } | null)?.message ?? null),
});

export function buffer(key: string, f: Fetch = fetch) {
  const auth = { Authorization: `Bearer ${key}` };

  async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    const r = await f(API, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ query, variables }) });
    if (r.status === 401) throw new BufferError("bad_key", "Buffer ne reconnaît pas cette clé");
    if (r.status === 403) throw new BufferError("no_scope", "Cette clé n'a pas tous les droits");
    if (r.status === 429) throw new BufferError("too_many", "Trop de demandes à Buffer");
    const j = await r.json().catch(() => null) as { data?: T; errors?: { message?: string; extensions?: { code?: string } }[] } | null;
    const e = j?.errors?.[0];
    if (e) {
      const c = e.extensions?.code ?? "";
      if (/UNAUTH/i.test(c)) throw new BufferError("bad_key", "Buffer ne reconnaît pas cette clé");
      if (/FORBID|SCOPE/i.test(c)) throw new BufferError("no_scope", "Cette clé n'a pas tous les droits");
      throw new BufferError("refused", e.message ?? "Buffer a refusé la demande");
    }
    if (!r.ok || !j?.data) throw new BufferError("down", `Buffer ne répond pas (${r.status})`);
    return j.data;
  }

  /** what a failed call to the upload service means */
  function uploadError(status: number): BufferError {
    if (status === 401) return new BufferError("bad_key", "Buffer ne reconnaît pas cette clé");
    if (status === 403) return new BufferError("no_scope", "La clé Buffer n'a pas le droit d'envoyer des vidéos");
    if (status === 404 || status === 410) return new BufferError("gone", "Cet envoi n'existe plus chez Buffer");
    if (status === 413) return new BufferError("too_big", "Vidéo trop lourde pour Buffer (1 Go maximum)");
    if (status === 415 || status === 422) return new BufferError("refused", "Buffer n'arrive pas à lire cette vidéo");
    if (status === 429) return new BufferError("too_many", "Trop d'envois à Buffer");
    return new BufferError("down", `Buffer ne répond pas (${status})`);
  }

  async function organizations(): Promise<string[]> {
    const d = await gql<{ account: { organizations: { id: string }[] } }>("query { account { organizations { id } } }");
    return (d.account?.organizations ?? []).map((o) => o.id);
  }
  async function channels(org: string): Promise<Channel[]> {
    const d = await gql<{ channels: Record<string, unknown>[] }>("query($o: OrganizationId!) { channels(input: { organizationId: $o }) { id service name displayName externalLink isDisconnected isLocked } }", { o: org });
    return (d.channels ?? []).filter((c) => (NETS as readonly string[]).includes(String(c.service)))
      .map((c) => ({ id: String(c.id), net: c.service as Net, name: String(c.displayName || c.name || c.service), ok: !c.isDisconnected && !c.isLocked, link: (c.externalLink as string) || null }));
  }

  return {
    channels,
    /** the account behind a key: the organization that holds the channels, and the channels */
    async account(): Promise<{ org: string; channels: Channel[] }> {
      const orgs = await organizations();
      if (!orgs.length) throw new BufferError("refused", "Ce compte Buffer est vide");
      let first: { org: string; channels: Channel[] } | null = null;
      for (const org of orgs.slice(0, 5)) {
        const list = await channels(org);
        if (list.length) return { org, channels: list };
        first ??= { org, channels: list };
      }
      return first!;
    },

    /** a video on its way to Buffer, in as many pieces as the phone's network needs (the tus protocol) */
    async start(org: string, name: string, size: number): Promise<string> {
      const r = await f(`${UPLOADS}/uploads`, { method: "POST", headers: { ...auth, "Tus-Resumable": "1.0.0", "Upload-Length": String(size), "Upload-Metadata": `filename ${b64(name)},organizationId ${b64(org)}` } });
      await r.body?.cancel();
      if (r.status !== 201) throw uploadError(r.status);
      const url = uploadUrl(r.headers.get("location"));
      if (!url) throw new BufferError("down", "Buffer n'a pas donné d'adresse d'envoi");
      return url;
    },
    /** one piece: where the upload stands, and the video's id once the last one is in */
    async piece(url: string, at: number, bytes: Uint8Array): Promise<{ at: number; asset: string | null }> {
      const r = await f(url, { method: "PATCH", headers: { ...auth, "Tus-Resumable": "1.0.0", "Upload-Offset": String(at), "Content-Type": "application/offset+octet-stream" }, body: bytes as unknown as BodyInit });
      if (r.status === 204) { await r.body?.cancel(); return { at: Number(r.headers.get("upload-offset") ?? at + bytes.length), asset: null }; }
      if (r.status === 200 || r.status === 201) {
        const j = await r.json().catch(() => null) as { id?: string; status?: string } | null;
        if (j?.status === "failed") throw new BufferError("refused", "Buffer n'arrive pas à lire cette vidéo");
        return { at: at + bytes.length, asset: j?.id ?? null };
      }
      await r.body?.cancel();
      // (409: the phone and Buffer don't agree on where they are: the phone asks again, `where`)
      if (r.status === 409) return { at: (await this.where(url)), asset: null };
      throw uploadError(r.status);
    },
    async where(url: string): Promise<number> {
      const r = await f(url, { method: "HEAD", headers: { ...auth, "Tus-Resumable": "1.0.0" } });
      if (!r.ok) throw uploadError(r.status);
      return Number(r.headers.get("upload-offset") ?? 0);
    },
    /** Back after a cut: how far the upload got. All of it there, but the answer that gave the video's id was lost: an
     * empty last piece asks for it once more (not promised by Buffer's documentation; without it, the phone sends again). */
    async again(url: string): Promise<{ at: number; asset: string | null }> {
      const r = await f(url, { method: "HEAD", headers: { ...auth, "Tus-Resumable": "1.0.0" } });
      if (!r.ok) throw uploadError(r.status);
      const at = Number(r.headers.get("upload-offset") ?? 0), size = Number(r.headers.get("upload-length") ?? 0);
      if (!size || at < size) return { at, asset: null };
      const p = await f(url, { method: "PATCH", headers: { ...auth, "Tus-Resumable": "1.0.0", "Upload-Offset": String(at), "Content-Type": "application/offset+octet-stream" }, body: new Uint8Array(0) as unknown as BodyInit }).catch(() => null);
      const j = p?.ok && p.status !== 204 ? await p.json().catch(() => null) as { id?: string } | null : null;
      return { at, asset: typeof j?.id === "string" ? j.id : null };
    },

    /** The same video on each network, at that time (none: right away). One refusal doesn't stop the others.
     * `again`: the phone never got the answer to its first request; what already exists is found, not posted twice. */
    async post(org: string, asset: string, at: string | null, wanted: Wanted[], again: boolean): Promise<Record<string, Post>> {
      const out: Record<string, Post> = {};
      const already = again ? await this.withAsset(org, asset, wanted.map((w) => w.channelId)) : {};
      for (const w of wanted) {
        const known = already[w.channelId];
        if (known) { out[w.net] = known; continue; }
        try {
          const input = {
            channelId: w.channelId, text: cut(w.text, 5000), schedulingType: "automatic", assets: [{ video: { id: asset } }],
            ...(at ? { mode: "customScheduled", dueAt: at } : { mode: "shareNow" }), metadata: metaOf(w),
          };
          const d = await gql<{ createPost: { post?: Record<string, unknown>; message?: string } }>(
            `mutation($input: CreatePostInput!) { createPost(input: $input) { ... on PostActionSuccess { post { ${POST} } } ... on MutationError { message } } }`, { input });
          out[w.net] = d.createPost?.post ? postOf(d.createPost.post) : { id: "", status: "error", at, link: null, error: d.createPost?.message ?? "Refusé" };
        } catch (e) {
          if (e instanceof BufferError && (e.code === "bad_key" || e.code === "no_scope")) throw e;
          out[w.net] = { id: "", status: "error", at, link: null, error: e instanceof Error ? e.message : "Refusé" };
        }
      }
      return out;
    },
    /** posts that already carry this video, by channel */
    async withAsset(org: string, asset: string, channelIds: string[]): Promise<Record<string, Post>> {
      const out: Record<string, Post> = {};
      let after: string | null = null;
      for (let page = 0; page < 5; page++) {
        const d: { posts: { edges: { node: Record<string, unknown> }[] | null; pageInfo: { hasNextPage: boolean; endCursor: string | null } } } = await gql(
          `query($input: PostsInput!, $after: String) { posts(first: 50, after: $after, input: $input) { edges { node { ${POST} channelId assets { id } } } pageInfo { hasNextPage endCursor } } }`,
          { input: { organizationId: org, filter: { channelIds } }, after });
        for (const { node } of d.posts.edges ?? []) if (((node.assets ?? []) as { id: string | null }[]).some((a) => a.id === asset) && node.status !== "error") out[String(node.channelId)] ??= postOf(node);
        if (!d.posts.pageInfo.hasNextPage) break;
        after = d.posts.pageInfo.endCursor;
      }
      return out;
    },
    /** how the posts are doing (null: no longer at Buffer) */
    async follow(ids: string[]): Promise<Record<string, Post | null>> {
      const out: Record<string, Post | null> = {};
      await Promise.all(ids.map(async (id) => {
        try { out[id] = postOf((await gql<{ post: Record<string, unknown> }>(`query($id: PostId!) { post(input: { id: $id }) { ${POST} } }`, { id })).post); }
        catch (e) { if (e instanceof BufferError && e.code === "refused") out[id] = null; else throw e; }
      }));
      return out;
    },
    /** taken off the calendar; the ones that couldn't be */
    async remove(ids: string[]): Promise<string[]> {
      const left: string[] = [];
      for (const id of ids) {
        try {
          const d = await gql<{ deletePost: { __typename: string; id?: string } }>("mutation($id: PostId!) { deletePost(input: { id: $id }) { __typename ... on DeletePostSuccess { id } } }", { id });
          if (d.deletePost?.__typename !== "DeletePostSuccess") left.push(id);
        } catch (e) { if (e instanceof BufferError && e.code === "refused") left.push(id); else throw e; }
      }
      return left;
    },
  };
}
