import { useEffect, useRef, useState } from "preact/hooks";
import { shareFile } from "../claude";
import { ExportCanceled, exportVideo, type ExportProgress, lastExportFps } from "../render/export";
import { go, say } from "../store";
import { addReel } from "../publish/reels";
import type { Project } from "../types";
import { outSize, withSong } from "../brain/finish";
import { Icon } from "./bits";
import { errText } from "../db";

export function ExportSheet({ project, onClose }: { project: Project; onClose: () => void }) {
  const [p, setP] = useState<ExportProgress>({ stage: "son", done: 0 });
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string>("");
  const [error, setError] = useState<string>("");
  const abort = useRef<AbortController | null>(null);
  const started = useRef(performance.now());

  useEffect(() => {
    const ac = new AbortController();
    abort.current = ac;
    // keep the screen awake while the phone works (iOS 16.4+)
    let lock: { release: () => Promise<void> } | null = null;
    (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request("screen").then((l) => { lock = l; }).catch(() => {});
    exportVideo(project, setP, ac.signal)
      .then((blob) => {
        const day = new Date().toISOString().slice(0, 10);
        const name = `${project.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "rushs"}-${day}.mp4`;
        const f = new File([blob], name, { type: "video/mp4" });
        setFile(f);
        setUrl(URL.createObjectURL(f));
      })
      .catch((e) => { if (!(e instanceof ExportCanceled)) setError(errText(e, "erreur inconnue")); })
      .finally(() => { void lock?.release().catch(() => {}); });
    return () => { ac.abort(); };
  }, []);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);

  const pct = Math.round((p.stage === "son" ? 0.03 : p.stage === "fin" ? 0.99 : 0.03 + 0.95 * p.done) * 100);
  const elapsed = (performance.now() - started.current) / 1000;
  const eta = p.stage === "image" && p.done > 0.05 ? Math.max(0, Math.round((elapsed / p.done) * (1 - p.done))) : null;

  return (
    <div class="sheet" role="dialog" aria-modal="true" aria-label="Export">
      <div class="sheet__card">
        {!file && !error && (
          <>
            <h2>Export en cours</h2>
            <p class="muted">{p.stage === "son" ? "Mixage du son…" : p.stage === "fin" ? "Écriture du fichier…" : `Images : ${pct} %${eta !== null ? ` · encore ~${eta} s` : ""}`}</p>
            <div class="bar"><div class="bar__fill" style={{ transform: `scaleX(${Math.max(0.03, pct / 100)})` }} /></div>
            <p class="hint">Garde l'app ouverte pendant l'export : tout est calculé sur ton téléphone.</p>
            <button type="button" class="btn" onClick={() => { abort.current?.abort(); onClose(); }}>Annuler</button>
          </>
        )}
        {error && (
          <>
            <h2>L'export n'a pas marché</h2>
            <p class="error">{error}</p>
            <button type="button" class="btn" onClick={onClose}>Fermer</button>
          </>
        )}
        {file && (
          <>
            <h2>C'est prêt</h2>
            <video class="sheet__video" src={url} controls playsInline />
            <p class="muted small">{(file.size / 1e6).toFixed(1).replace(".", ",")} Mo · {outSize(project).w}×{outSize(project).h} · {String(Math.round(lastExportFps * 100) / 100).replace(".", ",")} i/s</p>
            <button type="button" class="btn btn--primary" onClick={() => void shareFile(file, project.name).then((r) => { if (r === "downloaded") say("Vidéo téléchargée"); })}>
              <Icon name="share" size={18} />Enregistrer ou partager
            </button>
            <button type="button" class="btn" onClick={() => void addReel(file, { project }).then((id) => { if (id) { onClose(); go({ name: "reel", id }); } })}>
              <Icon name="calendar" size={18} />Publier ou programmer
            </button>
            <p class="hint">« Enregistrer la vidéo » la met dans Photos. {withSong(project) ? <>Avec « {project.edit.music!.song!.title} », c'est pour TikTok : YouTube peut la bloquer et Instagram couper le son. Pour eux, décoche ton morceau et exporte à nouveau.</> : "Tu peux la publier telle quelle : la musique est libre de droits."}</p>
            <button type="button" class="btn" onClick={onClose}>Fermer</button>
          </>
        )}
      </div>
    </div>
  );
}
