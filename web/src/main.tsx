import { render } from "preact";
import "@fontsource-variable/archivo/wdth.css";
import "./styles/app.css";
import "./styles/ecran.css";
import "./lib/da";
import { lang } from "./i18n";
import { startData } from "./lib/data";
import { loadPlaces } from "./lib/places";
import { loadTaken } from "./lib/sponsors";
import { startPush } from "./lib/push";
import { installTapSounds } from "./lib/sound";
import { loadMap } from "./map/load";
import { App } from "./ui/App";
import { installIconFx } from "./ui/iconfx";
import { mark, watchStalls } from "./lib/perf";

mark("boot");
watchStalls();

document.documentElement.lang = lang.value;
// the presentation's words wait (a moment at most) for their own fonts, rather than come in with stand-ins and jump
if (document.documentElement.classList.contains("is-intro") && document.fonts?.load) {
  const root = document.documentElement;
  const done = () => root.classList.remove("fonts-wait");
  root.classList.add("fonts-wait");
  // (the screen look's title is in the italic, its small line in Michroma: those too)
  const faces = document.documentElement.dataset.da === "ecran"
    ? ['860 100px "Archivo Variable"', 'italic 900 100px "Archivo Variable"', '400 20px "Michroma"'] : ['860 100px "Archivo Variable"'];
  Promise.all(faces.map((f) => document.fonts.load(f))).then(done, done);
  window.setTimeout(done, 1500);
}
startData();
// the map's code starts downloading now, alongside the data, without holding up the first screen
loadMap();
loadPlaces();
// the sponsors' logos on the map, once the first screen is up (a small table, only the spots given)
window.setTimeout(() => loadTaken(), 1200);
installTapSounds();
installIconFx();
if (window.matchMedia("(pointer: coarse)").matches) {
  // Safari's own pinch-zoom of the page (the map and the photos have their own zoom)
  for (const ev of ["gesturestart", "gesturechange"]) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}
// On the home screen (iOS 26 and later, with the see-through status bar) the page is laid out one status bar short of
// the display, and iOS fills the foot with plain background. A document as tall as the whole display (100vh, the
// large viewport) makes it lay the page out full height (app.css, html.is-standalone).
const standalone = (navigator as Navigator & { standalone?: boolean }).standalone === true
  || window.matchMedia?.("(display-mode: standalone)").matches;
if (standalone) document.documentElement.classList.add("is-standalone");

render(<App />, document.getElementById("app")!);
// ?diag: a panel saying how the page and the map loaded on this phone, to copy and send
if (/[?&]diag\b/.test(location.search)) void import("./ui/Diag").then((m) => m.showDiag());

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}
// notifications: where this phone stands, its language kept in step, and a tap on one taking the open site to the day
window.addEventListener("load", () => window.setTimeout(startPush, 1200));
