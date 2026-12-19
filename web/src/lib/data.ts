import { batch, computed, signal } from "@preact/signals";
import { PostgrestClient } from "@supabase/postgrest-js";
import { RealtimeClient } from "@supabase/realtime-js";
import { LIVE_THRESHOLD_MIN, MOCK, SUPABASE_KEY, SUPABASE_URL, TRAIL_URL } from "../config";
import { hikerName } from "../i18n";
import type { Day, DayReactions, Media, Position, ReactionKey, Settings, Trail } from "../types";
import liteTrail from "../data/trail-lite.json";
import { haversine, mergeRanges, Route, type LngLat } from "./geo";
import { daysBetween, nzToday } from "./format";
import { mark } from "./perf";

/**
 * The database, for visitors: reads, the two functions they may call (reactions, notes) and the live feed. Built from
 * the two parts of supabase-js the site uses rather than the whole client, whose sign-in and file-storage parts
 * (about 400 KB of code to download and parse on every first visit) only the Carnet needs. The requests carry the
 * same headers supabase-js sends without a session: the publishable key as `apikey` and as the bearer token.
 */
const rest = new PostgrestClient(`${SUPABASE_URL}/rest/v1`, {
  headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
});
let realtime: RealtimeClient | null = null;
export const sb = {
  from: (table: string) => rest.from(table),
  rpc: (fn: string, args?: Record<string, unknown>) => rest.rpc(fn, args),
  channel: (name: string) => {
    realtime ??= new RealtimeClient(`${SUPABASE_URL.replace(/^http/, "ws")}/realtime/v1`, {
      params: { apikey: SUPABASE_KEY },
      accessToken: async () => SUPABASE_KEY,
    });
    return realtime.channel(name);
  },
};

// ---------------------------------------------------------------- state
export const settings = signal<Settings | null>(null);
export const days = signal<Day[]>([]);
export const media = signal<Media[]>([]);
export const positions = signal<Position[]>([]); // ascending by time
export const reactions = signal<Record<string, DayReactions>>({});
export const route = signal<Route>(new Route(liteTrail as unknown as Trail));
export const fullRouteLoaded = signal(false);
export const status = signal<"loading" | "ready" | "error">("loading");
export const offline = signal(typeof navigator !== "undefined" ? !navigator.onLine : false);
export const lastUpdate = signal<number>(0);
export const clock = signal(Date.now());

/** every column of a published day (all of them public), so a column added later (the voice note) comes without the
 * site breaking on a database that doesn't have it yet */
const DAY_COLS = "*";
const MEDIA_COLS = "id,day_id,kind,path,thumb_path,embed_url,width,height,duration_s,taken_at,lng,lat,caption,caption_en,sort";
const POS_COLS = "id,recorded_at,lng,lat,alt,acc,speed,source,note";

// ---------------------------------------------------------------- device id (reactions)
export const deviceId: string = (() => {
  try {
    let id = localStorage.getItem("device");
    if (!id) { id = crypto.randomUUID(); localStorage.setItem("device", id); }
    return id;
  } catch (_) {
    return crypto.randomUUID();
  }
})();

// ---------------------------------------------------------------- cache (instant start)
const CACHE_KEY = "journal-cache-v1";
function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return false;
    const c = JSON.parse(raw);
    batch(() => {
      settings.value = c.settings ?? null;
      days.value = c.days ?? [];
      media.value = c.media ?? [];
      positions.value = c.positions ?? [];
      reactions.value = c.reactions ?? {};
      if (settings.value?.hiker_name) hikerName.value = settings.value.hiker_name;
    });
    return true;
  } catch (_) {
    return false;
  }
}
function writeCache() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({
      settings: settings.value, days: days.value, media: media.value, positions: positions.value.slice(-150),
      reactions: reactions.value, at: Date.now(),
    }));
  } catch (_) { /* quota or private mode */ }
}

// ---------------------------------------------------------------- loading
async function fetchRemote() {
  const [s, d, m, p, r] = await Promise.all([
    sb.from("settings").select("*").eq("id", 1).single(),
    sb.from("days").select(DAY_COLS).eq("published", true).order("date"),
    sb.from("media").select(MEDIA_COLS).order("sort").order("taken_at"),
    sb.from("positions").select(POS_COLS).order("recorded_at", { ascending: false }).limit(400),
    sb.rpc("get_reactions", { p_device: deviceId }),
  ]);
  for (const res of [s, d, m, p]) if (res.error) throw res.error;
  const rx: Record<string, DayReactions> = {};
  for (const row of (r.data ?? []) as { day_id: string; emoji_key: ReactionKey; total: number; mine: boolean }[]) {
    (rx[row.day_id] ??= {})[row.emoji_key] = { total: row.total, mine: row.mine };
  }
  return {
    settings: s.data as Settings,
    days: (d.data ?? []) as Day[],
    media: (m.data ?? []) as Media[],
    positions: ((p.data ?? []) as Position[]).reverse(),
    reactions: rx,
  };
}

export async function loadAll(): Promise<void> {
  try {
    const data = MOCK ? await (await import("../dev/mock")).mockData(route.value) : await fetchRemote();
    batch(() => {
      settings.value = data.settings;
      days.value = data.days;
      media.value = data.media;
      positions.value = data.positions;
      reactions.value = data.reactions;
      if (data.settings?.hiker_name) hikerName.value = data.settings.hiker_name;
      status.value = "ready";
      lastUpdate.value = Date.now();
    });
    mark("data");
    if (!MOCK) writeCache();
  } catch (e) {
    console.warn("load failed", e);
    if (status.value !== "ready") status.value = days.value.length || settings.value ? "ready" : "error";
  }
}

async function loadFullTrail() {
  if (MOCK) return;
  try {
    const res = await fetch(TRAIL_URL, { cache: "default" });
    if (!res.ok) throw new Error(String(res.status));
    const trail = (await res.json()) as Trail;
    if (trail?.parts?.length) {
      route.value = new Route(trail);
      fullRouteLoaded.value = true;
    }
  } catch (e) {
    console.warn("full trail unavailable, keeping the light version", e);
  }
}

async function refreshPositions() {
  if (MOCK) return;
  const { data, error } = await sb.from("positions").select(POS_COLS).order("recorded_at", { ascending: false }).limit(400);
  if (!error && data) { positions.value = (data as Position[]).reverse(); writeCache(); }
}

let reloadTimer: number | undefined;
let joined = false;
function scheduleReload(ms = 1500) {
  clearTimeout(reloadTimer);
  reloadTimer = window.setTimeout(() => loadAll(), ms);
}

export function startData() {
  if (!MOCK && readCache()) { status.value = "ready"; mark("data-cached"); }
  loadAll();
  loadFullTrail();
  window.addEventListener("online", () => { offline.value = false; loadAll(); });
  window.addEventListener("offline", () => { offline.value = true; });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - lastUpdate.value > 60_000) loadAll();
  });
  window.setInterval(() => { clock.value = Date.now(); }, 30_000);
  window.setInterval(() => { if (document.visibilityState === "visible") refreshPositions(); }, 120_000);
  if (MOCK) return;
  try {
    sb.channel("journal")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "positions" }, (payload) => {
        const p = payload.new as Position;
        if (!positions.value.some((x) => x.id === p.id)) {
          positions.value = [...positions.value, p].sort((a, b) => a.recorded_at.localeCompare(b.recorded_at));
        }
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "days" }, () => scheduleReload())
      .on("postgres_changes", { event: "*", schema: "public", table: "media" }, () => scheduleReload(4000))
      .subscribe((state) => {
        // Joined again after a drop (the live service waking up after a quiet spell, a phone coming back from sleep):
        // the feed doesn't replay what changed in between, so fetch it.
        if (state === "SUBSCRIBED") { if (joined) scheduleReload(500); joined = true; }
      });
  } catch (e) {
    console.warn("realtime unavailable", e);
  }
}

// ---------------------------------------------------------------- reactions & messages
export async function toggleReaction(dayId: string, key: ReactionKey) {
  const cur = reactions.value[dayId]?.[key] ?? { total: 0, mine: false };
  const optimistic = { total: Math.max(0, cur.total + (cur.mine ? -1 : 1)), mine: !cur.mine };
  reactions.value = { ...reactions.value, [dayId]: { ...reactions.value[dayId], [key]: optimistic } };
  if (MOCK) return;
  const { data, error } = await sb.rpc("toggle_reaction", { p_day: dayId, p_emoji: key, p_device: deviceId });
  if (error) {
    reactions.value = { ...reactions.value, [dayId]: { ...reactions.value[dayId], [key]: cur } };
    return;
  }
  const next: DayReactions = {};
  for (const row of data as { emoji_key: ReactionKey; total: number; mine: boolean }[]) {
    next[row.emoji_key] = { total: row.total, mine: row.mine };
  }
  reactions.value = { ...reactions.value, [dayId]: next };
}

// ---------------------------------------------------------------- derived
export const mediaByDay = computed(() => {
  const map = new Map<string, Media[]>();
  for (const m of media.value) {
    const arr = map.get(m.day_id) ?? [];
    arr.push(m);
    map.set(m.day_id, arr);
  }
  for (const arr of map.values()) {
    arr.sort((a, b) => a.sort - b.sort || (a.taken_at ?? "").localeCompare(b.taken_at ?? ""));
  }
  return map;
});

export const dayByNumber = computed(() => new Map(days.value.map((d) => [d.day_number, d])));

export const latestDay = computed<Day | null>(() => days.value[days.value.length - 1] ?? null);

/** A fix this vague (metres) is the phone guessing from a mast, not GPS: one in a bay with no signal can land
 * kilometres away, so the site leaves it out (it stays in the database and the Carnet). Photos and check-ins carry
 * no accuracy and always count. */
export const MAX_FIX_ACC_M = 250;

/** His points the site can trust, oldest first. */
export const fixes = computed<Position[]>(() => positions.value.filter((p) => p.acc == null || p.acc <= MAX_FIX_ACC_M));

/** His newest recorded point: OwnTracks, a photo's GPS, a check-in. */
const lastRecorded = computed<Position | null>(() => fixes.value[fixes.value.length - 1] ?? null);

// ------------------------------------------------------------------ walking, or not
// Off the trail for a rest or a resupply (a lift to Nelson, a bus to Queenstown), his phone keeps sending where he
// is. That's never drawn as his way nor counted as kilometres: only what is walked is. A point is walked when it's
// near the trail and at a walker's pace.

/** faster than anyone walks (km/h): a car, a bus, a boat */
export const WALK_MAX_KMH = 12;
/** within this of the trail, he's on it (a side trip to a hut or a campsite, a road walk beside it) */
export const NEAR_TRAIL_M = 1500;
/** Whether point b was taken moving faster than walking: OwnTracks' own speed (km/h), or the pace from point a
 * (only over a real distance: the GPS wanders a little when he stands still). */
export function riding(a: Position | null, b: Position): boolean {
  if (b.speed != null && b.speed > WALK_MAX_KMH) return true;
  if (!a) return false;
  const d = haversine([a.lng, a.lat], [b.lng, b.lat]);
  const s = (Date.parse(b.recorded_at) - Date.parse(a.recorded_at)) / 1000;
  return d > 800 && s > 0 && (d / s) * 3.6 > WALK_MAX_KMH + 3;
}
/** whether his newest point was taken in a vehicle */
export const lastRiding = computed(() => {
  const f = fixes.value, b = f[f.length - 1];
  return b ? riding(f[f.length - 2] ?? null, b) : false;
});

/** When a day went on the site (its first publication; later edits don't move it). */
const publishedAt = (d: Day) => d.created_at ?? d.updated_at;

/** Whether a point was recorded after a day: on a later date in New Zealand, or after the day was published. */
export function afterDay(p: Position, d: Day): boolean {
  return nzToday(new Date(p.recorded_at)) > d.date || Date.parse(p.recorded_at) > Date.parse(publishedAt(d));
}

/**
 * Where he is. A day goes on the site once it is walked, so its end (the evening's camp) is where he is: it outranks
 * the points recorded during that day (the last photo with GPS can be hours and kilometres before the camp), until a
 * point recorded after the day takes over. The day's end counts from the moment the day was published.
 */
export const latestPosition = computed<Position | null>(() => {
  const p = lastRecorded.value;
  const d = latestDay.value;
  if (!d || d.end_lng === null || d.end_lat === null) return p;
  if (p && afterDay(p, d)) return p;
  // a rest day's end is the trail where he left it, not where he rests (Nelson, by a lift): that day, his points win
  if (p && d.kind === "rest" && nzToday(new Date(p.recorded_at)) >= d.date) return p;
  return {
    id: -d.day_number, recorded_at: publishedAt(d), lng: d.end_lng, lat: d.end_lat, alt: null, acc: null,
    source: "day", note: null, endKm: d.end_km,
  };
});

export const liveState = computed<"live" | "stale" | "none">(() => {
  const p = latestPosition.value;
  if (!p) return "none";
  const age = (clock.value - new Date(p.recorded_at).getTime()) / 60000;
  return age <= LIVE_THRESHOLD_MIN ? "live" : "stale";
});

/** km ranges actually walked (hike days) and transfers. */
/**
 * What he has walked since his last published day, as dotted lines on the map: his points after the day, near the
 * trail and at a walker's pace. A lift or a town off the trail cuts it (nothing drawn to Nelson and back); the first
 * part starts from the day's end if it's near it.
 */
export const recentTrace = computed<LngLat[][]>(() => {
  const ld = latestDay.value;
  if (!ld) return [];
  const r = route.value;
  const start: LngLat | null = ld.end_lng !== null && ld.end_lat !== null ? [ld.end_lng, ld.end_lat] : null;
  const parts: LngLat[][] = [];
  let cur: LngLat[] = [];
  let prev: Position | null = null;
  for (const p of fixes.value) {
    if (!afterDay(p, ld)) continue;
    const c: LngLat = [p.lng, p.lat];
    const walking = !riding(prev, p) && r.nearest(c).dist <= NEAR_TRAIL_M;
    prev = p;
    if (!walking) { if (cur.length) { parts.push(cur); cur = []; } continue; }
    if (!cur.length && !parts.length && start && haversine(start, c) <= 2000) cur.push(start);
    cur.push(c);
  }
  if (cur.length) parts.push(cur);
  return parts.filter((l) => l.length > 1);
});

export const walked = computed(() => {
  const hike: [number, number][] = [];
  const transfer: [number, number][] = [];
  for (const d of days.value) {
    if (d.start_km === null || d.end_km === null) continue;
    if (Math.abs(d.end_km - d.start_km) < 0.01) continue;
    (d.kind === "transport" ? transfer : hike).push([d.start_km, d.end_km]);
  }
  return { hike: mergeRanges(hike), transfer: mergeRanges(transfer) };
});

/** Where the live position sits on the route (if close enough). */
export const livePlacement = computed(() => {
  const p = latestPosition.value;
  if (!p) return null;
  const snap = route.value.nearest([p.lng, p.lat]);
  // a day's end sits where the day says on the trail (the camp can be a little off it)
  if (p.source === "day" && p.endKm != null) return { km: p.endKm, dist: snap.dist, point: route.value.pointAt(p.endKm), onTrail: snap.dist < 3000 };
  return { ...snap, onTrail: snap.dist < 3000 };
});

export const progressKm = computed<number>(() => {
  let km = 0;
  for (const d of days.value) if (d.end_km !== null) km = Math.max(km, d.end_km);
  const lp = livePlacement.value;
  const ld = latestDay.value;
  const pos = latestPosition.value;
  // (his live point counts only if he's walking the trail: not passing it in a car)
  const walking = pos?.source === "day" || (!!lp && lp.dist <= NEAR_TRAIL_M && !lastRiding.value);
  if (lp?.onTrail && pos && walking && (!ld || nzToday(new Date(pos.recorded_at)) >= ld.date)) km = Math.max(km, lp.km);
  return Math.min(km, route.value.total);
});

export const walkedKm = computed(() => walked.value.hike.reduce((s, [a, b]) => s + (b - a), 0));

/**
 * The kilometres he really walked: each walking day's own distance (what his watch says, typed in the Carnet; the
 * trail's km between start and end when he left it blank), plus today's way along the trail since the last day's
 * end. Not the same as where he is on the trail (progressKm): detours to a camp, a hut, water, all count here.
 */
export const kmWalked = computed<number>(() => {
  let sum = 0, lastEnd: number | null = null;
  for (const d of days.value) {
    if (d.kind === "hike") {
      const k = d.distance_km ?? (d.start_km !== null && d.end_km !== null ? Math.abs(d.end_km - d.start_km) : 0);
      sum += Math.max(0, k);
    }
    if (d.end_km !== null) lastEnd = Math.max(lastEnd ?? 0, d.end_km);
  }
  const ahead = lastEnd !== null ? Math.max(0, progressKm.value - lastEnd) : progressKm.value;
  return sum + ahead;
});

export const phase = computed<"before" | "during" | "after">(() => {
  const s = settings.value;
  const today = nzToday(new Date(clock.value));
  if (progressKm.value >= route.value.total - 0.5) return "after";
  if (!days.value.length && s?.start_date && today < s.start_date) return "before";
  if (!days.value.length && !latestPosition.value) return "before";
  return "during";
});

export const dayOnTrail = computed<number | null>(() => {
  const s = settings.value;
  const today = nzToday(new Date(clock.value));
  if (s?.start_date && today >= s.start_date) {
    const end = phase.value === "after" && latestDay.value ? latestDay.value.date : today;
    return daysBetween(s.start_date, end) + 1;
  }
  return latestDay.value?.day_number ?? null;
});

/** Map position of every photo: EXIF GPS, else spread along the day's segment by capture time. */
export const mediaPositions = computed(() => {
  const out = new Map<string, LngLat>();
  const r = route.value;
  for (const d of days.value) {
    const list = mediaByDay.value.get(d.id) ?? [];
    if (!list.length) continue;
    const k0 = d.start_km ?? d.end_km, k1 = d.end_km ?? d.start_km;
    const fallback: LngLat | null =
      d.end_lng !== null && d.end_lat !== null ? [d.end_lng, d.end_lat] : k1 !== null ? r.pointAt(k1) : null;
    const timed = list.filter((m) => m.taken_at).map((m) => new Date(m.taken_at!).getTime());
    const t0 = timed.length ? Math.min(...timed) : 0, t1 = timed.length ? Math.max(...timed) : 0;
    list.forEach((m, i) => {
      if (m.lat !== null && m.lng !== null) { out.set(m.id, [m.lng, m.lat]); return; }
      if (k0 !== null && k1 !== null && Math.abs(k1 - k0) > 0.05) {
        let f = (i + 0.5) / list.length;
        if (m.taken_at && t1 > t0) f = (new Date(m.taken_at).getTime() - t0) / (t1 - t0) * 0.9 + 0.05;
        out.set(m.id, r.pointAt(k0 + (k1 - k0) * f));
      } else if (fallback) {
        out.set(m.id, fallback);
      }
    });
  }
  return out;
});

/**
 * Where along the trail each photo was taken, in km: its GPS snapped onto the stretch walked that day (a photo from
 * a town off the trail still counts where he left it), else spread along the day like on the map. This is what files
 * the photos into the sections' albums (ui/TrailSections.tsx).
 */
export const mediaKm = computed(() => {
  const out = new Map<string, number>();
  const r = route.value;
  for (const d of days.value) {
    const list = mediaByDay.value.get(d.id) ?? [];
    if (!list.length) continue;
    const k0 = d.start_km ?? d.end_km, k1 = d.end_km ?? d.start_km;
    const near: [number, number] | undefined = k0 !== null && k1 !== null ? [Math.min(k0, k1) - 10, Math.max(k0, k1) + 10] : undefined;
    const end = k1 ?? (d.end_lng !== null && d.end_lat !== null ? r.nearest([d.end_lng, d.end_lat]).km : null);
    const timed = list.filter((m) => m.taken_at).map((m) => new Date(m.taken_at!).getTime());
    const t0 = timed.length ? Math.min(...timed) : 0, t1 = timed.length ? Math.max(...timed) : 0;
    list.forEach((m, i) => {
      if (m.lat !== null && m.lng !== null) { out.set(m.id, r.nearest([m.lng, m.lat], near).km); return; }
      if (k0 !== null && k1 !== null && Math.abs(k1 - k0) > 0.05) {
        let f = (i + 0.5) / list.length;
        if (m.taken_at && t1 > t0) f = (new Date(m.taken_at).getTime() - t0) / (t1 - t0) * 0.9 + 0.05;
        out.set(m.id, k0 + (k1 - k0) * f);
      } else if (end !== null) {
        out.set(m.id, end);
      }
    });
  }
  return out;
});

export { dayTitle } from "./day";

export function coverOf(d: Day): Media | null {
  const list = mediaByDay.value.get(d.id) ?? [];
  return list.find((m) => m.id === d.cover_media_id) ?? list.find((m) => m.kind === "photo") ?? list[0] ?? null;
}
