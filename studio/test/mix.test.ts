import { describe, expect, it } from "vitest";
import { arrivals, parseMix } from "../src/render/mix";
import { CLASSIC_TEXT, DEFAULT_STYLE, MIX_TEXT, normalizeStyle, trekDay, upgradeStyle } from "../src/style";

const roles = (t: string) => parseMix(t).map((l) => l.map((w) => `${w.text}:${w.role}${w.under ? "_" : ""}`).join(" "));

describe("mixed type markup", () => {
  it("plain phrase stays plain", () => {
    expect(roles("on attaque le col")).toEqual(["on:plain attaque:plain le:plain col:plain"]);
  });
  it("capitals become big, the rest small", () => {
    expect(roles("why do many add CREATORS")).toEqual(["why:small do:small many:small add:small CREATORS:big"]);
  });
  it("stars: serif accent, double stars: narrow highlight in capitals", () => {
    expect(roles("add *crazy text* on **looks good** videos")).toEqual(["add:small crazy:serif text:serif on:small LOOKS:punch GOOD:punch videos:small"]);
  });
  it("punctuation after a closing mark stays with the word", () => {
    expect(roles("c'est *fou*, non ?")).toEqual(["c'est:small fou,:serif non:small ?:small"]);
  });
  it("slashes make lines, underscores underline", () => {
    expect(roles("no / it's not / just because / _DON'T_")).toEqual(["no:small", "it's:small not:small", "just:small because:small", "DON'T:big_"]);
  });
  it("handwriting and numbers", () => {
    expect(roles("~un petit extra~ 3000 km")).toEqual(["un:hand petit:hand extra:hand 3000:big km:small"]);
  });
  it("unclosed marks don't break anything", () => {
    expect(roles("*oops la suite")).toEqual(["oops:serif la:serif suite:serif"]);
  });
  it("words arrive in order, all before 70 % of the layer", () => {
    const a = arrivals(10, 2);
    expect(a[0]).toBe(0);
    expect(a[9]).toBeLessThanOrEqual(1.4 + 1e-9);
    expect(arrivals(3, 3, 0.5)).toEqual([0, 0.25, 0.5]);
  });
});

describe("style upgrade", () => {
  it("a phone that never had the site's look gets it as next version, keeping pace and label", () => {
    const v2 = normalizeStyle({ ...MIX_TEXT, version: 4, note: "x", label: { template: "J{jour}", show: true }, pacing: { hookLen: 2, minCut: 1, maxCut: 3, beatsPerCut: 4 } });
    const up = upgradeStyle([{ ...normalizeStyle({ version: 3 }), text: CLASSIC_TEXT.text }, v2])!;
    expect(up.version).toBe(5);
    expect(up.text.mode).toBe("ecran");
    expect(up.caption.anim).toBe("fade");
    expect(up.label.template).toBe("J{jour}");
    expect(up.pacing.beatsPerCut).toBe(4);
  });
  it("nothing to do once it has been offered (even if Ewan went back to an older look)", () => {
    expect(upgradeStyle([DEFAULT_STYLE, normalizeStyle({ ...MIX_TEXT, version: 2 })])).toBeNull();
  });
  it("the mode survives a round trip through a file", () => {
    expect(normalizeStyle(JSON.parse(JSON.stringify(DEFAULT_STYLE))).text.mode).toBe("ecran");
  });
  it("day 1 is the departure, 17 December", () => {
    expect(trekDay(new Date(2026, 11, 17, 9))).toBe(1);
    expect(trekDay(new Date(2026, 11, 16, 9))).toBeUndefined();
  });
});

import { cleanMarks } from "../src/render/ecran";
describe("the site's look", () => {
  it("the other looks' marks are dropped, the accent star kept", () => {
    expect(cleanMarks("le col est / encore **LOIN** ~vraiment~ _là_")).toBe("le col est / encore LOIN vraiment là");
    expect(cleanMarks("on attaque le *col*")).toBe("on attaque le *col*");
  });
});

import { applyMark } from "../src/ui/marks";
describe("word-style chips", () => {
  it("wraps the word under the cursor, and unwraps on a second tap", () => {
    const r = applyMark("on attaque le col", 16, 16, "serif");
    expect(r.text).toBe("on attaque le *col*");
    const back = applyMark(r.text, r.start, r.end, "serif");
    expect(back.text).toBe("on attaque le col");
  });
  it("capitals toggle, punctuation stays outside, line breaks insert", () => {
    expect(applyMark("c'est fou, non", 6, 10, "big").text).toBe("c'est FOU, non");
    expect(applyMark("c'est fou, non", 6, 10, "punch").text).toBe("c'est **fou**, non");
    expect(applyMark("no it's not", 2, 3, "line").text).toBe("no / it's not");
    expect(applyMark("*fou* ici", 0, 5, "punch").text).toBe("**fou** ici");
  });
});
