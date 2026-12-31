// What Buffer passes on untouched: a sound above 128 kbit/s (among other things) makes it re-encode the whole video,
// picture included, before the network compresses it once more (support.buffer.com, "Troubleshooting video uploads",
// read on 1 Jan 2027). So the sound goes at 112, and the picture is copied as it is, not one pixel re-encoded.

import { mediabunny, openInput } from "../media/probe";
import { soundRate } from "../render/export";

/** the most a sound may weigh (its measured average, a little under Buffer's 128 000) */
export const SOUND_MAX = 126_000;

/** The same video with a sound Buffer leaves alone; null when there is nothing to change. */
export async function fit(file: Blob): Promise<Blob | null> {
  const mb = await mediabunny(), input = await openInput(file);
  try {
    const video = await input.getPrimaryVideoTrack(), audio = await input.getPrimaryAudioTrack();
    if (!video || !audio) return null;
    if (audio.codec === "aac" && (await audio.computePacketStats()).averageBitrate <= SOUND_MAX) return null;
    const bitrate = await soundRate();
    if (!bitrate) return null;
    const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: false }), target: new mb.BufferTarget() });
    const conv = await mb.Conversion.init({ input, output, tracks: "primary", audio: { codec: "aac", bitrate, numberOfChannels: 2, forceTranscode: true } });
    // (both tracks, or nothing: never a video that lost its sound or its picture)
    if (!conv.isValid || conv.discardedTracks.some((d) => d.track === video || d.track === audio)) return null;
    // (two minutes is far more than it needs: past that, the video goes as it is rather than not at all)
    const late = setTimeout(() => void conv.cancel(), 120_000);
    try { await conv.execute(); } finally { clearTimeout(late); }
    const b = (output.target as InstanceType<typeof mb.BufferTarget>).buffer;
    return b && b.byteLength > file.size * 0.5 ? new Blob([b], { type: "video/mp4" }) : null;
  } finally { input.dispose(); }
}
