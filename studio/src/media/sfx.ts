// Sound effects: real recorded and designed sounds (a CC0 kit made for video editing, public/sfx), not synthesised.
// A cue's time is the moment the sound lands (its sync point: the hit of a boom, the end of a reverse whoosh), so the
// sound starts a little before it. The files are part of the app (kept on the phone with the rest, offline too).
import type { SfxCue } from "../types";
import { KIT } from "./sfx-kit";

/** the sounds the first finish files used, by their old names */
const LEGACY: Record<string, string> = {
  whoosh: "whoosh-fast-soft", swish: "swish-soft", pop: "pop-medium-in", tick: "data-tick", thump: "boom-hit-soft",
  rise: "riser-1s-soft", tubeOn: "digital-power-up", tubeOff: "digital-power-down", blip: "digital-blip-subtle", ding: "tone-ding-mid",
};

/** The kit sound a cue's kind names (its own name, or an old one), or null. */
export function kitId(kind: string): string | null {
  if (Object.prototype.hasOwnProperty.call(KIT, kind)) return kind;
  return Object.prototype.hasOwnProperty.call(LEGACY, kind) ? LEGACY[kind] : null;
}
/** how long before its moment a cue's sound starts */
export const leadOf = (kind: string) => KIT[kitId(kind) ?? ""]?.at ?? 0;
/** when a cue's sound starts (may be before 0: it then starts from its middle) */
export const startOf = (c: SfxCue) => c.t - leadOf(c.kind) / (c.rate ?? 1);

const bytes = new Map<string, Promise<ArrayBuffer>>();
function load(id: string): Promise<ArrayBuffer> {
  let p = bytes.get(id);
  if (!p) {
    p = fetch(new URL(`sfx/${id}.mp3`, new URL(import.meta.env.BASE_URL, location.href))).then((r) => {
      if (!r.ok) throw new Error(String(r.status));
      return r.arrayBuffer();
    });
    p.catch(() => bytes.delete(id));
    bytes.set(id, p);
  }
  return p;
}

const decoded = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();
const decoding = new WeakMap<BaseAudioContext, Map<string, Promise<boolean>>>();
/** Gets the sounds these cues use ready in this context (live or offline), each once. Returns how many couldn't be loaded. */
export async function prepareSfx(ctx: BaseAudioContext, cues: SfxCue[]): Promise<number> {
  let done = decoded.get(ctx), busy = decoding.get(ctx);
  if (!done) { done = new Map(); decoded.set(ctx, done); }
  if (!busy) { busy = new Map(); decoding.set(ctx, busy); }
  const ids = [...new Set(cues.map((c) => kitId(c.kind)).filter((x): x is string => !!x))];
  const ok = await Promise.all(ids.map((id) => {
    if (done!.has(id)) return true;
    let p = busy!.get(id);
    if (!p) {
      p = (async () => {
        try {
          const data = (await load(id)).slice(0);   // decoding takes the buffer: a copy, the original stays for the next context
          done!.set(id, await new Promise<AudioBuffer>((res, rej) => ctx.decodeAudioData(data, res, rej)));
          return true;
        } catch (_) {
          return false;
        } finally {
          busy!.delete(id);
        }
      })();
      busy!.set(id, p);
    }
    return p;
  }));
  return ok.filter((x) => !x).length;
}

/** Plays (or schedules, in an offline mix) one cue into `dest`, its sound starting at `when` from `offset` into it.
 * False if its sound isn't ready (prepareSfx first). */
export function playCue(ctx: BaseAudioContext, dest: AudioNode, cue: SfxCue, when: number, offset = 0): boolean {
  const id = kitId(cue.kind);
  const buf = id ? decoded.get(ctx)?.get(id) : undefined;
  if (!buf || offset >= buf.duration) return false;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = cue.rate ?? 1;
  const g = ctx.createGain();
  g.gain.value = Math.max(0, Math.min(1.5, cue.gain));
  src.connect(g).connect(dest);
  src.start(Math.max(0, when), Math.max(0, offset * (cue.rate ?? 1)));
  return true;
}
