// Archivo's widths on a canvas. Safari drops the width of a canvas font ("expanded 900 40px …" is drawn at the normal
// width, and it has no ctx.fontStretch): each width the app draws is therefore a family of its own (faces.css), whose
// only width is that one, so every engine draws it.
const TAIL = '"Archivo Variable", "Archivo", system-ui, sans-serif';

/** The font families for a width in percent (62 to 125). */
export function archivo(width = 100): string {
  if (width <= 68) return `"Archivo W62", ${TAIL}`;
  if (width <= 81) return `"Archivo W75", ${TAIL}`;
  if (width <= 94) return `"Archivo W87", ${TAIL}`;
  if (width <= 106) return TAIL;
  if (width <= 118) return `"Archivo W112", ${TAIL}`;
  return `"Archivo W125", ${TAIL}`;
}

/** Sets a canvas font; the width is in the family, never in the canvas' own stretch. */
export function setFace(ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D, spec: string) {
  if ("fontStretch" in ctx) ctx.fontStretch = "normal" as CanvasFontStretch;
  ctx.font = spec;
}
