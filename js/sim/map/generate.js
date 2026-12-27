// Makes a new map: hills, water, towns, industries and trees.
import { N, C, tileAt, tx, tz, rng, setSize } from './grid.js';
import { openings, fitOut } from './industries.js';
import { corner, isWet } from './land.js';
import { fbm, noise } from './noise.js';
import { growTown } from './towns.js';
import { TERRAIN, WATERS, AMOUNTS, WOODS, NORMAL_MAP, mapSettings } from '../data/index.js';

// Height of the bare land at any point, before it is eased and built on. It carries on past the
// edges of the map, so the view can draw the country beyond.
export function wildHeight(x, z, seed, { size, terrain, water }) {
  const T = TERRAIN[terrain], W = WATERS[water], hills = fbm(x / T.wide, z / T.wide, seed);
  const river = Math.abs(fbm(x / 26 + 40, z / 26 + 9, seed + 50) - 0.5);
  // Larger maps have plains in one part and high ground in another.
  const region = size > 64 ? 0.45 + 1.15 * noise(x / 58 + 11, z / 58 + 3, seed + 120) : 1;
  let v = 1 + Math.max(0, hills - T.cut) * T.steep * region;
  if (hills < W.low) v = 0;
  if (river < W.river) v = 0;
  else if (river < W.river + 0.052) v = Math.min(v, 1 + (river - W.river) * 30);
  return Math.max(0, Math.min(T.top, v));
}
function makeHeights(seed, settings) {
  const h = new Uint8Array(C * C);
  for (let z = 0; z < C; z++) for (let x = 0; x < C; x++) h[corner(x, z)] = Math.round(wildHeight(x, z, seed, settings));
  relax(h);
  return h;
}
// Lower corners until no two neighbours differ by more than one level. One sweep each way is enough.
function relax(h) {
  for (let z = 0; z < C; z++) for (let x = 0; x < C; x++) {
    const i = z * C + x;
    if (x && h[i - 1] + 1 < h[i]) h[i] = h[i - 1] + 1;
    if (z && h[i - C] + 1 < h[i]) h[i] = h[i - C] + 1;
  }
  for (let z = N; z >= 0; z--) for (let x = N; x >= 0; x--) {
    const i = z * C + x;
    if (x < N && h[i + 1] + 1 < h[i]) h[i] = h[i + 1] + 1;
    if (z < N && h[i + C] + 1 < h[i]) h[i] = h[i + C] + 1;
  }
}

// A square site is usable when dry and nearly level; it is then cut down to one level.
function siteOk(h, x, z, size, rough) {
  if (x < 2 || z < 2 || x + size > N - 2 || z + size > N - 2) return false;
  let lo = 99, hi = 0;
  for (let j = 0; j <= size; j++) for (let i = 0; i <= size; i++) {
    const v = h[corner(x + i, z + j)];
    lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  return lo >= 1 && hi - lo <= rough;
}
function level(h, x, z, size) {
  let lo = 99;
  for (let j = 0; j <= size; j++) for (let i = 0; i <= size; i++) lo = Math.min(lo, h[corner(x + i, z + j)]);
  const front = [];
  for (let j = 0; j <= size; j++) for (let i = 0; i <= size; i++) { const k = corner(x + i, z + j); h[k] = lo; front.push(k); }
  while (front.length) { // ease the slopes around it
    const k = front.pop(), a = k % C, most = h[k] + 1;
    for (const n of [a ? k - 1 : -1, a < N ? k + 1 : -1, k - C, k + C]) if (n >= 0 && n < h.length && h[n] > most) { h[n] = most; front.push(n); }
  }
}

const FIRST = ['Alder', 'Bracken', 'Copper', 'Dun', 'Elder', 'Fern', 'Gorse', 'Hazel', 'Kings', 'Lang', 'Marsh', 'Nether', 'Otter', 'Pen', 'Raven', 'Sallow', 'Thorn', 'Upper', 'Wether', 'Yarrow'];
const LAST = ['ford', 'holt', 'wick', 'mere', 'bridge', 'combe', 'stead', 'worth', 'bury', 'dale', 'ham', 'thorpe'];

export function generate(seed, given) {
  const settings = mapSettings(given);
  setSize(settings.size);
  for (let k = 0; k < 200; k++) {
    const w = attempt((seed + k * 7919) | 0, settings, k > 20);
    if (w) return w;
  }
  throw new Error('Could not generate a map');
}

// How many of something suit the size of the map. Large maps are a little emptier than small ones.
const share = (n, settings, key) => Math.max(1, Math.round(n * (settings.size / 64) ** 1.75 * AMOUNTS[settings[key]].by));

// The plain small map has to come out complete. Any other takes as many towns and works as there is room for.
// desperate: many tries have failed, so take any map that can be played at all.
function attempt(seed, settings, desperate) {
  const r = rng(seed), h = makeHeights(seed, settings), usual = settings.size === 64, whole = Object.keys(NORMAL_MAP).every(k => settings[k] === NORMAL_MAP[k]);
  const wet = h.reduce((n, v) => n + (v === 0), 0) / h.length, [least, most] = WATERS[settings.water].wet;
  if ((wet > most || wet < least) && !desperate) return null;

  const sites = []; // {x, z} centres, to keep things apart
  const near = (x, z) => sites.reduce((d, s) => Math.min(d, Math.hypot(s.x - x, s.z - z)), 99);
  const place = (size, ok) => {
    for (let i = 0; i < 500; i++) {
      const x = 2 + r.int(N - size - 4), z = 2 + r.int(N - size - 4), cx = x + size / 2, cz = z + size / 2;
      if (!siteOk(h, x, z, size, whole || i < 200 ? 1 : i < 350 ? 2 : 3) || !ok(cx, cz)) continue;
      level(h, x, z, size);
      sites.push({ x: cx, z: cz });
      return { x, z };
    }
    return null;
  };

  const used = new Set(), towns = [], wanted = share(5, settings, 'towns'), apart = { few: 18, normal: 15, many: 11 }[settings.towns];
  for (let i = 0; i < wanted; i++) {
    const p = place(5, (x, z) => near(x, z) > apart);
    if (!p) { if (whole || (towns.length < 3 && !desperate)) return null; continue; }
    let name;
    do name = r.pick(FIRST) + r.pick(LAST); while (used.has(name));
    used.add(name);
    const city = !usual && towns.length % 6 === 0; // larger maps have a few cities
    towns.push({ id: towns.length, name, tile: tileAt(p.x + 2, p.z + 2), served: 0, lastServed: 0, size: 26 + r.int(26) + (city ? 70 : 0), ...(city ? { reach: 13 } : {}) });
  }

  // Sources first, then a customer a sensible haul away from each.
  const industries = [], chains = [['mine', 'power'], ['forest', 'sawmill'], ['mine', 'power'], ['forest', null]], pairs = Math.max(1, share(4, settings, 'industry')), gap = settings.industry === 'many' ? 7 : 9;
  for (let i = 0; i < pairs; i++) {
    const [from, to] = chains[i % 4];
    const a = place(5, (x, z) => near(x, z) > gap);
    if (!a) { if (whole || !i) return null; continue; }
    const b = to && place(5, (x, z) => { const d = Math.abs(x - a.x - 2) + Math.abs(z - a.z - 2); return near(x, z) > gap && d >= 16 && d <= 32; });
    if (to && !b && (whole || !i)) return null; // the first coal line must be possible
    industries.push({ type: from, x: a.x + 1, z: a.z + 1 });
    if (b) industries.push({ type: to, x: b.x + 1, z: b.z + 1 });
  }

  const occ = new Uint8Array(N * N);
  const house = new Uint8Array(N * N); // building size 1..3
  const trees = new Uint8Array(N * N);
  industries.forEach((it, id) => fitOut(it, id, towns, industries, occ, r));

  const woods = WOODS[settings.woods];
  for (let t = 0; t < N * N; t++) {
    if (occ[t] || isWet(h, t)) continue;
    const wood = fbm(tx(t) / 9 + 70, tz(t) / 9 + 30, seed + 90);
    if (wood > woods.at) trees[t] = 1 + r.int(3);
    else if (r() < woods.lone) trees[t] = 1;
  }

  const world = { seed, size: N, settings, h, occ, house, trees, towns, industries, openings: openings(r, share(1, settings, 'industry')) };
  for (const t of towns) for (let i = 0; i < t.size; i++) growTown(world, t, r, () => false);
  return world;
}
