// The diagnostic panel (the site opened with ?diag): how the page and the map loaded on this very phone, in words,
// with a button to copy it all and send it. Nothing is sent by itself.
import { render } from "preact";
import { useEffect, useState } from "preact/hooks";
import { mapLog, marks, median, stalls, tiles } from "../lib/perf";
import { mapLoad, mapPrefs } from "./MapModes";
import { mapApi } from "./state";

const SOURCE: Record<string, string> = {
  ofm: "plan", "dem-hs": "ombrage du relief", dem: "relief 3D", contours: "courbes de niveau", imagery: "photo aérienne", "imagery-linz": "photo aérienne LINZ", "imagery-under": "photo aérienne (en dessous)",
};
const STEP: Record<string, string> = {
  boot: "page lancée", "data-cached": "journal (copie du téléphone)", data: "journal à jour", "map-code": "code de la carte",
  "map-made": "carte créée", "map-style": "style", "map-load": "carte chargée", "map-idle": "tout affiché",
};
const WHY: Record<string, string> = { chosen: "choisi", fine: "réseau correct", slow: "réseau lent", save: "économie de données", crash: "la carte avait planté" };

const sec = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const pct = (a: number[], p: number) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };

function report(storage: string): string {
  const L: string[] = [];
  L.push(`Te Araroa · diagnostic du ${new Date().toLocaleString("fr-FR")}`);
  const main = document.querySelector<HTMLScriptElement>('script[type="module"][src*="assets/"]');
  L.push(`Version : ${main?.src.split("/").pop() ?? "développement"}`);
  L.push(`Appareil : ${navigator.userAgent.replace(/^Mozilla\/5\.0 /, "").slice(0, 140)}`);
  L.push(`Écran : ${innerWidth} × ${innerHeight} à ${devicePixelRatio}x`);
  const c = (navigator as Navigator & { connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean } }).connection;
  L.push(`Réseau : ${navigator.onLine ? "en ligne" : "hors ligne"}${c ? ` · ${c.effectiveType ?? "?"} · ${c.downlink ?? "?"} Mb/s · ${c.rtt ?? "?"} ms${c.saveData ? " · économie de données" : ""}` : " (Safari ne dit pas de quel réseau)"}`);
  L.push(`Service worker : ${navigator.serviceWorker?.controller ? "actif" : "pas encore"} · stockage ${storage}`);
  L.push(`Étapes : ${marks().map((m) => `${STEP[m.name] ?? m.name} ${sec(m.at)}`).join(" · ") || "aucune"}`);
  L.push(`Page figée : ${stalls.count} fois, la plus longue ${Math.round(stalls.longest)} ms, ${sec(stalls.total)} en tout (première minute)`);
  const tm = mapApi.value, m = tm?.map;
  const load = mapLoad.value;
  L.push(`Carte : ${m ? `zoom ${m.getZoom().toFixed(1)}, inclinée de ${Math.round(m.getPitch())}°, relief 3D ${m.getTerrain() ? "levé" : "à plat"}` : "pas encore là"}`);
  L.push(`Réglage : ${mapPrefs.value.quality} → carte ${load.light ? "légère" : "complète"} (${WHY[load.why] ?? load.why}) · relief de ${tm?.demProvider ?? "?"}`);
  for (const [id, s] of Object.entries(tiles)) {
    L.push(`Tuiles ${SOURCE[id] ?? id} : ${s.asked} demandées, ${s.ok} reçues, ${s.failed} ratées · moitié en moins de ${median(s.ms)} ms · 90 % en moins de ${pct(s.ms, 0.9)} ms · la plus lente ${pct(s.ms, 1)} ms`);
  }
  L.push(`Surface de dessin perdue : ${mapLog.lost} fois (revenue ${mapLog.restored}) · carte créée ${mapLog.made} fois`);
  if (mapLog.errors.length) L.push(`Erreurs : ${[...new Set(mapLog.errors)].slice(-6).join(" | ")}`);
  // what the page fetched itself (the map's tiles come through its workers: counted above)
  const by = new Map<string, number[]>();
  for (const r of performance.getEntriesByType("resource") as PerformanceResourceTiming[]) {
    let h = "?";
    try { h = new URL(r.name).host || new URL(r.name).protocol; } catch (_) { /* odd address */ }
    (by.get(h) ?? by.set(h, []).get(h)!).push(r.duration);
  }
  L.push(`Fichiers : ${[...by].map(([h, d]) => `${h} ${d.length} (moitié < ${Math.round(median(d))} ms, max ${Math.round(pct(d, 1))} ms)`).join(" · ")}`);
  return L.join("\n");
}

function Panel({ onClose }: { onClose: () => void }) {
  const [, tick] = useState(0);
  const [storage, setStorage] = useState("?");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const iv = window.setInterval(() => tick((n) => n + 1), 1000);
    navigator.storage?.estimate?.().then((e) => setStorage(`${Math.round((e.usage ?? 0) / 1e6)} Mo utilisés`), () => {});
    return () => clearInterval(iv);
  }, []);
  const text = report(storage);
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied(true); window.setTimeout(() => setCopied(false), 1800); }
    catch (_) { const sel = window.getSelection(); const pre = document.querySelector(".diag pre"); if (sel && pre) sel.selectAllChildren(pre); }
  };
  return (
    <div class="diag" role="dialog" aria-label="Diagnostic">
      <div class="diag__head">
        <strong>Diagnostic de la carte</strong>
        <button type="button" onClick={copy}>{copied ? "Copié" : "Copier"}</button>
        <button type="button" onClick={onClose} aria-label="Fermer">✕</button>
      </div>
      <pre>{text}</pre>
    </div>
  );
}

export function showDiag() {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const style = document.createElement("style");
  style.textContent = `
    .diag { position: fixed; z-index: 9999; left: 8px; right: 8px; top: calc(env(safe-area-inset-top) + 8px); max-height: 46vh;
      display: flex; flex-direction: column; border-radius: 16px; background: rgba(6, 12, 24, 0.92); color: #E9EFF8;
      -webkit-backdrop-filter: blur(12px); backdrop-filter: blur(12px); box-shadow: 0 10px 40px rgba(0, 0, 0, 0.5); }
    .diag__head { display: flex; align-items: center; gap: 8px; padding: 10px 12px 6px; font-size: 14px; }
    .diag__head strong { flex: 1; }
    .diag__head button { min-height: 32px; padding: 0 12px; border-radius: 999px; background: rgba(255, 255, 255, 0.12); color: inherit; font: inherit; font-weight: 650; }
    .diag pre { margin: 0; padding: 4px 12px 12px; overflow: auto; white-space: pre-wrap; font: 12px/1.45 ui-monospace, Menlo, monospace; -webkit-user-select: text; user-select: text; }`;
  document.head.appendChild(style);
  render(<Panel onClose={() => { render(null, host); host.remove(); style.remove(); }} />, host);
}
