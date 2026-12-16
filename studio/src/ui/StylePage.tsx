import { useEffect, useRef, useState } from "preact/hooks";
import { readImport, packFile, shareFile } from "../claude";
import { drawPicture, drawTexts, fontsReady } from "../render/draw";
import { activeStyle, draftStyle, go, projects, restoreStyle, say, saveNewStyle, style, styles } from "../store";
import { CLASSIC_TEXT, ECRAN_TEXT, MIX_TEXT } from "../style";
import type { Style, TextAnim, Transition } from "../types";
import { Field, Icon, Seg, Slider } from "./bits";

const W = 540, H = 960;

export function StylePage() {
  const s = activeStyle.value;
  const saved = style.value;
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  const [note, setNote] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);

  // a picture to try the style on: a thumbnail of the latest rush, else a painted landscape
  useEffect(() => {
    const thumb = projects.value.flatMap((p) => p.rushes).map((r) => r.thumbs[2] ?? r.thumbs[0]).find(Boolean);
    if (!thumb) return;
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = thumb;
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext("2d")!;
    let alive = true;
    const paint = () => {
      if (!alive) return;
      const seg = { id: "s", rushId: "r", in: 0, out: 2, zoomFrom: 1, zoomTo: 1, focusX: 0.5, enter: "cut" as Transition };
      if (img) drawPicture(ctx, W, H, { image: img, w: img.naturalWidth, h: img.naturalHeight }, seg, 1, 2, s);
      else {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "#6f8fa3"); g.addColorStop(0.55, "#c9b99a"); g.addColorStop(0.56, "#3d5a40"); g.addColorStop(1, "#1d2e22");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);
      }
      drawTexts(ctx, W, H, [
        { id: "h", kind: "hook", text: s.text.mode === "ecran" ? "3000 km à pied / sans plan B" : s.text.mode === "mix" ? "3000 KM à pied / *sans* plan B" : "3000 km à pied *sans* plan B", start: 0, end: 9, x: 0.5, y: s.hook.y, size: s.hook.size, anim: "none" },
        { id: "l", kind: "label", text: s.label.template.replace("{jour}", "12"), start: 0, end: 9, x: 0.5, y: 0.075, size: 0.04, anim: "none" },
        { id: "c", kind: "caption", text: s.text.mode === "ecran" ? "Le col est encore loin, mais la vue en vaut la peine." : s.text.mode === "mix" ? "le col est / encore **LOIN**" : "Le col est encore loin", start: 0, end: 9, x: 0.5, y: s.caption.y, size: s.caption.size, anim: "none" },
      ], 1, s);
    };
    void fontsReady(s).then(paint);
    paint();
    return () => { alive = false; };
  }, [s, img]);

  const edit = (change: (x: Style) => void) => {
    const next = structuredClone(activeStyle.value);
    change(next);
    draftStyle.value = next;
  };

  return (
    <div class="stylepage">
      <header class="bar-top">
        <button type="button" class="iconbtn" aria-label="Retour" onClick={() => { draftStyle.value = null; go({ name: "home" }); }}><Icon name="back" /></button>
        <h1 class="bar-top__title">Ma patte <span>v{saved.version}</span></h1>
        <span />
      </header>
      <div class="stylepage__preview"><canvas ref={canvas} width={W} height={H} /></div>

      <section class="panel stack">
        <h2 class="h2">Texte</h2>
        <Field label="Typographie" hint={s.text.mode === "ecran" ? "La DA du site : les titres comme le logo (ce qui suit « / » fait la petite ligne), un seul sous-titre, sobre." : s.text.mode === "mix" ? "Plusieurs polices dans une phrase : petits mots, MAJUSCULES en gros, *serif* orange lumineux, **étroit** surligné." : "Une seule police, contour noir (la v1)."}>
          <Seg value={s.text.mode} options={[{ v: "ecran", label: "Écran" }, { v: "mix", label: "Mixte" }, { v: "classic", label: "Classique" }]} onChange={(v) => edit((x) => { Object.assign(x, structuredClone(v === "ecran" ? ECRAN_TEXT : v === "mix" ? MIX_TEXT : { ...CLASSIC_TEXT, colors: MIX_TEXT.colors })); })} />
        </Field>
        {s.text.mode === "mix" && (
          <>
            <Field label="Alignement"><Seg value={s.text.align} options={[{ v: "center", label: "Centré" }, { v: "left", label: "À gauche" }]} onChange={(v) => edit((x) => { x.text.align = v; })} /></Field>
            <Slider label="Halo des mots en couleur" value={s.text.glow} min={0} max={1} step={0.05} format={(v) => `${Math.round(v * 100)} %`} onInput={(v) => edit((x) => { x.text.glow = v; })} />
            <Field label="Dégradé cuivré sur les gros mots"><Seg value={s.text.gradient ? "oui" : "non"} options={[{ v: "oui", label: "Oui" }, { v: "non", label: "Non" }]} onChange={(v) => edit((x) => { x.text.gradient = v === "oui"; })} /></Field>
          </>
        )}

        <h2 class="h2">Titres (hook)</h2>
        {s.text.mode === "classic" && <>
        <Slider label="Largeur des lettres" value={s.font.titleWidth} min={62} max={125} step={1} format={(v) => (v < 80 ? "étroites" : v > 110 ? "larges" : "normales")} onInput={(v) => edit((x) => { x.font.titleWidth = v; })} />
        <Slider label="Graisse" value={s.font.titleWeight} min={400} max={900} step={10} onInput={(v) => edit((x) => { x.font.titleWeight = v; })} />
        <Field label="Majuscules"><Seg value={s.font.uppercaseTitles ? "oui" : "non"} options={[{ v: "oui", label: "Oui" }, { v: "non", label: "Non" }]} onChange={(v) => edit((x) => { x.font.uppercaseTitles = v === "oui"; })} /></Field>
        </>}
        <Slider label="Taille du hook" value={s.hook.size} min={0.05} max={0.2} step={0.002} format={(v) => `${Math.round(v * 1000) / 10} %`} onInput={(v) => edit((x) => { x.hook.size = v; })} />
        <Slider label="Hauteur du hook" value={s.hook.y} min={0.12} max={0.85} step={0.01} format={(v) => `${Math.round(v * 100)} %`} onInput={(v) => edit((x) => { x.hook.y = v; })} />
        <Field label="Entrée du hook"><Seg<TextAnim> value={s.hook.anim} options={s.text.mode === "ecran" ? [{ v: "tube", label: "Écran" }, { v: "fade", label: "Fondu" }, { v: "none", label: "Aucune" }] : s.text.mode === "mix" ? [{ v: "build", label: "Mot à mot" }, { v: "slide", label: "Glisse" }, { v: "punch", label: "Punch" }, { v: "pop", label: "Pop" }] : [{ v: "punch", label: "Punch" }, { v: "pop", label: "Pop" }, { v: "rise", label: "Monte" }, { v: "type", label: "Machine" }]} onChange={(v) => edit((x) => { x.hook.anim = v; })} /></Field>
        <Slider label="Durée à l'écran" value={s.hook.hold} min={1} max={5} step={0.1} format={(v) => `${v.toFixed(1).replace(".", ",")} s`} onInput={(v) => edit((x) => { x.hook.hold = v; })} />

        <h2 class="h2">Sous-titres</h2>
        {s.text.mode === "classic" && <Field label="Fond"><Seg value={s.caption.box} options={[{ v: "none", label: "Contour" }, { v: "pill", label: "Pilule" }, { v: "block", label: "Bloc" }]} onChange={(v) => edit((x) => { x.caption.box = v; })} /></Field>}
        <Slider label="Taille" value={s.caption.size} min={0.035} max={0.14} step={0.001} format={(v) => `${Math.round(v * 1000) / 10} %`} onInput={(v) => edit((x) => { x.caption.size = v; })} />
        <Slider label="Hauteur" value={s.caption.y} min={0.45} max={0.9} step={0.01} format={(v) => `${Math.round(v * 100)} %`} onInput={(v) => edit((x) => { x.caption.y = v; })} />
        {s.text.mode === "ecran" && <p class="muted small">Un seul style de sous-titre : Archivo, blanc, une ombre douce, un fondu. Rien d'autre.</p>}
        {s.text.mode !== "ecran" && <Field label="Animation"><Seg<TextAnim> value={s.caption.anim} options={s.text.mode === "mix" ? [{ v: "build", label: "Mot à mot" }, { v: "slide", label: "Glisse" }, { v: "pop", label: "Pop" }, { v: "none", label: "Aucune" }] : [{ v: "words", label: "Mot à mot" }, { v: "pop", label: "Pop" }, { v: "rise", label: "Monte" }, { v: "none", label: "Aucune" }]} onChange={(v) => edit((x) => { x.caption.anim = v; })} /></Field>}

        <h2 class="h2">Couleurs</h2>
        <div class="colors">
          {(s.text.mode === "ecran" ? ([["text", "Texte"], ["accent", "*Mot*"], ["highlight", "Point"]] as const) : s.text.mode === "mix" ? ([["text", "Texte"], ["accent", "Serif"], ["highlight", "Étroit"]] as const) : ([["text", "Texte"], ["accent", "Accent"], ["box", "Fond"], ["stroke", "Contour"]] as const)).map(([k, label]) => (
            <label class="color">
              <input type="color" value={s.colors[k]} onInput={(e) => { const v = (e.target as HTMLInputElement).value; edit((x) => { x.colors[k] = v; }); }} />
              <span>{label}</span>
            </label>
          ))}
        </div>

        <h2 class="h2">Étiquette</h2>
        <Field label="Afficher"><Seg value={s.label.show ? "oui" : "non"} options={[{ v: "oui", label: "Oui" }, { v: "non", label: "Non" }]} onChange={(v) => edit((x) => { x.label.show = v === "oui"; })} /></Field>
        <Field label="Modèle" hint="{jour} est remplacé par le jour du trek.">
          <input class="input" value={s.label.template} onChange={(e) => { const v = (e.target as HTMLInputElement).value; edit((x) => { x.label.template = v; }); }} />
        </Field>

        <h2 class="h2">Rythme et mouvement</h2>
        <Slider label="Durée du plan d'accroche" value={s.pacing.hookLen} min={0.8} max={3} step={0.1} format={(v) => `${v.toFixed(1).replace(".", ",")} s`} onInput={(v) => edit((x) => { x.pacing.hookLen = v; })} />
        <Slider label="Plan le plus court" value={s.pacing.minCut} min={0.4} max={2} step={0.1} format={(v) => `${v.toFixed(1).replace(".", ",")} s`} onInput={(v) => edit((x) => { x.pacing.minCut = Math.min(v, x.pacing.maxCut - 0.2); })} />
        <Slider label="Plan le plus long" value={s.pacing.maxCut} min={1} max={5} step={0.1} format={(v) => `${v.toFixed(1).replace(".", ",")} s`} onInput={(v) => edit((x) => { x.pacing.maxCut = Math.max(v, x.pacing.minCut + 0.2); })} />
        <Field label="Coupe tous les… (avec musique)"><Seg<number> value={s.pacing.beatsPerCut} options={[1, 2, 4].map((v) => ({ v, label: `${v} temps` }))} onChange={(v) => edit((x) => { x.pacing.beatsPerCut = v; })} /></Field>
        <Slider label="Zoom lent" value={s.motion.zoom} min={0} max={0.2} step={0.01} format={(v) => `${Math.round(v * 100)} %`} onInput={(v) => edit((x) => { x.motion.zoom = v; })} />
        <Field label="Raccord"><Seg<Transition> value={s.motion.transition} options={[{ v: "cut", label: "Coupe" }, { v: "punch", label: "Punch" }, { v: "whip", label: "Fouet" }, { v: "flash", label: "Flash" }]} onChange={(v) => edit((x) => { x.motion.transition = v; })} /></Field>
        <Field label="Flash sur le drop"><Seg value={s.motion.flashOnDrop ? "oui" : "non"} options={[{ v: "oui", label: "Oui" }, { v: "non", label: "Non" }]} onChange={(v) => edit((x) => { x.motion.flashOnDrop = v === "oui"; })} /></Field>

        <h2 class="h2">Image</h2>
        <Slider label="Contraste" value={s.grade.contrast} min={0.8} max={1.4} step={0.01} onInput={(v) => edit((x) => { x.grade.contrast = v; })} />
        <Slider label="Saturation" value={s.grade.saturation} min={0.5} max={1.6} step={0.01} onInput={(v) => edit((x) => { x.grade.saturation = v; })} />
        <Slider label="Chaleur" value={s.grade.warmth} min={-1} max={1} step={0.05} format={(v) => (v > 0.05 ? "chaud" : v < -0.05 ? "froid" : "neutre")} onInput={(v) => edit((x) => { x.grade.warmth = v; })} />

        <div class="sep" />
        <Field label="Ce qui change dans cette version">
          <input class="input" placeholder="Ex. sous-titres plus gros, hook plus haut" value={note} onInput={(e) => setNote((e.target as HTMLInputElement).value)} />
        </Field>
        <div class="row">
          <button type="button" class="btn btn--primary" disabled={!dirty} onClick={() => { void saveNewStyle(s, note); setNote(""); }}>Enregistrer la v{saved.version + 1}</button>
          <button type="button" class="btn" disabled={!dirty} onClick={() => { draftStyle.value = null; }}>Annuler</button>
        </div>

        <h2 class="h2">Historique</h2>
        <ul class="history">
          {[...styles.value].reverse().map((v) => (
            <li>
              <span><strong>v{v.version}</strong> · {v.note || "—"}</span>
              {v.version !== saved.version && <button type="button" class="btn btn--small" onClick={() => void restoreStyle(v.version)}>Revenir</button>}
            </li>
          ))}
        </ul>
        <p class="muted small">Pour que je fasse évoluer ta patte : envoie-moi ce fichier et dis-moi ce que tu veux changer. Importe ensuite la version que je te renvoie.</p>
        <div class="row">
          <button type="button" class="btn" onClick={() => void shareFile(packFile({ kind: "rushs-style", app: "Rushs", v: 1, style: saved }, `ma-patte-v${saved.version}`), "Ma patte")}><Icon name="share" size={18} />Envoyer à Claude</button>
          <label class="btn btn--file">
            <input type="file" accept=".json,application/json,text/plain" hidden onChange={async (e) => {
              const f = (e.target as HTMLInputElement).files?.[0];
              (e.target as HTMLInputElement).value = "";
              if (!f) return;
              try {
                const r = readImport(await f.text(), null);
                if (r.type !== "style") throw new Error("Ce fichier contient un montage, pas un style : importe-le depuis le projet");
                draftStyle.value = { ...r.style, version: saved.version, note: r.note };
                setNote(r.note);
                say("Style importé : regarde l'aperçu, puis enregistre-le");
              } catch (err) { say((err as Error).message, 6000); }
            }} />
            Importer de Claude
          </label>
        </div>
      </section>
    </div>
  );
}
