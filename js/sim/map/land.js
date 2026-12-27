// Reading the ground: heights, slopes and what stands on each tile.
// These are asked millions of times while planning a line, so they make no arrays along the way.
import { N, C, tz } from './grid.js';

export const FREE = 0, HOUSE = 1, ROAD = 2, WORKS = 3, LAB = 4;
export const corner = (x, z) => z * C + x;
const first = t => t % (N * N) + tz(t); // the north-west corner of a tile

// Corner heights of a tile: NW, NE, SE, SW
export function corners(h, t) { const i = first(t); return [h[i], h[i + 1], h[i + C + 1], h[i + C]]; }
export function highest(h, t) { const i = first(t), a = h[i], b = h[i + 1], c = h[i + C + 1], d = h[i + C], m = a > b ? a : b, n = c > d ? c : d; return m > n ? m : n; }
export function lowest(h, t) { const i = first(t), a = h[i], b = h[i + 1], c = h[i + C + 1], d = h[i + C], m = a < b ? a : b, n = c < d ? c : d; return m < n ? m : n; }

// Height of the track where it crosses a tile edge. Never below the shore, so water is bridged.
export function edgeHeight(h, t, d) {
  const i = first(t), a = d === 1 ? i + 1 : d === 2 ? i + C : i, b = d === 0 ? i + 1 : d === 3 ? i + C : i + C + 1, v = (h[a] + h[b]) / 2;
  return v < 1 ? 1 : v;
}
export const isWet = (h, t) => lowest(h, t) === 0;
export const isFlat = (h, t) => highest(h, t) === lowest(h, t);
