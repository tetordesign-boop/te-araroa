import "@fontsource-variable/archivo/wdth.css";
// the look of the site (Ma patte v3): the logo's italic, and Michroma for the small lines
import "@fontsource-variable/archivo/wdth-italic.css";
import "@fontsource/michroma/latin-400.css";
import "@fontsource/michroma/latin-ext-400.css";
// the faces of the mixed titles (Latin and Latin Extended only: French accents and Māori macrons)
import "@fontsource/poppins/latin-600.css";
import "@fontsource/poppins/latin-ext-600.css";
import "@fontsource/poppins/latin-700.css";
import "@fontsource/poppins/latin-ext-700.css";
import "@fontsource/poppins/latin-800.css";
import "@fontsource/poppins/latin-ext-800.css";
import "@fontsource/instrument-serif/latin-400-italic.css";
import "@fontsource/instrument-serif/latin-ext-400-italic.css";
import "@fontsource/caveat/latin-700.css";
import "@fontsource/caveat/latin-ext-700.css";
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
