// Towns: how they grow, and who lives where.
import { tileAt, tx, tz, neighbour, chebyshev, hash } from './grid.js';
import { HOUSE, ROAD, corners, isWet } from './land.js';

// Towns follow a street grid three tiles apart and fill outwards. Returns the tile that changed.
export function growTown(w, town, r, blocked) {
  const cx = tx(town.tile), cz = tz(town.tile), far = town.reach ?? 9;
  if (r() < 0.16) {
    const mine = townHouses(w, town).filter(t => chebyshev(t, town.tile) <= (far > 9 ? [0, 8, 4, 0] : [0, 4, 2, 0])[w.house[t]]);
    if (mine.length) { const t = r.pick(mine); w.house[t]++; return t; }
  }
  let best = -1, score = 1e9;
  for (let dz = -far; dz <= far; dz++) for (let dx = -far; dx <= far; dx++) {
    const t = tileAt(cx + dx, cz + dz);
    if (t < 0 || w.occ[t] || isWet(w.h, t) || blocked(t)) continue;
    const c = corners(w.h, t);
    if (Math.max(...c) - Math.min(...c) > 1) continue;
    const road = dx % 3 === 0 || dz % 3 === 0;
    if ((dx || dz) && ![0, 1, 2, 3].some(d => { const n = neighbour(t, d); return n >= 0 && w.occ[n] === ROAD; })) continue; // stay on the street
    const s = Math.hypot(dx, dz) + (road ? -0.6 : 0) + hash(cx + dx, cz + dz, w.seed) * 1.6;
    if (s < score && s < far + 0.5) { score = s; best = t; }
  }
  if (best < 0) return -1;
  const dx = tx(best) - cx, dz = tz(best) - cz;
  if (dx % 3 === 0 || dz % 3 === 0) w.occ[best] = ROAD;
  else { w.occ[best] = HOUSE; w.house[best] = Math.hypot(dx, dz) < (far > 9 ? 4 : 2) ? 2 : 1; }
  w.trees[best] = 0;
  return best;
}

export function townHouses(w, town) {
  const out = [], cx = tx(town.tile), cz = tz(town.tile), far = town.reach ?? 9;
  for (let dz = -far; dz <= far; dz++) for (let dx = -far; dx <= far; dx++) {
    const t = tileAt(cx + dx, cz + dz);
    if (t >= 0 && w.occ[t] === HOUSE && nearestTown(w, t) === town) out.push(t);
  }
  return out;
}
export function nearestTown(w, t) {
  let best = w.towns[0], d = 1e9;
  for (const o of w.towns) {
    const e = Math.hypot(tx(o.tile) - tx(t), tz(o.tile) - tz(t));
    if (e < d) { d = e; best = o; }
  }
  return best;
}
export const population = (w, town) => townHouses(w, town).reduce((n, t) => n + [0, 14, 38, 90][w.house[t]], 0);
