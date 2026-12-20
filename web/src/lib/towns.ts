// The towns where a walker of the South Island goes to rest, resupply or wait out the weather, on the trail or off it
// (a lift away): when his position is in one and off the trail, the site says "à Nelson, hors du sentier" rather than
// only how far from the trail he is. [name, lng, lat, radius in km]; centres to within a kilometre or so.
import { haversine, type LngLat } from "./geo";

const TOWNS: [string, number, number, number][] = [
  ["Picton", 174.001, -41.2906, 5], ["Blenheim", 173.9612, -41.5134, 7], ["Havelock", 173.7668, -41.281, 3],
  ["Nelson", 173.284, -41.2706, 9], ["Richmond", 173.183, -41.3381, 5], ["Motueka", 173.011, -41.11, 5],
  ["St Arnaud", 172.8483, -41.7997, 4], ["Murchison", 172.3283, -41.8018, 5], ["Westport", 171.603, -41.754, 6],
  ["Reefton", 171.862, -42.116, 4], ["Hanmer Springs", 172.8295, -42.5222, 5], ["Kaikōura", 173.681, -42.4, 6],
  ["Greymouth", 171.2108, -42.4504, 6], ["Hokitika", 170.967, -42.717, 5], ["Arthur's Pass", 171.5626, -42.9405, 3],
  ["Christchurch", 172.6362, -43.5321, 15], ["Darfield", 172.11, -43.489, 4], ["Methven", 171.6466, -43.6324, 4],
  ["Ashburton", 171.747, -43.905, 6], ["Geraldine", 171.2416, -44.0917, 4], ["Fairlie", 170.83, -44.097, 4],
  ["Timaru", 171.255, -44.397, 7], ["Lake Tekapo", 170.4772, -44.0047, 4], ["Twizel", 170.0997, -44.2577, 4],
  ["Omarama", 169.968, -44.487, 4], ["Wānaka", 169.1351, -44.6996, 6], ["Cromwell", 169.2, -45.04, 5],
  ["Queenstown", 168.6626, -45.0312, 8], ["Glenorchy", 168.386, -44.851, 3], ["Te Anau", 167.718, -45.4144, 5],
  ["Dunedin", 170.5036, -45.8788, 10], ["Gore", 168.944, -46.099, 5], ["Riverton", 168.015, -46.353, 4],
  ["Invercargill", 168.3538, -46.4132, 9], ["Bluff", 168.3335, -46.6, 4],
];

/** The town a point is in (the nearest whose radius takes it), or null. */
export function townAt(c: LngLat): string | null {
  let best: string | null = null, bestD = Infinity;
  for (const [n, lng, lat, r] of TOWNS) {
    const d = haversine(c, [lng, lat]);
    if (d <= r * 1000 && d < bestD) { best = n; bestD = d; }
  }
  return best;
}
