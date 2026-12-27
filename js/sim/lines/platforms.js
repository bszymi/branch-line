// Platforms: rows of station tiles that a train can stand along.
import { EW, PIECES, neighbour, NS } from '../map/grid.js';

// Platform tiles in line with t.
export function platformAt(g, t) {
  const id = g.stationAt[t];
  if (!(id >= 0)) return [];
  const axis = g.track[t] & 1 ? NS : EW, tiles = [t];
  for (const [d, add] of [[PIECES[axis][0], 'unshift'], [PIECES[axis][1], 'push']])
    for (let n = neighbour(t, d); n >= 0 && g.stationAt[n] === id && g.track[n] >> axis & 1; n = neighbour(n, d)) tiles[add](n);
  return tiles;
}
export const platformsOf = (g, station) => {
  const seen = new Set(), out = [];
  for (const t of station.tiles) {
    if (seen.has(t)) continue;
    const p = platformAt(g, t);
    p.forEach(u => seen.add(u));
    out.push(p);
  }
  return out;
};
