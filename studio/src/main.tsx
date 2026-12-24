import "@fontsource-variable/archivo/wdth.css";
// the look of the site (Ma patte v3): the logo's italic
import "@fontsource-variable/archivo/wdth-italic.css";
// Michroma, Poppins, Instrument Serif, Caveat: the small lines and the mixed titles
import "./faces.css";
import "./styles.css";
import { render } from "preact";
import { App } from "./ui/App";
import { boot } from "./store";
import { watchUpdates } from "./update";

render(<App />, document.getElementById("app")!);
void boot();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
    watchUpdates();
  });
}
