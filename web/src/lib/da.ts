// The site's look ("direction artistique"). Two of them live side by side:
// - "classique": Mackenzie night, the look the site has had from the start;
// - "ecran": the colours of the logo Ewan chose (black, the island in phosphor lines going green to blue, his
//   trail in orange) and the logo itself where it appears (the presentation, which switches on like a tube; the
//   brand); the rest of the type stays as in the classic look.
// The default is DEFAULT below. A link with ?da=ecran or ?da=classique picks one on that phone and keeps it; the
// About page then shows the switch (it stays hidden from visitors who never followed such a link while the default
// is the classic one). Everything the look changes reads `da` (styles: html[data-da]; the map, the navigation's
// water, the folders' pictures: this signal).
import { signal } from "@preact/signals";

export type Da = "classique" | "ecran";
/** what a visitor gets without choosing: the classic look until Ewan approves the screen */
export const DEFAULT_DA: Da = "classique";
const KEY = "da-v1";

function initial(): { da: Da; chosen: boolean } {
  const q = /[?&]da=(ecran|classique)\b/.exec(location.search)?.[1] as Da | undefined;
  if (q) {
    try { localStorage.setItem(KEY, q); } catch (_) { /* storage unavailable: this visit only */ }
    return { da: q, chosen: true };
  }
  try {
    const v = localStorage.getItem(KEY);
    if (v === "ecran" || v === "classique") return { da: v, chosen: true };
  } catch (_) { /* storage unavailable */ }
  return { da: DEFAULT_DA, chosen: false };
}

const first = initial();
export const da = signal<Da>(first.da);
/** whether this phone ever picked a look (then the About page offers the switch) */
export const daChosen = signal(first.chosen || DEFAULT_DA !== "classique");

const THEME: Record<Da, string> = { classique: "#0C1526", ecran: "#030607" };
const ICONS: Record<Da, { icon: string; touch: string }> = {
  classique: { icon: "icons/favicon.png", touch: "icons/apple-touch-icon.png" },
  ecran: { icon: "icons/ecran/favicon.png", touch: "icons/ecran/apple-touch-icon.png" },
};

/** the page follows the look: its attribute, the colour of the browser's bars, the tab's icon (the page itself is
 * written for the classic look, so on opening in it only the attribute is set) */
function apply(v: Da, opening = false) {
  const root = document.documentElement;
  root.dataset.da = v;
  if (opening && v === "classique") return;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME[v]);
  const base = import.meta.env.BASE_URL;
  document.querySelector('link[rel="icon"]')?.setAttribute("href", base + ICONS[v].icon);
  document.querySelector('link[rel="apple-touch-icon"]')?.setAttribute("href", base + ICONS[v].touch);
}
apply(first.da, true);

export function setDa(v: Da) {
  if (v === da.peek()) return;
  try { localStorage.setItem(KEY, v); } catch (_) { /* ignore */ }
  daChosen.value = true;
  apply(v);
  da.value = v;
}
