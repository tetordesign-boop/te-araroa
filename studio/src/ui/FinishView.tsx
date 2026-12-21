// A finished video (finish mode): the edit Ewan made in CapCut, kept exactly as it is. Three steps on one screen:
// send its sound and a few pictures to Claude, import the subtitles, motion design and sound effects Claude sends
// back, export. What came back can be switched off piece by piece (subtitles, motion, sounds) before exporting.

import { useEffect, useRef, useState } from "preact/hooks";
import { editLength } from "../brain/montage";
import { fetchFinish, makeFinishZip, readImport, shareFile } from "../claude";
import { checkUpdate, updateReady } from "../update";
import { errText } from "../db";
import { Player } from "../render/player";
import { addRushes, busy, go, removeProject, say, setEdit, style, update } from "../store";
import type { Project, SubLang } from "../types";
import { fmt, Icon, Seg } from "./bits";
import { hasEnglish } from "../brain/finish";
import { ExportSheet } from "./ExportSheet";
import { videosOnly } from "./ProjectView";

export function FinishView({ project }: { project: Project }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<Player | null>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [shape, setShape] = useState({ w: 9, h: 16 });
  const st = style.value;
  const video = project.rushes[0];
  const length = editLength(project.edit);
  const e = project.edit;
  const captions = e.texts.filter((x) => x.kind === "caption").length;
  const titles = e.texts.length - captions;
  const motion = (e.motion?.length ?? 0) + titles;
  const sounds = e.sfx?.length ?? 0;
  const got = captions + motion + sounds > 0;
  const show = e.show ?? { captions: true, motion: true, sfx: true };

  useEffect(() => {
    const p = new Player(canvasRef.current!);
    p.onTime = setT;
    p.onPlaying = setPlaying;
    playerRef.current = p;
    return () => { p.destroy(); playerRef.current = null; };
  }, []);
  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    void p.setProject(project, st).then(() => setShape({ w: p.W, h: p.H }));
  }, [project, st]);

  const player = () => playerRef.current!;
  const seek = (time: number) => { player().pause(); void player().seek(time); };

  const pick = async (files: FileList | null) => {
    const v = files ? videosOnly([...files]) : [];
    if (!v.length) return;
    player().pause();
    await addRushes(project.id, [v[0]]);
  };

  const send = async () => {
    player().pause();
    let file: File;
    try {
      busy.value = { label: "Je prends le son", progress: 0 };
      file = await makeFinishZip(project, (label, f) => { busy.value = { label, progress: label.startsWith("Je prends le son") ? f * 0.6 : 0.6 + f * 0.4 }; });
    } catch (err) {
      say(`Pas réussi à préparer le fichier : ${errText(err)}`, 7000);
      return;
    } finally {
      busy.value = null;
    }
    const r = await shareFile(file, project.name);
    if (r === "downloaded") say(`Fichier enregistré (${(file.size / 1e6).toFixed(1).replace(".", ",")} Mo) : envoie-le dans notre conversation`, 6000);
  };

  const fetchIt = async () => {
    try {
      busy.value = { label: "Je récupère ce que Claude a fait", progress: 0.5 };
      const text = await fetchFinish(project);
      busy.value = null;
      if (text === null) { say("Pas encore là : attends que je te dise que c'est prêt, puis réessaie", 6000); return; }
      apply(text);
    } catch (err) {
      busy.value = null;
      say(errText(err), 7000);
    }
  };

  const importFile = async (f: File | undefined) => {
    if (!f) return;
    apply(await f.text());
  };

  const apply = (text: string) => {
    try {
      const r = readImport(text, project);
      if (r.type !== "edit") { say("Ce fichier contient un style, pas les sous-titres de cette vidéo", 6000); return; }
      if (got && !confirm("Remplacer les sous-titres, le motion et les sons déjà là par ceux du fichier ?")) return;
      player().pause();
      // a new file: its motion and its sounds are switched on (the subtitles' choice and language are kept)
      setEdit(project.id, (ed) => { ed.texts = r.edit.texts; ed.motion = r.edit.motion; ed.sfx = r.edit.sfx; ed.show = { captions: true, lang: "both", ...ed.show, motion: true, sfx: true }; });
      const c = r.edit.texts.filter((x) => x.kind === "caption").length;
      if (r.unknown) {
        updateReady.value = true;
        void checkUpdate();
        say(`Ce fichier a ${r.unknown} éléments que ta version de Rushs ne connaît pas : touche « Mettre à jour » en haut, puis « Récupérer de Claude » à nouveau`, 10000);
      } else {
        say(`Importé : ${c} sous-titres · ${(r.edit.motion?.length ?? 0) + r.edit.texts.length - c} motions · ${r.edit.sfx?.length ?? 0} sons`, 4500);
      }
      void player().seek(0);
    } catch (err) {
      say(errText(err), 7000);
    }
  };

  const toggle = (k: "captions" | "motion" | "sfx") => setEdit(project.id, (ed) => { const s = ed.show ?? { captions: true, motion: true, sfx: true }; ed.show = { ...s, [k]: !s[k] }; });
  const setLang = (lang: SubLang) => setEdit(project.id, (ed) => { const s = ed.show ?? { captions: true, motion: true, sfx: true }; ed.show = { ...s, lang }; });
  const english = hasEnglish(project);

  return (
    <div class="project finish">
      <header class="bar-top">
        <button type="button" class="iconbtn" aria-label="Retour" onClick={() => go({ name: "home" })}><Icon name="back" /></button>
        <input class="title-input" value={project.name} aria-label="Nom de la vidéo" onChange={(ev) => update(project.id, (p) => { p.name = (ev.target as HTMLInputElement).value.trim() || p.name; })} />
        <button type="button" class="pill pill--accent" disabled={!video} onClick={() => { player().pause(); setExporting(true); }}>
          <Icon name="share" size={18} />Exporter
        </button>
      </header>

      <section class="stage">
        <div class={`stage__frame${shape.w > shape.h ? " is-wide" : ""}`} style={{ aspectRatio: `${shape.w} / ${shape.h}` }}>
          <canvas ref={canvasRef} class="stage__canvas" onClick={() => { if (!video) return; if (playing) player().pause(); else void player().play(); }} />
          {!video && (
            <label class="stage__empty">
              <input class="file-hit" type="file" accept="video/*,.mov,.mp4,.m4v" aria-label="Choisir ma vidéo montée" onChange={(ev) => { void pick((ev.target as HTMLInputElement).files); (ev.target as HTMLInputElement).value = ""; }} />
              <Icon name="plus" size={30} />
              <strong>Ma vidéo montée</strong>
              <span>Celle que tu as finie dans CapCut : elle reste telle quelle, j'ajoute seulement les sous-titres, le motion et les sons.</span>
            </label>
          )}
          {video && !playing && <span class="stage__play" aria-hidden="true"><Icon name="play" size={22} /></span>}
        </div>
        <div class="stage__time">{fmt(t)} <span>/ {fmt(length)}</span></div>
      </section>
      {video && (
        <div class="scrubwrap"><input class="scrub" type="range" min={0} max={Math.max(0.01, length)} step={0.01} value={t} aria-label="Position dans la vidéo" onInput={(ev) => seek(Number((ev.target as HTMLInputElement).value))} /></div>
      )}

      {video && (
        <section class="panel">
          <ol class="steps">
            <li class={`step${got ? " is-done" : ""}`}>
              <span class="step__n" aria-hidden="true">1</span>
              <div class="step__body">
                <strong>Envoyer à Claude</strong>
                <p class="muted small">Rushs prend le son de ta vidéo et une image toutes les {Math.max(2, Math.ceil(video.duration / 90))} s, dans un petit fichier .zip (pas la vidéo). Envoie-le dans notre conversation.</p>
                <button type="button" class="btn btn--primary" onClick={() => void send()}><Icon name="share" size={18} />Envoyer à Claude</button>
              </div>
            </li>
            <li class={`step${got ? " is-done" : ""}`}>
              <span class="step__n" aria-hidden="true">2</span>
              <div class="step__body">
                <strong>Récupérer ce que j'ai fait</strong>
                <p class="muted small">Quand je te dis que c'est prêt : un tap, tout arrive ici (sous-titres, motion, sons).</p>
                <button type="button" class="btn btn--primary" onClick={() => void fetchIt()}><Icon name="spark" size={18} />Récupérer de Claude</button>
                <label class="linkfile">
                  <input class="file-hit" type="file" accept=".json,application/json,text/plain" aria-label="Importer de Claude" onChange={(ev) => { void importFile((ev.target as HTMLInputElement).files?.[0]); (ev.target as HTMLInputElement).value = ""; }} />
                  ou importer le fichier .json que je t'ai envoyé
                </label>
              </div>
            </li>
            <li class="step">
              <span class="step__n" aria-hidden="true">3</span>
              <div class="step__body">
                <strong>Vérifier et exporter</strong>
                {got ? (
                  <div class="layers">
                    <label class="switchrow"><span>Sous-titres<small>{captions}</small></span><input type="checkbox" role="switch" checked={show.captions} disabled={!captions} onChange={() => toggle("captions")} /></label>
                    {english && show.captions && (
                      <div class="langs">
                        <Seg<SubLang> label="Langue des sous-titres" value={show.lang ?? "both"} options={[{ v: "fr", label: "Français" }, { v: "en", label: "English" }, { v: "both", label: "Les deux" }]} onChange={setLang} />
                      </div>
                    )}
                    <label class="switchrow"><span>Motion design<small>{motion}</small></span><input type="checkbox" role="switch" checked={show.motion} disabled={!motion} onChange={() => toggle("motion")} /></label>
                    <label class="switchrow"><span>Effets sonores<small>{sounds}</small></span><input type="checkbox" role="switch" checked={show.sfx} disabled={!sounds} onChange={() => toggle("sfx")} /></label>
                    {show.sfx && !!project.edit.sfx?.length && (
                      <label class="volrow">
                        <span>Volume des effets<small>{Math.round((project.edit.sfxGain ?? 1) * 100)} %</small></span>
                        <input type="range" min="0" max="150" step="5" value={Math.round((project.edit.sfxGain ?? 1) * 100)} aria-label="Volume des effets sonores"
                          onInput={(ev) => { const v = Number((ev.target as HTMLInputElement).value) / 100; setEdit(project.id, (ed) => { ed.sfxGain = v; }); }} />
                      </label>
                    )}
                  </div>
                ) : <p class="muted small">Quand tu auras importé mon fichier, regarde la vidéo ici (touche l'image), puis exporte : tout est fait sur ton téléphone, en pleine qualité.</p>}
                <button type="button" class="btn" onClick={() => { player().pause(); setExporting(true); }}><Icon name="share" size={18} />Exporter la vidéo</button>
              </div>
            </li>
          </ol>
          <div class="sep" />
          <label class="btn btn--file">
            <input class="file-hit" type="file" accept="video/*,.mov,.mp4,.m4v" aria-label="Changer de vidéo" onChange={(ev) => { void pick((ev.target as HTMLInputElement).files); (ev.target as HTMLInputElement).value = ""; }} />
            <Icon name="film" size={18} />Changer de vidéo
          </label>
          <button type="button" class="btn btn--danger" onClick={() => { if (confirm(`Supprimer « ${project.name} » ? (Ta vidéo reste dans Photos.)`)) { void removeProject(project.id); go({ name: "home" }); } }}><Icon name="trash" size={18} />Supprimer</button>
        </section>
      )}

      {exporting && <ExportSheet project={project} onClose={() => setExporting(false)} />}
    </div>
  );
}
