// "Publier": the month of reels, each one a picture on its day, then what's coming, what's waiting for a date, what's out.

import { useMemo, useState } from "preact/hooks";
import { videosOnly } from "../brain/edit";
import { dayKey, here, inFrance, moments, netName, NETS, shift, span, STATE, stateOf, weeks, when, type Reel } from "../publish/model";
import { account, addReel, going } from "../publish/reels";
import { reels } from "../publish/reels";
import { session } from "../publish/server";
import { go } from "../store";
import { Icon, Mark } from "./bits";
import { Tabs } from "./Tabs";

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const long = (key: string) => new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(`${key}T12:00:00Z`));

export function Publish() {
  const tz = here(), today = dayKey(Date.now(), tz), all = reels.value;
  // (this week and the three that follow; last week too when something came out then)
  const [from, setFrom] = useState(() => (all.some((r) => r.at && dayKey(r.at, tz) < weeks(today, 1)[0].key && dayKey(r.at, tz) >= shift(weeks(today, 1)[0].key, -7)) ? shift(today, -7) : today));
  const [day, setDay] = useState<string | null>(null);
  const byDay = useMemo(() => {
    const m = new Map<string, Reel[]>();
    for (const r of all) if (r.at) { const k = dayKey(r.at, tz); m.set(k, [...(m.get(k) ?? []), r].sort((a, b) => a.at! - b.at!)); }
    return m;
  }, [all]);
  const days = weeks(from, 4);
  const add = async (files: FileList | null) => {
    const f = videosOnly([...(files ?? [])])[0];
    if (!f) return;
    const id = await addReel(f, { at: day && day >= today ? (moments(Date.now(), tz, day).find((m) => m.label === "Soir en France") ?? moments(Date.now(), tz, day).at(-1))?.at ?? null : null });
    if (id) go({ name: "reel", id });
  };

  const now = Date.now(), state = (r: Reel) => stateOf(r);
  const posted = all.filter((r) => state(r) === "posted").sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  const coming = all.filter((r) => state(r) !== "posted" && r.at).sort((a, b) => a.at! - b.at!);
  const waiting = all.filter((r) => state(r) !== "posted" && !r.at);
  const groups: [string, Reel[]][] = day ? [[cap(long(day)), byDay.get(day) ?? []]] : [["À venir", coming], ["Sans date", waiting], ["Publiés", posted]];
  const open = account.value?.channels.filter((c) => c.ok) ?? [], keyed = !!session.value && !!account.value?.connected, ok = keyed && open.length > 0;

  return (
    <div class="home pub">
      <header class="pub__head">
        <div class="brand"><Mark size={22} /><h1>Publier</h1></div>
        {ok && <button type="button" class="pub__acc is-ok" onClick={() => go({ name: "accounts" })}><i />{`${open.length} réseau${open.length > 1 ? "x" : ""}`}</button>}
      </header>
      {!ok && (
        <button type="button" class="pub__link" onClick={() => go({ name: "accounts" })}>
          <span><strong>{keyed ? "Ajoute tes réseaux dans Buffer" : "Colle ta clé Buffer"}</strong><span>{keyed ? "Ta clé est enregistrée, il ne manque plus qu'eux." : "Une seule fois, et tes vidéos partent partout d'un coup."}</span></span>
          <Icon name="right" />
        </button>
      )}

      <section class="cal" aria-label="Calendrier des réels">
        <div class="cal__top">
          <strong>{span(days[0].key, days[27].key)}</strong>
          <button type="button" class="iconbtn" aria-label="Semaines précédentes" onClick={() => setFrom(shift(from, -28))}><Icon name="left" /></button>
          <button type="button" class="iconbtn" aria-label="Semaines suivantes" onClick={() => setFrom(shift(from, 28))}><Icon name="right" /></button>
        </div>
        <div class="cal__grid">
          {["lun", "mar", "mer", "jeu", "ven", "sam", "dim"].map((d) => <span class="cal__wd" key={d}>{d}</span>)}
          {days.map((c) => {
            const list = byDay.get(c.key) ?? [], r = list[0];
            return (
              <button type="button" key={c.key} aria-label={`${long(c.key)}${list.length ? `, ${list.length} réel${list.length > 1 ? "s" : ""}` : ""}`} aria-pressed={day === c.key}
                class={`cal__day${c.key < today ? " is-past" : ""}${c.key === today ? " is-today" : ""}${day === c.key ? " is-on" : ""}${r ? ` has s-${state(r)}` : ""}`}
                style={r?.thumb ? { backgroundImage: `url(${r.thumb})` } : undefined}
                onClick={() => setDay(day === c.key ? null : c.key)}>
                <span>{c.day}{c.day === 1 && <small>{new Intl.DateTimeFormat("fr-FR", { timeZone: "UTC", month: "short" }).format(new Date(`${c.key}T12:00:00Z`))}</small>}</span>
                {list.length > 1 && <em>{list.length}</em>}
              </button>
            );
          })}
        </div>
      </section>

      <label class="cta pub__cta">
        <input class="file-hit" type="file" accept="video/*,.mov,.mp4,.m4v" aria-label="Choisir un réel" onChange={(e) => { void add((e.target as HTMLInputElement).files); (e.target as HTMLInputElement).value = ""; }} />
        <Icon name="plus" size={22} /><span>{day && day >= today ? `Un réel pour le ${Number(day.slice(8))}` : "Ajouter un réel"}</span>
      </label>

      {!all.length && <p class="hint">Choisis une vidéo finie, écris sa légende une fois, donne une date : {ok ? "elle part partout toute seule." : "je te guide dans chaque appli."}</p>}
      {groups.map(([title, list]) => (list.length > 0 || day) && (
        <section class="pub__group" key={title}>
          <h2>{title}{day && <button type="button" onClick={() => setDay(null)}>Tout voir</button>}</h2>
          {!list.length && <p class="hint">Rien ce jour-là.</p>}
          {list.map((r) => <Row key={r.id} r={r} now={now} />)}
        </section>
      ))}
      <Tabs />
    </div>
  );
}

function Row({ r, now }: { r: Reel; now: number }) {
  const s = stateOf(r), g = going.value?.id === r.id ? going.value : null, fr = r.at ? inFrance(r.at) : null, rest = r.nets.filter((n) => r.posts?.[n]?.status !== "sent");
  return (
    <button type="button" class={`reel s-${s}`} onClick={() => go({ name: "reel", id: r.id })}>
      <span class="reel__pic" style={{ backgroundImage: `url(${r.thumb})` }} />
      <span class="reel__body">
        <strong>{r.name}</strong>
        <span>{r.at ? `${s === "posted" ? "Sorti " : ""}${when(r.at)}` : "Pas encore de date"}</span>
        {fr && s !== "posted" && <span class="reel__fr">{fr}</span>}
        <span class="reel__nets">
          {NETS.filter((n) => r.nets.includes(n.id)).map((n) => <i key={n.id} class={r.posts?.[n.id] ? `p-${r.posts[n.id]!.status}` : ""}>{netName(n.id)}</i>)}
        </span>
      </span>
      <span class="reel__state">{g ? (g.waiting ? "En attente du réseau" : `${Math.round(g.done * 100)} %`) : rest.length && rest.length < r.nets.length && s !== "trouble" && s !== "scheduled" ? `Reste ${rest.map(netName).join(", ")}` : s === "ready" && r.at! < now ? "À publier" : STATE[s]}</span>
      {g && <span class="reel__bar" style={{ transform: `scaleX(${Math.max(0.02, g.done)})` }} />}
    </button>
  );
}
