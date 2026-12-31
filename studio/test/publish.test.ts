import { describe, expect, it } from "vitest";
import { blocking, captionFor, dayKey, fromField, inFrance, instant, missing, moments, span, stateOf, tagsOf, toField, weeks, type Reel } from "../src/publish/model";

const NZ = "Pacific/Auckland";
const reel = (x: Partial<Reel> = {}): Reel => ({ id: "r", createdAt: 0, name: "Jour 12", title: "", text: "On a traversé.", tags: "#teararoa rando", nets: ["instagram", "youtube"], at: null, size: 1, duration: 60, width: 1080, height: 1920, thumb: "", ...x });

describe("time, here and in France", () => {
  const t = instant(NZ, 2026, 12, 31, 7);
  it("knows both clocks, summer there and winter in France", () => {
    expect(new Date(t).toISOString()).toBe("2026-12-30T18:00:00.000Z");
    expect(inFrance(t, NZ)).toBe("19 h la veille en France");
    expect(inFrance(t, "Europe/Paris")).toBeNull();
    // (April: New Zealand has left its summer time, France has taken its own)
    expect(new Date(instant("Europe/Paris", 2027, 4, 10, 19)).toISOString()).toBe("2027-04-10T17:00:00.000Z");
  });
  it("goes through the phone's date field unchanged", () => { expect(toField(t, NZ)).toBe("2026-12-31T07:00"); expect(fromField("2026-12-31T07:00", NZ)).toBe(t); expect(fromField("")).toBeNull(); });
  it("offers moments to come, on the chosen day", () => {
    const now = instant(NZ, 2026, 12, 29, 16, 50), m = moments(now, NZ);
    expect(m.map((x) => [x.label, toField(x.at, NZ)])).toEqual([["18 h ici", "2026-12-29T18:00"], ["Midi en France", "2026-12-30T00:00"], ["Soir en France", "2026-12-30T07:00"]]);
    const d = moments(now, NZ, "2027-01-03");
    expect(d.every((x) => dayKey(x.at, NZ) === "2027-01-03")).toBe(true);
    expect(d.length).toBe(3);
  });
  it("lays out weeks from Monday, across the new year", () => { const w = weeks("2026-12-31", 4); expect(w.length).toBe(28); expect(w[0].key).toBe("2026-12-28"); expect(w[27].key).toBe("2027-01-24"); expect(span(w[0].key, w[27].key)).toBe("Décembre et janvier 2027"); expect(span("2027-01-04", "2027-01-31")).toBe("Janvier 2027"); });
});
describe("words", () => {
  it("cleans the hashtags and never repeats one", () => {
    expect(tagsOf("#TeAraroa, rando  Nouvelle-Zélande #teararoa Tōtara")).toEqual(["#TeAraroa", "#rando", "#NouvelleZélande", "#Tōtara"]);
    expect(captionFor(reel(), "instagram")).toBe("On a traversé.\n\n#teararoa #rando");
    expect(captionFor(reel({ text: "Le #teararoa, jour 12" }), "instagram")).toBe("Le #teararoa, jour 12\n\n#rando");
    expect(captionFor(reel({ own: { youtube: "Autre" } }), "youtube")).toBe("Autre\n\n#teararoa #rando");
  });
  it("says what's wrong, and what really stops it", () => {
    expect(blocking(reel({ nets: [] })).length).toBe(1);
    expect(blocking(reel({ text: "a".repeat(2300) }))[0]).toContain("Instagram");
    expect(missing(reel({ duration: 200 })).length).toBe(1);
    expect(blocking(reel({ duration: 200 }))).toEqual([]);
  });
  it("stops a video too heavy for Instagram before it leaves the phone", () => {
    const heavy = { size: 316e6, nets: ["instagram", "tiktok"] as Reel["nets"] };
    expect(blocking(reel(heavy))[0]).toContain("316 Mo"); expect(blocking(reel({ ...heavy, nets: ["tiktok"] }))).toEqual([]); expect(blocking(reel({ ...heavy, size: 279e6 }))).toEqual([]);
  });
  it("knows where a reel stands", () => {
    expect(stateOf(reel())).toBe("draft");
    expect(stateOf(reel({ at: 1 }))).toBe("ready");
    expect(stateOf(reel({ job: { now: false, sent: 0 } }))).toBe("going");
    expect(stateOf(reel({ posts: { instagram: { id: "", status: "scheduled", hand: true } } }))).toBe("scheduled");
    expect(stateOf(reel({ posts: { instagram: { id: "1", status: "sent" }, youtube: { id: "2", status: "scheduled" } } }))).toBe("scheduled");
    expect(stateOf(reel({ posts: { instagram: { id: "1", status: "sent" }, youtube: { id: "2", status: "sent" } } }))).toBe("posted");
    expect(stateOf(reel({ posts: { instagram: { id: "1", status: "sent" }, youtube: { id: "", status: "error" } } }))).toBe("trouble");
  });
});
