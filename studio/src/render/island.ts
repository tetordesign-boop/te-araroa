// The South Island, the trail on it and its profile (island.json): a small file, loaded before the first frame that
// needs it.

export interface Geo { lines: { k: number; c: number[][][] }[]; coast: number[][][]; trail: number[][][]; profile: number[]; pmax: number }

let geo: Geo | null = null;
let loading: Promise<void> | null = null;
export function loadMotionAssets(): Promise<void> {
  if (geo) return Promise.resolve();
  loading ??= import("./island.json").then((m) => { geo = (m.default ?? m) as unknown as Geo; });
  return loading;
}
/** null until loaded */
export const island = () => geo;
