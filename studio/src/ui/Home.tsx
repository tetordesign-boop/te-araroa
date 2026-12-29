import { useEffect, useState } from "preact/hooks";
import { storageInfo } from "../db";
import { editLength, videosOnly } from "../brain/edit";
import { go, newVideo, oldOnes, projects, removeOldOnes, removeProject } from "../store";
import { builtAt } from "../update";
import type { Project } from "../types";
import { Claude } from "./Claude";
import { fmt, Icon, Mark } from "./bits";
import { Tabs } from "./Tabs";

const go1 = (n: number) => (n / 1e9).toFixed(1).replace(".", ",");
const done = (p: Project) => !!(p.edit.motion?.length || p.edit.subs?.length || p.edit.sfx?.length || p.edit.texts.length);

export function Home() {
  const list = projects.value, old = oldOnes.value;
  const [space, setSpace] = useState<{ used: number; quota: number } | null>(null);
  useEffect(() => { void storageInfo().then(setSpace); }, [list.length, old.length]);
  const pick = (files: FileList | null) => { const f = videosOnly([...(files ?? [])])[0]; if (f) void newVideo(f); };
  const oldSize = old.reduce((s, p) => s + (p.rushes ?? []).reduce((a, r) => a + (r.size || 0), 0), 0);

  return (
    <div class="home">
      <header class="home__head">
        <div class="brand"><Mark size={22} /><span>Rushs</span></div>
        <p class="home__ver">Version du {builtAt()}</p>
      </header>

      <div class="hello">
        <Claude act={list.length ? "wave" : "salute"} />
        <p class="bubble">Oui, maître. Tu coupes, tu racontes, je m'occupe de tout le reste. Et je te charrie un peu.</p>
      </div>

      <label class="cta">
        <input class="file-hit" type="file" accept="video/*,.mov,.mp4,.m4v" aria-label="Choisir ma vidéo" onChange={(e) => { pick((e.target as HTMLInputElement).files); (e.target as HTMLInputElement).value = ""; }} />
        <Icon name="plus" size={22} />
        <span>Nouvelle vidéo</span>
      </label>
      <p class="hint">Ton montage CapCut avec ta voix off, <strong>sans sous-titres ni musique</strong> : je m'en occupe.</p>

      <section class="list">
        {list.map((p) => {
          const cover = p.rushes[0]?.thumbs[1] ?? p.rushes[0]?.thumbs[0];
          return (
            <article class="card" key={p.id}>
              <button type="button" class="card__open" onClick={() => go({ name: "project", id: p.id })}>
                <span class="card__cover" style={cover ? { backgroundImage: `url(${cover})` } : undefined}>{!cover && <Icon name="film" size={26} />}</span>
                <span class="card__body">
                  <strong>{p.name}</strong>
                  <span>{fmt(editLength(p.edit))} · {done(p) ? "habillée par Claude" : "à envoyer à Claude"}</span>
                  <span class="card__date">{new Date(p.updatedAt).toLocaleDateString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                </span>
              </button>
              <button type="button" class="iconbtn" aria-label={`Supprimer ${p.name}`} onClick={() => { if (confirm(`Supprimer « ${p.name} » de l'app ? (Ta vidéo reste dans Photos.)`)) void removeProject(p.id); }}>
                <Icon name="trash" size={18} />
              </button>
            </article>
          );
        })}
      </section>

      {old.length > 0 && (
        <div class="oldones">
          <span>{old.length} ancien{old.length > 1 ? "s" : ""} montage{old.length > 1 ? "s" : ""} automatique{old.length > 1 ? "s" : ""}{oldSize > 1e8 ? ` · ${go1(oldSize)} Go` : ""}. Cette version ne les ouvre plus.</span>
          <button type="button" class="btn btn--small btn--danger" onClick={() => { if (confirm("Supprimer les anciens montages et leurs rushs copiés dans l'app ? (Tes vidéos restent dans Photos.)")) void removeOldOnes(); }}>Libérer la place</button>
        </div>
      )}
      {space && space.quota > 0 && <p class="space">Place utilisée : {go1(space.used)} Go sur {(space.quota / 1e9).toFixed(0)} Go disponibles</p>}
      <Tabs />
    </div>
  );
}
