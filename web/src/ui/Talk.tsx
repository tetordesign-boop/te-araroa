// "Écrivez-moi": the two ways to talk to me, high on the home page and on the "About" page. Two tiles side by side, a
// note (only I read it, in the Carnet) and a question (I answer it on the site, with the first name it was signed
// with). A tap on a tile opens its form right under the tiles; a tap on the other swaps it; "Annuler" folds it away.
// Under them, a way to the questions I've already answered.
import { useEffect, useRef, useState } from "preact/hooks";
import { t } from "../i18n";
import { Ask, ChevronRight, Pencil } from "./icons";
import { NoteToEwan } from "./NoteToEwan";
import { AskForm, loadQuestions, questions, questionsReady } from "./Questions";
import { go, hrefFor } from "./state";

type Mode = "note" | "ask";

export function TalkCard({ block = true }: { block?: boolean }) {
  const [mode, setMode] = useState<Mode | null>(null);
  const tiles = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { loadQuestions(); }, []);

  // the form that opens is brought into view if the keyboard would cover it
  useEffect(() => {
    if (!mode || !panel.current) return;
    const r = panel.current.getBoundingClientRect();
    if (r.bottom > innerHeight - 40) panel.current.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "nearest" });
  }, [mode]);

  const pick = (m: Mode) => setMode((cur) => (cur === m ? null : m));
  const close = () => {
    const was = mode;
    setMode(null);
    requestAnimationFrame(() => tiles.current?.querySelector<HTMLElement>(`[data-mode="${was}"]`)?.focus({ preventScroll: true }));
  };
  const answered = questions.value?.length ?? 0;
  const asks = questionsReady.value !== false; // (the questions not set up on the server: only the note)

  return (
    <section class={`talk${block ? " block" : ""}`} aria-labelledby="talk-title">
      <h2 class="h-section" id="talk-title">{t("talkTitle")}</h2>
      <p class="talk__lead">{t("talkLead")}</p>
      <div class={`talk__tiles${asks ? "" : " is-one"}`} ref={tiles}>
        <button class={`talk__tile talk__tile--note${mode === "note" ? " is-on" : ""}`} type="button" data-mode="note" data-sfx="tap"
          aria-expanded={mode === "note"} aria-controls="talk-panel" onClick={() => pick("note")}>
          <span class="talk__icon" aria-hidden="true"><Pencil /></span>
          <span class="talk__name">{t("talkNote")}</span>
          <span class="talk__meta">{t("talkNoteMeta")}</span>
        </button>
        {asks && (
          <button class={`talk__tile talk__tile--ask${mode === "ask" ? " is-on" : ""}`} type="button" data-mode="ask" data-sfx="tap"
            aria-expanded={mode === "ask"} aria-controls="talk-panel" onClick={() => pick("ask")}>
            <span class="talk__icon" aria-hidden="true"><Ask /></span>
            <span class="talk__name">{t("talkAsk")}</span>
            <span class="talk__meta">{t("talkAskMeta")}</span>
          </button>
        )}
      </div>
      <div id="talk-panel" ref={panel} class={mode ? `talk__panel talk__panel--${mode}` : "talk__panel"}>
        {mode === "note" && <NoteToEwan key="note" dayId={null} bare startOpen onClose={close} />}
        {mode === "ask" && <AskForm key="ask" startOpen onClose={close} />}
      </div>
      {asks && answered > 0 && (
        <a class="talk__answers" href={hrefFor({ name: "questions" })} onClick={(e) => { e.preventDefault(); go({ name: "questions" }); }}>
          <span>{t("talkAnswers")}</span>
          <span class="talk__count num">{answered === 1 ? t("questionsOne") : t("questionsMany", { n: answered })}</span>
          <ChevronRight />
        </a>
      )}
    </section>
  );
}
