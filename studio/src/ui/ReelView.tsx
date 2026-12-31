// One reel: where it goes, when, with which words. Scheduled through Buffer when his networks are linked, or shared by
// hand from the phone, one network after the other, the caption already copied.

import { useEffect, useRef, useState } from "preact/hooks";
import { loadFile } from "../db";
import { shareFile } from "../claude";
import { blocking, captionFor, fromField, here, inFrance, missing, moments, NATIVE, netName, NETS, stateOf, TITLE_MAX, titleFor, toField, when, type Net, type Reel } from "../publish/model";
import { account, byHand, change, going, halt, handOnly, launch, linked, removeReel, todo, unschedule } from "../publish/reels";
import { kept } from "../publish/server";
import { go, say } from "../store";
import { fmt, Icon, Seg } from "./bits";

export function ReelView({ reel: r }: { reel: Reel }) {
  const s = stateOf(r), g = going.value?.id === r.id ? going.value : null;
  const open = Object.values(r.posts ?? {}).some((p) => !p.hand && (p.status === "scheduled" || p.status === "sending"));
  const locked = s === "going" || open || s === "posted";
  const auto = !!kept.value && !!account.value?.connected;
  // (with Buffer: only the networks that aren't linked there are left to do by hand; without it: all of them)
  const manual = auto ? handOnly(r) : r.nets, next = auto ? todo(r) : [];
  const [own, setOwn] = useState<Net | null>(null);
  const [hand, setHand] = useState(false);
  const [url, setUrl] = useState("");
  const file = useRef<File | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    let u = "";
    if (r.fileKey) void loadFile(r.fileKey).then((b) => { file.current = new File([b], "reel.mp4", { type: "video/mp4" }); u = URL.createObjectURL(file.current); setUrl(u); }).catch(() => {});
    return () => { if (u) URL.revokeObjectURL(u); };
  }, [r.fileKey]);
  const set = (f: (x: Reel) => void) => change(r.id, f), later = !!r.at && r.at > Date.now() + 15 * 60_000;
  const words = missing(r), stops = blocking(r), tab: Net | "all" = own && r.nets.includes(own) ? own : "all";
  const byHandNow = manual.length > 0 && s !== "posted" && (auto || hand || Object.values(r.posts ?? {}).some((p) => p.hand));

  // (the share sheet only opens straight after a tap: the video is ready beforehand, the caption copied on the way; the
  // networks drop the text that comes with a video)
  const share = async (n: Net) => {
    const f = file.current && new File([file.current], `${r.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "reel"}.mp4`, { type: "video/mp4" });
    if (!f) { say(r.fileKey ? "Une seconde, je prépare la vidéo" : "La vidéo n'est plus sur le téléphone"); return; }
    void navigator.clipboard?.writeText(n === "youtube" ? `${titleFor(r)}\n\n${captionFor(r, n)}` : captionFor(r, n)).then(() => say(`Légende copiée : colle-la dans ${NATIVE[n].app}`, 5000), () => {});
    const how = await shareFile(f, r.name);
    if (how === "shared") byHand(r.id, n, later ? "scheduled" : "sent");
  };
  const copy = (n: Net) => void navigator.clipboard?.writeText(n === "youtube" ? `${titleFor(r)}\n\n${captionFor(r, n)}` : captionFor(r, n)).then(() => say("Légende copiée"), () => say("Ton navigateur refuse la copie"));
  const remove = async () => {
    if (!confirm(open ? "Retirer ce réel du calendrier et l'effacer d'ici ?" : "Effacer ce réel d'ici ? (La vidéo reste dans Photos.)")) return;
    if (open && !(await unschedule(r.id))) return;
    await removeReel(r.id);
    go({ name: "publish" });
  };

  // (once it's on its way, how it's doing comes before the words)
  const first = locked || !!r.job || s === "scheduled";
  const foot = (
    <footer class="rv__foot">
        {r.job?.error ? (
          <>
            <p class="error">{r.job.error}</p>
            <div class="row"><button type="button" class="btn btn--primary" onClick={() => launch(r.id, r.job!.now)}>Réessayer</button><button type="button" class="btn" onClick={() => halt(r.id)}>Modifier</button></div>
          </>
        ) : s === "going" ? (
          <>
            <p class="rv__going">{!g ? "En file d'attente" : g.prep ? "Je prépare la vidéo" : g.waiting ? "Plus de réseau : je reprends dès qu'il revient" : g.done >= 1 ? "Vidéo envoyée, je programme" : `Envoi de la vidéo, ${Math.round(g.done * 100)} %`}</p>
            <div class="bar"><div class="bar__fill" style={{ transform: `scaleX(${Math.max(0.02, g?.done ?? 0)})` }} /></div>
            <p class="hint">Garde Rushs ouvert. Si tu le fermes, l'envoi reprend où il en était.</p>
            <button type="button" class="btn" onClick={() => halt(r.id)}>Arrêter</button>
          </>
        ) : s === "posted" ? <p class="rv__going">C'est publié partout.</p>
          : s === "scheduled" && !open ? <p class="rv__going">{r.nets.every((n) => r.posts?.[n]) ? `Tout est programmé pour ${when(r.at ?? Date.now())}. Ton téléphone peut rester éteint.` : `Reste ${r.nets.filter((n) => !r.posts?.[n]).map(netName).join(" et ")}.`}</p>
          : open ? (
            <>
              <p class="rv__going">{r.at! <= Date.now() ? "C'est en route, ça sort dans un instant" : `Programmé pour ${when(r.at!)}`}{next.length ? `, sauf ${next.map(netName).join(" et ")}` : r.at! <= Date.now() ? "" : ". Ton téléphone peut rester éteint"}.</p>
              {manual.some((n) => r.posts?.[n]?.status !== "sent") && <p class="hint">Reste {manual.filter((n) => r.posts?.[n]?.status !== "sent").map(netName).join(" et ")}, à la main plus bas.</p>}
              <div class="row">
                {next.length > 0 && <button type="button" class="btn btn--primary" onClick={() => launch(r.id, false)}>Réessayer {next.map(netName).join(" et ")}</button>}
                <button type="button" class="btn" onClick={() => void unschedule(r.id)}>Retirer pour modifier</button>
              </div>
            </>
          ) : next.length > 0 ? (
            <>
              <button type="button" class="btn btn--primary rv__go" disabled={!!stops.length || !r.at} onClick={() => launch(r.id, false)}>{r.at ? `Programmer pour ${when(r.at)}` : "Choisis une date"}</button>
              <button type="button" class="btn" disabled={!!stops.length} onClick={() => { if (confirm(`Publier maintenant sur ${next.map(netName).join(", ")} ?`)) launch(r.id, true); }}>Publier maintenant</button>
            </>
          ) : auto ? null : (
            <>
              {!byHandNow && <button type="button" class="btn btn--primary rv__go" disabled={!!stops.length} onClick={() => setHand(true)}>{later ? `Programmer pour ${when(r.at!)}` : "Publier maintenant"}</button>}
              <button type="button" class="link rv__buffer" onClick={() => go({ name: "accounts" })}>Tout envoyer d'un coup avec Buffer</button>
            </>
          )}
      </footer>
  );

  return (
    <div class="rv">
      <header class="bar-top">
        <button type="button" class="iconbtn" aria-label="Retour" onClick={() => go({ name: "publish" })}><Icon name="back" /></button>
        <input class="title-input" value={r.name} aria-label="Nom du réel (pour toi)" onInput={(e) => set((x) => { x.name = (e.target as HTMLInputElement).value; })} />
        <button type="button" class="iconbtn" aria-label="Effacer" onClick={() => void remove()}><Icon name="trash" /></button>
      </header>

      <div class="rv__top">
        <div class="rv__video" style={{ backgroundImage: `url(${r.thumb})` }}>
          {url && <video ref={video} src={url} poster={r.thumb} playsInline loop controls preload="metadata" />}
        </div>
        <fieldset class="rv__nets" disabled={locked}>
          <legend>Où</legend>
          {NETS.map((n) => {
            const on = r.nets.includes(n.id), p = r.posts?.[n.id];
            return (
              <label key={n.id} class={`net${on ? " is-on" : ""}`}>
                <input type="checkbox" checked={on} onChange={() => set((x) => { x.nets = NETS.map((m) => m.id).filter((m) => (m === n.id ? !on : x.nets.includes(m))); })} />
                <span>{n.name}<small>{p ? { scheduled: "programmé", sending: "en route", sent: p.hand ? "publié" : "en ligne", error: "refusé" }[p.status] : auto && on && !linked(n.id) ? "à la main" : ""}</small></span>
              </label>
            );
          })}
        </fieldset>
      </div>
      <p class="hint rv__info">{fmt(r.duration)} · {(r.size / 1e6).toFixed(r.size < 1e7 ? 1 : 0).replace(".", ",")} Mo</p>

      {first && foot}
      {Object.entries(r.posts ?? {}).filter(([, p]) => p.link || p.error).map(([n, p]) => (
        <p key={n} class={`rv__post${p.error ? " is-bad" : ""}`}><strong>{netName(n as Net)}</strong>{p.error ? <span>{p.error}</span> : <a href={p.link} target="_blank" rel="noreferrer">Voir le post</a>}</p>
      ))}

      <section class="rv__box">
        <h2>Quand</h2>
        {!locked && (
          <div class="chips">
            {moments(Date.now()).map((m) => (
              <button type="button" key={m.at} class={r.at === m.at ? "is-on" : ""} onClick={() => set((x) => { x.at = m.at; })}><strong>{m.label}</strong><span>{when(m.at)}</span></button>
            ))}
          </div>
        )}
        <input class="input" type="datetime-local" aria-label="Date et heure" disabled={locked} value={r.at ? toField(r.at) : ""} min={toField(Date.now())}
          onChange={(e) => { const at = fromField((e.target as HTMLInputElement).value); set((x) => { x.at = at; }); }} />
        {r.at && inFrance(r.at) && <p class="hint">Soit {inFrance(r.at)}.</p>}
      </section>

      <section class="rv__box">
        <h2>Légende</h2>
        {r.nets.length > 1 && !locked && (
          <Seg<Net | "all"> label="Pour quel réseau" value={tab} options={[{ v: "all", label: "Partout" }, ...r.nets.map((n) => ({ v: n, label: netName(n) }))]} onChange={(v) => setOwn(v === "all" ? null : v)} />
        )}
        <textarea class="textarea rv__text" rows={5} disabled={locked} aria-label="Légende"
          placeholder={tab === "all" ? "Raconte en deux lignes, comme à un pote." : `Vide : la légende commune part sur ${netName(tab)}.`}
          value={tab === "all" ? r.text : r.own?.[tab] ?? ""}
          onInput={(e) => { const v = (e.target as HTMLTextAreaElement).value; set((x) => { if (tab === "all") x.text = v; else { x.own = { ...x.own }; if (v) x.own[tab] = v; else delete x.own[tab]; } }); }} />
        <label class="note">Hashtags<input class="input" disabled={locked} value={r.tags} autocapitalize="none" onInput={(e) => set((x) => { x.tags = (e.target as HTMLInputElement).value; })} /></label>
        {r.nets.includes("youtube") && (
          <label class="note">Titre pour YouTube<input class="input" disabled={locked} maxLength={TITLE_MAX} value={r.title} placeholder={titleFor(r)} onInput={(e) => set((x) => { x.title = (e.target as HTMLInputElement).value; })} /></label>
        )}
      </section>
      {words.map((w) => <p key={w} class={`rv__warn${stops.includes(w) ? " is-bad" : ""}`}>{w}</p>)}

      {byHandNow && (
        <section class="rv__box">
          <h2>{later ? "Programmer dans chaque appli" : "Publier dans chaque appli"}</h2>
          <p class="hint">{later ? <>Donne-leur la même heure : <strong>{when(r.at!)}</strong>. Elles publient toutes seules, téléphone éteint.</> : "La légende se copie toute seule : tu n'as plus qu'à la coller."}</p>
          {manual.map((n) => {
            const p = r.posts?.[n], g_ = NATIVE[n], far = later && r.at! > Date.now() + g_.days * 86400000;
            return (
              <div key={n} class={`hand${p ? " is-done" : ""}`}>
                <div class="hand__top"><strong>{netName(n)}</strong>{p && <span>{p.status === "scheduled" ? "programmé" : "publié"}</span>}<button type="button" class={`btn btn--small${p ? "" : " btn--primary"}`} disabled={!!stops.length} onClick={() => void share(n)}><Icon name="share" size={16} />{p ? "Refaire" : "Partager"}</button></div>
                {!p && <p>{later ? g_.steps : "Colle la légende et publie."}{later && g_.need ? ` ${g_.need}` : ""}</p>}
                {!p && far && <p class="rv__warn">Trop loin pour {g_.app} : {g_.days} jours maximum.</p>}
                <div class="hand__more"><button type="button" class="link" onClick={() => copy(n)}>Copier la légende</button><button type="button" class="link" onClick={() => byHand(r.id, n, p ? null : later ? "scheduled" : "sent")}>{p ? "Pas fait, finalement" : "C'est déjà fait"}</button></div>
              </div>
            );
          })}
        </section>
      )}

      {!first && foot}
    </div>
  );
}
