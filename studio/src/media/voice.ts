// The video's own sound, when Claude evened out Ewan's voice (Edit.voice): the wind's and the engines' rumble goes, the
// part of a voice that makes words clear comes up a little. The loudness line itself is levelAt (song.ts).

/** `on` false: the sound goes through untouched */
export function voiceChain(ctx: BaseAudioContext, on: boolean): { input: AudioNode; output: AudioNode; set: (on: boolean) => void } {
  const low = [0, 1].map(() => { const f = ctx.createBiquadFilter(); f.type = "highpass"; f.Q.value = 0.71; return f; }), clear = ctx.createBiquadFilter();
  clear.type = "peaking"; clear.Q.value = 0.8;
  const set = (x: boolean) => { for (const f of low) f.frequency.value = x ? 95 : 10; clear.frequency.value = 2900; clear.gain.value = x ? 3 : 0; };
  set(on); low[0].connect(low[1]).connect(clear);
  return { input: low[0], output: clear, set };
}
