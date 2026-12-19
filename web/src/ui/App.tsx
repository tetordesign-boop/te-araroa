import { computed, effect, signal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";
import { OFFLINE_MAP } from "../config";
import { lang, t } from "../i18n";
import {
  afterDay, dayByNumber, days, fixes, latestDay, latestPosition, liveState, media, mediaPositions, phase,
  progressKm, route, settings, status, walked, offline,
} from "../lib/data";
import { relTime } from "../lib/format";
import type { LngLat } from "../lib/geo";
import { mapPois, placeById, places, poiGroups, searchPlaces } from "../lib/places";
import { play } from "../lib/sound";
import { loadMap } from "../map/load";
import type { LiveData, MapData, TrailMap } from "../map/map";
import { DayView } from "./DayView";
import { ExploreView, openSearch } from "./Explore";
import { endEyeView, startEyeView } from "./eye";
import { Home } from "./Home";
import { dayKm } from "./Home";
import { Close, Compass, Expand, Eye, Locate, MapIcon, Orbit, Replay, Search, Shrink } from "./icons";
import { MapFallback } from "./MapFallback";
import { goLight, mapLoad, MapModes, mapPrefs, modesClosedAt, modesOpen } from "./MapModes";
import { firstTilesMedian, mark, tiles } from "../lib/perf";
import { da } from "../lib/da";
import { About, Journal, Stats } from "./Pages";
import { Pack } from "./Pack";
import { QuestionsPage } from "./Questions";
import { SponsorsPage } from "./Sponsors";
import { PlaceView, placeName } from "./Place";
import { startReplay } from "./replayControl";
import { Sheet } from "./Sheet";
import { Intro } from "./Intro";
import { LiquidNav } from "./LiquidNav";
import { NotifyPrompt } from "./Notify";
import { lazy, whenIdle } from "./lazy";
import {
  arrival, arrivalDue, cameraShow, detent, FLYOVER_RE, go, goBack, introBrief, introOpen, isDesktop, mapApi, mapBearing, mapFailed, replayState, searchQuery, toastMsg,
  trailMode, tunnelOpen, view,
} from "./state";
import { startTrailMode, TrailMode } from "./TrailMode";
import { SponsorPins } from "./SponsorPins";

/** the photo voyage, with its own code: fetched once the page has settled, if there are photos to fly through */
const PhotoTunnel = lazy(() => import("./PhotoTunnel").then((m) => m.PhotoTunnel));
whenIdle(() => { if (media.peek().length >= 3) PhotoTunnel.preload(); });

const mapData = computed<MapData>(() => {
  const byId = new Map(days.value.map((d) => [d.id, d]));
  const photos = media.value
    .filter((m) => mediaPositions.value.has(m.id) && byId.has(m.day_id))
    .map((m) => ({ m, c: mediaPositions.value.get(m.id)!, day: byId.get(m.day_id)! }));
  const lp = latestPosition.value;
  const ld = latestDay.value;
  let recent: LngLat[] = [];
  if (lp && ld) {
    const after = fixes.value.filter((p) => afterDay(p, ld));
    if (after.length) {
      const start: LngLat | null = ld.end_lng !== null && ld.end_lat !== null ? [ld.end_lng, ld.end_lat] : null;
      recent = [...(start ? [start] : []), ...after.map((p) => [p.lng, p.lat] as LngLat)];
    }
  }
  return {
    route: route.value,
    days: days.value,
    walked: walked.value,
    photos,
    recent,
  };
});

const liveData = computed<LiveData | null>(() => {
  const lp = latestPosition.value;
  if (!lp) return null;
  return {
    c: [lp.lng, lp.lat], stale: liveState.value === "stale", name: t("me"),
    // (what VoiceOver says for his point on the map: the name written on it first, then the news)
    label: `${t("me")}, ${lc1(t(liveState.value === "live" ? "live" : "lastKnown"))}, ${relTime(lp.recorded_at, lang.value)}`,
  };
});

/** each kind of place answers a touch in its own voice: huts low, summits high */
const POP_PITCH: Record<string, number> = { hut: 0.85, camp: 0.95, gap: 0.8, fall: 1.1, view: 1.15, pass: 1.25, peak: 1.4 };

/** "En direct" → "en direct", for a label that goes after a name */
const lc1 = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** whether the map is tilted, for the 2D / 3D button */
const map3d = signal(false);

function focusTarget(): LngLat | null {
  const lp = latestPosition.value;
  if (lp) return [lp.lng, lp.lat];
  const ld = latestDay.value;
  if (ld?.end_lng != null && ld.end_lat != null) return [ld.end_lng, ld.end_lat];
  if (ld?.end_km != null) return route.value.pointAt(ld.end_km);
  return null;
}

/** Whether this visit opens on the plain map (not a link to a day, a place or the flyover): then the trail draws itself in. */
function arrivesPlain() {
  const h = location.hash;
  return !FLYOVER_RE.test(h) && !/^#\/?(jour|day|lieu|place)\//.test(h);
}
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/** Where the island sits during the presentation: above the words on a phone, beside them on a computer. */
function introPadding() {
  const w = window.innerWidth, h = window.innerHeight;
  const short = h < 520; // a phone held sideways: every pixel of height counts (but the language button stays clear)
  // on a phone, above the words: on a small one they climb higher than half the screen, and Bluff must stay clear
  const words = document.querySelector(".intro__body")?.getBoundingClientRect().top ?? h;
  return isDesktop.peek()
    // (the logo alone, centred on the left: the island steps a little further right, clear of the name)
    ? { top: short ? 54 : 70, bottom: short ? 18 : 70, left: Math.round(w * (introBrief.peek() ? 0.57 : 0.52)), right: 60 }
    : introBrief.peek()
      // the logo alone: the island large, the name centred under it, as in the logo
      // (more room on the left: the trail runs east of the island's middle, and the whole island should show)
      ? { top: Math.round(h * 0.09), bottom: Math.round(h * 0.37), left: Math.round(w * 0.2), right: 20 }
      : { top: 64, bottom: Math.round(Math.max(h * 0.47, h - words + 6)), left: 18, right: 64 }; // (room on the right for the names)
}

/** After the sheet has moved (it changes the map's padding): camera flights start from the new framing. */
const afterLayout = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn));

function Brand({ inPanel }: { inPanel?: boolean }) {
  const l = lang.value;
  const s = settings.value;
  const tag = (l === "en" ? s?.site_tagline_en : s?.site_tagline_fr) || t("whereNow");
  return (
    <button class={`brand${inPanel ? " brand--panel" : " glass"}`} type="button" onClick={() => go({ name: "about" })}>
      <span class="brand__text">
        <span class="brand__title" translate={false}>{s?.site_title || "Te Araroa"}<span class="brand__dot" aria-hidden="true" /></span>{" "}
        <span class="brand__tag">{tag}</span>
      </span>
      {/* (VoiceOver and voice control use the words written on the button, then where it leads) */}
      <span class="sr-only">{`, ${t("about")}`}</span>
    </button>
  );
}

function Skeleton() {
  return (
    <div class="skel" aria-busy="true" aria-label={t("loading")}>
      <span class="w1" /><span class="w2" /><span class="w3" /><span class="w1" />
    </div>
  );
}

/** The map's own buttons: map modes, 2D / 3D, back to Ewan, and the compass once the map is turned. */
function Controls() {
  const open = modesOpen.value;
  const is3d = map3d.value;
  const b = mapBearing.value;
  const turned = Math.abs(((b + 540) % 360) - 180) > 3; // the map is turned more than 3° off north
  const mapOnly = detent.value === "map";
  return (
    <nav class="controls" aria-label={t("mapModes")}>
      <div class="controls__group glass" inert={!!trailMode.value || introOpen.value || tunnelOpen.value}>
        <button type="button" data-modes-toggle onClick={() => (modesOpen.value = !open)} aria-expanded={open} aria-label={t("mapModes")} title={t("mapModes")} class={open ? "is-on" : ""}>
          <MapIcon />
        </button>
        {/* (the light map stays flat: no 3D button) */}
        {!mapLoad.value.light && (
          <button type="button" onClick={() => mapApi.value?.toggle3d()} aria-label={is3d ? `2D, ${lc1(t("view2d"))}` : t("view3d")} title={is3d ? t("view2d") : t("view3d")}>
            <span class="num">{is3d ? "2D" : "3D"}</span>
          </button>
        )}
        <button type="button" onClick={() => { const c = focusTarget(); if (c) mapApi.value?.flyTo(c, 12.5); else mapApi.value?.overview(route.value); }} aria-label={t("recenter")} title={t("recenter")}>
          <Locate class={liveState.value === "live" ? "is-on" : ""} />
        </button>
        {/* on a phone: the map almost whole (the sheet down to its grip), and back */}
        {!isDesktop.value && (
          <button type="button" class={mapOnly ? "is-on" : ""} aria-pressed={mapOnly}
            onClick={() => { detent.value = mapOnly ? "peek" : "map"; play("snap"); }}
            aria-label={mapOnly ? t("showPanel") : t("mapOnly")} title={mapOnly ? t("showPanel") : t("mapOnly")}>
            {mapOnly ? <Shrink /> : <Expand />}
          </button>
        )}
      </div>
      {turned && (
        <button type="button" class="compass glass" aria-label={t("compass")} title={t("compass")}
          onClick={() => mapApi.value?.map.easeTo({ bearing: 0, duration: 600 })}>
          <Compass style={{ transform: `rotate(${-b}deg)` }} />
        </button>
      )}
    </nav>
  );
}

/** What the camera is doing on its own, with a way out. */
function ShowPill() {
  const s = cameraShow.value;
  const l = lang.value;
  if (!s) return null;
  if (s.kind === "eye") {
    return (
      <div class="show-pill show-pill--eye glass" role="status">
        <Eye />
        <span class="show-pill__text"><strong>{t("eyeTitle")}</strong><small>{t("eyeSub")}</small></span>
        <button class="iconbtn" type="button" data-sfx="close" aria-label={t("close")} onClick={endEyeView}><Close /></button>
      </div>
    );
  }
  const p = s.id ? placeById.value.get(s.id) : null;
  return (
    <div class="show-pill glass" role="status">
      <Orbit />
      <span class="show-pill__text"><strong>{t("orbitTitle")}</strong>{p && <small>{placeName(p, l)}</small>}</span>
      <button class="iconbtn" type="button" data-sfx="close" aria-label={t("stopOrbit")} onClick={() => { mapApi.value?.stopShow(); cameraShow.value = null; }}><Close /></button>
    </div>
  );
}

/** The day on screen, if it can be flown over in 3D. */
const replayable = computed(() => {
  const v = view.value;
  if (v.name !== "day") return null;
  const d = dayByNumber.value.get(v.n);
  if (!d || d.kind === "rest" || d.start_km === null || d.end_km === null || Math.abs(d.end_km - d.start_km) < 0.3) return null;
  const km = dayKm(d);
  return km !== null && km > 0.3 ? d : null;
});

const viewKey = (v: ReturnType<typeof view.peek>) => (v.name === "day" ? `day-${v.n}` : v.name === "place" ? `place-${v.id}` : v.name);

// The pieces of the page that change often (the sheet's height, a replay's progress, a message, the map modes card)
// each read their own state, so that changing it redraws them alone, not the whole page and the view in the sheet.
function ModesCard() {
  return modesOpen.value ? <MapModes /> : null;
}
function ReplayFab() {
  const r = replayable.value;
  if (!r || replayState.value || cameraShow.value || (!isDesktop.value && detent.value === "full")) return null;
  return (
    <button class="replay-fab glass" type="button" data-sfx="whoosh" onClick={() => startReplay(r)}>
      <Replay />{t("replay3d")}
    </button>
  );
}
function ReplayHud() {
  const s = replayState.value;
  if (!s) return null;
  return (
    <div class="replay-hud glass" role="status">
      <span class="replay-hud__title">{t("day", { n: s.n })}</span>
      <span class="replay-hud__bar"><span style={{ width: `${Math.round(s.progress * 100)}%` }} /></span>
      <button class="iconbtn" type="button" data-sfx="close" aria-label={t("stopReplay")} onClick={() => replayState.value?.stop()}><Close /></button>
    </div>
  );
}
function Pill() {
  return replayState.value ? null : <ShowPill />;
}
function Toast() {
  const m = toastMsg.value;
  return <div class={`toast glass${m ? " is-on" : ""}`} role="status" aria-live="polite">{m}</div>;
}

export function App() {
  const mapEl = useRef<HTMLDivElement>(null);

  // ---- map lifecycle
  useEffect(() => {
    let tm: TrailMap | null = null;
    let disposeData: (() => void) | undefined;
    let gone = false;
    let lostTimer = 0, remade = 0;
    const make = async (camera?: { center: [number, number]; zoom: number; bearing: number; padding: { top: number; right: number; bottom: number; left: number } }) => {
      const land = OFFLINE_MAP ? ((await import("../dev/nz-land.json")).default as unknown as GeoJSON.Feature) : undefined;
      const prefs = mapPrefs.peek();
      try {
      const { TrailMap } = await loadMap();
      mark("map-code");
      // the page is painted before the map is made (its first frame can hold the phone a moment): on a return visit
      // the map's code is already on the phone and would otherwise come first
      await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
      if (gone) return;
      tm = new TrailMap(mapEl.current!, {
        onDay: (n) => { play("open"); go({ name: "day", n }); },
        onPhoto: (n, id) => go({ name: "day", n, photo: id }),
        onLive: () => { go({ name: "home" }); detent.value = "half"; },
        onPlace: (id) => { play("pop", POP_PITCH[placeById.peek().get(id)?.t ?? ""] ?? 1); go({ name: "place", id }); },
        onStation: (i) => { play("pop", 0.8); go({ name: "place", id: `s${i}` }); },
        onLanded: () => play("ping"),
        // moving the map leaves the sheet where it is (as in Apple Maps): only the map modes card closes
        onInteract: () => { modesOpen.value = false; },
        onUserInput: () => replayState.peek()?.stop(true),
        // a tap on nothing closes the place card, like tapping beside a pin in Maps
        onEmptyTap: () => {
          if (modesOpen.peek() || performance.now() - modesClosedAt < 500) { modesOpen.value = false; return; } // that tap closed the map modes
          if (view.peek().name === "place") goBack();
        },
      }, land, {
        da: da.peek(), base: prefs.base, contours: prefs.contours, sun: prefs.sun, groups: poiGroups.peek(), linzKey: settings.peek()?.linz_api_key ?? null,
        light: mapLoad.peek().light, relief3d: prefs.relief3d,
        // a map made again (the phone dropped the first one) opens where the first one was, with no arrival
        arrival: camera ? false : arrivesPlain(), camera,
      });
      } catch (e) {
        // no WebGL 2 (an older iPad, say): the trail is drawn plainly, and the buttons that need the map go away
        console.warn("map unavailable", e);
        mapFailed.value = true;
        document.documentElement.classList.add("no-map");
        return;
      }
      mapApi.value = tm;
      if (import.meta.env.DEV) {
        // for the screenshot scripts: the map, and the few switches a visitor would flip
        Object.assign(window, { __tm: tm, __ui: { detent, go, startTrailMode, startEyeView, modesOpen, arrival, introOpen }, __maplibre: (await import("maplibre-gl")).default });
      }
      const m = tm.map;
      let raf = 0;
      m.on("rotate", () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; mapBearing.value = m.getBearing(); }); });
      m.on("pitchend", () => (map3d.value = m.getPitch() > 5));
      m.on("moveend", () => (map3d.value = m.getPitch() > 5));
      const d1 = effect(() => tm!.setData(mapData.value));
      const d2 = effect(() => tm!.setLive(liveData.value));
      const d3 = effect(() => tm!.setPois(mapPois.value));
      const d4 = effect(() => tm!.setPoiGroups(poiGroups.value));
      const d5 = effect(() => {
        const p = mapPrefs.value;
        tm!.setBase(p.base);
        tm!.setContours(p.contours);
        tm!.setRelief3d(p.relief3d);
        tm!.setLight(mapLoad.value.light);
        if (tm!.sunLightOn !== p.sun) tm!.setSunLight(p.sun);
      });
      const d6 = effect(() => tm!.setDa(da.value));
      disposeData = () => { d1(); d2(); d3(); d4(); d5(); d6(); };
      // The phone can take the map's drawing surface back (iOS does when a page uses too much memory): the map goes
      // blank. If it doesn't come back by itself within moments, the map is made again, light, where it was.
      m.on("webglcontextlost", () => { clearTimeout(lostTimer); lostTimer = window.setTimeout(remake, 2500); });
      m.on("webglcontextrestored", () => clearTimeout(lostTimer));
      if (!camera) watchSlow();
    };
    const remake = () => {
      if (gone || !tm || remade >= 2) return;
      remade++;
      const m = tm.map;
      const camera = { center: m.getCenter().toArray() as [number, number], zoom: m.getZoom(), bearing: m.getBearing(), padding: { ...tm.viewPadding } };
      disposeData?.();
      disposeData = undefined;
      try { tm.destroy(); } catch (_) { /* already broken */ }
      tm = null;
      mapApi.value = null;
      goLight("crash");
      void make(camera);
    };
    /**
     * Auto: the first tiles timed. Too slow for the full map (a middle value over 4 s, or almost nothing after 15 s
     * while online): it turns light, which asks for far fewer tiles.
     */
    const watchSlow = () => {
      const t0 = performance.now();
      const iv = window.setInterval(() => {
        if (gone || mapLoad.peek().light || mapPrefs.peek().quality !== "auto") { clearInterval(iv); return; }
        const med = firstTilesMedian(["ofm", "dem-hs"], 8);
        const since = performance.now() - t0;
        const stuck = since > 15_000 && (tiles.ofm?.ok ?? 0) < 2 && navigator.onLine;
        if (med > 4000 || stuck) { clearInterval(iv); goLight("slow"); }
        else if ((med > 0 && since > 8000) || since > 40_000) clearInterval(iv); // decided: the full map is fine
      }, 1000);
    };
    void make();
    return () => { gone = true; clearTimeout(lostTimer); disposeData?.(); tm?.destroy(); mapApi.value = null; };
  }, []);

  // LINZ imagery when a key is configured
  useEffect(() => effect(() => { mapApi.value?.setLinzKey(settings.value?.linz_api_key ?? null); }), []);

  // ---- the presentation (first visit): the map sways over the island until the visitor goes in
  useEffect(() => effect(() => {
    const tm = mapApi.value;
    if (!tm || !introOpen.value) return;
    let stop: (() => void) | null = null, alive = true;
    tm.holdArrival(true); // Ewan and his trail wait behind the presentation, however long it stays
    tm.whenReady().then(() => { if (alive) stop = tm.introLoop(route.peek(), introPadding()); });
    return () => {
      alive = false;
      stop?.();
      tm.holdArrival(false);
      tm.unclaimCamera(); // the dive to Ewan that follows is what they asked for by going in
    };
  }), []);

  // ---- arrival (after the presentation, when there is one)
  useEffect(() => effect(() => {
    const tm = mapApi.value;
    if (!tm || status.value !== "ready" || introOpen.value || !arrivalDue.value) return;
    arrivalDue.value = false;
    const fly = FLYOVER_RE.exec(location.hash);
    if (fly) {
      // a flyover link: straight into it, from its km (or from where Ewan is)
      tm.skipArrival();
      const km = fly[1] !== undefined ? parseFloat(fly[1]) : phase.peek() === "before" ? 0 : progressKm.peek();
      tm.whenReady().then(() => startTrailMode(km));
      return;
    }
    const v = view.peek();
    if (v.name === "day" || v.name === "place") { tm.skipArrival(); return; } // the view effect frames it
    const target = focusTarget();
    // The one orchestrated moment: over the whole island, the trail he walked lights up from Ship Cove while his
    // kilometres count up on the same clock; he lands with a ping and the camera dives to him. It starts once the
    // map is on screen (or 1.5 s after the data at the latest, so a slow map never holds the page back).
    const D = 2200;
    const counting = !window.matchMedia("(prefers-reduced-motion: reduce)").matches && progressKm.peek() > 0.5;
    if (counting) arrival.value = 0;
    let started = false;
    const begin = () => {
      if (started) return;
      started = true;
      const t0 = performance.now();
      const root = document.documentElement;
      root.classList.add("is-arriving");
      void tm.drawIn(t0, D).then(() => window.setTimeout(() => root.classList.remove("is-arriving"), 2000));
      if (counting) {
        const tick = (now: number) => {
          const k = Math.min(1, (now - t0) / D);
          arrival.value = k < 1 ? easeInOut(k) : null;
          if (k < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }
      tm.whenReady().then(() => window.setTimeout(() => tm.intro(target, route.peek()), Math.max(0, t0 + 1500 - performance.now())));
    };
    tm.whenReady().then(begin);
    window.setTimeout(begin, 1500);
  }), []);

  // ---- react to navigation: select and frame what the view is about (once per view, not on every data refresh)
  useEffect(() => {
    let framed = "";
    return effect(() => {
      const tm = mapApi.value;
      const v = view.value;
      if (!tm) return;
      const key = viewKey(v);
      // a new view ends the camera show of the old one
      const show = cameraShow.peek();
      if (show && key !== framed && !(show.kind === "orbit" && v.name === "place" && show.id === v.id) && !(show.kind === "eye" && v.name === "home")) {
        show.stop();
        tm.stopShow();
        cameraShow.value = null;
      }
      if (v.name === "day") {
        tm.selectAt(null);
        const d = dayByNumber.value.get(v.n);
        if (!d) return;
        tm.select(d);
        if (framed !== key) { framed = key; afterLayout(() => tm.whenReady().then(() => tm.flyToDay(d, route.peek()))); }
        return;
      }
      tm.select(null);
      if (v.name === "place") {
        const p = placeById.value.get(v.id);
        if (!p) return; // the places are still loading: this runs again once they are here
        tm.selectAt(p.c);
        if (framed !== key) { framed = key; afterLayout(() => tm.whenReady().then(() => tm.flyToPlace(p.c, route.peek(), p.km, p.t))); }
        return;
      }
      tm.selectAt(null);
      framed = key;
    });
  }, []);

  // ---- searching shows the matching places on the map, and frames them
  useEffect(() => {
    let timer: number | undefined;
    let lastFit = "";
    const dispose = effect(() => {
      const tm = mapApi.value;
      const v = view.value;
      const q = searchQuery.value.trim();
      clearTimeout(timer); // a framing still waiting belongs to an older search (or to a view left since)
      if (!tm) return;
      if (v.name !== "explore" || !q) { tm.setPoiFilter(null); lastFit = ""; return; }
      const res = searchPlaces(q, places.value);
      tm.setPoiFilter(res.filter((p) => p.t !== "town").map((p) => p.id));
      if (!res.length || lastFit === q) return;
      timer = window.setTimeout(() => { lastFit = q; tm.fitPlaces(res.slice(0, 30).map((p) => p.c)); }, 650);
    });
    return () => { clearTimeout(timer); dispose(); };
  }, []);

  // Keyboard and screen-reader users: when the control they used disappears with the old view,
  // put focus on the new view's heading instead of dropping it on the page.
  useEffect(() => {
    let first = true;
    return effect(() => {
      viewKey(view.value);
      if (first) { first = false; return; }
      requestAnimationFrame(() => requestAnimationFrame(() => {
        const a = document.activeElement;
        if (a && a !== document.body) return;
        document.querySelector<HTMLElement>(".sheet [data-autofocus]")?.focus({ preventScroll: true });
      }));
    });
  }, []);

  // keep the sheet scrolled to top when the view changes
  useEffect(() => effect(() => {
    viewKey(view.value);
    const body = document.querySelector(".sheet__body");
    if (body) body.scrollTop = 0;
  }), []);

  const v = view.value;

  return (
    <>
      <div class="map" ref={mapEl} />
      {mapFailed.value && <MapFallback />}

      <header class="topbar" inert={!!trailMode.value || introOpen.value || tunnelOpen.value}>
        <Brand />
        <button class="topbtn glass" type="button" onClick={openSearch} aria-label={t("searchLabel")} title={t("searchLabel")}><Search /></button>
      </header>

      <Controls />
      <ModesCard />

      <Sheet label={t("whereNow")} inert={!!trailMode.value || introOpen.value || tunnelOpen.value}>
        {isDesktop.value && <Brand inPanel />}
        {status.value === "error" && !days.value.length ? (
          <div>
            <p class="empty">{t("loadError")}</p>
            <button class="btn" type="button" style={{ marginTop: "14px" }} onClick={() => location.reload()}>{t("retry")}</button>
          </div>
        ) : status.value === "loading" && !days.value.length && !settings.value && v.name !== "place" && v.name !== "explore" ? <Skeleton /> : (
          <div class="view" key={v.name === "place" ? "place" : v.name}>
            {v.name === "day" ? <DayView n={v.n} photo={v.photo} />
              : v.name === "place" ? <PlaceView id={v.id} />
              : v.name === "explore" ? <ExploreView />
              : v.name === "journal" ? <Journal />
              : v.name === "stats" ? <Stats />
              : v.name === "about" ? <About />
              : v.name === "pack" ? <Pack />
              : v.name === "questions" ? <QuestionsPage />
              : v.name === "sponsors" ? <SponsorsPage paid={v.paid} />
              : <Home />}
          </div>
        )}
        {offline.value && <p class="fine" style={{ marginTop: "18px" }}>{t("offline")}</p>}
      </Sheet>

      <LiquidNav inert={!!trailMode.value || introOpen.value || tunnelOpen.value} />
      <NotifyPrompt />

      <ReplayFab />
      <ReplayHud />
      <Pill />
      {trailMode.value && <TrailMode />}
      <SponsorPins />

      <Toast />
      {tunnelOpen.value && !introOpen.value && <PhotoTunnel />}
      {introOpen.value && <Intro />}
    </>
  );
}
