import { useEffect, useRef, useState } from "preact/hooks";
import { editLength, swapMoment, timeline, uid } from "../brain/montage";
import { tapTempo } from "../brain/beats";
import { chooseMusicStart } from "../brain/montage";
import { readImport, makePack, packFile, shareFile } from "../claude";
import { Player, PREVIEW_H, PREVIEW_W } from "../render/player";
import { addRushes, findSpeech, go, rebuild, removeMusic, removeProject, removeRush, say, saveNewStyle, setEdit, setMusic, setMusicFields, setRole, style, toFinish, togglePhrase, update } from "../store";
import { allPhrases, autoRole, brollFor, faceFor, needsVoice, roleOf, voiceTimeline } from "../brain/derush";
import type { Pace, Project, TextAnim, TextLayer, Transition } from "../types";
import { Field, fmt, fmt1, Icon, Seg, Slider } from "./bits";
import { ExportSheet } from "./ExportSheet";
import { applyMark, type Mark } from "./marks";
import { errText } from "../db";

type Tab = "montage" | "textes" | "son" | "rushs" | "reglages";
/** What Ewan says in his parole rushs, phrase by phrase: each can be taken out of the montage (or put back). */
function PhraseList({ project, onListen, onChange }: { project: Project; onListen: (at: number) => void; onChange: () => void }) {
  const list = allPhrases(project);
  if (!list.length) return null;
  const onTimeline = new Map(voiceTimeline(project.edit).map((v) => [`${v.clip.rushId}@${Math.round(v.clip.in * 10)}`, v.start]));
  const kept = list.filter((p) => !p.dropped);
  const said = kept.reduce((s, p) => s + p.out - p.in, 0);
  return (
    <div class="phrases">
      <h3 class="h3">Ce que tu dis · {kept.length}/{list.length} phrases · {fmt(said)}</h3>
      <p class="muted small">J'ai coupé les blancs entre les phrases. Retire celles que tu ne veux pas (une prise ratée, une répétition) : le montage se refait.</p>
      {list.map((p, i) => {
        const at = onTimeline.get(p.key);
        return (
          <div class={`phrase${p.dropped ? " is-out" : ""}`} key={p.key}>
            <span class="phrase__n">{i + 1}</span>
            <span class="phrase__body">
              <strong>{fmt1(p.out - p.in)}</strong>
              <span class="muted small">{project.rushes.find((r) => r.id === p.rushId)?.name} · {fmt1(p.in)} → {fmt1(p.out)}</span>
            </span>
            {at !== undefined && <button type="button" class="btn btn--small" onClick={() => onListen(at)}><Icon name="play" size={16} />Écouter</button>}
            <button type="button" class={`btn btn--small${p.dropped ? "" : " btn--danger"}`} onClick={() => { togglePhrase(project.id, p.key); onChange(); }}>{p.dropped ? "Remettre" : "Retirer"}</button>
          </div>
        );
      })}
    </div>
  );
}

/** The videos among dropped or picked files (a folder of rushs may hold other things). */
export function videosOnly(files: File[]): File[] {
  return files.filter((f) => f.type.startsWith("video/") || /\.(mov|mp4|m4v|webm|mkv|3gp)$/i.test(f.name));
}

export function ProjectView({ project }: { project: Project }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const playerRef = useRef<Player | null>(null);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [tab, setTab] = useState<Tab>("montage");
  const [selSeg, setSelSeg] = useState<string | null>(null);
  const [selText, setSelText] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [variant, setVariant] = useState(0);
  const [built, setBuilt] = useState(0);
  const st = style.value;
  const length = editLength(project.edit);
  const tl = timeline(project.edit);

  useEffect(() => {
    const p = new Player(canvasRef.current!);
    p.onTime = setT;
    p.onPlaying = setPlaying;
    playerRef.current = p;
    return () => { p.destroy(); playerRef.current = null; };
  }, []);
  useEffect(() => { void playerRef.current?.setProject(project, st); }, [project, st]);

  const player = () => playerRef.current!;
  const seek = (time: number) => { player().pause(); void player().seek(time); };

  // ---- dragging a text on the preview
  const drag = useRef<{ id: string; dx: number; dy: number; moved: boolean } | null>(null);
  const toCanvas = (e: PointerEvent) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * PREVIEW_W, y: ((e.clientY - r.top) / r.height) * PREVIEW_H };
  };
  const onDown = (e: PointerEvent) => {
    const p = toCanvas(e);
    const hit = [...player().boxes].reverse().find((b) => p.x >= b.x - 20 && p.x <= b.x + b.w + 20 && p.y >= b.y - 20 && p.y <= b.y + b.h + 20);
    if (!hit) return;
    const layer = project.edit.texts.find((x) => x.id === hit.id);
    if (!layer) return;
    player().pause();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { id: hit.id, dx: p.x - layer.x * PREVIEW_W, dy: p.y - layer.y * PREVIEW_H, moved: false };
    setSelText(hit.id);
    setTab("textes");
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = toCanvas(e);
    const x = Math.min(0.95, Math.max(0.05, (p.x - d.dx) / PREVIEW_W));
    const y = Math.min(0.96, Math.max(0.04, (p.y - d.dy) / PREVIEW_H));
    d.moved = true;
    // live on the canvas, saved when the finger lifts
    const layer = project.edit.texts.find((l) => l.id === d.id);
    if (layer) { layer.x = x; layer.y = y; player().redraw(); }
  };
  const onUp = () => {
    const d = drag.current;
    drag.current = null;
    if (!d) { if (playing) player().pause(); else void player().play(); return; }
    const layer = project.edit.texts.find((l) => l.id === d.id);
    if (d.moved && layer) {
      const { x, y } = layer;
      setEdit(project.id, (ed) => { const l = ed.texts.find((q) => q.id === d.id); if (l) { l.x = Math.round(x * 1000) / 1000; l.y = Math.round(y * 1000) / 1000; } });
    }
  };

  const seg = project.edit.segments.find((s) => s.id === selSeg) ?? null;
  const segIndex = seg ? project.edit.segments.indexOf(seg) : -1;
  // the derush: the words are the sound, the shots only the picture (see brain/derush.ts)
  const talk = !!project.edit.voice?.length;
  const segRush = seg ? project.rushes.find((r) => r.id === seg.rushId) : undefined;
  const isFace = talk && !!segRush && roleOf(segRush) === "parole";
  const segSpan = segIndex >= 0 ? tl[segIndex] : undefined;
  const text = project.edit.texts.find((x) => x.id === selText) ?? null;
  const beat = project.music ? 60 / project.music.bpm : 0;

  const editSeg = (change: (s: NonNullable<typeof seg>) => void) => setEdit(project.id, (ed) => { const s = ed.segments.find((x) => x.id === selSeg); if (s) change(s); });
  const editText = (change: (l: TextLayer) => void) => setEdit(project.id, (ed) => { const l = ed.texts.find((x) => x.id === selText); if (l) change(l); });
  const rush = (id: string) => project.rushes.find((r) => r.id === id);
  const thumbFor = (rushId: string, at: number) => {
    const r = rush(rushId);
    if (!r?.thumbs.length) return undefined;
    const i = Math.min(r.thumbs.length - 1, Math.max(0, Math.round((at / r.duration) * (r.thumbs.length - 1))));
    return r.thumbs[i];
  };

  const [dropping, setDropping] = useState(false);
  const addFiles = async (files: FileList | File[] | null) => {
    files = files ? videosOnly([...files]) : null;
    if (!files?.length) return;
    player().pause();
    await addRushes(project.id, [...files]);
    setBuilt((b) => b + 1);
  };

  return (
    <div class={`project${dropping ? " is-dropping" : ""}`} onDragOver={(e) => { if (e.dataTransfer?.types.includes("Files")) { e.preventDefault(); setDropping(true); } }} onDragLeave={(e) => { if (e.currentTarget === e.target) setDropping(false); }} onDrop={(e) => { e.preventDefault(); setDropping(false); void addFiles(e.dataTransfer?.files ?? null); }}>
      <header class="bar-top">
        <button type="button" class="iconbtn" aria-label="Retour" onClick={() => go({ name: "home" })}><Icon name="back" /></button>
        <input class="title-input" value={project.name} aria-label="Nom du montage" onChange={(e) => update(project.id, (p) => { p.name = (e.target as HTMLInputElement).value.trim() || p.name; })} />
        <button type="button" class="pill pill--accent" disabled={!project.edit.segments.length} onClick={() => { player().pause(); setExporting(true); }}>
          <Icon name="share" size={18} />Exporter
        </button>
      </header>

      <section class="stage">
        <div class="stage__frame">
          <canvas ref={canvasRef} class="stage__canvas" onPointerDown={onDown as never} onPointerMove={onMove as never} onPointerUp={onUp} onPointerCancel={() => { drag.current = null; }} />
          {!project.rushes.length && (
            <label class="stage__empty">
              <input class="file-hit" type="file" accept="video/*,.mov,.mp4,.m4v" multiple aria-label="Ajouter mes rushs" onChange={(e) => { void addFiles((e.target as HTMLInputElement).files); (e.target as HTMLInputElement).value = ""; }} />
              <Icon name="plus" size={30} />
              <strong>Ajouter mes rushs</strong>
              <span>Choisis tes vidéos dans Photos, ou glisse-les ici depuis un ordi : je les analyse et je monte tout seul.</span>
            </label>
          )}
          {project.rushes.length > 0 && !playing && (
            <span class="stage__play" aria-hidden="true"><Icon name="play" size={22} /></span>
          )}
        </div>
        <div class="stage__time">{fmt(t)} <span>/ {fmt(length)}</span></div>
      </section>

      {tl.length > 0 && (
        <div class="strip" role="list" aria-label="Les plans du montage">
          {tl.map(({ seg: s, start, end }, i) => (
            <button
              type="button"
              role="listitem"
              key={`${s.id}-${built}`}
              class={`strip__seg${s.id === selSeg ? " is-sel" : ""}${t >= start && t < end ? " is-now" : ""}`}
              style={{ flexGrow: end - start, backgroundImage: thumbFor(s.rushId, s.in) ? `url(${thumbFor(s.rushId, s.in)})` : undefined, animationDelay: `${i * 35}ms` }}
              onClick={() => { setSelSeg(s.id); setTab("montage"); seek(start + 0.001); }}
              aria-label={`Plan ${i + 1}, ${fmt1(end - start)}`}
            >
              {i === 0 && <span class="strip__hook">hook</span>}
            </button>
          ))}
          <div class="strip__head" style={{ left: `${length ? (t / length) * 100 : 0}%` }} />
        </div>
      )}
      {tl.length > 0 && (
        <div class="scrubwrap"><input class="scrub" type="range" min={0} max={Math.max(0.01, length)} step={0.01} value={t} aria-label="Position dans le montage" onInput={(e) => seek(Number((e.target as HTMLInputElement).value))} /></div>
      )}

      <nav class="tabs" role="tablist">
        {([["montage", "Montage"], ["textes", "Textes"], ["son", "Son"], ["rushs", "Rushs"], ["reglages", "Réglages"]] as [Tab, string][]).map(([k, label]) => (
          <button type="button" role="tab" aria-selected={tab === k} class={tab === k ? "is-on" : ""} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>

      <section class="panel">
        {tab === "montage" && (
          <div class="stack">
            {project.rushes.length === 1 && (
              <button type="button" class="finish-offer" onClick={() => { player().pause(); if (confirm("Garder cette vidéo telle quelle (déjà montée dans CapCut) et n'y ajouter que les sous-titres, le motion et les sons ?")) toFinish(project.id); }}>
                <Icon name="spark" size={20} />
                <span><strong>C'est une vidéo déjà montée ?</strong><span class="muted small">La garder telle quelle : Claude ajoute seulement les sous-titres, le motion design et les sons.</span></span>
                <Icon name="right" size={18} />
              </button>
            )}
            <div class="row">
              <button type="button" class="btn btn--primary" disabled={!project.rushes.length} onClick={() => { player().pause(); setVariant(0); rebuild(project.id, 0); setBuilt((b) => b + 1); setSelSeg(null); say("Montage refait"); void player().seek(0); }}>
                <Icon name="spark" size={18} />Monter auto
              </button>
              <button type="button" class="btn" disabled={!project.rushes.length} onClick={() => { player().pause(); const v = variant + 1; setVariant(v); rebuild(project.id, v); setBuilt((b) => b + 1); setSelSeg(null); say(`Version ${v + 1}`); void player().seek(0); }}>
                <Icon name="redo" size={18} />Autre version
              </button>
            </div>
            <p class="muted small">
              {talk
                ? `${project.edit.voice!.length} phrase${project.edit.voice!.length > 1 ? "s" : ""} gardée${project.edit.voice!.length > 1 ? "s" : ""} · ${project.edit.segments.filter((x) => roleOf(project.rushes.find((r) => r.id === x.rushId)!) === "broll").length} B-roll · ${fmt(length)} · Ma patte v${project.styleVersion}`
                : `${project.edit.segments.length} plans · ${fmt(length)}${project.music ? ` · coupes sur ${Math.round(project.music.bpm)} BPM` : ""} · Ma patte v${project.styleVersion}`}
            </p>
            {!seg && <p class="hint">Touche un plan dans la bande pour le modifier.</p>}
            {seg && (
              <div class="card-edit">
                <div class="card-edit__head">
                  <strong>Plan {segIndex + 1}{segIndex === 0 ? " · hook" : ""}</strong>
                  <span class="muted small">{rush(seg.rushId)?.name} · {fmt1(seg.out - seg.in)}</span>
                </div>
                {seg.why && <p class="why">{seg.why}</p>}
                {!talk && <div class="row">
                  <button type="button" class="btn" disabled={segIndex <= 0} onClick={() => setEdit(project.id, (ed) => { const i = ed.segments.findIndex((x) => x.id === seg.id); if (i > 0) [ed.segments[i - 1], ed.segments[i]] = [ed.segments[i], ed.segments[i - 1]]; })}><Icon name="left" size={18} />Avant</button>
                  <button type="button" class="btn" disabled={segIndex >= project.edit.segments.length - 1} onClick={() => setEdit(project.id, (ed) => { const i = ed.segments.findIndex((x) => x.id === seg.id); if (i >= 0 && i < ed.segments.length - 1) [ed.segments[i + 1], ed.segments[i]] = [ed.segments[i], ed.segments[i + 1]]; })}>Après<Icon name="right" size={18} /></button>
                  <button type="button" class="btn" onClick={() => { const s2 = swapMoment(project, project.edit, seg.id, st); if (!s2) { say("Pas d'autre moment libre dans ce rush"); return; } setEdit(project.id, (ed) => { const i = ed.segments.findIndex((x) => x.id === seg.id); if (i >= 0) ed.segments[i] = s2; }); }}><Icon name="swap" size={18} />Autre moment</button>
                </div>}
                {talk && seg && segSpan && (
                  <div class="row">
                    {isFace
                      ? <button type="button" class="btn" onClick={() => { const b = brollFor(project, project.edit, Math.round((segSpan.end - segSpan.start) * 1000) / 1000); if (!b) { say("Pas de B-roll assez long : ajoute des rushs de paysage"); return; } setEdit(project.id, (ed) => { const i = ed.segments.findIndex((x) => x.id === seg.id); if (i >= 0) ed.segments[i] = b; }); setSelSeg(b.id); }}><Icon name="swap" size={18} />Mettre un B-roll ici</button>
                      : <>
                          <button type="button" class="btn" onClick={() => { const b = brollFor(project, project.edit, Math.round((seg.out - seg.in) * 1000) / 1000, 0); if (!b) { say("Pas d'autre B-roll libre de cette longueur"); return; } setEdit(project.id, (ed) => { const i = ed.segments.findIndex((x) => x.id === seg.id); if (i >= 0) ed.segments[i] = { ...b, zoomFrom: seg.zoomFrom, zoomTo: seg.zoomTo }; }); setSelSeg(b.id); }}><Icon name="swap" size={18} />Autre B-roll</button>
                          <button type="button" class="btn" onClick={() => { const f = faceFor(project.edit, segSpan.start, segSpan.end); setEdit(project.id, (ed) => { const i = ed.segments.findIndex((x) => x.id === seg.id); if (i >= 0) ed.segments.splice(i, 1, ...f); }); setSelSeg(null); }}>Remettre ma tête</button>
                        </>}
                  </div>
                )}
                {!isFace && <div class="nudges">
                  <span>Début</span>
                  <button type="button" class="btn btn--small" onClick={() => editSeg((s) => { const d = Math.min(0.2, s.in); s.in -= d; s.out -= d; })}>−0,2 s</button>
                  <button type="button" class="btn btn--small" onClick={() => editSeg((s) => { const r = rush(s.rushId)!; const d = Math.min(0.2, r.duration - s.out); s.in += d; s.out += d; })}>+0,2 s</button>
                </div>}
                {!talk && <div class="nudges">
                  <span>Durée</span>
                  <button type="button" class="btn btn--small" onClick={() => editSeg((s) => { const d = beat || 0.2; if (s.out - s.in - d >= 0.3) s.out -= d; })}>−{beat ? "1 temps" : "0,2 s"}</button>
                  <button type="button" class="btn btn--small" onClick={() => editSeg((s) => { const r = rush(s.rushId)!; const d = beat || 0.2; if (s.out + d <= r.duration) s.out += d; else if (s.in - d >= 0) s.in -= d; else say("Le rush n'est pas plus long"); })}>+{beat ? "1 temps" : "0,2 s"}</button>
                </div>}
                <Field label="Zoom">
                  <Seg value={seg.zoomTo > seg.zoomFrom + 0.001 ? "in" : seg.zoomFrom > seg.zoomTo + 0.001 ? "out" : "none"} options={[{ v: "in", label: "Avant" }, { v: "out", label: "Arrière" }, { v: "none", label: "Fixe" }]} onChange={(v) => editSeg((s) => { const z = 1 + st.motion.zoom; if (v === "in") { s.zoomFrom = 1; s.zoomTo = z; } else if (v === "out") { s.zoomFrom = z; s.zoomTo = 1; } else { s.zoomFrom = 1; s.zoomTo = 1; } })} />
                </Field>
                <Field label="Arrivée du plan">
                  <Seg<Transition> value={seg.enter} options={[{ v: "cut", label: "Coupe" }, { v: "flash", label: "Flash" }, { v: "punch", label: "Punch" }, { v: "whip", label: "Fouet" }]} onChange={(v) => editSeg((s) => { s.enter = v; })} />
                </Field>
                {(rush(seg.rushId)?.width ?? 0) > (rush(seg.rushId)?.height ?? 1) && (
                  <Slider label="Cadrage (vidéo horizontale)" value={seg.focusX} min={0} max={1} step={0.01} format={(v) => (v < 0.4 ? "gauche" : v > 0.6 ? "droite" : "centre")} onInput={(v) => editSeg((s) => { s.focusX = v; })} />
                )}
                {!talk && <div class="row">
                  <button type="button" class="btn" onClick={() => setEdit(project.id, (ed) => { const i = ed.segments.findIndex((x) => x.id === seg.id); if (i >= 0) ed.segments.splice(i + 1, 0, { ...ed.segments[i], id: uid() }); })}><Icon name="copy" size={18} />Dupliquer</button>
                  <button type="button" class="btn btn--danger" onClick={() => { setEdit(project.id, (ed) => { ed.segments = ed.segments.filter((x) => x.id !== seg.id); }); setSelSeg(null); }}><Icon name="trash" size={18} />Retirer</button>
                </div>}
              </div>
            )}
          </div>
        )}

        {tab === "textes" && (
          <div class="stack">
            <div class="row">
              <button type="button" class="btn btn--primary" disabled={!length} onClick={() => { const id = uid(); const start = Math.min(t, Math.max(0, length - 0.5)); setEdit(project.id, (ed) => { ed.texts.push({ id, kind: "caption", text: st.text.mode === "ecran" ? "On attaque le col." : "On attaque le *col*", start, end: Math.min(length, start + 2), x: 0.5, y: st.caption.y, size: st.caption.size, anim: st.caption.anim }); }); setSelText(id); }}><Icon name="plus" size={18} />Sous-titre ici</button>
              <button type="button" class="btn" disabled={!length} onClick={() => { const id = uid(); const start = Math.min(t, Math.max(0, length - 0.5)); setEdit(project.id, (ed) => { ed.texts.push({ id, kind: "end", text: st.text.mode === "ecran" ? "À demain / sur le Te Araroa" : "La suite *demain*", start, end: Math.min(length, start + 2.5), x: 0.5, y: 0.45, size: st.hook.size * 0.85, anim: st.hook.anim }); }); setSelText(id); }}><Icon name="plus" size={18} />Titre</button>
            </div>
            <p class="hint">{st.text.mode === "ecran"
              ? "Glisse un texte sur l'aperçu pour le placer. Titres : ce qui suit « / » fait la petite ligne dessous, *mot* le met en couleur. Sous-titres : un seul style, sobre ; « / » coupe la ligne."
              : "Glisse un texte sur l'aperçu pour le placer. Pour mélanger les styles, sélectionne un mot et touche Gros, Serif, Étroit, Main ou Souligné ; « À la ligne » coupe la phrase."}</p>
            <div class="chips">
              {[...project.edit.texts].sort((a, b) => a.start - b.start).map((l) => (
                <button type="button" class={`chip${l.id === selText ? " is-on" : ""}`} onClick={() => { setSelText(l.id); seek(l.start + 0.05); }}>
                  <span class="chip__kind">{l.kind === "hook" ? "Hook" : l.kind === "label" ? "Étiquette" : l.kind === "end" ? "Titre" : "Sous-titre"}</span>
                  <span class="chip__text">{l.text || "…"}</span>
                  <span class="chip__time">{fmt1(l.start)}</span>
                </button>
              ))}
            </div>
            {text && (
              <div class="card-edit">
                <textarea ref={textRef} class="textarea" rows={2} value={text.text} onInput={(e) => { const v = (e.target as HTMLTextAreaElement).value; editText((l) => { l.text = v; }); }} />
                {st.text.mode === "mix" && (
                  <div class="marks" role="toolbar" aria-label="Style des mots sélectionnés">
                    {([["big", "Gros"], ["serif", "Serif"], ["punch", "Étroit"], ["hand", "Main"], ["under", "Souligné"], ["line", "À la ligne"]] as [Mark, string][]).map(([m, label]) => (
                      <button type="button" class={`mark mark--${m}`} onPointerDown={(e) => e.preventDefault()} onClick={() => { const ta = textRef.current; if (!ta) return; const r = applyMark(ta.value, ta.selectionStart ?? 0, ta.selectionEnd ?? 0, m); editText((l) => { l.text = r.text; }); requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(r.start, r.end); }); }}>{label}</button>
                    ))}
                  </div>
                )}
                {st.text.mode === "ecran" && text.kind !== "caption" && text.kind !== "label" && (
                  <Field label="Entrée">
                    <Seg<TextAnim> value={text.anim === "fade" || text.anim === "none" ? text.anim : "tube"} options={[{ v: "tube", label: "Écran" }, { v: "fade", label: "Fondu" }, { v: "none", label: "Aucune" }]} onChange={(v) => editText((l) => { l.anim = v; })} />
                  </Field>
                )}
                {st.text.mode !== "ecran" && <Field label="Animation">
                  <Seg<TextAnim> value={text.anim === "words" && st.text.mode === "mix" ? "build" : text.anim} options={[...(st.text.mode === "mix" ? [{ v: "build" as TextAnim, label: "Mot à mot" }, { v: "slide" as TextAnim, label: "Glisse" }] : [{ v: "words" as TextAnim, label: "Mot à mot" }]), { v: "pop", label: "Pop" }, { v: "punch", label: "Punch" }, { v: "rise", label: "Monte" }, { v: "type", label: "Machine" }, { v: "none", label: "Aucune" }]} onChange={(v) => editText((l) => { l.anim = v; })} />
                </Field>}
                <Slider label="Taille" value={text.size} min={0.025} max={0.2} step={0.002} format={(v) => `${Math.round(v * 1000) / 10} %`} onInput={(v) => editText((l) => { l.size = v; })} />
                <div class="nudges">
                  <span>{fmt1(text.start)} → {fmt1(text.end)}</span>
                  <button type="button" class="btn btn--small" onClick={() => editText((l) => { l.start = Math.min(t, l.end - 0.2); })}>Commence ici</button>
                  <button type="button" class="btn btn--small" onClick={() => editText((l) => { l.end = Math.max(t, l.start + 0.2); })}>Finit ici</button>
                </div>
                <div class="row">
                  <button type="button" class="btn" onClick={() => editText((l) => { l.x = 0.5; })}>Centrer</button>
                  <button type="button" class="btn btn--danger" onClick={() => { setEdit(project.id, (ed) => { ed.texts = ed.texts.filter((x) => x.id !== text.id); }); setSelText(null); }}><Icon name="trash" size={18} />Supprimer</button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "son" && <SoundPanel project={project} onPause={() => player().pause()} />}

        {tab === "rushs" && (
          <div class="stack">
            <label class="btn btn--primary btn--file">
              <input class="file-hit" type="file" accept="video/*,.mov,.mp4,.m4v" multiple aria-label="Ajouter des rushs" onChange={(e) => { void addFiles((e.target as HTMLInputElement).files); (e.target as HTMLInputElement).value = ""; }} />
              <Icon name="plus" size={18} />Ajouter des rushs
            </label>
            {project.rushes.some(needsVoice) && (
              <div class="card-edit">
                <p class="small">Certains rushs ont été ajoutés avant que je sache reconnaître ta voix. Je peux les réécouter pour trouver où tu parles.</p>
                <button type="button" class="btn btn--primary" onClick={() => { player().pause(); void findSpeech(project.id).then(() => setBuilt((b) => b + 1)); }}><Icon name="spark" size={18} />Chercher la parole</button>
              </div>
            )}
            <p class="hint">« Parole » : tu parles, ta voix devient la bande-son et je coupe les blancs. « B-roll » : des images que je pose par-dessus ta voix. Je devine tout seul ; touche pour corriger.</p>
            {project.rushes.map((r) => {
              const used = project.edit.segments.filter((s) => s.rushId === r.id).length;
              const role = roleOf(r);
              return (
                <div class="rush" key={r.id}>
                  <span class="rush__thumb" style={r.thumbs[1] || r.thumbs[0] ? { backgroundImage: `url(${r.thumbs[1] ?? r.thumbs[0]})` } : undefined} />
                  <span class="rush__body">
                    <strong>{r.name}</strong>
                    <span class="muted small">{fmt(r.duration)} · {r.width}×{r.height}{r.hasAudio ? "" : " · sans son"} · {used ? `${used} plan${used > 1 ? "s" : ""}` : "pas utilisé"}</span>
                    <span class="role" role="group" aria-label={`Rôle de ${r.name}`}>
                      {(["parole", "broll"] as const).map((v) => (
                        <button type="button" class={`role__opt${role === v ? " is-on" : ""}`} aria-pressed={role === v} onClick={() => { if (role === v) return; player().pause(); setRole(project.id, r.id, v === autoRole(r) ? undefined : v); setBuilt((b) => b + 1); }}>{v === "parole" ? "Parole" : "B-roll"}</button>
                      ))}
                      {!r.roleSet && <span class="role__auto">deviné</span>}
                    </span>
                  </span>
                  <button type="button" class="iconbtn" aria-label={`Retirer ${r.name}`} onClick={() => { if (confirm(`Retirer ${r.name} du projet ?`)) void removeRush(project.id, r.id); }}><Icon name="trash" size={18} /></button>
                </div>
              );
            })}
            <PhraseList project={project} onListen={(at) => { void player().seek(at).then(() => player().play()); }} onChange={() => setBuilt((b) => b + 1)} />
          </div>
        )}

        {tab === "reglages" && (
          <div class="stack">
            <Field label="Durée visée">
              <Seg<number> value={project.target} options={[15, 30, 45, 60, 90].map((v) => ({ v, label: `${v} s` }))} onChange={(v) => { update(project.id, (p) => { p.target = v; if (p.music) p.music.start = chooseMusicStart(p.music, v); }); rebuild(project.id, variant); setBuilt((b) => b + 1); }} />
            </Field>
            <Field label="Rythme">
              <Seg<Pace> value={project.pace} options={[{ v: "calme", label: "Calme" }, { v: "normal", label: "Normal" }, { v: "nerveux", label: "Nerveux" }]} onChange={(v) => { update(project.id, (p) => { p.pace = v; }); rebuild(project.id, variant); setBuilt((b) => b + 1); }} />
            </Field>
            <Field label="Jour du trek" hint="Pour l'étiquette « Jour 12 · Te Araroa ». Vide = pas d'étiquette.">
              <input class="input" type="number" inputMode="numeric" min={1} max={200} value={project.day ?? ""} onChange={(e) => { const v = Number((e.target as HTMLInputElement).value); update(project.id, (p) => { p.day = v >= 1 ? Math.round(v) : undefined; const lab = p.edit.texts.find((x) => x.kind === "label"); if (lab && p.day) lab.text = st.label.template.replace("{jour}", String(p.day)); if (!lab && p.day && st.label.show) p.edit.texts.push({ id: uid(), kind: "label", text: st.label.template.replace("{jour}", String(p.day)), start: 0, end: editLength(p.edit), x: 0.5, y: 0.075, size: 0.04, anim: "none" }); if (!p.day) p.edit.texts = p.edit.texts.filter((x) => x.kind !== "label"); }); }} />
            </Field>
            {project.styleVersion !== st.version && (
              <button type="button" class="btn" onClick={() => { rebuild(project.id, variant); setBuilt((b) => b + 1); }}>Appliquer Ma patte v{st.version}</button>
            )}
            <div class="sep" />
            <p class="muted small">Pour que je retravaille ce montage à la main : envoie-moi ce petit fichier dans notre conversation (il ne contient pas tes vidéos, seulement leurs mesures et des miniatures). Tu importes ensuite ce que je te renvoie.</p>
            <div class="row">
              <button type="button" class="btn" onClick={() => void shareFile(packFile(makePack(project, st), project.name), project.name).then((r) => r === "downloaded" && say("Fichier téléchargé"))}><Icon name="share" size={18} />Envoyer à Claude</button>
              <ImportButton project={project} onDone={() => setBuilt((b) => b + 1)} />
            </div>
            <div class="sep" />
            <button type="button" class="btn btn--danger" onClick={() => { if (confirm(`Supprimer « ${project.name} » ? (Tes vidéos restent dans Photos.)`)) { void removeProject(project.id); go({ name: "home" }); } }}><Icon name="trash" size={18} />Supprimer ce montage</button>
          </div>
        )}
      </section>

      {exporting && <ExportSheet project={project} onClose={() => setExporting(false)} />}
    </div>
  );
}

function SoundPanel({ project, onPause }: { project: Project; onPause: () => void }) {
  const m = project.music;
  const [taps, setTaps] = useState<number[]>([]);
  const length = editLength(project.edit);
  if (!m) {
    return (
      <div class="stack">
        <label class="btn btn--primary btn--file">
          <input type="file" accept="audio/*,.mp3,.m4a,.wav,.aac" hidden onChange={(e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) { onPause(); void setMusic(project.id, f); } }} />
          <Icon name="music" size={18} />Choisir une musique
        </label>
        <p class="hint">Un son que tu as le droit d'utiliser (MP3, M4A, WAV, depuis Fichiers). Je trouve son tempo et je cale les coupes dessus. Pour un son tendance d'Instagram : exporte sans musique, ajoute-le dans Instagram ou Edits.</p>
        <Slider label="Son des rushs" value={project.edit.clipVolume} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)} %`} onInput={(v) => setEdit(project.id, (e) => { e.clipVolume = v; })} />
      </div>
    );
  }
  const beat = 60 / m.bpm;
  const snap = (s: number) => Math.max(0, m.phase + Math.round((s - m.phase) / beat) * beat);
  return (
    <div class="stack">
      <div class="music">
        <Icon name="music" />
        <span class="music__name">{m.name}</span>
        <span class="muted small">{fmt(m.duration)}</span>
      </div>
      <div class="nudges">
        <span>{Math.round(m.bpm * 10) / 10} BPM</span>
        <button type="button" class="btn btn--small" onClick={() => setMusicFields(project.id, { bpm: Math.round(m.bpm / 2 * 10) / 10 })}>÷2</button>
        <button type="button" class="btn btn--small" onClick={() => setMusicFields(project.id, { bpm: Math.round(m.bpm * 2 * 10) / 10 })}>×2</button>
        <button
          type="button"
          class="btn btn--small btn--tap"
          onClick={() => {
            const now = performance.now() / 1000;
            const next = [...taps.filter((x) => now - x < 4), now];
            setTaps(next);
            const bpm = tapTempo(next);
            if (bpm && next.length >= 6) { setMusicFields(project.id, { bpm }); say(`${bpm} BPM`); }
          }}
        >Taper le tempo{taps.length ? ` (${taps.length})` : ""}</button>
      </div>
      <Slider label="Départ dans la chanson" value={m.start} min={0} max={Math.max(0, m.duration - Math.min(length, m.duration))} step={0.01} format={(v) => fmt(v)} onInput={(v) => setMusicFields(project.id, { start: snap(v) }, false)} />
      <button type="button" class="btn" onClick={() => setMusicFields(project.id, { start: chooseMusicStart(m, project.target) })}>Partie la plus forte</button>
      <Slider label="Musique" value={project.edit.musicVolume} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)} %`} onInput={(v) => setEdit(project.id, (e) => { e.musicVolume = v; })} />
      <Slider label="Son des rushs" value={project.edit.clipVolume} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)} %`} onInput={(v) => setEdit(project.id, (e) => { e.clipVolume = v; })} />
      <button type="button" class="btn btn--danger" onClick={() => { onPause(); void removeMusic(project.id); }}><Icon name="trash" size={18} />Retirer la musique</button>
    </div>
  );
}

function ImportButton({ project, onDone }: { project: Project; onDone: () => void }) {
  const apply = async (txt: string) => {
    try {
      const r = readImport(txt, project);
      if (r.type === "edit") {
        if (!confirm(`Remplacer ce montage par celui du fichier (${r.edit.segments.length} plans) ?`)) return;
        setEdit(project.id, (e) => { e.segments = r.edit.segments; e.texts = r.edit.texts; e.clipVolume = r.edit.clipVolume; e.musicVolume = r.edit.musicVolume; });
        onDone();
        say("Montage importé");
      } else {
        if (!confirm("Ce fichier contient un style. L'enregistrer comme nouvelle version de Ma patte ?")) return;
        await saveNewStyle(r.style, r.note);
      }
    } catch (e) {
      say(errText(e), 6000);
    }
  };
  return (
    <label class="btn btn--file">
      <input type="file" accept=".json,application/json,text/plain" hidden onChange={async (e) => { const f = (e.target as HTMLInputElement).files?.[0]; if (f) await apply(await f.text()); (e.target as HTMLInputElement).value = ""; }} />
      Importer de Claude
    </label>
  );
}
