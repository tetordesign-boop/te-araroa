// How the site loads on this very phone. A few marks on the way (performance.mark: the test robot reads them, and
// so does the diagnostic panel, ?diag), the longest pauses of the page, and the map's tiles timed source by source.
// Nothing leaves the phone: it is only what the panel shows.
import type maplibregl from "maplibre-gl";

const seen = new Set<string>();
/** a step of the load, the first time it happens */
export function mark(name: string) {
  if (seen.has(name)) return;
  seen.add(name);
  try { performance.mark(`ta:${name}`); } catch (_) { /* very old browser */ }
}
export function marks(): { name: string; at: number }[] {
  try {
    return performance.getEntriesByType("mark").filter((m) => m.name.startsWith("ta:")).map((m) => ({ name: m.name.slice(3), at: m.startTime }));
  } catch (_) { return []; }
}

/** the page frozen: gaps between two frames, in the first minute */
export const stalls = { longest: 0, total: 0, count: 0 };
export function watchStalls(forMs = 60_000) {
  let last = performance.now();
  const step = (now: number) => {
    const gap = now - last;
    last = now;
    // (a hidden page has no frames at all: that is not a freeze)
    if (gap > 120 && document.visibilityState === "visible") {
      stalls.count++;
      stalls.total += gap - 16;
      stalls.longest = Math.max(stalls.longest, gap);
    }
    if (now < forMs) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  document.addEventListener("visibilitychange", () => { last = performance.now(); });
}

export interface SourceStats { asked: number; ok: number; failed: number; ms: number[] }
/** the map's tiles, by source: how many, how long each took (from asking to having it) */
export const tiles: Record<string, SourceStats> = {};
export const mapLog = { lost: 0, restored: 0, errors: [] as string[], made: 0 };

const stat = (id: string) => (tiles[id] ??= { asked: 0, ok: 0, failed: 0, ms: [] });
export function median(a: number[]) {
  if (!a.length) return 0;
  const s = a.slice().sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}
/** the time the n first tiles of these sources took, middle value (0 while fewer have come) */
export function firstTilesMedian(ids: string[], n: number) {
  const all: number[] = [];
  for (const id of ids) all.push(...(tiles[id]?.ms.slice(0, n) ?? []));
  return all.length >= n ? median(all) : 0;
}

type TileEvent = { dataType?: string; sourceId?: string; tile?: object; error?: { message?: string } };
export function watchMap(map: maplibregl.Map) {
  mapLog.made++;
  const started = new WeakMap<object, number>();
  map.on("dataloading", (e: TileEvent) => {
    if (e.dataType !== "source" || !e.tile || !e.sourceId) return;
    started.set(e.tile, performance.now());
    stat(e.sourceId).asked++;
  });
  map.on("data", (e: TileEvent) => {
    if (e.dataType !== "source" || !e.tile || !e.sourceId) return;
    const t0 = started.get(e.tile);
    if (t0 === undefined) return;
    started.delete(e.tile);
    const s = stat(e.sourceId);
    s.ok++;
    if (s.ms.length < 400) s.ms.push(Math.round(performance.now() - t0));
  });
  map.on("dataabort", (e: TileEvent) => { if (e.tile) started.delete(e.tile); });
  map.on("error", (e: TileEvent) => {
    if (e.tile) { started.delete(e.tile); if (e.sourceId) stat(e.sourceId).failed++; }
    const msg = `${e.sourceId ? e.sourceId + ": " : ""}${e.error?.message ?? "erreur"}`.slice(0, 140);
    if (mapLog.errors.length < 30) mapLog.errors.push(msg);
  });
  map.on("webglcontextlost", () => { mapLog.lost++; });
  map.on("webglcontextrestored", () => { mapLog.restored++; });
}
