import "@fontsource-variable/archivo/wdth.css";
// the look of the site (Ma patte v3): the logo's italic
import "@fontsource-variable/archivo/wdth-italic.css";
// Michroma, Instrument Serif, Caveat, and Archivo's widths for the canvas
import "./faces.css";
import "./styles.css";
import { render } from "preact";
import { App } from "./ui/App";
import { boot } from "./store";
import { bootReels } from "./publish/reels";
import { watchUpdates } from "./update";

render(<App />, document.getElementById("app")!);
void boot().then(bootReels);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
    watchUpdates();
  });
}
