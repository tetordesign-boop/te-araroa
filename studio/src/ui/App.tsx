import { busy, current, screen, toast } from "../store";
import { Home } from "./Home";
import { ProjectView } from "./ProjectView";
import { FinishView } from "./FinishView";
import { isFinish } from "../brain/finish";
import { StylePage } from "./StylePage";

export function App() {
  const s = screen.value;
  const b = busy.value;
  return (
    <>
      {s.name === "project" && current.value
        ? isFinish(current.value) ? <FinishView key={current.value.id} project={current.value} /> : <ProjectView key={current.value.id} project={current.value} />
        : s.name === "style" ? <StylePage /> : <Home />}
      {b && (
        <div class="busy" role="status" aria-live="polite">
          <div class="busy__card">
            <div class="busy__label">{b.label}</div>
            <div class="bar"><div class="bar__fill" style={{ transform: `scaleX(${Math.max(0.03, Math.min(1, b.progress))})` }} /></div>
          </div>
        </div>
      )}
      <div class={`toast${toast.value ? " is-on" : ""}`} role="status" aria-live="polite">{toast.value}</div>
    </>
  );
}
