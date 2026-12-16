import { useEffect, useState } from "preact/hooks";
import { storageInfo } from "../db";
import { editLength } from "../brain/montage";
import { addRushes, go, newProject, projects, removeProject, style } from "../store";
import { videosOnly } from "./ProjectView";
import { fmt, Icon, Mark } from "./bits";

export function Home() {
  const list = projects.value;
  const [space, setSpace] = useState<{ used: number; quota: number } | null>(null);
  useEffect(() => { void storageInfo().then(setSpace); }, [list.length]);
  const s = style.value;
  const [dropping, setDropping] = useState(false);
  // rushs dropped here (from a computer): a new montage with them
  const drop = (files: File[]) => {
    const v = videosOnly(files);
    if (!v.length) return;
    const p = newProject();
    go({ name: "project", id: p.id });
    void addRushes(p.id, v);
  };

  return (
    <div class={`home${dropping ? " is-dropping" : ""}`} onDragOver={(e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); setDropping(true); } }} onDragLeave={(e) => { if (e.currentTarget === e.target) setDropping(false); }} onDrop={(e) => { e.preventDefault(); setDropping(false); drop([...(e.dataTransfer?.files ?? [])]); }}>
      <header class="home__head">
        <div class="brand"><Mark size={22} /><span>Rushs</span></div>
        <p class="home__tag">Tes rushs du sentier, montés en shorts. Tout reste sur ton téléphone.</p>
      </header>

      <button type="button" class="cta" onClick={() => { const p = newProject(); go({ name: "project", id: p.id }); }}>
        <Icon name="plus" size={22} />
        <span>Nouveau montage</span>
      </button>

      <button type="button" class="patte" onClick={() => go({ name: "style" })}>
        <span class="patte__swatch" style={{ background: s.colors.accent }} />
        <span class="patte__text">
          <strong>Ma patte · v{s.version}</strong>
          <span>{s.note || "Le style de toutes tes vidéos"}</span>
        </span>
        <Icon name="right" />
      </button>

      <section class="list">
        {list.length === 0 && <p class="empty">Aucun montage pour l'instant. Commence par « Nouveau montage » et choisis tes rushs dans Photos.</p>}
        {list.map((p) => {
          const cover = p.rushes[0]?.thumbs[1] ?? p.rushes[0]?.thumbs[0];
          return (
            <article class="card" key={p.id}>
              <button type="button" class="card__open" onClick={() => go({ name: "project", id: p.id })}>
                <span class="card__cover" style={cover ? { backgroundImage: `url(${cover})` } : undefined}>{!cover && <Icon name="film" size={26} />}</span>
                <span class="card__body">
                  <strong>{p.name}</strong>
                  <span>{p.rushes.length} rush{p.rushes.length > 1 ? "s" : ""} · {fmt(editLength(p.edit))}{p.music ? ` · ♪ ${p.music.name}` : ""}</span>
                  <span class="card__date">{new Date(p.updatedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                </span>
              </button>
              <button type="button" class="iconbtn" aria-label={`Supprimer ${p.name}`} onClick={() => { if (confirm(`Supprimer « ${p.name} » et ses rushs copiés dans l'app ? (Tes vidéos restent dans Photos.)`)) void removeProject(p.id); }}>
                <Icon name="trash" size={18} />
              </button>
            </article>
          );
        })}
      </section>

      {space && space.quota > 0 && (
        <p class="space">Place utilisée par l'app : {(space.used / 1e9).toFixed(2).replace(".", ",")} Go sur {(space.quota / 1e9).toFixed(0)} Go disponibles</p>
      )}
    </div>
  );
}
