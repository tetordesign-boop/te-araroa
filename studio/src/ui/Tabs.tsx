import { reels } from "../publish/reels";
import { stateOf } from "../publish/model";
import { go, screen } from "../store";
import { Icon } from "./bits";

/** The app's two rooms: make the videos, send them out. */
export function Tabs() {
  const s = screen.value.name, trouble = reels.value.some((r) => stateOf(r) === "trouble");
  return (
    <nav class="tabs" aria-label="Rushs">
      <button type="button" aria-current={s === "home" ? "page" : undefined} onClick={() => go({ name: "home" })}><Icon name="film" size={22} />Vidéos</button>
      <button type="button" aria-current={s === "publish" ? "page" : undefined} onClick={() => go({ name: "publish" })}><Icon name="calendar" size={22} />Publier{trouble && <i aria-label="Un réel à revoir" />}</button>
    </nav>
  );
}
