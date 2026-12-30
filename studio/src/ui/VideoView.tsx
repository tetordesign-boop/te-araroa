// One video: the cut Ewan made in CapCut, kept exactly as it is. Three steps on one screen: send Claude its sound and a
// few pictures, get back everything he made (subtitles, motion, himself, sounds, music), export. Each layer can be
// switched off, the music and the effects have their volume.

import { useEffect, useRef, useState } from "preact/hooks";
import { editLength, uid, videosOnly } from "../brain/edit";
import { hasEnglish, isVoice, SHOW } from "../brain/finish";
import { fetchFinish, fetchMusic, makeFinishZip, readImport, shareFile } from "../claude";
import { deleteFile, errText, loadFile, saveFile } from "../db";
import { Player } from "../render/player";
import { busy, go, projects, removeProject, say, setEdit, setVideo, update } from "../store";
import { mixSong, recognise, songFiles } from "../media/song";
import type { Project, Show, Song, SubLang, Track, Matte } from "../types";
import { checkUpdate, updateReady } from "../update";
import { fmt, Icon, Seg } from "./bits";
import { ExportSheet } from "./ExportSheet";

export function VideoView({ project }: { project: Project }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerRef = useRef<Player | null>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [asked, setAsked] = useState(false);
  const [shape, setShape] = useState({ w: 9, h: 16 });
  const video = project.rushes[0], e = project.edit, show = e.show ?? SHOW;
  const length = editLength(e);
  const n = {
    captions: (e.subs?.length ?? 0) + e.texts.filter((x) => x.kind === "caption").length,
    motion: (e.motion?.length ?? 0) + e.texts.filter((x) => x.kind !== "caption").length,
    said: e.motion?.reduce((s, m) => s + (m.lines?.length ?? 0), 0) ?? 0,
    sfx: e.sfx?.length ?? 0,
    voice: e.sfx?.filter(isVoice).length ?? 0,
  };
  const got = n.captions + n.motion + n.sfx > 0 || !!e.music;

  useEffect(() => {
    const p = new Player(canvasRef.current!);
    p.onTime = setT;
    p.onPlaying = setPlaying;
    playerRef.current = p;
    return () => { p.destroy(); playerRef.current = null; };
  }, []);
  useEffect(() => {
    const p = playerRef.current;
    if (p) void p.setProject(project).then(() => setShape({ w: p.W, h: p.H }));
  }, [project]);
  const player = () => playerRef.current!;

  const pick = async (files: FileList | null) => {
    const f = videosOnly([...(files ?? [])])[0];
    if (!f) return;
    if (got && !confirm("Remplacer la vidéo ? Ce que Claude a fait était calé sur l'ancienne : il faudra la lui renvoyer.")) return;
    player().pause();
    await setVideo(project.id, f);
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

  /** the music's file, kept on the phone; false if it couldn't be had */
  const getMusic = async (m: Track): Promise<boolean> => {
    try {
      busy.value = { label: "Je télécharge la musique", progress: 0.05 };
      const blob = await fetchMusic(m, (f) => { busy.value = { label: "Je télécharge la musique", progress: f }; });
      const key = `music-${uid()}`;
      await saveFile(key, blob);
      const old = project.edit.music?.key;
      setEdit(project.id, (ed) => { ed.music = { ...m, key }; });
      if (old) await deleteFile(old);
      return true;
    } catch (_) {
      return false;
    } finally {
      busy.value = null;
    }
  };

  /** his own song, picked on the phone: laid over the free music, there and then */
  const song = e.music?.song;
  const ownKey = (title: string) => `own-${title.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]+/gu, "")}`;
  /** the songs of this video that are already on the phone, null for the others */
  const ownSongs = (x: Song) => Promise.all(songFiles(x).map((q) => loadFile(ownKey(q.title)).catch(() => null)));
  const names = (x: { title: string }[]) => x.map((q) => `«\u00a0${q.title}\u00a0»`).join(" et ");
  const laySong = async (f: Blob[], m: Track, len: number) => {
    busy.value = { label: `Je pose ${names(songFiles(m.song!))}`, progress: 0.4 };
    try {
      const blob = await mixSong(await loadFile(m.key!), f, m.song!, len), key = `song-${uid()}`, old = m.song!.key;
      await saveFile(key, blob);
      setEdit(project.id, (ed) => { if (ed.music?.song) ed.music = { ...ed.music, song: { ...ed.music.song, key } }; ed.show = { ...SHOW, ...ed.show, song: undefined }; });
      if (old) await deleteFile(old);
    } finally { busy.value = null; }
  };
  const pickSong = async (list: File[]) => {
    if (!list.length || !song || !e.music?.key) return;
    player().pause();
    const all = songFiles(song); let wrong: unknown;
    try {
      for (const f of list) {
        busy.value = { label: "J'écoute ton fichier", progress: 0.2 };
        // (kept for the next videos: he picks each song once)
        try { await saveFile(ownKey(all[await recognise(f, song)].title), f); } catch (err) { wrong = err; }
      }
      busy.value = null;
      const have = await ownSongs(song), lack = all.filter((_, i) => !have[i]);
      if (!lack.length) { await laySong(have as Blob[], e.music, length); say(`${names(all)} : en place`, 3500); }
      else if (wrong) throw wrong;
      else say(`Bien reçu. Il manque encore ${names(lack)}`, 6000);
    } catch (err) { busy.value = null; say(errText(err, "Ce fichier ne se lit pas"), 8000); }
  };
  /** the songs he already picked for another video, or for the version before this one */
  const songAgain = async () => {
    const p = projects.value.find((x) => x.id === project.id), m = p?.edit.music;
    if (!m?.key || !m.song || m.song.key) return;
    const f = await ownSongs(m.song);
    if (f.every(Boolean)) await laySong(f as Blob[], m, editLength(p!.edit)).catch(() => {});
  };

  /** the films that cut him out, one by one, kept on the phone; false if one couldn't be had */
  const getMattes = async (list: Matte[]): Promise<boolean> => {
    let ok = true;
    for (const [i, m] of list.entries()) {
      if (m.key) continue;
      try {
        busy.value = { label: "Je télécharge les détourages", progress: (i + 0.2) / list.length };
        const blob = await fetchMusic(m), key = `matte-${uid()}`;
        await saveFile(key, blob);
        setEdit(project.id, (ed) => { ed.mattes = ed.mattes?.map((x) => (x.file === m.file ? { ...x, key } : x)); });
      } catch (_) { ok = false; }
    }
    busy.value = null;
    return ok;
  };
  const lacking = !!(e.music && !e.music.key) || !!e.mattes?.some((m) => !m.key);
  const getRest = async () => {
    const a = e.music && !e.music.key ? await getMusic(e.music) : true, b = e.mattes ? await getMattes(e.mattes) : true;
    if (a) await songAgain();
    say(a && b ? "Tout est là" : "Toujours pas de réseau : réessaie plus tard", 4000);
  };

  const fetchIt = async () => {
    try {
      busy.value = { label: "Je récupère ce que Claude a fait", progress: 0.5 };
      const text = await fetchFinish(project);
      busy.value = null;
      if (text === null) { say("Pas encore là : attends que je te dise que c'est prêt, puis réessaie", 6000); return; }
      await apply(text);
    } catch (err) {
      busy.value = null;
      say(errText(err), 7000);
    }
  };

  const apply = async (text: string) => {
    try {
      const r = readImport(text, project);
      if (got && !confirm("Remplacer ce qui est déjà là par la dernière version de Claude ?")) return;
      player().pause();
      const x = r.edit, before = (e.mattes ?? []).map((m) => m.key).filter((k): k is string => !!k);
      setEdit(project.id, (ed) => { Object.assign(ed, { ...x, music: x.music && { ...x.music, key: undefined }, show: { ...SHOW, lang: ed.show?.lang ?? "both" } }); });
      if (e.music?.song?.key) before.push(e.music.song.key);
      for (const k of before) await deleteFile(k);
      const films = x.mattes ? await getMattes(x.mattes) : true, music = x.music ? await getMusic(x.music) : true;
      if (music) await songAgain();
      if (r.unknown) {
        updateReady.value = true;
        void checkUpdate();
        say(`Ce fichier a ${r.unknown} éléments que ta version de Rushs ne connaît pas : touche « Mettre à jour » en haut, puis « Récupérer » à nouveau`, 10000);
      } else if (!music || !films) say(`Tout est là sauf ${!music && !films ? "la musique et les détourages" : !music ? "la musique" : "les détourages"} : le réseau a lâché. Touche « Récupérer ce qui manque »`, 9000);
      else say(`Importé : ${(x.subs?.length ?? 0) + x.texts.length} sous-titres · ${x.motion?.length ?? 0} motions · ${x.sfx?.length ?? 0} sons${x.music ? " · musique" : ""}`, 4500);
      void player().seek(0);
    } catch (err) {
      say(errText(err), 7000);
    }
  };

  const goExport = () => {
    player().pause();
    // (one version of each video, the one with his songs: he is told once if they aren't in yet)
    if (song && !song.key && e.music?.key && show.music !== false && !asked) {
      setAsked(true); document.querySelector(".songpick")?.scrollIntoView({ block: "start", behavior: "smooth" });
      say("Ajoute d'abord tes musiques, juste au-dessus", 5000); return;
    }
    setExporting(true);
  };
  const setShow = (c: Partial<Show>) => setEdit(project.id, (ed) => { ed.show = { ...SHOW, ...ed.show, ...c }; });
  const layer = (k: "captions" | "motion" | "sfx" | "music" | "song", label: string, count: string | number, on = true) => (
    <label class="switchrow"><span>{label}<small>{count}</small></span><input type="checkbox" role="switch" checked={show[k] !== false && on} disabled={!on} onChange={() => setShow({ [k]: show[k] === false })} /></label>
  );
  const volume = (k: "sfxGain" | "botGain" | "musicGain", label: string) => (
    <label class="volrow">
      <span>{label}<small>{Math.round((e[k] ?? 1) * 100)} %</small></span>
      <input type="range" min="0" max="150" step="5" value={Math.round((e[k] ?? 1) * 100)} aria-label={label}
        onInput={(ev) => { const v = Number((ev.target as HTMLInputElement).value) / 100; setEdit(project.id, (ed) => { ed[k] = v; }); }} />
    </label>
  );

  return (
    <div class="project finish">
      <header class="bar-top">
        <button type="button" class="iconbtn" aria-label="Retour" onClick={() => go({ name: "home" })}><Icon name="back" /></button>
        <input class="title-input" value={project.name} aria-label="Nom de la vidéo" onChange={(ev) => update(project.id, (p) => { p.name = (ev.target as HTMLInputElement).value.trim() || p.name; })} />
        <button type="button" class="pill pill--accent" disabled={!video} onClick={goExport}><Icon name="share" size={18} />Exporter</button>
      </header>

      <section class="stage">
        <div class={`stage__frame${shape.w > shape.h ? " is-wide" : ""}`} style={{ aspectRatio: `${shape.w} / ${shape.h}` }}>
          <canvas ref={canvasRef} class="stage__canvas" onClick={() => { if (!video) return; if (playing) player().pause(); else void player().play(); }} />
          {!video && (
            <label class="stage__empty">
              <input class="file-hit" type="file" accept="video/*,.mov,.mp4,.m4v" aria-label="Choisir ma vidéo" onChange={(ev) => { void pick((ev.target as HTMLInputElement).files); (ev.target as HTMLInputElement).value = ""; }} />
              <Icon name="plus" size={30} />
              <strong>Ma vidéo</strong>
              <span>Ton montage CapCut avec ta voix off.</span>
            </label>
          )}
          {video && !playing && <span class="stage__play" aria-hidden="true"><Icon name="play" size={22} /></span>}
        </div>
        <div class="stage__time">{fmt(t)} <span>/ {fmt(length)}</span></div>
      </section>
      {video && (
        <div class="scrubwrap"><input class="scrub" type="range" min={0} max={Math.max(0.01, length)} step={0.01} value={t} aria-label="Position dans la vidéo" onInput={(ev) => { player().pause(); void player().seek(Number((ev.target as HTMLInputElement).value)); }} /></div>
      )}

      {video && (
        <section class="panel">
          <ol class="steps">
            <li class={`step${got ? " is-done" : ""}`}>
              <span class="step__n" aria-hidden="true">1</span>
              <div class="step__body">
                <strong>Envoyer à Claude</strong>
                <label class="note">
                  <span>Un mot pour Claude <small>(facultatif)</small></span>
                  <textarea class="input textarea" rows={2} maxLength={1200} placeholder="La hutte de ce soir, un truc à expliquer, une blague à caser…" value={project.note ?? ""} onInput={(ev) => { const v = (ev.target as HTMLTextAreaElement).value; update(project.id, (p) => { p.note = v || undefined; }); }} />
                </label>
                <label class="dayrow"><span>Jour du trek</span><input class="input" type="number" inputMode="numeric" min={1} max={200} value={project.day ?? ""} aria-label="Jour du trek" onInput={(ev) => { const v = Math.round(Number((ev.target as HTMLInputElement).value)); update(project.id, (p) => { p.day = v >= 1 && v <= 200 ? v : undefined; }); }} /></label>
                <label class="switchrow"><span>Copie légère pour les effets<small>Pour te détourer · environ {Math.max(1, Math.round((video.duration * 5.2) / 60))} Mo de plus</small></span><input type="checkbox" role="switch" checked={project.small !== false} onChange={() => update(project.id, (p) => { p.small = p.small === false ? undefined : false; })} /></label>
                <button type="button" class="btn btn--primary" onClick={() => void send()}><Icon name="share" size={18} />Envoyer à Claude</button>
                <p class="muted small">Un petit .zip avec ta voix et quelques images. Envoie-le dans notre conversation. Ta vidéo d'origine reste sur ton téléphone.</p>
              </div>
            </li>
            <li class={`step${got ? " is-done" : ""}`}>
              <span class="step__n" aria-hidden="true">2</span>
              <div class="step__body">
                <strong>Récupérer</strong>
                <p class="muted small">Quand je te dis que c'est prêt. Il faut du réseau pour la musique.</p>
                <button type="button" class="btn btn--primary" onClick={() => void fetchIt()}><Icon name="spark" size={18} />Récupérer de Claude</button>
                {lacking && <button type="button" class="btn" onClick={() => void getRest()}><Icon name="music" size={18} />Récupérer ce qui manque</button>}
                <label class="linkfile">
                  <input class="file-hit" type="file" accept=".json,application/json,text/plain" aria-label="Importer de Claude" onChange={(ev) => { const f = (ev.target as HTMLInputElement).files?.[0]; (ev.target as HTMLInputElement).value = ""; if (f) void f.text().then(apply); }} />
                  ou importer un fichier .json
                </label>
              </div>
            </li>
            <li class="step">
              <span class="step__n" aria-hidden="true">3</span>
              <div class="step__body">
                <strong>Vérifier et exporter</strong>
                {got ? (
                  <div class="layers">
                    {layer("captions", "Sous-titres", n.captions, n.captions > 0)}
                    {hasEnglish(project) && show.captions && (
                      <div class="langs"><Seg<SubLang> label="Langue des sous-titres" value={show.lang ?? "both"} options={[{ v: "fr", label: "Français" }, { v: "en", label: "English" }, { v: "both", label: "Les deux" }]} onChange={(lang) => setShow({ lang })} /></div>
                    )}
                    {layer("motion", n.said ? "Claude et ses motions" : "Motion design", n.said ? `${n.motion} · ${n.said} répliques` : n.motion, n.motion > 0)}
                    {e.music && layer("music", "Musique", e.music.key ? e.music.title : "pas téléchargée", !!e.music.key)}
                    {song && e.music?.key && show.music !== false && (song.key
                      ? layer("song", `«\u00a0${song.title}\u00a0»`, "en place")
                      : <label class="songpick"><input class="file-hit" type="file" multiple accept="audio/*,.mp3,.m4a,.wav,.aac" onChange={(ev) => { const f = [...((ev.target as HTMLInputElement).files ?? [])]; (ev.target as HTMLInputElement).value = ""; void pickSong(f); }} /><Icon name="music" size={18} /><span>Ajouter {names(songFiles(song))}<small>{songFiles(song).length > 1 ? "Choisis les fichiers que tu m'as envoyés, ensemble ou l'un après l'autre. Ils restent sur ton téléphone." : "Choisis le fichier que tu m'as envoyé. Il reste sur ton téléphone."}</small></span></label>)}
                    {e.music?.key && show.music !== false && volume("musicGain", "Volume de la musique")}
                    {layer("sfx", "Effets sonores", n.sfx, n.sfx > 0)}
                    {show.sfx && n.sfx > n.voice && volume("sfxGain", "Volume des effets")}
                    {show.sfx && n.voice > 0 && volume("botGain", "Voix de Claude")}
                  </div>
                ) : <p class="muted small">Regarde la vidéo ici (touche l'image), puis exporte : tout se fait sur ton téléphone, en pleine qualité.</p>}
                <button type="button" class="btn" onClick={goExport}><Icon name="share" size={18} />Exporter la vidéo</button>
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
