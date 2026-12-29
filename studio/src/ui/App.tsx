import { busy, current, screen, toast } from "../store";
import { Home } from "./Home";
import { VideoView } from "./VideoView";
import { Publish } from "./Publish";
import { ReelView } from "./ReelView";
import { Accounts } from "./Accounts";
import { reels } from "../publish/reels";
import { applyUpdate, updateReady } from "../update";

export function App() {
  const s = screen.value;
  const b = busy.value;
  const reel = s.name === "reel" ? reels.value.find((r) => r.id === s.id) : undefined;
  return (
    <>
      {s.name === "project" && current.value ? <VideoView key={current.value.id} project={current.value} />
        : reel ? <ReelView key={reel.id} reel={reel} />
        : s.name === "accounts" ? <Accounts />
        : s.name === "publish" || s.name === "reel" ? <Publish /> : <Home />}
      {b && (
        <div class="busy" role="status" aria-live="polite">
          <div class="busy__card">
            <div class="busy__label">{b.label}</div>
            <div class="bar"><div class="bar__fill" style={{ transform: `scaleX(${Math.max(0.03, Math.min(1, b.progress))})` }} /></div>
          </div>
        </div>
      )}
      {updateReady.value && (
        <div class="update" role="status">
          <span>Une nouvelle version de Rushs est en ligne</span>
          <button type="button" class="btn btn--primary btn--sm" onClick={() => void applyUpdate()}>Mettre à jour</button>
        </div>
      )}
      <div class={`toast${toast.value ? " is-on" : ""}`} role="status" aria-live="polite">{toast.value}</div>
    </>
  );
}
