import type { Style } from "./types";

/** The site's look, for the titles of the first videos and the drawings that borrow them. */
export const STYLE: Style = {
  text: { align: "center" },
  font: { titleWidth: 125, titleWeight: 900, textWidth: 100, textWeight: 500, uppercaseTitles: true },
  colors: { text: "#F4FBF9", accent: "#22EFC8", highlight: "#FF5A0A" },
};

/** Day of the trek for a date (the walk starts at Ship Cove on 17 December 2026). */
export function trekDay(date = new Date()): number | undefined {
  const start = Date.UTC(2026, 11, 17);
  const d = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 86400000) + 1;
  return d >= 1 && d <= 200 ? d : undefined;
}
