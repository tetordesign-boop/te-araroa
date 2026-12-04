import "@fontsource-variable/archivo/wdth.css";
import "./styles.css";
import { render } from "preact";
import { App } from "./ui/App";
import { boot } from "./store";

render(<App />, document.getElementById("app")!);
void boot();

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch(() => {});
  });
}
