// The word-style chips of the text editor: pure text edits, so they are easy to test.

export type Mark = "big" | "serif" | "punch" | "hand" | "under" | "line";

/**
 * The selected words (or the word under the cursor) wrapped in the mark of a style: *serif*, **narrow**, ~hand~,
 * _underlined_, capitals for big; a second tap on the same mark takes it off. Returns the new text and selection.
 */
export function applyMark(text: string, a: number, b: number, mark: Mark): { text: string; start: number; end: number } {
  if (mark === "line") {
    const ins = " / ";
    return { text: text.slice(0, a) + ins + text.slice(b), start: a + ins.length, end: a + ins.length };
  }
  if (a === b) {
    // the word around the cursor
    while (a > 0 && !/\s/.test(text[a - 1])) a--;
    while (b < text.length && !/\s/.test(text[b])) b++;
  }
  // leave spaces out of the selection
  while (a < b && /\s/.test(text[a])) a++;
  while (b > a && /\s/.test(text[b - 1])) b--;
  if (a === b) return { text, start: a, end: b };
  let sel = text.slice(a, b);
  if (mark === "big") {
    const up = sel.toUpperCase();
    sel = sel === up ? sel.toLowerCase() : up;
    return { text: text.slice(0, a) + sel + text.slice(b), start: a, end: a + sel.length };
  }
  const m = mark === "serif" ? "*" : mark === "punch" ? "**" : mark === "hand" ? "~" : "_";
  // strip any style marks already there, then wrap (unless it was this one: then it only comes off)
  const bare = sel.replace(/^(\*\*|\*|~|_)+/, "").replace(/(\*\*|\*|~|_)+([.,!?;:…»"]*)$/, "$2");
  const had = sel.startsWith(m) && (m !== "*" || !sel.startsWith("**"));
  const out = had ? bare : `${m}${bare.replace(/([.,!?;:…»"]*)$/, "")}${m}${(/([.,!?;:…»"]*)$/.exec(bare)?.[1]) ?? ""}`;
  return { text: text.slice(0, a) + out + text.slice(b), start: a, end: a + out.length };
}
