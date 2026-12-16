// Map styles. "explore": a topographic map in the spirit of Apple Maps' hiking maps (land cover, colour relief by
// altitude, shaded relief, contour lines, 3D terrain). The site draws it at night, "Mackenzie night": navy land,
// relief lit like by the moon, glacier lakes glowing turquoise; the light version stays for the Carnet.
// "satellite": aerial imagery with the same relief and the place names on top.
import type { SkySpecification, StyleSpecification } from "maplibre-gl";
import { DEM_FORCE, LINZ_FROM_FORCE, OFFLINE_MAP } from "../config";
import { demFor } from "./dem";

export type BaseStyle = "explore" | "satellite";

export interface StyleOptions {
  dark: boolean;
  linzKey?: string | null;
  land?: GeoJSON.Feature;
  contours?: boolean;
  /** the light map (slow network, an older phone): a coarser relief, no contour lines, a lighter aerial view */
  light?: boolean;
  /** Mapterhorn failing: the relief from Terrain Tiles instead */
  demFallback?: boolean;
  /** relief lit from the actual sun (azimuth/altitude in degrees), or the classic north-west light */
  sun?: { azimuth: number; altitude: number } | null;
  sky?: { sky: string; horizon: string; fog: string } | null;
  /** the site's look (lib/da.ts): "ecran" draws the night map in phosphor, the island in lines from afar */
  da?: "classique" | "ecran";
  /** the opening is on screen: the island's lines at full strength (the logo); otherwise a faint trace */
  logo?: boolean;
}

const OFM = "https://tiles.openfreemap.org/planet";
export const GLYPHS = "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
export const FONT = { regular: ["Noto Sans Regular"], bold: ["Noto Sans Bold"], italic: ["Noto Sans Italic"] };
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
/**
 * from which zoom LINZ's aerial photos of New Zealand are drawn (the whole South Island fills a phone near 5.5).
 * Not sooner: further out, LINZ shows the sea from its satellite mosaic, a pale grey-blue, far lighter than the
 * planet's deep ocean (Esri's), and Esri's land is as good at those scales.
 */
const LINZ_FROM = LINZ_FROM_FORCE ?? 10;
const ESRI_ATTR = '<a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a>, Maxar, Earthstar Geographics';
const TA_ATTR = 'Tracé <a href="https://www.teararoa.org.nz/trail-maps/" target="_blank" rel="noopener">Te Araroa Trust</a> CC BY 4.0';
const OSM_ATTR = '<a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const LINZ_ATTR = '<a href="https://www.linz.govt.nz/products-services/data/linz-basemaps/data-attribution" target="_blank" rel="noopener">© Toitū Te Whenua LINZ</a> CC BY 4.0';

type Palette = {
  land: string; relief: [number, string][]; reliefOpacity: number;
  wood: string; woodOpacity: number; grass: string; ice: string; iceOpacity: number; iceLine: string; rock: string; sand: string; wetland: string;
  parkFill: string; parkLine: string; parkLabel: string;
  shadow: string; highlight: string; accent: string; hsExaggeration: number;
  contour: string; contourMajor: string; contourLabel: string;
  water: string; ocean: string; waterEdge: string; waterEdgeOpacity: number; waterway: string; waterLabel: string;
  /** the sea floor by depth (metres below sea level, deepest first), and its shading: the ocean as on a globe */
  seabed: [number, string][]; seabedShadow: string; seabedLight: string;
  road: string; roadCasing: string; roadMajor: string; roadMajorCasing: string; path: string; building: string;
  label: string; labelMinor: string; halo: string;
};

const LIGHT: Palette = {
  land: "#f2f1ec",
  relief: [[-50, "#f2f1ec"], [0, "#eef1e7"], [250, "#ebefe2"], [600, "#e7e9da"], [1000, "#e5e2d3"], [1500, "#e4ddd2"], [1900, "#e7e3de"], [2300, "#f0eff0"], [2800, "#fafbfc"], [3400, "#ffffff"]],
  reliefOpacity: 1,
  wood: "#c9e0b7", woodOpacity: 0.62, grass: "#e2ecd4", ice: "#fbfdff", iceOpacity: 0.92, iceLine: "#cfe1f0", rock: "#e4e1db", sand: "#f0e9d8", wetland: "#d3e6dc",
  parkFill: "rgba(96, 160, 72, 0.07)", parkLine: "rgba(76, 140, 56, 0.38)", parkLabel: "#3f7a2c",
  shadow: "#465567", highlight: "#ffffff", accent: "#55606c", hsExaggeration: 0.44,
  contour: "rgba(118, 98, 72, 0.2)", contourMajor: "rgba(118, 98, 72, 0.4)", contourLabel: "#8a7558",
  water: "#a8d0ee", ocean: "#a8d0ee", waterEdge: "#8fc0e6", waterEdgeOpacity: 0, waterway: "#95c4e8", waterLabel: "#3a73a3",
  seabed: [[-7000, "#5E93C2"], [-4000, "#6FA2CE"], [-2000, "#83B2DA"], [-600, "#98C3E5"], [-150, "#ADD3EF"], [-20, "#BEDFF5"]],
  seabedShadow: "rgba(40, 80, 130, 0.35)", seabedLight: "rgba(255, 255, 255, 0.3)",
  road: "#ffffff", roadCasing: "#d6d4cc", roadMajor: "#fffdf7", roadMajorCasing: "#cdc6b4", path: "#9a8b76", building: "#e6e3dd",
  label: "#26292e", labelMinor: "#5b6168", halo: "rgba(255, 255, 255, 0.92)",
};

/** "Mackenzie night": the dark-sky reserve over Tekapo. Higher ground is lighter, like snow under the moon. */
const DARK: Palette = {
  land: "#0F1A2C",
  relief: [[-50, "#0E192A"], [0, "#0F1B2E"], [300, "#112136"], [700, "#15283F"], [1200, "#1B314C"], [1700, "#253C5A"], [2200, "#344D6D"], [2700, "#4A6586"], [3400, "#6F8AAD"]],
  reliefOpacity: 1,
  wood: "#0E2B2E", woodOpacity: 0.78, grass: "#13243A", ice: "#BCD3F0", iceOpacity: 0.5, iceLine: "#86ACD9", rock: "#1F2C40", sand: "#2A2E36", wetland: "#0F2830",
  parkFill: "rgba(70, 210, 170, 0.035)", parkLine: "rgba(80, 215, 175, 0.32)", parkLabel: "#6FD6B5",
  shadow: "#01040B", highlight: "#7E9FCC", accent: "#000000", hsExaggeration: 0.62,
  contour: "rgba(125, 165, 220, 0.12)", contourMajor: "rgba(125, 165, 220, 0.27)", contourLabel: "#7F96B8",
  // the glacier lakes (Tekapo, Pukaki, Ōhau, Wānaka...) glow; the sea stays the darkest thing on the map
  water: "#0D7487", ocean: "#060D19", waterEdge: "#5CD6E6", waterEdgeOpacity: 0.75, waterway: "#2AA9BE", waterLabel: "#83E0EC",
  seabed: [[-7000, "#03060F"], [-4500, "#050B18"], [-2500, "#081224"], [-1000, "#0B1A31"], [-250, "#10244A"], [-60, "#132C52"], [-10, "#17345C"]],
  seabedShadow: "rgba(0, 2, 8, 0.55)", seabedLight: "rgba(120, 170, 230, 0.16)",
  road: "#22314B", roadCasing: "#0A1220", roadMajor: "#34486B", roadMajorCasing: "#0A1220", path: "#7489AC", building: "#1A263B",
  label: "#E9EFF8", labelMinor: "#9DADC6", halo: "rgba(6, 12, 24, 0.86)",
};

/** "Écran": the night map as a phosphor screen. Black sea, the land a deep green-black that rises to teal with the
 * mountains, lakes glowing blue, the relief lit in teal; the place names a cool white. */
const ECRAN: Palette = {
  land: "#030807",
  relief: [[-50, "#020605"], [0, "#03100D"], [300, "#041512"], [700, "#061D19"], [1200, "#082621"], [1700, "#0B312B"], [2200, "#103F37"], [2700, "#175246"], [3400, "#226B5D"]],
  reliefOpacity: 1,
  wood: "#04201A", woodOpacity: 0.7, grass: "#05130F", ice: "#C6FFF4", iceOpacity: 0.42, iceLine: "#5BFFD8", rock: "#0A1D1A", sand: "#191B14", wetland: "#051E19",
  parkFill: "rgba(91, 255, 138, 0.03)", parkLine: "rgba(91, 255, 138, 0.34)", parkLabel: "#7DFFA8",
  shadow: "#000302", highlight: "#31A08C", accent: "#000000", hsExaggeration: 0.6,
  contour: "rgba(60, 240, 200, 0.13)", contourMajor: "rgba(60, 240, 200, 0.28)", contourLabel: "#62CDB6",
  water: "#06384A", ocean: "#010304", waterEdge: "#2AD4FF", waterEdgeOpacity: 0.7, waterway: "#1C9CC4", waterLabel: "#86E6FF",
  // (the deep sea near black, the continental shelf lit in the blue of the island's south)
  seabed: [[-7000, "#010305"], [-4500, "#02070B"], [-2500, "#040D13"], [-1000, "#06161E"], [-250, "#092230"], [-60, "#0B2B37"], [-10, "#0E3541"]],
  seabedShadow: "rgba(0, 1, 2, 0.6)", seabedLight: "rgba(80, 200, 255, 0.14)",
  road: "#0D2824", roadCasing: "#010504", roadMajor: "#163F39", roadMajorCasing: "#010504", path: "#5DB5A3", building: "#0A1E1B",
  label: "#E6FFF9", labelMinor: "#8FC4BA", halo: "rgba(1, 5, 4, 0.88)",
};
export const SKY_ECRAN = { sky: "#010405", horizon: "#05302A", fog: "#031210" };

export const SKY_DAY = { sky: "#86b8ea", horizon: "#e7eef6", fog: "#edf1f5" };
export const SKY_NIGHT = { sky: "#040A17", horizon: "#1B3560", fog: "#0C1829" };
export function sky(s: { sky: string; horizon: string; fog: string }): SkySpecification {
  return {
    "sky-color": s.sky, "horizon-color": s.horizon, "fog-color": s.fog,
    "fog-ground-blend": 0.3, "horizon-fog-blend": 0.55, "sky-horizon-blend": 0.65,
    "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 6, 0.8, 9, 0],
  } as unknown as SkySpecification;
}

const z = (stops: [number, number][]) => ["interpolate", ["linear"], ["zoom"], ...stops.flat()] as unknown as number;
const name = ["coalesce", ["get", "name:latin"], ["get", "name"]];

/**
 * Shading colours: the palette's, or the light of the hour when the relief follows the real sun
 * (warm slopes and violet shadows when the sun is low, blue at dusk).
 */
export function shadeColors(dark: boolean, satellite: boolean, sunAltitude: number | null, da?: StyleOptions["da"]) {
  const p = dark ? (da === "ecran" ? ECRAN : DARK) : LIGHT;
  if (satellite) return { shadow: "rgba(0,0,0,0.6)", highlight: sunAltitude !== null && sunAltitude < 10 ? "rgba(255,214,160,0.22)" : "rgba(255,255,255,0.18)" };
  if (dark) {
    // the night map keeps its colours; only the light on the slopes changes with the hour
    if (sunAltitude === null || sunAltitude < -6) return { shadow: p.shadow, highlight: p.highlight };
    if (sunAltitude < 0) return { shadow: p.shadow, highlight: "#8E88C9" };
    if (sunAltitude < 10) return { shadow: p.shadow, highlight: "#E3A274" };
    return { shadow: p.shadow, highlight: "#A3BEE3" };
  }
  if (sunAltitude === null) return { shadow: p.shadow, highlight: p.highlight };
  if (sunAltitude < 0) return { shadow: "#2b3352", highlight: "#e4e9ff" };
  if (sunAltitude < 10) return { shadow: "#4d3f63", highlight: "#fff0d4" };
  return { shadow: p.shadow, highlight: p.highlight };
}

/** Where the light comes from: the real sun, kept a little above the horizon so slopes never vanish. */
export function sunLight(sun: { azimuth: number; altitude: number } | null | undefined) {
  return sun
    ? { anchor: "map" as const, direction: sun.azimuth, altitude: Math.max(18, Math.min(60, sun.altitude)) }
    : { anchor: "viewport" as const, direction: 315, altitude: 45 };
}

function hillshade(p: Palette, o: StyleOptions, satellite: boolean) {
  const light = sunLight(o.sun);
  const tint = shadeColors(o.dark, satellite, o.sun?.altitude ?? null, o.da);
  return {
    id: "hillshade", type: "hillshade", source: "dem-hs",
    paint: {
      "hillshade-method": "igor",
      "hillshade-illumination-anchor": light.anchor,
      "hillshade-illumination-direction": light.direction,
      "hillshade-illumination-altitude": light.altitude,
      "hillshade-exaggeration": satellite ? 0.32 : p.hsExaggeration,
      "hillshade-shadow-color": tint.shadow,
      "hillshade-highlight-color": tint.highlight,
      "hillshade-accent-color": p.accent,
    },
  };
}

function labelLayers(p: Palette, satellite: boolean) {
  const text = satellite ? "#ffffff" : p.label;
  const halo = satellite ? "rgba(0,0,0,0.65)" : p.halo;
  return [
    {
      id: "water-name", type: "symbol", source: "ofm", "source-layer": "water_name", minzoom: 8,
      filter: ["match", ["get", "class"], ["lake", "bay", "sea", "ocean", "strait", "lagoon", "reservoir"], true, false],
      layout: { "text-field": name, "text-font": FONT.italic, "text-size": z([[8, 11], [13, 14]]), "text-letter-spacing": 0.04, "text-max-width": 7, "symbol-sort-key": ["get", "rank"] },
      paint: { "text-color": satellite ? "#d8ecff" : p.waterLabel, "text-halo-color": halo, "text-halo-width": satellite ? 1.2 : 0.8 },
    },
    {
      id: "park-name", type: "symbol", source: "ofm", "source-layer": "park", minzoom: 8.5,
      filter: ["all", ["==", ["geometry-type"], "Point"], ["match", ["get", "class"], ["national_park", "nature_reserve", "protected_area"], true, false]],
      layout: { "text-field": name, "text-font": FONT.bold, "text-size": z([[8.5, 11], [12, 13]]), "text-max-width": 8, "text-letter-spacing": 0.02 },
      paint: { "text-color": satellite ? "#e4f5d6" : p.parkLabel, "text-halo-color": halo, "text-halo-width": 1.2, "text-opacity": 0.95 },
    },
    {
      id: "place-minor", type: "symbol", source: "ofm", "source-layer": "place", minzoom: 10.5,
      filter: ["match", ["get", "class"], ["hamlet", "locality", "isolated_dwelling", "suburb", "neighbourhood", "island"], true, false],
      layout: { "text-field": name, "text-font": FONT.regular, "text-size": z([[10.5, 11], [14, 13]]), "text-max-width": 8 },
      paint: { "text-color": satellite ? "#f1f3f5" : p.labelMinor, "text-halo-color": halo, "text-halo-width": 1.3 },
    },
    {
      id: "place-village", type: "symbol", source: "ofm", "source-layer": "place", minzoom: 8.5,
      filter: ["==", ["get", "class"], "village"],
      layout: { "text-field": name, "text-font": FONT.bold, "text-size": z([[8.5, 11.5], [13, 14]]), "text-max-width": 8 },
      paint: { "text-color": text, "text-halo-color": halo, "text-halo-width": 1.4 },
    },
    {
      id: "place-town", type: "symbol", source: "ofm", "source-layer": "place", minzoom: 6.5,
      filter: ["match", ["get", "class"], ["town", "city"], true, false],
      layout: { "text-field": name, "text-font": FONT.bold, "text-size": z([[6.5, 12], [10, 15], [13, 17]]), "text-max-width": 8, "symbol-sort-key": ["get", "rank"] },
      paint: { "text-color": text, "text-halo-color": halo, "text-halo-width": 1.6 },
    },
  ];
}

function exploreLayers(p: Palette, o: StyleOptions) {
  const L: unknown[] = [
    { id: "background", type: "background", paint: { "background-color": p.land } },
    ...(o.light ? [] : seabedLayers(p)),
    {
      id: "color-relief", type: "color-relief", source: "dem-hs",
      paint: { "color-relief-opacity": p.reliefOpacity, "color-relief-color": ["interpolate", ["linear"], ["elevation"], ...reliefStops(p, !o.light).flat()] },
    },
    { id: "landcover-grass", type: "fill", source: "ofm", "source-layer": "landcover", filter: ["match", ["get", "class"], ["grass", "farmland"], true, false], paint: { "fill-color": p.grass, "fill-opacity": 0.45 } },
    { id: "landcover-wood", type: "fill", source: "ofm", "source-layer": "landcover", filter: ["==", ["get", "class"], "wood"], paint: { "fill-color": p.wood, "fill-opacity": z([[6, p.woodOpacity * 0.8], [12, p.woodOpacity]]) } },
    { id: "landcover-wetland", type: "fill", source: "ofm", "source-layer": "landcover", filter: ["==", ["get", "class"], "wetland"], paint: { "fill-color": p.wetland, "fill-opacity": 0.6 } },
    { id: "landcover-sand", type: "fill", source: "ofm", "source-layer": "landcover", filter: ["==", ["get", "class"], "sand"], paint: { "fill-color": p.sand, "fill-opacity": 0.7 } },
    { id: "landcover-rock", type: "fill", source: "ofm", "source-layer": "landcover", filter: ["==", ["get", "class"], "rock"], paint: { "fill-color": p.rock, "fill-opacity": 0.55 } },
    { id: "landcover-ice", type: "fill", source: "ofm", "source-layer": "landcover", filter: ["==", ["get", "class"], "ice"], paint: { "fill-color": p.ice, "fill-opacity": p.iceOpacity } },
    { id: "park-fill", type: "fill", source: "ofm", "source-layer": "park", filter: ["match", ["get", "class"], ["national_park", "nature_reserve", "protected_area"], true, false], paint: { "fill-color": p.parkFill } },
    hillshade(p, o, false),
    { id: "ice-line", type: "line", source: "ofm", "source-layer": "landcover", minzoom: 9, filter: ["==", ["get", "class"], "ice"], paint: { "line-color": p.iceLine, "line-width": z([[9, 0.5], [14, 1.2]]) } },
    {
      id: "park-line", type: "line", source: "ofm", "source-layer": "park", minzoom: 7,
      filter: ["match", ["get", "class"], ["national_park"], true, false],
      paint: { "line-color": p.parkLine, "line-width": z([[7, 0.8], [12, 1.6]]), "line-dasharray": [3, 2] },
    },
  ];
  if (o.da === "ecran") L.push(...islandLayers(!!o.logo));
  if (o.contours !== false && !o.light) {
    L.push(
      { id: "contour", type: "line", source: "contours", "source-layer": "contours", minzoom: 11.5, filter: ["==", ["get", "level"], 0], paint: { "line-color": p.contour, "line-width": z([[11.5, 0.4], [14, 0.8]]), "line-opacity": z([[11.5, 0], [12.3, 1]]) } },
      { id: "contour-major", type: "line", source: "contours", "source-layer": "contours", minzoom: 10.5, filter: [">", ["get", "level"], 0], paint: { "line-color": p.contourMajor, "line-width": z([[10.5, 0.6], [14, 1.3]]), "line-opacity": z([[10.5, 0], [11.3, 1]]) } },
    );
  }
  L.push(
    {
      id: "water", type: "fill", source: "ofm", "source-layer": "water", filter: ["!=", ["get", "brunnel"], "tunnel"],
      paint: {
        "fill-color": ["match", ["get", "class"], "ocean", p.ocean, p.water],
        // (the sea floor shows through the ocean from afar; close up, where it would be blurred, the ocean's flat
        // colour comes back; lakes stay as they are)
        ...(o.light ? {} : { "fill-opacity": ["interpolate", ["linear"], ["zoom"], 8.5, ["match", ["get", "class"], "ocean", 0, 1], 10.8, ["match", ["get", "class"], "ocean", 0.9, 1]] }),
      },
    },
    {
      id: "water-edge", type: "line", source: "ofm", "source-layer": "water", minzoom: 6,
      filter: ["all", ["!=", ["get", "brunnel"], "tunnel"], ["match", ["get", "class"], ["lake", "river"], true, false]],
      paint: { "line-color": p.waterEdge, "line-width": z([[6, 0.4], [10, 0.9], [14, 1.6]]), "line-opacity": p.waterEdgeOpacity, "line-blur": 0.4 },
    },
    {
      id: "waterway", type: "line", source: "ofm", "source-layer": "waterway", minzoom: 8,
      filter: ["match", ["get", "class"], ["river", "stream", "canal"], true, false],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": p.waterway, "line-width": ["interpolate", ["linear"], ["zoom"], 8, ["match", ["get", "class"], "river", 0.9, 0.3], 14, ["match", ["get", "class"], "river", 3.5, 1.2]] },
    },
    { id: "building", type: "fill", source: "ofm", "source-layer": "building", minzoom: 14, paint: { "fill-color": p.building, "fill-opacity": 0.9 } },
    {
      id: "path", type: "line", source: "ofm", "source-layer": "transportation", minzoom: 12,
      filter: ["match", ["get", "class"], ["path", "track"], true, false],
      layout: { "line-cap": "round" },
      paint: { "line-color": p.path, "line-width": z([[12, 0.7], [16, 1.6]]), "line-dasharray": [2.5, 1.6], "line-opacity": 0.75 },
    },
    {
      id: "road-casing", type: "line", source: "ofm", "source-layer": "transportation", minzoom: 7,
      filter: ["match", ["get", "class"], ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"], true, false],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["match", ["get", "class"], ["motorway", "trunk", "primary"], p.roadMajorCasing, p.roadCasing],
        "line-width": ["interpolate", ["linear"], ["zoom"], 7, ["match", ["get", "class"], ["motorway", "trunk", "primary"], 1.6, 0], 12, ["match", ["get", "class"], ["motorway", "trunk", "primary"], 5, ["secondary", "tertiary"], 3.6, 2.2], 16, ["match", ["get", "class"], ["motorway", "trunk", "primary"], 14, ["secondary", "tertiary"], 10, 6]],
      },
    },
    {
      id: "road", type: "line", source: "ofm", "source-layer": "transportation", minzoom: 7,
      filter: ["match", ["get", "class"], ["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "service"], true, false],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["match", ["get", "class"], ["motorway", "trunk", "primary"], p.roadMajor, p.road],
        "line-width": ["interpolate", ["linear"], ["zoom"], 7, ["match", ["get", "class"], ["motorway", "trunk", "primary"], 0.8, 0], 12, ["match", ["get", "class"], ["motorway", "trunk", "primary"], 3.4, ["secondary", "tertiary"], 2.2, 1.1], 16, ["match", ["get", "class"], ["motorway", "trunk", "primary"], 11, ["secondary", "tertiary"], 8, 4.5]],
      },
    },
  );
  if (o.contours !== false && !o.light) {
    L.push({
      id: "contour-label", type: "symbol", source: "contours", "source-layer": "contours", minzoom: 12,
      filter: [">", ["get", "level"], 0],
      layout: { "symbol-placement": "line", "text-field": ["concat", ["number-format", ["get", "ele"], {}], " m"], "text-font": FONT.regular, "text-size": 10, "symbol-spacing": 320, "text-padding": 4 },
      paint: { "text-color": p.contourLabel, "text-halo-color": p.halo, "text-halo-width": 1.2 },
    });
  }
  L.push(...labelLayers(p, false));
  return L;
}

/**
 * "Écran": the South Island in phosphor lines, as in the logo, seen from afar (the presentation, the whole trail):
 * horizontal lines clipped to its coast, green in the north to turquoise to blue in the south (k, 0 to 1), and the
 * coast itself. They fade as the map comes closer, where the relief takes over. (scripts/brand/island-lines.py)
 */
/**
 * The sea floor (Terrain Tiles, which carry the ocean depths, from ETOPO and GEBCO): coloured by depth and lightly
 * shaded, under the land's own relief, so the ocean reads as on a globe (the shelves, the trenches, the Chatham Rise)
 * instead of a flat fill. Its land is never seen: the land relief above covers everything above sea level.
 */
const SEABED_TILES = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png";
function seabedLayers(p: Palette) {
  const deep = p.seabed[p.seabed.length - 1][1];
  return [
    {
      id: "seabed", type: "color-relief", source: "seabed",
      paint: { "color-relief-color": ["interpolate", ["linear"], ["elevation"], ...p.seabed.flat(), 0, deep, 1, p.land] },
    },
    {
      id: "seabed-shade", type: "hillshade", source: "seabed",
      paint: { "hillshade-exaggeration": 0.45, "hillshade-shadow-color": p.seabedShadow, "hillshade-highlight-color": p.seabedLight, "hillshade-accent-color": "rgba(0,0,0,0)", "hillshade-illumination-direction": 315 },
    },
  ];
}
/** the land's relief colours, see-through at sea level when the sea floor is drawn under them (the relief tiles out
 * at sea are flat, at 0 m: see sw.js) */
function reliefStops(p: Palette, seabed: boolean): [number, string][] {
  if (!seabed) return p.relief;
  const land = p.relief.filter(([e]) => e > 0);
  return [[0, "rgba(0,0,0,0)"], [1, p.relief.find(([e]) => e === 0)?.[1] ?? land[0][1]], ...land];
}

/** the island's lines: the logo's strength during the opening, a faint trace on the map; gone close up (where the
 * map turns and they would read as hatching) */
export const islandLineOpacity = (logo: boolean, satellite = false) =>
  z([[4, logo ? 0.62 : satellite ? 0 : 0.13], [5.8, logo ? 0.53 : satellite ? 0 : 0.09], [6.8, 0]]);
export const islandCoastOpacity = (logo: boolean, satellite = false) =>
  z([[4, logo ? 0.85 : satellite ? 0 : 0.5], [6.5, logo ? 0.7 : satellite ? 0 : 0.4], [8.3, 0]]);
/** on the aerial view, the opening puts the screen's black over the planet, then lifts it as the site opens */
export const logoVeilOpacity = (logo: boolean) => (logo ? 0.94 : 0);

function islandLayers(logo: boolean, satellite = false) {
  return [
    {
      id: "island-lines", type: "line", source: "island", maxzoom: 6.9, filter: ["has", "k"],
      paint: {
        "line-color": ["interpolate", ["linear"], ["get", "k"], 0, "#5BFF8A", 0.45, "#22EFC8", 1, "#2AA8FF"],
        "line-width": z([[4, 1.2], [5.5, 1.9], [7, 2.6]]), "line-opacity": islandLineOpacity(logo, satellite),
        "line-opacity-transition": { duration: 1200, delay: 0 },
      },
    },
    {
      id: "island-coast", type: "line", source: "island", maxzoom: 8.4, filter: ["has", "coast"],
      layout: { "line-join": "round" },
      paint: { "line-color": "#3CF5D2", "line-width": z([[4, 1.3], [7, 1.8]]), "line-opacity": islandCoastOpacity(logo, satellite), "line-opacity-transition": { duration: 1200, delay: 0 }, "line-blur": 0.4 },
    },
  ];
}

/**
 * The aerial view's water, darkened. From afar the planet's ocean is a deep blue; closer, the photos of the coast
 * show the sea as it was on the day (milky jade in the Sounds, pale turquoise off Canterbury), much lighter: a dark
 * veil over the sea and the lakes keeps the water deep as one zooms in: almost opaque where LINZ's photos start (its
 * open sea is very pale), lighter on the lakes (Tekapo stays turquoise), and lighter again up close, where the
 * photos show the water as it is and the drawn coast may differ from the photo's by a few metres.
 */
function waterTint(o: StyleOptions) {
  const color = o.da === "ecran" ? "#02202D" : o.dark ? "#061A33" : "#0E3550";
  const k = o.dark ? 1 : 0.7;
  const sea = (a: number) => ["match", ["get", "class"], "ocean", a * k, a * k * 0.6];
  return {
    id: "water-tint", type: "fill", source: "ofm", "source-layer": "water", minzoom: 5,
    filter: ["all", ["!=", ["get", "brunnel"], "tunnel"], ["match", ["get", "class"], ["ocean", "lake", "river", "bay", "sea", "strait", "lagoon", "reservoir"], true, false]],
    paint: {
      "fill-color": color,
      "fill-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0, 7, sea(0.5), 9, sea(0.72), 10, sea(0.86), 13, sea(0.86), 15, sea(0.6), 17, sea(0.45)],
      "fill-antialias": true,
    },
  };
}

/**
 * The opening's black over the aerial view, and the island's lines on it (screen look). They are in the style only
 * while the opening plays (map.ts adds and removes them, see setLogoLines): Safari (WebKit) draws nothing at all of
 * the 3D map while they are in it, even switched off (seen 16 Dec 2026).
 */
export function openingLayers(logo: boolean) {
  return [
    { id: "logo-veil", type: "background", paint: { "background-color": "#030607", "background-opacity": logoVeilOpacity(logo), "background-opacity-transition": { duration: 1600, delay: 0 } } },
    ...islandLayers(logo, true),
  ];
}

function satelliteLayers(o: StyleOptions) {
  return [
    { id: "background", type: "background", paint: { "background-color": o.da === "ecran" ? "#030607" : o.dark ? "#0C1526" : "#dfe7ec" } },
    // (with LINZ over it, Esri is only needed until LINZ's photos are there: it stops a little after they start)
    { id: "imagery", type: "raster", source: "imagery", ...(o.linzKey?.trim() ? { maxzoom: LINZ_FROM } : {}), paint: { "raster-fade-duration": 250, "raster-saturation": -0.06, "raster-contrast": 0.05, "raster-brightness-max": 0.97 } },
    ...(o.linzKey?.trim() ? [
      // under LINZ's photos, Esri's in coarser tiles (512 px: a quarter as many, the ones already loaded one level up):
      // something to see while LINZ's arrive, after a flight to a place, instead of black
      { id: "imagery-under", type: "raster", source: o.light ? "imagery" : "imagery-under", minzoom: LINZ_FROM, maxzoom: 15, paint: { "raster-fade-duration": 0, "raster-saturation": -0.06, "raster-contrast": 0.05, "raster-brightness-max": 0.97 } },
      { id: "imagery-linz", type: "raster", source: "imagery-linz", minzoom: LINZ_FROM, paint: { "raster-fade-duration": 250, "raster-saturation": -0.06, "raster-contrast": 0.05, "raster-brightness-max": 0.97 } },
    ] : []),
    waterTint(o),
    hillshade(LIGHT, o, true),
    // (screen look: the opening's black over the planet, and the island's lines on it, see logoVeilOpacity)
    ...(o.da === "ecran" && o.logo ? openingLayers(true) : []),
    ...labelLayers(o.dark ? DARK : LIGHT, true),
  ];
}

export function buildStyle(base: BaseStyle, opts: StyleOptions): StyleSpecification {
  if (OFFLINE_MAP) return offlineStyle(opts.land, opts.dark);
  const dem = demFor({ linzKey: DEM_FORCE === "mapterhorn" ? null : opts.linzKey, light: opts.light, fallback: opts.demFallback });
  const linz = opts.linzKey?.trim();
  const p = opts.dark ? (opts.da === "ecran" ? ECRAN : DARK) : LIGHT;
  // The aerial view: Esri's world imagery, the planet seen from afar; with a LINZ key, LINZ's own aerial photos of New
  // Zealand (sharper, more recent) over it from the regional views down, outside its cover the tiles are empty and
  // Esri's show through
  const imagery = { tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`], maxzoom: 18, attribution: ESRI_ATTR };
  const imageryLinz = linz ? { tiles: [`https://basemaps.linz.govt.nz/v1/tiles/aerial/WebMercatorQuad/{z}/{x}/{y}.webp?api=${linz}`], minzoom: LINZ_FROM, maxzoom: 19, attribution: LINZ_ATTR } : null;
  // The relief is drawn as 512 px tiles. Mapterhorn's are 512 px; Terrain Tiles' and LINZ's are 256 px, taken as 512
  // all the same: MapLibre then asks one zoom level lower, about four times fewer tiles for a view, a little softer.
  const demSource = { type: "raster-dem", tiles: [dem.tiles], tileSize: 512, maxzoom: dem.maxzoom, encoding: dem.encoding };
  return {
    version: 8,
    projection: { type: "globe" },
    glyphs: GLYPHS,
    // every source carries its credits written here, never the ones a tile server sends: MapLibre 5 puts credits in
    // the page as HTML through a sanitizer that can be fooled (CVE-2026-85061, fixed in MapLibre 6.4.1), so only
    // these fixed words may reach it
    sources: {
      ofm: { type: "vector", url: OFM, attribution: `${OSM_ATTR} · ${TA_ATTR}` },
      dem: { ...demSource, attribution: dem.attribution },
      "dem-hs": demSource,
      contours: { type: "vector", tiles: [dem.contours], maxzoom: 15 },
      // (the light map takes the aerial tiles as 512 px: four times fewer of them, a little softer)
      ...(base === "satellite" ? { imagery: { type: "raster", tileSize: opts.light ? 512 : 256, ...imagery } } : {}),
      ...(base === "satellite" && imageryLinz ? { "imagery-linz": { type: "raster", tileSize: opts.light ? 512 : 256, ...imageryLinz } } : {}),
      ...(base === "satellite" && imageryLinz && !opts.light ? { "imagery-under": { type: "raster", tileSize: 512, ...imagery } } : {}),
      // (the sea floor, on the map but not the aerial view, nor the light map)
      ...(base === "explore" && !opts.light ? { seabed: { type: "raster-dem", tiles: [SEABED_TILES], tileSize: 256, maxzoom: 8, encoding: "terrarium", attribution: "Terrain Tiles" } } : {}),
      // (only the screen look draws the island in lines: only it fetches them)
      ...(opts.da === "ecran" ? { island: { type: "geojson", data: new URL(`${import.meta.env.BASE_URL}data/island-lines.json`, location.href).href } } : {}),
    },
    layers: base === "satellite" ? satelliteLayers(opts) : exploreLayers(p, opts),
    // (no 3D relief from the start: the map switches it on when it is tilted and close enough, see map.ts)
    sky: sky(opts.sky ?? (opts.dark ? (opts.da === "ecran" ? SKY_ECRAN : SKY_NIGHT) : SKY_DAY)),
  } as unknown as StyleSpecification;
}

/** Vector-only style used in development when tile servers are unreachable. */
function offlineStyle(land: GeoJSON.Feature | undefined, dark: boolean): StyleSpecification {
  return {
    version: 8,
    projection: { type: "globe" },
    glyphs: "https://raw.githubusercontent.com/protomaps/basemaps-assets/main/fonts/{fontstack}/{range}.pbf",
    sources: { land: { type: "geojson", data: land ?? { type: "FeatureCollection", features: [] } } },
    layers: [
      { id: "background", type: "background", paint: { "background-color": dark ? "#060D19" : "#a8d0ee" } },
      { id: "land", type: "fill", source: "land", paint: { "fill-color": dark ? "#0F1B2E" : "#eef1e7" } },
      { id: "land-edge", type: "line", source: "land", paint: { "line-color": dark ? "#5CD6E6" : "#ffffff", "line-width": 1, "line-opacity": dark ? 0.35 : 0.8 } },
    ],
    sky: sky(dark ? SKY_NIGHT : SKY_DAY),
  } as unknown as StyleSpecification;
}

export const OFFLINE_FONT = { regular: ["Noto Sans Regular"], bold: ["Noto Sans Medium"], italic: ["Noto Sans Italic"] };
