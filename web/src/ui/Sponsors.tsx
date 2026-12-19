// "Les tickets du sentier": sponsor a kilometre of my Te Araroa. On the trail you pay the huts with tickets, so here
// each kilometre is one. It's chosen in the viseur (ui/Viseur.tsx): the whole trail as its skyline to get near, and a
// loupe under it, about six kilometres at a time, that rolls under the finger and comes to rest on one (or a number or
// a place typed in). The first time it rests, the kilometre's ticket comes out of the slot below, foil catching the
// light; after that its number rolls with the needle. "Je veux ce ticket" opens a small form
// inside it: the price is free (0 € is a choice like any other). With a price, the payment goes straight to Stripe and
// the ticket is given as soon as it's paid; for nothing, it's a request I accept in the Carnet. At the foot, "un coup de pouce": a small line that opens on one field, the amount people
// want to give (Stripe still lets them change it), for those who just want
// to help.
import { useEffect, useRef, useState } from "preact/hooks";
import { lang, t } from "../i18n";
import { fmtInt, typo } from "../lib/format";
import { play } from "../lib/sound";
import {
  buySpot, confirmPayment, giveGift, kmSpot, linkLabel, loadTaken, logoSrc, MAX_EUR, MIN_EUR,
  requestSpot, sweepPayments, taken, totalKm, type Paid, type Spot } from "../lib/sponsors";
import type { Lang } from "../types";
import { ChevronRight } from "./icons";
import { PageHead } from "./Pages";
import { route } from "../lib/data";
import { NoteToEwan } from "./NoteToEwan";
import { go, hrefFor, isDesktop, mapApi } from "./state";
import { kmMeta, Odo, Viseur } from "./Viseur";

// ------------------------------------------------------------------ words (first person; place names stay as they are)
const W = {
  fr: {
    lead: "Je marche 1 334 km, de Ship Cove à Bluff. Chaque kilomètre peut porter votre nom ou celui de votre marque, au prix que vous voulez, même gratuitement. Sur le sentier, on paie les refuges avec des tickets : ici, chaque kilomètre en est un.",
    kind: "Ticket du sentier",
    gets: "Votre nom ou votre logo sur la carte à ce kilomètre, avec votre lien. Et quand j'y passe, je vous envoie une photo de l'endroit.",
    near: "près de",
    free: "Libre", takenBy: "Réservé", asked: "Demandé",
    want: "Je veux ce ticket", gone: "Déjà réservé",
    who: "Votre nom ou votre marque", contact: "Pour vous joindre", contactHint: "e-mail ou Instagram", msg: "Un mot", msgHint: "facultatif, il s'affiche quand on touche votre kilomètre sur la carte",
    visit: "Voir",
    link: "Votre site ou votre Insta", linkHint: "pour le lien sous votre nom", logo: "Votre logo ou une photo", logoHint: "facultatif, il tourne sur la carte à votre kilomètre", logoPick: "Choisir une image", logoChange: "Changer",
    price: "Votre prix", priceHint: "prix libre, 0 € pour un ticket gratuit",
    pay: (n: string) => `Payer ${n} €`, send: "Prendre ce ticket gratuitement", sending: "Un instant…", cancel: "Annuler",
    secure: "Paiement sécurisé par Stripe : carte, Apple Pay ou Google Pay. Vous pouvez encore changer le montant sur la page de paiement. Le ticket est à vous dès que c'est payé.",
    needWho: "Écrivez votre nom ou celui de votre marque.", needContact: "Laissez-moi un moyen de vous joindre.", needPrice: `Le prix va de 0 à ${fmtInt(MAX_EUR, "fr")} €.`, badLogo: "Ce fichier n'est pas une image.",
    err: {
      rate: "Trop de demandes d'un coup : réessayez dans quelques minutes.", links: "Un seul lien par message, s'il vous plaît.",
      taken: "Quelqu'un vient de le prendre : choisissez-en un autre.", held: "Quelqu'un est en train de le payer : choisissez-en un autre, ou réessayez dans une demi-heure.",
      closed: "Le paiement n'est pas encore ouvert : réessayez bientôt.", error: "Ça n'est pas parti : vérifiez votre connexion et réessayez.",
    } as Record<string, string>,
    thanksFree: "Merci ! Votre nom arrive sur la carte dès que je valide, à mon prochain passage avec du réseau.",
    checking: "Je vérifie le paiement…",
    paidTitle: "Paiement reçu, merci !",
    paidTicket: (label: string) => `Le ticket « ${label} » est à vous : votre nom est déjà sur la carte, et vous passez dans la vidéo quand j'y arrive.`,
    paidConflict: "Quelqu'un a pris ce ticket juste avant vous. Je vous contacte pour vous en proposer un autre ou vous rembourser.",
    paidUnpaid: "Le paiement n'est pas encore confirmé. Si vous avez payé, votre ticket arrive dans quelques minutes.",
    paidGift: (n: string) => `Merci pour ce coup de pouce de ${n} € ! Ça m'aide vraiment sur le sentier.`,
    how: "Comment ça marche",
    steps: ["Vous choisissez votre kilomètre sur le sentier, et votre prix : celui que vous voulez, de 0 € à ce qui vous plaît.", "À 0 €, je reçois votre demande et je la valide dès que j'ai du réseau. Avec un prix, vous payez en sécurité avec Stripe (carte, Apple Pay ou Google Pay) et le kilomètre est à vous tout de suite.", "Votre logo (ou votre nom) est sur la carte, avec votre lien, et votre mot s'affiche quand on le touche. Et quand j'y passe, je vous envoie une photo de l'endroit."],
    freeNote: "Pas de budget ? Laissez le prix à 0 € : c'est un vrai ticket, avec votre logo et votre mot, comme les autres.",
    counts: (free: string, total: string) => `${free} kilomètres libres sur ${total}`,
    gift: {
      title: "Un coup de pouce",
      meta: "Juste me soutenir, du montant que vous voulez",
      amount: "Votre montant, en euros",
      give: (n: string) => `Donner ${n} €`, pick: "Entrez un montant", tooSmall: "Le montant commence à 1 €.",
    },
  },
  en: {
    lead: "I'm walking 1,334 km, from Ship Cove to Bluff. Every kilometre can carry your name or your brand's, at whatever price you like, even for free. On the trail you pay for huts with tickets: here, every kilometre is one.",
    kind: "Trail ticket",
    gets: "Your name or logo on the map at this kilometre, with your link. And when I walk through it, I send you a photo of the spot.",
    near: "near",
    free: "Free", takenBy: "Taken", asked: "Requested",
    want: "I want this ticket", gone: "Already taken",
    who: "Your name or your brand", contact: "How to reach you", contactHint: "email or Instagram", msg: "A word", msgHint: "optional, it shows when someone taps your kilometre on the map",
    visit: "Visit",
    link: "Your website or Instagram", linkHint: "for the link under your name", logo: "Your logo or a photo", logoHint: "optional, it turns on the map at your kilometre", logoPick: "Choose an image", logoChange: "Change",
    price: "Your price", priceHint: "pay what you like, €0 for a free ticket",
    pay: (n: string) => `Pay €${n}`, send: "Take this ticket for free", sending: "One moment…", cancel: "Cancel",
    secure: "Secure payment by Stripe: card, Apple Pay or Google Pay. You can still change the amount on the payment page. The ticket is yours as soon as it's paid.",
    needWho: "Write your name or your brand's.", needContact: "Leave me a way to reach you.", needPrice: `The price goes from €0 to €${fmtInt(MAX_EUR, "en")}.`, badLogo: "That file isn't an image.",
    err: {
      rate: "Too many requests at once: try again in a few minutes.", links: "One link per message, please.",
      taken: "Someone just took it: pick another one.", held: "Someone is paying for it right now: pick another one, or try again in half an hour.",
      closed: "Payments aren't open yet: try again soon.", error: "It didn't go through: check your connection and try again.",
    } as Record<string, string>,
    thanksFree: "Thank you! Your name goes on the map as soon as I confirm it, next time I have signal.",
    checking: "Checking the payment…",
    paidTitle: "Payment received, thank you!",
    paidTicket: (label: string) => `The “${label}” ticket is yours: your name is already on the map, and you're in the video when I get there.`,
    paidConflict: "Someone took this ticket just before you. I'll contact you to offer another one or refund you.",
    paidUnpaid: "The payment isn't confirmed yet. If you paid, your ticket arrives in a few minutes.",
    paidGift: (n: string) => `Thank you for this €${n} boost! It really helps on the trail.`,
    how: "How it works",
    steps: ["You pick your kilometre on the trail, and your price: whatever you like, from €0 up.", "At €0, I get your request and confirm it as soon as I have signal. With a price, you pay securely with Stripe (card, Apple Pay or Google Pay) and the kilometre is yours at once.", "Your logo (or your name) is on the map, with your link, and your word shows when someone taps it. And when I walk through it, I send you a photo of the spot."],
    freeNote: "No budget? Leave the price at €0: it's a real ticket, with your logo and your word, like the others.",
    counts: (free: string, total: string) => `${free} of ${total} kilometres still free`,
    gift: {
      title: "A helping hand",
      meta: "Just support me, with any amount you like",
      amount: "Your amount, in euros",
      give: (n: string) => `Give €${n}`, pick: "Enter an amount", tooSmall: "The amount starts at €1.",
    },
  },
};
const words = () => W[lang.value];

// ------------------------------------------------------------------ the way in
export function SponsorsRow({ block }: { block?: boolean }) {
  return (
    <div class={block ? "rows block" : "rows"}>
      <a class="row" href={hrefFor({ name: "sponsors" })} onClick={(e) => { e.preventDefault(); go({ name: "sponsors" }); }}>
        <span class="row__thumb row__thumb--empty tk-thumb" aria-hidden="true"><TicketIcon /></span>
        <span class="row__main">
          <span class="row__title">{t("sponsors")}</span>
          <span class="row__meta">{t("sponsorsMeta")}</span>
        </span>
        <ChevronRight class="row__chev" />
      </a>
    </div>
  );
}

function TicketIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round">
      <path d="M4 7.5A1.5 1.5 0 0 1 5.5 6h13A1.5 1.5 0 0 1 20 7.5V10a2 2 0 0 0 0 4v2.5a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 16.5V14a2 2 0 0 0 0-4z" />
      <path d="M14.5 6.5v11" stroke-dasharray="1.6 2.2" />
    </svg>
  );
}

// ------------------------------------------------------------------ the page
const fmtK = (km: number, l: Lang) => fmtInt(Math.round(km), l);

export function SponsorsPage({ paid }: { paid?: boolean }) {
  const l = lang.value, w = words();
  /** the kilometre under the needle, once the visitor has touched the viseur; the one it last came to rest on */
  const [live, setLive] = useState<number | null>(null);
  const [sel, setSel] = useState<Spot | null>(null);
  const [printed, setPrinted] = useState(false);
  const [shine, setShine] = useState(0);
  const viseur = useRef<HTMLDivElement>(null);
  useEffect(() => { loadTaken(true); void sweepPayments(); }, []);

  const rest = (k: number) => {
    const s = kmSpot(k);
    setLive(k);
    setSel(s);
    // beside the panel, the map goes there too (on a phone it's under the page)
    const m = mapApi.value, r = route.value;
    if (m && isDesktop.value) m.flyToPlace(r.pointAt(s.km), r, s.km);
    if (!printed) {
      // the first ticket comes out of the slot: the page goes up so that the viseur and the ticket are both in view
      setPrinted(true);
      play("open");
      window.setTimeout(() => viseur.current?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" }), 120);
    } else setShine((n) => n + 1);
  };

  const total = totalKm.value;
  const takenKms = [...taken.value.keys()].filter((id) => /^km-\d+$/.test(id)).length;

  return (
    <div class="page spage">
      <PageHead title={t("sponsors")} />
      {paid && <PaidBanner />}
      <p class="spage__lead voice">{w.lead}</p>

      <div ref={viseur} class="spage__viseur">
        <Viseur selected={sel} onMove={setLive} onRest={rest} />
      </div>

      <div class="tk-slot" aria-live="polite">
        <span class="tk-slot__mouth" aria-hidden="true" />
        <div class="tk-slot__paper">{printed && live !== null && <Ticket spot={kmSpot(live)} shine={shine} />}</div>
      </div>

      <p class="fine spage__count">{w.counts(fmtInt(Math.max(0, total - takenKms), l), fmtInt(total, l))}</p>

      <section class="block" aria-labelledby="tk-how">
        <h2 class="h-section" id="tk-how">{w.how}</h2>
        <ol class="tk-steps">{w.steps.map((s) => <li>{s}</li>)}</ol>
        <p class="fine" style={{ marginTop: "10px" }}>{w.freeNote}</p>
      </section>

      <Gift />

      {/* supporting me for nothing at all: a note */}
      <div class="block"><NoteToEwan dayId={null} /></div>

      <p class="fine block" style={{ marginTop: "20px" }}>{l === "fr" ? "Le tracé, les cols et les altitudes viennent des données du site (OpenStreetMap)." : "The route, passes and heights come from the site's data (OpenStreetMap)."}</p>
    </div>
  );
}

/** Back from Stripe: the server asks Stripe what was paid, gives the ticket if it was one, and says so. */
function PaidBanner() {
  const l = lang.value, w = words();
  const [res, setRes] = useState<Paid | "checking">("checking");
  useEffect(() => {
    let cs: string | null = null;
    try { cs = sessionStorage.getItem("ta-cs"); } catch (_) { /* private mode */ }
    if (!cs) { setRes(null); return; }
    let live = true, tries = 0;
    const ask = async () => {
      const r = await confirmPayment(cs!);
      if (!live) return;
      // (the payment can take a few seconds to settle: asked again a few times)
      if (r && r.status === "unpaid" && ++tries < 4) { window.setTimeout(ask, 2500); return; }
      setRes(r);
      if (r && r.status !== "unpaid") { try { sessionStorage.removeItem("ta-cs"); } catch (_) { /* ignore */ } }
      if (r?.kind === "ticket") loadTaken(true);
      if (r && r.status === "paid") play("signed");
    };
    void ask();
    return () => { live = false; };
  }, []);
  const euros = (c?: number) => fmtInt(Math.round((c ?? 0) / 100), l);
  const text = res === "checking" ? w.checking
    : !res ? w.paidUnpaid
    : res.kind === "gift" ? (res.status === "paid" ? w.paidGift(euros(res.amount)) : w.paidUnpaid)
    : res.status === "paid" ? w.paidTicket(res.label ?? "") : res.status === "conflict" ? w.paidConflict : w.paidUnpaid;
  const done = res !== "checking" && !!res && res.status !== "unpaid";
  const ticketPaid = res !== "checking" && !!res && res.kind === "ticket";
  return (
    <div class={`tk-paid${done ? "" : " is-waiting"}`} role="status">
      {done && <span class="tk-paid__stamp" aria-hidden="true">{l === "fr" ? "Payé" : "Paid"}</span>}
      <p>{done && ticketPaid && <b>{w.paidTitle} </b>}{text}</p>
    </div>
  );
}

/** "Un coup de pouce": one line; a tap opens it on a single field, the amount, then Stripe. */
function Gift() {
  const l = lang.value, w = words().gift;
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" | "error"; msg?: string }>({ kind: "idle" });
  const input = useRef<HTMLInputElement>(null);
  const euros = Math.round(parseFloat(value.replace(",", ".")) || 0);
  const toggle = () => {
    const next = !open; setOpen(next);
    if (next) setTimeout(() => input.current?.focus({ preventScroll: true }), 280);
  };
  const submit = async (e: Event) => {
    e.preventDefault();
    if (state.kind === "sending") return;
    if (!(euros >= 1)) { setState({ kind: "error", msg: w.tooSmall }); return; }
    setState({ kind: "sending" });
    const url = await giveGift(Math.min(euros, MAX_EUR), "", "", l);
    if (typeof url === "string" && url !== "closed") { location.href = url; return; }
    setState({ kind: "error", msg: words().err[url === "closed" ? "closed" : "error"] });
  };
  return (
    <section class={`block gift${open ? " is-open" : ""}`}>
      <button class="gift__head" type="button" aria-expanded={open} aria-controls="gift-body" data-sfx="tap" onClick={toggle}>
        <span class="gift__coin" aria-hidden="true">€</span>
        <span class="gift__main">
          <span class="gift__title" id="gift-title">{w.title}</span>
          <span class="gift__meta">{w.meta}</span>
        </span>
        <span class="gift__plus" aria-hidden="true" />
      </button>
      <div class="gift__body" id="gift-body" role="region" aria-labelledby="gift-title" inert={!open}>
        <div class="gift__inner">
          <form class="gift__form" onSubmit={submit} noValidate>
            <label class="sr-only" for="gift-amount">{w.amount}</label>
            <div class={`gift__field${l === "en" ? " gift__field--pre" : ""}`}>
              <input id="gift-amount" ref={input} class="gift__input num" type="number" inputMode="numeric" min={1} max={MAX_EUR} step={1}
                placeholder="10" value={value} onInput={(e) => { setValue((e.target as HTMLInputElement).value); if (state.kind === "error") setState({ kind: "idle" }); }} />
              <span class="gift__cur" aria-hidden="true">€</span>
            </div>
            <button class="btn btn--primary btn--block" type="submit" data-sfx="none" disabled={state.kind === "sending" || !(euros >= 1)}>
              {state.kind === "sending" ? words().sending : euros >= 1 ? w.give(fmtInt(euros, l)) : w.pick}
            </button>
            <p class="fine gift__secure">{l === "fr" ? "Paiement sécurisé par Stripe : carte, Apple Pay ou Google Pay." : "Secure payment by Stripe: card, Apple Pay or Google Pay."}</p>
            <p class={state.kind === "error" ? "form__msg is-error" : "sr-only"} role="status" aria-live="polite">{state.kind === "error" ? state.msg : ""}</p>
          </form>
        </div>
      </div>
    </section>
  );
}

// ------------------------------------------------------------------ tickets
/** a ticket number: the km */
const serial = (s: Spot) => String(s.km).padStart(4, "0");

/** what a kilometre is (the same words as the viseur's) */
const metaOf = (s: Spot, l: Lang) => kmMeta(s.km, l).text;

/** A logo chosen by the buyer, made small and square-safe here (at most 320 px, PNG on white): a few tens of kB. */
async function shrinkLogo(file: File): Promise<Blob | null> {
  if (!/^image\//.test(file.type) || file.size > 15 * 1024 * 1024) return null;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 320 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    const g = c.getContext("2d");
    if (!g) return null;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return await new Promise<Blob | null>((r) => c.toBlob(r, "image/png"));
  } catch (_) { return null; }
}

function Ticket({ spot, shine: shineN = 0 }: { spot: Spot; shine?: number }) {
  const l = lang.value, w = words();
  const owner = taken.value.get(spot.id);
  const by = owner?.name;
  const logo = logoSrc(owner);
  const el = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [who, setWho] = useState("");
  const [contact, setContact] = useState("");
  const [msg, setMsg] = useState("");
  const [link, setLink] = useState("");
  // the price is open: nothing chosen means free
  const [euros, setEuros] = useState("");
  const [mine, setMine] = useState<{ blob: Blob; url: string } | null>(null);
  const [trap, setTrap] = useState("");
  const [state, setState] = useState<{ kind: "idle" | "sending" | "error"; msg?: string }>({ kind: "idle" });
  const whoField = useRef<HTMLInputElement>(null);
  const contactField = useRef<HTMLInputElement>(null);
  const priceField = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) { untilt(); whoField.current?.focus(); } }, [open]);
  useEffect(() => () => { if (mine) URL.revokeObjectURL(mine.url); }, [mine]);
  // another kilometre: what was asked for was for the previous one
  useEffect(() => { setSent(false); setState({ kind: "idle" }); }, [spot.id]);
  // it came to rest again: the light runs over it
  useEffect(() => { if (shineN) shine(); }, [shineN]);
  const price = Math.round(parseFloat(euros.replace(",", ".").replace(/\s/g, "")) || 0);
  /** for nothing (or less than a euro, which no card can pay): a free ticket */
  const free = price < MIN_EUR;

  // the foil follows a mouse; a finger scrolls the page, so there the light sweeps once on its own
  const tilt = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || !el.current || open) return; // (a form doesn't move under the pointer)
    const r = el.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    el.current.style.setProperty("--rx", `${(0.5 - py) * 7}deg`);
    el.current.style.setProperty("--ry", `${(px - 0.5) * 9}deg`);
    el.current.style.setProperty("--gx", `${px * 100}%`);
  };
  const untilt = () => { el.current?.style.setProperty("--rx", "0deg"); el.current?.style.setProperty("--ry", "0deg"); el.current?.style.removeProperty("--gx"); };
  const shine = () => {
    const f = el.current?.querySelector<HTMLElement>(".tk__foil");
    if (!f?.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    f.animate([{ backgroundPosition: "120% 0" }, { backgroundPosition: "-40% 0" }], { duration: 900, easing: "cubic-bezier(.3,.7,.2,1)" });
  };

  const shake = (f: HTMLElement | null) => {
    if (!f?.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    f.animate([{ transform: "none" }, { transform: "translateX(-7px)" }, { transform: "translateX(6px)" }, { transform: "translateX(-3px)" }, { transform: "none" }], { duration: 320, easing: "ease-in-out" });
  };
  const pickLogo = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    (e.target as HTMLInputElement).value = "";
    if (!f) return;
    const blob = await shrinkLogo(f);
    if (!blob) { setState({ kind: "error", msg: w.badLogo }); return; }
    setMine({ blob, url: URL.createObjectURL(blob) });
    setState({ kind: "idle" });
  };
  const submit = async (e: Event) => {
    e.preventDefault();
    if (trap || state.kind === "sending") return;
    if (!who.trim()) { setState({ kind: "error", msg: w.needWho }); whoField.current?.focus(); shake(whoField.current); return; }
    if (!contact.trim()) { setState({ kind: "error", msg: w.needContact }); contactField.current?.focus(); shake(contactField.current); return; }
    if (price < 0 || price > MAX_EUR) { setState({ kind: "error", msg: w.needPrice }); priceField.current?.focus(); shake(priceField.current); return; }
    setState({ kind: "sending" });
    if (free) {
      // a ticket for nothing: on the map once I accept it in the Carnet (so a robot can't fill the map)
      const r = await requestSpot(spot, { who: who.trim(), contact: contact.trim(), link: link.trim(), offer: "0", message: msg.trim(), logo: mine?.blob ?? null }, l);
      if (r !== "ok") { setState({ kind: "error", msg: w.err[r] }); return; }
      setState({ kind: "idle" });
      setOpen(false);
      setSent(true);
      play("signed");
      // the stamp lands: the ticket gives under it
      if (el.current?.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        el.current.animate([{ transform: "none" }, { transform: "translateY(3px) scale(0.985)", offset: 0.35 }, { transform: "none" }], { duration: 420, delay: 180, easing: "ease-out" });
      }
      return;
    }
    // bought: held a moment, then straight to Stripe; back on the site the ticket is given (see PaidBanner)
    const r = await buySpot(spot, { who: who.trim(), contact: contact.trim(), link: link.trim(), message: msg.trim(), euros: price, logo: mine?.blob ?? null }, l);
    if (!r.ok) { setState({ kind: "error", msg: w.err[r.why] }); if (r.why === "taken") loadTaken(true); return; }
    play("whoosh");
    location.href = r.url;
  };

  const stamp = sent ? w.asked : by ? `${w.takenBy}` : w.free;
  return (
    <article ref={el} class={`tk${by ? " is-taken" : ""}${sent ? " is-asked" : ""}`} onPointerMove={tilt} onPointerLeave={untilt}
      onClick={(e) => { if (!(e.target as HTMLElement).closest("button, input, textarea, label, form")) shine(); }}
      aria-label={spot.name[l]}>
      <div class="tk__card">
        <div class="tk__body">
          <span class="tk__foil" aria-hidden="true" />
          <p class="tk__top"><span>{w.kind}</span><span class="num">N° <Odo value={serial(spot)} /></span></p>
          {/* the stamp floats beside the number, on the second line: whatever its size, the words go round it */}
          <h3 class="tk__name" aria-label={spot.name[l]}>
            <span aria-hidden="true">{l === "fr" ? "Kilomètre" : "Kilometre"}<br /></span>
            <span key={sent ? "asked" : by ? `t-${spot.id}` : "free"} class={`tk__stamp${sent ? " is-asked" : by ? " is-taken" : ""}`} aria-hidden="true">
              {stamp}{by && !sent ? <small>{by}</small> : null}
            </span>
            <span aria-hidden="true"><Odo value={String(spot.km)} /></span>
          </h3>
          <p class="tk__meta num" key={spot.id}>{metaOf(spot, l) || "\u00a0"}</p>
          <p class="tk__gets">{w.gets}</p>
          {owner && (logo || owner.link) && (
            <p class="tk__owner">
              {logo && <img class="tk__logo" src={logo} alt="" width={40} height={40} loading="lazy" />}
              <span><b>{owner.name}</b>{owner.link && <a href={owner.link} target="_blank" rel="noopener">{w.visit} {linkLabel(owner.link)}</a>}</span>
            </p>
          )}
          {owner?.message && <blockquote class="tk__said">{typo(owner.message)}</blockquote>}
          {(sent || by) && <span class="sr-only">{stamp}{by && !sent ? ` : ${by}` : ""}</span>}
        </div>
        <div class="tk__stub">
          {!open && !sent && (
            <button class="btn btn--primary btn--block" type="button" data-sfx="tap" disabled={!!by} onClick={() => { setOpen(true); setState({ kind: "idle" }); }}>
              {by ? w.gone : w.want}
            </button>
          )}
          {sent && <p class="tk__thanks" role="status">{w.thanksFree}</p>}
          {open && (
            <form class="form tk__form" onSubmit={submit} noValidate>
              <label class="note__label" for="tk-who">{w.who}</label>
              <input ref={whoField} id="tk-who" class="field" type="text" maxLength={60} autoComplete="organization" value={who} onInput={(e) => setWho((e.target as HTMLInputElement).value)} />
              <label class="note__label" for="tk-contact">{w.contact} <span class="tk__hint">({w.contactHint})</span></label>
              <input ref={contactField} id="tk-contact" class="field" type="text" maxLength={120} autoComplete="email" inputMode="email" value={contact} onInput={(e) => setContact((e.target as HTMLInputElement).value)} />
              <label class="note__label" for="tk-link">{w.link} <span class="tk__hint">({w.linkHint})</span></label>
              <input id="tk-link" class="field" type="text" maxLength={200} inputMode="url" autoComplete="url" autoCapitalize="none" placeholder="@…  /  monsite.com" value={link} onInput={(e) => setLink((e.target as HTMLInputElement).value)} />
              <label class="note__label" for="tk-price">{w.price} <span class="tk__hint">({w.priceHint})</span></label>
              <div class="tk__price">
                <input ref={priceField} id="tk-price" class="field num" type="number" inputMode="decimal" min={0} max={MAX_EUR} step={1} placeholder="0"
                  value={euros} onInput={(e) => { setEuros((e.target as HTMLInputElement).value); if (state.kind === "error") setState({ kind: "idle" }); }} />
                <span aria-hidden="true">€</span>
              </div>
              <span class="note__label">{w.logo} <span class="tk__hint">({w.logoHint})</span></span>
              <label class="tk__logopick">
                {mine ? <img src={mine.url} alt="" width={44} height={44} /> : <span class="tk__logoempty" aria-hidden="true" />}
                <span>{mine ? w.logoChange : w.logoPick}</span>
                <input type="file" accept="image/png,image/jpeg,image/webp,image/heic,image/heif" class="sr-only" onChange={pickLogo} />
              </label>
              <label class="note__label" for="tk-msg">{w.msg} <span class="tk__hint">({w.msgHint})</span></label>
              <textarea id="tk-msg" class="field" rows={2} maxLength={400} value={msg} onInput={(e) => setMsg((e.target as HTMLTextAreaElement).value)} />
              <input type="text" name="website" tabIndex={-1} autoComplete="off" class="sr-only" aria-hidden="true" value={trap} onInput={(e) => setTrap((e.target as HTMLInputElement).value)} />
              <div class="form__row">
                <button class="btn" type="button" data-sfx="close" onClick={() => { setOpen(false); setState({ kind: "idle" }); }}>{w.cancel}</button>
                <button class="btn btn--primary" type="submit" data-sfx="none" disabled={state.kind === "sending"}>
                  {state.kind === "sending" ? w.sending : free ? w.send : w.pay(fmtInt(price, l))}
                </button>
              </div>
              {!free && <p class="fine tk__secure">{w.secure}</p>}
              <p class={state.kind === "error" ? "form__msg is-error" : "sr-only"} role="status" aria-live="polite">{state.kind === "error" ? state.msg : ""}</p>
            </form>
          )}
        </div>
      </div>
    </article>
  );
}
