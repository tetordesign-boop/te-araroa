// "Être prévenu de chaque étape": the switch that signs this phone up for a notification each time I publish a day
// (src/lib/push.ts). Hidden until the server side is in place, and on browsers that can't; on an iPhone in Safari it
// says how to get there instead (the Home Screen first: Apple only allows it to web apps).
//
// And the same question asked once the site has opened (NotifyPrompt): a small card of glass above the navigation,
// "Je vous préviens à chaque étape ?", with "Activer" (the browser's own question comes from that tap). Once
// notifications are on on this phone, it never comes back, nor once the visitor has switched them on or off by hand;
// "Plus tard" (or a swipe down, or Échap) puts it off until the next day. On an iPhone in Safari, where they can't be
// switched on, it shows the Home Screen steps instead, once a week; inside Instagram's or Facebook's browser, the way
// out to Safari first. Never during the presentation, the flyover or the photo voyage, and not for the test robots.
import { useEffect, useRef, useState } from "preact/hooks";
import { t } from "../i18n";
import { disablePush, enablePush, pushReady, pushState, refreshPush, type PushState } from "../lib/push";
import { Bell } from "./icons";
import { arrival, introOpen, toast, trailMode, tunnelOpen } from "./state";

// ------------------------------------------------------------------ what the prompt remembers on this phone
const PROMPT_KEY = "notify-prompt-v1";
type Seen = { done?: 1; later?: number };
function readSeen(): Seen {
  try { return JSON.parse(localStorage.getItem(PROMPT_KEY) ?? "{}") ?? {}; } catch (_) { return {}; }
}
function writeSeen(s: Seen) {
  try { localStorage.setItem(PROMPT_KEY, JSON.stringify(s)); } catch (_) { /* private mode: it may ask again, that's all */ }
}
/** the visitor has decided (switched on, or on and off again by hand): the prompt is over for this phone */
const settle = () => writeSeen({ done: 1 });

type Variant = "ask" | "install" | "inapp";
/** after "Plus tard": the next day (a little under a day, so the same evening visit sees it); the steps, a week later */
const AGAIN: Record<Variant, number> = { ask: 20 * 3600_000, install: 7 * 86400_000, inapp: 7 * 86400_000 };
/** how long after the opening's trail has drawn itself it asks (about when the camera lands on me) */
const SETTLE_MS = 2500;

/** the browser inside an app (Instagram, Facebook, TikTok…): no "Add to Home Screen" there */
const inAppBrowser = () => /Instagram|FBAN|FBAV|FB_IAB|FBIOS|LinkedInApp|Snapchat|musical_ly|BytedanceWebview|\bLine\//i.test(navigator.userAgent);
/** web apps on the Home Screen can receive notifications from iOS 16.4: before that, the steps would lead nowhere */
function iosCanPush() {
  const m = navigator.userAgent.match(/OS (\d+)_(\d+)/) ?? navigator.userAgent.match(/Version\/(\d+)\.(\d+)/);
  return !m || Number(m[1]) > 16 || (Number(m[1]) === 16 && Number(m[2]) >= 4);
}
function variantFor(st: PushState): Variant | null {
  if (st === "off") return "ask";
  if (st === "install" && iosCanPush()) return inAppBrowser() ? "inapp" : "install";
  return null;
}

/** iOS's Share glyph, in the steps */
const ShareGlyph = () => (
  <svg class="nprompt__share" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M8.5 9H7a2 2 0 00-2 2v8a2 2 0 002 2h10a2 2 0 002-2v-8a2 2 0 00-2-2h-1.5M12 14V3M8.6 6.4L12 3l3.4 3.4" />
  </svg>
);
/** a sentence with "{share}" in it: the glyph goes there */
const withShare = (s: string) => {
  const [a, b] = s.split("{share}");
  return b === undefined ? s : <>{a}<ShareGlyph />{b}</>;
};

// ------------------------------------------------------------------ the switch (home, about, stats)
export function NotifyCard({ block }: { block?: boolean }) {
  useEffect(() => { refreshPush(); }, []);
  /** the bell rings once when the visitor has just switched it on */
  const [ring, setRing] = useState(false);
  const st = pushState.value;
  if (pushReady.value !== true || st === "unknown" || st === "unsupported") return null;
  const on = st === "on";
  const busy = st === "busy";
  const flip = async (want: boolean) => {
    if (want) {
      const ok = await enablePush();
      setRing(ok);
      if (ok) settle();
      toast(ok ? t("notifyDone") : pushState.peek() === "denied" ? t("notifyDenied") : t("notifyError"), 3200);
    }
    else { settle(); await disablePush(); toast(t("notifyStopped")); }
  };
  const sub = st === "install" ? t("notifyInstall") : st === "denied" ? t("notifyDenied") : busy ? t("notifyBusy") : on ? t("notifyOn") : t("notifySub");
  return (
    <div class={`notify${block ? " block" : ""}`}>
      <div class="modes__list">
        {st === "install" || st === "denied" ? (
          <div class="switchrow notify__row">
            <span class="notify__icon" aria-hidden="true"><Bell /></span>
            <span class="switchrow__text">{t("notifyTitle")}<small>{sub}</small></span>
          </div>
        ) : (
          <label class={`switchrow notify__row${busy ? " is-busy" : ""}`}>
            <span class={`notify__icon${on ? " is-on" : ""}${on && ring ? " is-ringing" : ""}`} aria-hidden="true"><Bell /></span>
            <span class="switchrow__text">{t("notifyTitle")}<small aria-live="polite">{sub}</small></span>
            <input type="checkbox" role="switch" checked={on} disabled={busy} data-sfx="none"
              onChange={(e) => flip((e.target as HTMLInputElement).checked)} />
          </label>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ the question at the opening
/** (once it has closed, it stays closed for this visit, whatever happens next) */
let closedThisVisit = false;

export function NotifyPrompt() {
  const st = pushState.value;
  const want = variantFor(st);
  const ready = pushReady.value === true;
  const busyElsewhere = introOpen.value || !!trailMode.value || tunnelOpen.value || arrival.value !== null;
  /** what the card shows: kept while it leaves, and while the browser asks (the state is "busy" then) */
  const [shown, setShown] = useState<Variant | null>(null);
  const [phase, setPhase] = useState<"in" | "done" | "out">("in");
  const [dy, setDy] = useState(0);
  /** the entrance has played: from then on the card only moves with a finger */
  const [settled, setSettled] = useState(false);
  const card = useRef<HTMLDivElement>(null);
  const drag = useRef<{ y: number; id: number; on: boolean } | null>(null);
  const forced = useRef(new URLSearchParams(location.search).has("prompt")).current;
  /** its own "Activer" is under way (the state turns "on" before the card has said so) */
  const activating = useRef(false);

  // it asks once the site has been open and calm for a few seconds
  useEffect(() => {
    if (shown || closedThisVisit || !want || !ready || busyElsewhere) return;
    if (navigator.webdriver && !forced) return;
    const seen = readSeen();
    if (!forced && (seen.done || (seen.later && Date.now() - seen.later < AGAIN[want]))) return;
    const id = window.setTimeout(() => { activating.current = false; setPhase("in"); setSettled(false); setShown(want); }, forced ? 400 : SETTLE_MS);
    return () => window.clearTimeout(id);
  }, [want, ready, busyElsewhere, shown]);

  const leave = () => {
    closedThisVisit = true;
    setPhase("out");
    window.setTimeout(() => { setShown(null); setDy(0); }, 340);
  };
  const later = () => {
    if (!shown || phase === "out") return;
    writeSeen({ ...readSeen(), later: Date.now() });
    leave();
  };
  const activate = async () => {
    if (pushState.peek() === "busy" || activating.current) return;
    activating.current = true;
    const ok = await enablePush();
    if (ok) {
      settle();
      setPhase("done"); // the bell rings, "C'est activé", and it goes
      window.setTimeout(leave, 1900);
      return;
    }
    const denied = pushState.peek() === "denied";
    if (!denied) writeSeen({ ...readSeen(), later: Date.now() });
    toast(denied ? t("notifyDenied") : t("notifyError"), 4200);
    leave();
  };

  // switched on some other way meanwhile (the switch in the sheet): nothing left to ask
  useEffect(() => { if (shown && st === "on" && phase === "in" && !activating.current) leave(); }, [st, shown, phase]);
  // Échap: later
  useEffect(() => {
    if (!shown) return;
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") later(); };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [shown, phase]);

  if (!shown || busyElsewhere) return null;

  // a swipe down puts it away (a tap on a button stays a tap: the card only follows past a few pixels)
  const down = (e: PointerEvent) => {
    if ((e.target as Element).closest("button")) return;
    drag.current = { y: e.clientY, id: e.pointerId, on: false };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const off = e.clientY - d.y;
    if (!d.on && off > 6) { d.on = true; card.current?.setPointerCapture(e.pointerId); }
    if (d.on) setDy(Math.max(0, off));
  };
  const up = (e: PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId || !d.on) return;
    if (e.clientY - d.y > 56) later();
    else setDy(0);
  };

  const busy = st === "busy";
  const done = phase === "done";
  const text = done ? t("notifyOn")
    : shown === "install" ? withShare(t("promptInstall"))
    : shown === "inapp" ? t("promptInApp")
    : t("promptSub");
  return (
    <div ref={card} class={`nprompt glass is-${phase}${settled ? " is-settled" : ""}${dy ? " is-dragging" : ""}`}
      style={dy ? { "--dy": `${dy}px` } : undefined}
      role="dialog" aria-modal="false" aria-labelledby="nprompt-title" aria-describedby="nprompt-text"
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onAnimationEnd={(e) => { if (e.target === e.currentTarget && /^nprompt-(in|fade)$/.test(e.animationName) && phase !== "out") setSettled(true); }}>
      <span class={`notify__icon nprompt__icon${done ? " is-on is-ringing" : ""}`} aria-hidden="true"><Bell /></span>
      <div class="nprompt__body">
        <p class="nprompt__title" id="nprompt-title">{done ? t("notifyDone") : t("promptTitle")}</p>
        <p class="nprompt__text" id="nprompt-text" aria-live="polite">{text}</p>
        {!done && (
          <div class="nprompt__actions">
            {shown === "ask" ? (
              <>
                <button class="btn nprompt__later" type="button" data-sfx="close" onClick={later}>{t("promptLater")}</button>
                <button class="btn btn--primary nprompt__on" type="button" data-sfx="none" disabled={busy} onClick={activate}>
                  {busy ? t("notifyBusy") : t("promptOn")}
                </button>
              </>
            ) : (
              <button class="btn btn--tint nprompt__on" type="button" data-sfx="close" onClick={later}>{t("promptOk")}</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
