// One elevation source shared by the 3D terrain, the shaded relief, the colour relief and the contour lines,
// so each DEM tile is downloaded once. Contours are computed in a web worker (maplibre-contour).
import maplibregl from "maplibre-gl";
import mlcontour from "maplibre-contour";

export interface Dem {
  /** tiles URL to use in raster-dem sources (served from the shared cache) */
  tiles: string;
  encoding: "terrarium" | "mapbox";
  maxzoom: number;
  contours: string;
  attribution: string;
  /** which server the tiles come from (the diagnostic panel shows it) */
  provider: DemProvider;
}
export type DemProvider = "mapterhorn" | "aws" | "linz";

// Where the relief comes from, without a LINZ key: Mapterhorn first. Its tiles are 512 px (twice the detail of
// Terrain Tiles for the same number of downloads; over New Zealand it has the LINZ lidar), served by Cloudflare from
// a city near the visitor (Auckland, Sydney, Paris...) over HTTP/2, all at once, and kept a week by the phone.
// Terrain Tiles (in Virginia, HTTP/1.1, six at a time) only if Mapterhorn fails (see map.ts, demTrouble).
const SERVERS = {
  mapterhorn: {
    url: "https://tiles.mapterhorn.com/{z}/{x}/{y}.webp", encoding: "terrarium" as const, size: 512,
    attribution: '<a href="https://mapterhorn.com/attribution" target="_blank" rel="noopener">© Mapterhorn</a>',
  },
  aws: {
    url: "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png", encoding: "terrarium" as const, size: 256,
    attribution: '<a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Terrain Tiles</a>',
  },
};
const LINZ_ATTR = '<a href="https://www.linz.govt.nz/products-services/data/linz-basemaps/data-attribution" target="_blank" rel="noopener">© Toitū Te Whenua LINZ</a> CC BY 4.0';

const made = new Map<string, Dem>();

/**
 * The relief, for the map as it is set: the LINZ key if there is one, else Mapterhorn (or Terrain Tiles when
 * Mapterhorn fails), and in the light map a coarser relief (far fewer tiles: it is the shading that costs most).
 */
export function demFor(o: { linzKey?: string | null; light?: boolean; fallback?: boolean } = {}): Dem {
  const key = o.linzKey?.trim() || "";
  const provider: DemProvider = key ? "linz" : o.fallback ? "aws" : "mapterhorn";
  const light = !!o.light;
  const id = `${provider}:${key}:${light ? "light" : "full"}`;
  const hit = made.get(id);
  if (hit) return hit;
  const srv = provider === "linz"
    ? { url: `https://basemaps.linz.govt.nz/v1/tiles/elevation/WebMercatorQuad/{z}/{x}/{y}.png?api=${key}&pipeline=terrain-rgb`, encoding: "mapbox" as const, size: 256, attribution: LINZ_ATTR }
    : SERVERS[provider];
  // The deepest level asked for; closer than that, MapLibre enlarges what it has. A 512 px Mapterhorn tile at level 12
  // holds as many points as four 256 px tiles at 13 (what Terrain Tiles gave before): the same detail up close for a
  // quarter of the downloads there, and twice the detail further out. (The 256 px tiles are drawn as 512: style.ts.)
  const maxzoom = light ? 11 : provider === "linz" ? 14 : srv.size === 512 ? 12 : 13;
  const source = new mlcontour.DemSource({
    url: srv.url, encoding: srv.encoding, maxzoom, worker: true, timeoutMs: 12_000,
    // decoded for the contour lines, a 512 px tile weighs a megabyte in the worker: a few dozen cover any view,
    // and more would only weigh on the phone's memory (iOS closes a page that takes too much)
    cacheSize: srv.size === 512 ? 48 : 120,
    id: `dem-${provider}${light ? "-l" : ""}`,
  });
  source.setupMaplibre(maplibregl);
  const dem: Dem = {
    tiles: source.sharedDemProtocolUrl,
    encoding: srv.encoding, maxzoom, provider,
    contours: source.contourProtocolUrl({
      // [minor, major] interval in metres, by zoom
      thresholds: { 10: [200, 1000], 11: [100, 500], 12: [100, 500], 13: [50, 250], 14: [20, 100], 15: [10, 50] },
      elevationKey: "ele", levelKey: "level", contourLayer: "contours",
      overzoom: 1, subsampleBelow: 100, buffer: 1,
    }),
    attribution: srv.attribution,
  };
  made.set(id, dem);
  return dem;
}
