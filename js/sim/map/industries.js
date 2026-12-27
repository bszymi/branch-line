// Works on the map, and finding room for new ones.
import { N, tileAt, tx, tz, chebyshev } from './grid.js';
import { WORKS, isWet, isFlat } from './land.js';
import { INDUSTRY, OPENINGS } from '../data/index.js';

// Larger maps see several of each open.
export const openings = (r, times = 1) => Array.from({ length: times }, () => OPENINGS.map(([type, year]) => ({ type, year: year + r.int(7) - 3, month: r.int(12) }))).flat();

export function fitOut(it, id, towns, industries, occ, r) {
  const d = INDUSTRY[it.type];
  Object.assign(it, { id, stock: {}, made: 0, moved: 0, lastMade: 0, lastMoved: 0, received: 0, tile: tileAt(it.x + 1, it.z + 1) });
  it.rate = d.makes ? Math.round(Object.values(d.makes)[0] * (0.85 + r() * 0.4)) : 0;
  let best = towns[0];
  for (const t of towns) if (chebyshev(t.tile, it.tile) < chebyshev(best.tile, it.tile)) best = t;
  const base = it.name = `${best.name} ${d.name}`, taken = n => industries.some(o => o !== it && o.name === n);
  for (const word of ['New', 'Great', 'Little', 'Old']) if (taken(it.name)) it.name = `${word} ${base}`;
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) occ[tileAt(it.x + i, it.z + j)] = WORKS;
}

// A new works on the map as it is now, a fair haul from whoever it trades with. Null if there is no room.
export function openNear(w, type, r, blocked) {
  const d = INDUSTRY[type], sea = type === 'rig', made = i => Object.keys({ ...INDUSTRY[i.type].makes, ...INDUSTRY[i.type].turns });
  const partners = w.industries.filter(i => made(i).some(c => d.takes.includes(c)) || Object.keys({ ...d.makes, ...d.turns }).some(c => INDUSTRY[i.type].takes.includes(c)));
  for (const strict of [true, false]) for (let k = 0; k < 900; k++) {
    const x = 2 + r.int(N - 7), z = 2 + r.int(N - 7), mid = tileAt(x + 1, z + 1);
    let ok = true;
    for (let j = 0; j < 3 && ok; j++) for (let i = 0; i < 3 && ok; i++) {
      const t = tileAt(x + i, z + j);
      ok = !w.occ[t] && !blocked(t) && (sea ? isWet(w.h, t) : isFlat(w.h, t) && !isWet(w.h, t));
    }
    if (!ok || w.industries.some(i => chebyshev(i.tile, mid) < (strict ? 7 : 5)) || w.towns.some(t => chebyshev(t.tile, mid) < (strict ? 8 : 6))) continue;
    if (strict && partners.length && !partners.some(i => { const far = Math.abs(tx(i.tile) - x - 1) + Math.abs(tz(i.tile) - z - 1); return far >= 13 && far <= 34; })) continue;
    const it = { type, x, z };
    w.industries.push(it);
    fitOut(it, w.industries.length - 1, w.towns, w.industries, w.occ, r);
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) w.trees[tileAt(x + i, z + j)] = 0;
    return it;
  }
  return null;
}
