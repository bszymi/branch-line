// Map generation: hills, water, towns, industries and trees.
import { N, tileAt, neighbour, tx, tz, hash, rng, chebyshev } from './grid.js';
import { INDUSTRY, OPENINGS } from './data.js';

export const FREE = 0, HOUSE = 1, ROAD = 2, WORKS = 3, LAB = 4;
const C = N + 1;
export const corner = (x, z) => z * C + x;

// Corner heights of a tile: NW, NE, SE, SW
export function corners(h, t) {
  const x = tx(t), z = tz(t), i = corner(x, z);
  return [h[i], h[i + 1], h[i + C + 1], h[i + C]];
}
const EDGE = [[0, 1], [1, 2], [3, 2], [0, 3]];

// Height of the track where it crosses a tile edge. Never below the shore, so water is bridged.
export function edgeHeight(h, t, d) {
  const c = corners(h, t);
  return Math.max(1, (c[EDGE[d][0]] + c[EDGE[d][1]]) / 2);
}
export const isWet = (h, t) => Math.min(...corners(h, t)) === 0;
export const isFlat = (h, t) => { const c = corners(h, t); return Math.max(...c) === Math.min(...c); };

function noise(x, z, seed) {
  const x0 = Math.floor(x), z0 = Math.floor(z), f = x - x0, g = z - z0;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  const a = hash(x0, z0, seed), b = hash(x0 + 1, z0, seed), c = hash(x0, z0 + 1, seed), d = hash(x0 + 1, z0 + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm = (x, z, seed) =>
  noise(x, z, seed) * 0.55 + noise(x * 2.1, z * 2.1, seed + 1) * 0.3 + noise(x * 4.3, z * 4.3, seed + 2) * 0.15;

// Lower corners until no two neighbours differ by more than one level.
function relax(h) {
  for (let again = true; again;) {
    again = false;
    for (let z = 0; z < C; z++) for (let x = 0; x < C; x++) {
      const i = corner(x, z);
      let m = h[i];
      if (x) m = Math.min(m, h[i - 1] + 1);
      if (z) m = Math.min(m, h[i - C] + 1);
      if (x < N) m = Math.min(m, h[i + 1] + 1);
      if (z < N) m = Math.min(m, h[i + C] + 1);
      if (m < h[i]) { h[i] = m; again = true; }
    }
  }
}

function makeHeights(seed) {
  const h = new Uint8Array(C * C);
  for (let z = 0; z < C; z++) for (let x = 0; x < C; x++) {
    const hills = fbm(x / 17, z / 17, seed);
    const river = Math.abs(fbm(x / 26 + 40, z / 26 + 9, seed + 50) - 0.5);
    let v = 1 + Math.max(0, hills - 0.42) * 13;
    if (hills < 0.24) v = 0;
    if (river < 0.018) v = 0;
    else if (river < 0.07) v = Math.min(v, 1 + (river - 0.018) * 30);
    h[corner(x, z)] = Math.max(0, Math.min(7, Math.round(v)));
  }
  relax(h);
  return h;
}

// A square site is usable when dry and nearly level; it is then cut down to one level.
function siteOk(h, x, z, size) {
  if (x < 2 || z < 2 || x + size > N - 2 || z + size > N - 2) return false;
  let lo = 9, hi = 0;
  for (let j = 0; j <= size; j++) for (let i = 0; i <= size; i++) {
    const v = h[corner(x + i, z + j)];
    lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  return lo >= 1 && hi - lo <= 1;
}
function level(h, x, z, size) {
  let lo = 9;
  for (let j = 0; j <= size; j++) for (let i = 0; i <= size; i++) lo = Math.min(lo, h[corner(x + i, z + j)]);
  for (let j = 0; j <= size; j++) for (let i = 0; i <= size; i++) h[corner(x + i, z + j)] = lo;
  relax(h);
}

const FIRST = ['Alder', 'Bracken', 'Copper', 'Dun', 'Elder', 'Fern', 'Gorse', 'Hazel', 'Kings', 'Lang', 'Marsh', 'Nether', 'Otter', 'Pen', 'Raven', 'Sallow', 'Thorn', 'Upper', 'Wether', 'Yarrow'];
const LAST = ['ford', 'holt', 'wick', 'mere', 'bridge', 'combe', 'stead', 'worth', 'bury', 'dale', 'ham', 'thorpe'];

export function generate(seed) {
  for (let k = 0; k < 200; k++) {
    const w = attempt((seed + k * 7919) | 0);
    if (w) return w;
  }
  throw new Error('Could not generate a map');
}

function attempt(seed) {
  const r = rng(seed);
  const h = makeHeights(seed);
  const wet = h.reduce((n, v) => n + (v === 0), 0) / h.length;
  if (wet > 0.28 || wet < 0.02) return null;

  const sites = []; // {x, z} centres, to keep things apart
  const near = (x, z) => sites.reduce((d, s) => Math.min(d, Math.hypot(s.x - x, s.z - z)), 99);
  const place = (size, ok) => {
    for (let i = 0; i < 500; i++) {
      const x = 2 + r.int(N - size - 4), z = 2 + r.int(N - size - 4), cx = x + size / 2, cz = z + size / 2;
      if (!siteOk(h, x, z, size) || !ok(cx, cz)) continue;
      level(h, x, z, size);
      sites.push({ x: cx, z: cz });
      return { x, z };
    }
    return null;
  };

  const used = new Set();
  const towns = [];
  for (let i = 0; i < 5; i++) {
    const p = place(5, (x, z) => near(x, z) > 15);
    if (!p) return null;
    let name;
    do name = r.pick(FIRST) + r.pick(LAST); while (used.has(name));
    used.add(name);
    towns.push({ id: i, name, tile: tileAt(p.x + 2, p.z + 2), served: 0, lastServed: 0, size: 26 + r.int(26) });
  }

  // Sources first, then a customer a sensible haul away from each.
  const industries = [];
  for (const [from, to] of [['mine', 'power'], ['forest', 'sawmill'], ['mine', 'power'], ['forest', null]]) {
    const a = place(5, (x, z) => near(x, z) > 9);
    if (!a) return null;
    industries.push({ type: from, x: a.x + 1, z: a.z + 1 });
    if (!to) continue;
    const b = place(5, (x, z) => { const d = Math.abs(x - a.x - 2) + Math.abs(z - a.z - 2); return near(x, z) > 9 && d >= 16 && d <= 32; });
    if (!b) return null;
    industries.push({ type: to, x: b.x + 1, z: b.z + 1 });
  }

  const occ = new Uint8Array(N * N);
  const house = new Uint8Array(N * N); // building size 1..3
  const trees = new Uint8Array(N * N);

  industries.forEach((it, id) => {
    fitOut(it, id, towns, industries, occ, r);
  });

  for (let t = 0; t < N * N; t++) {
    if (occ[t] || isWet(h, t)) continue;
    const wood = fbm(tx(t) / 9 + 70, tz(t) / 9 + 30, seed + 90);
    if (wood > 0.6) trees[t] = 1 + r.int(3);
    else if (r() < 0.05) trees[t] = 1;
  }

  const world = { seed, h, occ, house, trees, towns, industries, openings: openings(r) };
  for (const t of towns) for (let i = 0; i < t.size; i++) growTown(world, t, r, () => false);
  return world;
}

export const openings = r => OPENINGS.map(([type, year]) => ({ type, year: year + r.int(7) - 3, month: r.int(12) }));

function fitOut(it, id, towns, industries, occ, r) {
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
export function openWorks(w, type, r, blocked) {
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

// Towns follow a street grid three tiles apart and fill outwards. Returns the tile that changed.
export function growTown(w, town, r, blocked) {
  const cx = tx(town.tile), cz = tz(town.tile);
  if (r() < 0.16) {
    const mine = townHouses(w, town).filter(t => chebyshev(t, town.tile) <= [0, 4, 2, 0][w.house[t]]);
    if (mine.length) { const t = r.pick(mine); w.house[t]++; return t; }
  }
  let best = -1, score = 1e9;
  for (let dz = -9; dz <= 9; dz++) for (let dx = -9; dx <= 9; dx++) {
    const t = tileAt(cx + dx, cz + dz);
    if (t < 0 || w.occ[t] || isWet(w.h, t) || blocked(t)) continue;
    const c = corners(w.h, t);
    if (Math.max(...c) - Math.min(...c) > 1) continue;
    const road = dx % 3 === 0 || dz % 3 === 0;
    if ((dx || dz) && ![0, 1, 2, 3].some(d => { const n = neighbour(t, d); return n >= 0 && w.occ[n] === ROAD; })) continue; // stay on the street
    const s = Math.hypot(dx, dz) + (road ? -0.6 : 0) + hash(cx + dx, cz + dz, w.seed) * 1.6;
    if (s < score && s < 9.5) { score = s; best = t; }
  }
  if (best < 0) return -1;
  const dx = tx(best) - cx, dz = tz(best) - cz;
  if (dx % 3 === 0 || dz % 3 === 0) w.occ[best] = ROAD;
  else { w.occ[best] = HOUSE; w.house[best] = Math.hypot(dx, dz) < 2 ? 2 : 1; }
  w.trees[best] = 0;
  return best;
}

export function townHouses(w, town) {
  const out = [], cx = tx(town.tile), cz = tz(town.tile);
  for (let dz = -9; dz <= 9; dz++) for (let dx = -9; dx <= 9; dx++) {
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
